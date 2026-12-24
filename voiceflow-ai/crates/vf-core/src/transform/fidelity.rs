//! Finds numbers, dates and names in a result that the speaker did not say.
//!
//! A language model can be told not to invent details but cannot be relied on to obey. This check
//! is deterministic. It reports; the user decides. The Python service runs the same test vectors.

use crate::dictionary;
use std::collections::HashSet;

const DATE_WORDS: &[&str] = &[
    "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "january", "february", "march", "april",
    "june", "july", "august", "september", "october", "november", "december", "tomorrow", "yesterday", "today", "tonight",
];

/// Capitalised words that formats add and that make no claim.
const FORMAT_WORDS: &[&str] = &[
    "i", "hi", "hello", "dear", "team", "regards", "thanks", "thank", "subject", "best", "kind", "sincerely", "all", "everyone",
    "sir", "madam", "owner", "due", "not", "provided", "critical", "high", "medium", "low", "api", "ok",
];

/// "Hundred", "thousand" and larger in Hindi and Telugu.
const INDIC_SCALES: &[&str] = &["सौ", "हज़ार", "हजार", "लाख", "करोड़", "వంద", "వేల", "వేలు", "వెయ్యి", "లక్ష", "కోట్ల", "కోటి"];

pub fn unsupported(source: &str, output: &str, translated: bool) -> Vec<String> {
    let src_words: Vec<String> = words(source).map(|w| singular_owner(&w.to_lowercase()).to_string()).collect();
    let src_set: HashSet<&str> = src_words.iter().map(String::as_str).collect();
    let src_stems: HashSet<&str> = src_words.iter().map(|w| stem(w)).collect();
    let src_joined: String = src_words.concat();
    let src_numbers = numbers(&src_words);
    // Names change script or spelling in translation, so only numbers can be compared.
    let compare_names = !translated && source.chars().filter(|c| c.is_alphabetic()).all(|c| (c as u32) < 0x250);

    // Number words are read in English only. In other languages "दस" becomes "10" rightly, so small numbers
    // are not questioned there, nor larger ones when the speaker used such words.
    let scale_words = INDIC_SCALES.iter().any(|w| source.contains(w));
    let may_be_words = |digits: &str| !compare_names && (scale_words || digits.parse::<u64>().is_ok_and(|n| n <= 100));

    let mut found: Vec<String> = Vec::new();
    let mut report = |w: &str| {
        if !found.iter().any(|f| f == w) {
            found.push(w.to_string());
        }
    };
    for line in output.lines() {
        let line = line.trim();
        let heading = line.starts_with('#') || (line.starts_with("**") && line.trim_end_matches(':').ends_with("**"));
        let subject = line.to_lowercase().starts_with("subject:");
        let body = strip_list_marker(line);
        let title_case = is_title_case(body);
        let mut sentence_start = true;
        for raw in body.split_whitespace() {
            let w = raw.trim_matches(|c: char| !c.is_alphanumeric());
            if w.is_empty() {
                continue;
            }
            let lower = w.to_lowercase();
            let base = singular_owner(&lower);
            let capital = w.chars().next().is_some_and(char::is_uppercase);
            if w.chars().any(char::is_numeric) {
                let digits = digits_of(w);
                if !src_numbers.contains(&digits) && !may_be_words(&digits) && !src_joined.contains(&lower.replace([',', '-'], "")) {
                    report(w);
                }
            } else if DATE_WORDS.contains(&base) && !(base == "march" && !capital) {
                if compare_names && !src_set.contains(base) {
                    report(w);
                }
            } else if compare_names && capital && !sentence_start && !heading && !subject {
                let known = src_set.contains(base)
                    || src_stems.contains(stem(base))
                    || (title_case && dictionary::is_english_word(base))
                    || FORMAT_WORDS.contains(&base)
                    || src_joined.contains(&base.replace(['-', '.', '\''], ""));
                if !known {
                    report(w);
                }
            }
            sentence_start = raw.ends_with(['.', '?', '!', ':', '"', '”']);
        }
    }
    found
}

