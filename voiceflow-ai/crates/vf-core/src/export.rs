//! Exports documents as TXT, Markdown and DOCX, and history as CSV and JSON.

use crate::db::Transcription;
use crate::{Result, VfError};
use docx_rs::{
    AbstractNumbering, Docx, IndentLevel, Level, LevelJc, LevelText, NumberFormat, Numbering, NumberingId, Paragraph, Run, RunFonts, Start, Style, StyleType,
};
use std::io::Cursor;
use std::path::Path;

#[derive(Debug, PartialEq)]
enum Block<'a> {
    Heading(usize, &'a str),
    Bullet(&'a str),
    Numbered(&'a str),
    Task(bool, &'a str),
    Text(&'a str),
    Blank,
}

fn parse(line: &str) -> Block<'_> {
    let l = line.trim();
    if l.is_empty() {
        return Block::Blank;
    }
    let hashes = l.bytes().take_while(|b| *b == b'#').count();
    if (1..=6).contains(&hashes) {
        if let Some(t) = l[hashes..].strip_prefix(' ') {
            return Block::Heading(hashes, t.trim());
        }
    }
    if let Some(rest) = l.strip_prefix("- ").or_else(|| l.strip_prefix("* ")).or_else(|| l.strip_prefix("• ")) {
        return match (rest.strip_prefix("[ ] "), rest.strip_prefix("[x] ").or_else(|| rest.strip_prefix("[X] "))) {
            (Some(t), _) => Block::Task(false, t),
            (_, Some(t)) => Block::Task(true, t),
            _ => Block::Bullet(rest),
        };
    }
    let digits = l.bytes().take_while(u8::is_ascii_digit).count();
    if (1..=3).contains(&digits) {
        if let Some(t) = l[digits..].strip_prefix(". ") {
            return Block::Numbered(t);
        }
    }
    Block::Text(l)
}

#[derive(Default, Clone, Copy, PartialEq, Debug)]
struct Format {
    bold: bool,
    italic: bool,
    code: bool,
}

/// Splits inline Markdown into formatted pieces. An unmatched marker stays as typed.
fn inline(s: &str) -> Vec<(String, Format)> {
    let mut out: Vec<(String, Format)> = Vec::new();
    let mut f = Format::default();
    let mut text = String::new();
    let mut rest = s;
    while !rest.is_empty() {
        let marker = if f.code {
            rest.starts_with('`').then_some("`")
        } else {
            ["**", "`", "*"].into_iter().find(|m| rest.starts_with(m))
        };
        let Some(m) = marker else {
            let c = rest.chars().next().expect("not empty");
            text.push(c);
            rest = &rest[c.len_utf8()..];
            continue;
        };
        let open = match m {
            "**" => f.bold,
            "*" => f.italic,
            _ => f.code,
        };
        let after = &rest[m.len()..];
        if open || (after.contains(m) && !after.starts_with(' ')) {
            if !text.is_empty() {
                out.push((std::mem::take(&mut text), f));
            }
            match m {
                "**" => f.bold = !open,
                "*" => f.italic = !open,
                _ => f.code = !open,
            }
        } else {
            text.push_str(m);
        }
        rest = after;
    }
    if !text.is_empty() {
        out.push((text, f));
    }
    out
}

fn plain(s: &str) -> String {
    inline(s).into_iter().map(|(t, _)| t).collect()
}

pub fn to_txt(title: &str, content: &str) -> String {
    let mut out = String::new();
    if !title.trim().is_empty() {
        out.push_str(title.trim());
        out.push_str("\n\n");
    }
    for line in content.lines() {
        match parse(line) {
            Block::Heading(_, t) => out.push_str(&plain(t).to_uppercase()),
            Block::Bullet(t) => out.push_str(&format!("• {}", plain(t))),
            Block::Task(done, t) => out.push_str(&format!("[{}] {}", if done { "x" } else { " " }, plain(t))),
            Block::Numbered(_) | Block::Text(_) => out.push_str(&plain(line.trim())),
            Block::Blank => {}
        }
        out.push('\n');
    }
    // Windows Notepad and Outlook expect CRLF.
    out.trim_end().replace('\n', "\r\n") + "\r\n"
}

pub fn to_markdown(title: &str, content: &str) -> String {
    match title.trim() {
        "" => format!("{}\n", content.trim()),
        t => format!("# {t}\n\n{}\n", content.trim()),
    }
}

pub fn to_docx(title: &str, content: &str) -> Result<Vec<u8>> {
    const BULLETS: usize = 1;
    const FIRST_NUMBERED: usize = 2;
    let level = |id: usize, format: &str, text: &str| {
        AbstractNumbering::new(id).add_level(
            Level::new(0, Start::new(1), NumberFormat::new(format), LevelText::new(text), LevelJc::new("left"))
                .indent(Some(720), Some(docx_rs::SpecialIndentType::Hanging(360)), None, None),
        )
    };
    let mut doc = Docx::new()
        // Nirmala UI is the Windows font for Hindi and Telugu.
        .default_fonts(RunFonts::new().ascii("Calibri").hi_ansi("Calibri").cs("Nirmala UI"))
        .default_size(22)
        .add_abstract_numbering(level(BULLETS, "bullet", "•"))
        .add_abstract_numbering(level(FIRST_NUMBERED, "decimal", "%1."))
        .add_numbering(Numbering::new(BULLETS, BULLETS));
    doc = doc.add_style(Style::new("Title", StyleType::Paragraph).name("Title").size(40).bold());
    for (i, size) in [32, 28, 24, 22, 22, 22].into_iter().enumerate() {
        doc = doc.add_style(Style::new(format!("Heading{}", i + 1), StyleType::Paragraph).name(format!("heading {}", i + 1)).size(size).bold());
    }

    let fill = |mut p: Paragraph, s: &str| {
        for (text, f) in inline(s) {
            let mut r = Run::new().add_text(text);
            if f.bold {
                r = r.bold();
            }
            if f.italic {
                r = r.italic();
            }
            if f.code {
                r = r.fonts(RunFonts::new().ascii("Consolas").hi_ansi("Consolas"));
            }
            p = p.add_run(r);
        }
        p
    };
    if !title.trim().is_empty() {
        doc = doc.add_paragraph(Paragraph::new().style("Title").add_run(Run::new().add_text(title.trim())));
    }
    let mut numbered = FIRST_NUMBERED - 1;
    let mut in_numbered = false;
    for line in content.lines() {
        let block = parse(line);
        // Each numbered list gets its own numbering so the second list starts at 1 again.
        if matches!(block, Block::Numbered(_)) && !in_numbered {
            numbered += 1;
            doc = doc.add_numbering(Numbering::new(numbered, FIRST_NUMBERED).add_override(docx_rs::LevelOverride::new(0).start(1)));
        }
        in_numbered = matches!(block, Block::Numbered(_)) || (in_numbered && block == Block::Blank);
        let paragraph = match block {
            Block::Blank => continue,
            Block::Heading(n, t) => fill(Paragraph::new().style(&format!("Heading{n}")), t),
            Block::Bullet(t) => fill(Paragraph::new().numbering(NumberingId::new(BULLETS), IndentLevel::new(0)), t),
            Block::Numbered(t) => fill(Paragraph::new().numbering(NumberingId::new(numbered), IndentLevel::new(0)), t),
            Block::Task(done, t) => fill(Paragraph::new().add_run(Run::new().add_text(if done { "☒ " } else { "☐ " })), t),
            Block::Text(t) => fill(Paragraph::new().line_spacing(docx_rs::LineSpacing::new().after(120)), t),
        };
        doc = doc.add_paragraph(paragraph);
    }
    let mut buf = Cursor::new(Vec::new());
    doc.build().pack(&mut buf).map_err(|e| VfError::File(e.to_string()))?;
    Ok(buf.into_inner())
}

/// Writes a document in the format its extension names.
pub fn write_document(path: &Path, title: &str, content: &str) -> Result<()> {
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or_default().to_lowercase();
    let bytes = match ext.as_str() {
        "txt" => to_txt(title, content).into_bytes(),
        "md" => to_markdown(title, content).into_bytes(),
        "docx" => to_docx(title, content)?,
        _ => return Err(VfError::InvalidInput("Save as .txt, .md or .docx.".into())),
    };
    std::fs::write(path, bytes).map_err(|e| VfError::File(e.to_string()))
}

pub fn write_history(path: &Path, items: &[Transcription]) -> Result<()> {
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or_default().to_lowercase();
    let bytes = match ext.as_str() {
        "json" => serde_json::to_vec_pretty(items).map_err(|e| VfError::File(e.to_string()))?,
        "csv" => history_csv(items).into_bytes(),
        _ => return Err(VfError::InvalidInput("Save as .csv or .json.".into())),
    };
    std::fs::write(path, bytes).map_err(|e| VfError::File(e.to_string()))
}

fn history_csv(items: &[Transcription]) -> String {
    let cell = |s: &str| {
        // Excel runs cells that begin with these characters as formulas.
        let guard = if s.starts_with(['=', '+', '-', '@', '\t', '\r']) { "'" } else { "" };
        format!("\"{guard}{}\"", s.replace('"', "\"\""))
    };
    // The byte-order mark makes Excel read Hindi and Telugu correctly.
    let mut out = String::from("\u{feff}Created,Mode,Language,App,Words,Seconds,Text,Original\r\n");
    for t in items {
        let row = [
            cell(&t.created_at),
            cell(&t.mode),
            cell(t.language.as_deref().unwrap_or("")),
            cell(t.target_app.as_deref().unwrap_or("")),
            t.word_count.to_string(),
            format!("{:.1}", t.duration_ms as f64 / 1000.0),
            cell(&t.final_text),
            cell(&t.raw_text),
        ];
        out.push_str(&row.join(","));
        out.push_str("\r\n");
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;

    const DOC: &str = "## Plan\n\nShip **today** with `make`.\n\n- one\n- *two*\n\n1. first\n2. second\n\nthen\n\n1. again\n- [ ] test\n- [x] done\n5 * 3 = 15";

    fn document_xml(bytes: Vec<u8>) -> String {
        let mut z = zip::ZipArchive::new(Cursor::new(bytes)).unwrap();
        let mut s = String::new();
        z.by_name("word/document.xml").unwrap().read_to_string(&mut s).unwrap();
        s
    }

    #[test]
    fn docx_has_real_structure() {
        let xml = document_xml(to_docx("Release", DOC).unwrap());
        assert!(xml.contains("w:val=\"Title\"") && xml.contains("w:val=\"Heading2\""));
        assert!(xml.contains("<w:b />") && xml.contains("Consolas"));
        assert!(!xml.contains("**") && !xml.contains("## "));
        assert_eq!(xml.matches("<w:numPr>").count(), 5);
        // The two numbered lists use different numbering, so the second restarts at 1.
        assert!(xml.contains("<w:numId w:val=\"2\"") && xml.contains("<w:numId w:val=\"3\""));
        assert!(xml.contains('☐') && xml.contains('☒'));
    }

    #[test]
    fn docx_escapes_xml_and_keeps_indic_text() {
        let xml = document_xml(to_docx("", "a < b & c\nనమస్కారం नमस्ते").unwrap());
        assert!(xml.contains("a &lt; b &amp; c"));
        assert!(xml.contains("నమస్కారం नमस्ते"));
    }

    #[test]
    fn txt_and_markdown() {
        let t = to_txt("Release", DOC);
        assert!(t.starts_with("Release\r\n\r\nPLAN\r\n"));
        assert!(t.contains("Ship today with make."));
        assert!(t.contains("• two") && t.contains("[x] done") && t.contains("5 * 3 = 15"));
        assert!(to_markdown("Release", DOC).starts_with("# Release\n\n## Plan"));
    }

    #[test]
    fn csv_is_safe_to_open_in_a_spreadsheet() {
        let t = Transcription { final_text: "=HYPERLINK(\"x\")".into(), raw_text: "line\nbreak, \"q\"".into(), ..Default::default() };
        let csv = history_csv(&[t]);
        assert!(csv.contains("\"'=HYPERLINK(\"\"x\"\")\""));
        assert!(csv.contains("\"line\nbreak, \"\"q\"\"\""));
    }

    #[test]
    fn unknown_formats_are_refused() {
        assert_eq!(write_document(Path::new("a.pdf"), "", "").unwrap_err().code(), "invalid_input");
    }
}
