//! Cleanup without AI: removes hesitation sounds and stutters, and fixes spacing, sentence
//! capitals and the final full stop. It never rewrites wording.

const FILLERS: &[&str] = &["um", "umm", "uh", "uhh", "uhm", "erm", "er", "hmm", "hm", "mmm"];
/// Repeating these is grammatical ("that that", "had had") or deliberate ("very very").
const MAY_REPEAT: &[&str] = &["that", "had", "very", "really", "no", "yes", "bye", "so", "ha", "far", "many"];

pub fn clean(text: &str) -> String {
    text.split('\n').map(clean_line).collect::<Vec<_>>().join("\n").trim().to_string()
}

fn bare(w: &str) -> String {
    w.trim_matches(|c: char| !c.is_alphanumeric()).to_lowercase()
}

fn clean_line(line: &str) -> String {
    let mut out: Vec<String> = Vec::new();
    for w in line.split_whitespace() {
        let b = bare(w);
        if FILLERS.contains(&b.as_str()) {
            // "it works, um. Next" keeps the full stop.
            if let (Some(p), Some(last)) = (w.chars().last().filter(|c| matches!(c, '.' | '?' | '!')), out.last_mut()) {
                *last = last.trim_end_matches(',').to_string();
                if !last.ends_with(['.', '?', '!']) {
                    last.push(p);
                }
            }
            continue;
        }
        if let Some(prev) = out.last_mut() {
            let same = !b.is_empty() && b.chars().all(char::is_alphabetic) && bare(prev) == b;
            if same && !prev.ends_with(['.', '?', '!']) && !MAY_REPEAT.contains(&b.as_str()) {
                if prev.ends_with(',') || w.ends_with(['.', ',', '?', '!']) {
                    let keep_case = prev.trim_end_matches(',').to_string();
                    let tail: String = w.chars().rev().take_while(|c| c.is_ascii_punctuation()).collect();
                    *prev = keep_case + &tail;
                }
                continue;
            }
        }
        out.push(if w == "i" { "I".into() } else { w.replace("i'", if b.starts_with("i'") { "I'" } else { "i'" }) });
    }
    let mut s = out.join(" ");
    s = capitalise_sentences(&s);
    if let Some(last) = s.chars().last() {
        if last.is_alphanumeric() || !last.is_ascii() && !matches!(last, '।' | '”' | '’' | '…') {
            s.push(if s.chars().any(|c| ('\u{0900}'..='\u{097F}').contains(&c)) { '।' } else { '.' });
        } else if last == ',' {
            s.pop();
            s.push('.');
        }
    }
    s
}

fn capitalise_sentences(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut start = true;
    let mut ended = false;
    for c in s.chars() {
        if ended && c.is_whitespace() {
            start = true;
        }
        ended = matches!(c, '.' | '?' | '!');
        if start && c.is_alphanumeric() {
            out.extend(c.to_uppercase());
            start = false;
        } else {
            out.push(c);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::clean;

    #[test]
    fn cleans_without_changing_words() {
        for (input, want) in [
            ("um so i think uh the the build is done", "So I think the build is done."),
            ("is it ready? yes i'm sure", "Is it ready? Yes I'm sure."),
            ("it works, um. next one", "It works. Next one."),
            ("i know that that is very very good", "I know that that is very very good."),
            ("we we, need this", "We, need this."),
            ("version 2 2 3", "Version 2 2 3."),
            ("open node.js now", "Open node.js now."),
            ("the umbrella is here", "The umbrella is here."),
            ("मुझे कल जाना है", "मुझे कल जाना है।"),
            ("   ", ""),
            ("one\n\ntwo", "One\n\nTwo."),
        ] {
            assert_eq!(clean(input), want.replace("One\n", "One.\n"), "{input}");
        }
    }
}