/// "Priya's" is "priya".
fn singular_owner(w: &str) -> &str {
    w.strip_suffix("'s").or_else(|| w.strip_suffix("’s")).unwrap_or(w)
}

/// Whether a cleaned-up text is still the speaker's own words, and not a reply to them or a new composition.
pub fn keeps_own_words(source: &str, output: &str) -> bool {
    let src: Vec<String> = words(source).map(str::to_lowercase).collect();
    let out: Vec<String> = words(output).map(str::to_lowercase).collect();
    let (stems, numbers) = (src.iter().map(|w| stem(w)).collect::<HashSet<_>>(), numbers(&src));
    let new = out.iter().filter(|w| !stems.contains(stem(w)) && !numbers.contains(&digits_of(w))).count();
    // Grammar fixes change a few words, so a few are always allowed.
    out.len() <= src.len() * 13 / 10 + 3 && new <= 2 + out.len() * 3 / 10
}

/// Whether a noticeable part of what was said is absent from a text that should keep all of it.
pub fn leaves_out(source: &str, output: &str) -> bool {
    // As stems. Short words, corrections and spoken commands such as "new paragraph" may go.
    const COMMANDS: &[&str] = &["head", "paragraph", "bullet", "point", "actually", "basically", "sorry", "lik", "know", "mean"];
    let long = |s: &str| -> HashSet<String> {
        words(s).map(str::to_lowercase).filter(|w| w.chars().count() > 3).map(|w| stem(&w).to_string()).filter(|w| !COMMANDS.contains(&w.as_str())).collect()
    };
    let (said, kept) = (long(source), long(output));
    let absent = said.iter().filter(|w| !kept.contains(*w) && numbers(&[w.to_string()]).is_empty()).count();
    absent >= 4 && absent * 4 > said.len()
}

/// "returning", "returns" and "returned" share a stem.
fn stem(w: &str) -> &str {
    ["ing", "ed", "es", "s", "e"].iter().find_map(|x| w.strip_suffix(x).filter(|r| r.len() >= 3)).unwrap_or(w)
}

/// In a title every word is capitalised, so a capital says nothing about being a name.
fn is_title_case(line: &str) -> bool {
    let w: Vec<&str> = words(line).filter(|w| w.len() > 3 && w.chars().next().is_some_and(char::is_alphabetic)).collect();
    w.len() >= 2 && w.iter().filter(|w| w.chars().next().is_some_and(char::is_uppercase)).count() * 10 >= w.len() * 7
}

fn strip_list_marker(l: &str) -> &str {
    let l = l.trim_start_matches(['-', '*', '•', '#', ' ']).trim_start_matches("[ ]").trim_start_matches("[x]").trim_start();
    // "1. " numbers a list item and is not a claim.
    match l.split_once(['.', ')']) {
        Some((n, rest)) if n.len() <= 2 && !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()) && rest.starts_with(' ') => rest.trim_start(),
        _ => l,
    }
}

fn words(s: &str) -> impl Iterator<Item = &str> {
    s.split(|c: char| c.is_whitespace() || matches!(c, '-' | '/')).map(|w| w.trim_matches(|c: char| !c.is_alphanumeric())).filter(|w| !w.is_empty())
}

/// Digits only, with Devanagari and Telugu numerals converted: "5,00,000" is "500000".
fn digits_of(w: &str) -> String {
    w.chars()
        .filter_map(|c| match c {
            '0'..='9' => Some(c),
            '\u{0966}'..='\u{096F}' => char::from_digit(c as u32 - 0x0966, 10),
            '\u{0C66}'..='\u{0C6F}' => char::from_digit(c as u32 - 0x0C66, 10),
            _ => None,
        })
        .collect()
}

/// Every number the source states, in digits or in English words.
fn numbers(src: &[String]) -> HashSet<String> {
    let mut out: HashSet<String> = src.iter().map(|w| digits_of(w)).filter(|d| !d.is_empty()).collect();
    let (mut total, mut current, mut active) = (0u64, 0u64, false);
    for w in src.iter().map(String::as_str).chain(std::iter::once("")) {
        let small = match w {
            "zero" => Some(0), "one" | "first" => Some(1), "two" | "second" => Some(2), "three" | "third" => Some(3),
            "four" | "fourth" => Some(4), "five" | "fifth" => Some(5), "six" | "sixth" => Some(6), "seven" | "seventh" => Some(7),
            "eight" | "eighth" => Some(8), "nine" | "ninth" => Some(9), "ten" | "tenth" => Some(10), "eleven" => Some(11),
            "twelve" => Some(12), "thirteen" => Some(13), "fourteen" => Some(14), "fifteen" => Some(15), "sixteen" => Some(16),
            "seventeen" => Some(17), "eighteen" => Some(18), "nineteen" => Some(19), "twenty" => Some(20), "thirty" => Some(30),
            "forty" => Some(40), "fifty" => Some(50), "sixty" => Some(60), "seventy" => Some(70), "eighty" => Some(80), "ninety" => Some(90),
            _ => None,
        };
        let scale = match w {
            "hundred" => 100, "thousand" => 1_000, "lakh" | "lakhs" => 100_000, "million" => 1_000_000, "crore" | "crores" => 10_000_000,
            _ => 0,
        };
        let literal = (!w.is_empty() && w.bytes().all(|b| b.is_ascii_digit())).then(|| w.parse::<u64>().ok()).flatten();
        if let Some(n) = small.or(literal) {
            // "two five" is two numbers; "twenty five" is one.
            if active && !(current % 10 == 0 && n < 10 && current != 0 || current == 0 || current >= 100 && current % 100 == 0) {
                out.insert((total + current).to_string());
                (total, current) = (0, 0);
            }
            current += n;
            out.insert(n.to_string());
            active = true;
        } else if scale == 100 && active {
            current = current.max(1) * 100;
        } else if scale > 100 && active {
            total += current.max(1) * scale;
            current = 0;
        } else if w == "and" && active {
        } else {
            if active {
                out.insert((total + current).to_string());
            }
            (total, current, active) = (0, 0, false);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde::Deserialize;

    #[derive(Deserialize)]
    struct Case {
        name: String,
        source: String,
        output: String,
        #[serde(default)]
        translated: bool,
        expect: Vec<String>,
    }

    #[test]
    fn shared_cases() {
        let cases: Vec<Case> = serde_json::from_str(include_str!("../../../../packages/shared/fidelity_cases.json")).unwrap();
        for c in cases {
            assert_eq!(unsupported(&c.source, &c.output, c.translated), c.expect, "{}", c.name);
        }
    }

    #[test]
    fn own_words() {
        #[derive(Deserialize)]
        struct Case {
            name: String,
            source: String,
            output: String,
            kept: bool,
        }
        let cases: Vec<Case> = serde_json::from_str(include_str!("../../../../packages/shared/own_words_cases.json")).unwrap();
        for c in cases {
            assert_eq!(keeps_own_words(&c.source, &c.output), c.kept, "{}", c.name);
        }
    }

    #[test]
    fn left_out() {
        #[derive(Deserialize)]
        struct Case {
            name: String,
            source: String,
            output: String,
            shortened: bool,
        }
        let cases: Vec<Case> = serde_json::from_str(include_str!("../../../../packages/shared/shortened_cases.json")).unwrap();
        for c in cases {
            assert_eq!(leaves_out(&c.source, &c.output), c.shortened, "{}", c.name);
        }
    }

    #[test]
    fn number_words() {
        let n = |s: &str| numbers(&s.split(' ').map(str::to_string).collect::<Vec<_>>());
        assert!(n("two hundred and fifty users").contains("250"));
        assert!(n("5 lakh rupees").contains("500000"));
        assert!(n("three thousand two hundred").contains("3200"));
        assert!(n("room two five").is_superset(&["2".to_string(), "5".to_string()].into()));
    }
}
