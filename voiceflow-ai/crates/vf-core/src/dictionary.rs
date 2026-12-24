//! Applies the personal dictionary to a transcript.
//!
//! A word is replaced only when there is evidence it is the user's term: it matches apart from
//! case, it matches an alias the user added, or it is not an English word and is one or two
//! letters away. Real words are never replaced by resemblance, so "sales force" stays as spoken.

use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::ops::Range;
use std::sync::OnceLock;

static WORDS: &str = include_str!("../../../packages/shared/words_en.txt");

pub(crate) fn is_english_word(w: &str) -> bool {
    static SET: OnceLock<HashSet<&'static str>> = OnceLock::new();
    let set = SET.get_or_init(|| WORDS.lines().collect());
    set.contains(w) || w.strip_suffix('s').is_some_and(|s| set.contains(s))
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Term {
    pub term: String,
    #[serde(default)]
    pub aliases: Vec<String>,
}

struct Token {
    range: Range<usize>,
    norm: String,
}

/// Words with their byte positions. A possessive ending is left outside the word.
fn tokenize(text: &str) -> Vec<Token> {
    let mut out = Vec::new();
    let mut start: Option<usize> = None;
    let mut push = |s: usize, e: usize| {
        let raw = &text[s..e];
        let raw = ["'s", "’s", "'", "’"].iter().find_map(|x| raw.strip_suffix(x)).unwrap_or(raw);
        if !raw.is_empty() {
            out.push(Token { range: s..s + raw.len(), norm: normalize(raw) });
        }
    };
    for (i, c) in text.char_indices() {
        let inner = c.is_alphanumeric() || is_mark(c) || (start.is_some() && matches!(c, '\'' | '’' | '+' | '#'));
        match (inner, start) {
            (true, None) => start = Some(i),
            (false, Some(s)) => {
                push(s, i);
                start = None;
            }
            _ => {}
        }
    }
    if let Some(s) = start {
        push(s, text.len());
    }
    out
}

/// Vowel signs in Indic scripts are marks, not letters, and must not end a word.
fn is_mark(c: char) -> bool {
    matches!(c, '\u{0300}'..='\u{036F}' | '\u{0900}'..='\u{0DFF}')
}

fn normalize(s: &str) -> String {
    s.chars().filter(|c| c.is_alphanumeric() || is_mark(*c) || matches!(c, '+' | '#')).flat_map(char::to_lowercase).collect()
}

struct Entry<'a> {
    written: &'a str,
    /// The term or alias as separate normalised words.
    words: Vec<String>,
    joined: String,
    is_alias: bool,
}

pub fn apply(text: &str, terms: &[Term]) -> String {
    let mut entries: Vec<Entry> = Vec::new();
    for t in terms {
        let forms = std::iter::once((&t.term, false)).chain(t.aliases.iter().map(|a| (a, true)));
        for (form, is_alias) in forms {
            let words: Vec<String> = tokenize(form).into_iter().map(|t| t.norm).collect();
            if !words.is_empty() {
                entries.push(Entry { written: t.term.trim(), joined: words.concat(), words, is_alias });
            }
        }
    }
    // Longest first, so "sales force dot com" wins over a shorter alias inside it.
    entries.sort_by_key(|e| std::cmp::Reverse(e.words.len()));
    let widest = entries.iter().map(|e| e.words.len().max(e.joined.chars().count().min(8))).max().unwrap_or(0);

    let tokens = tokenize(text);
    let mut out = String::with_capacity(text.len() + 16);
    let mut copied = 0;
    let mut i = 0;
    while i < tokens.len() {
        let hit = (1..=widest.min(tokens.len() - i)).rev().find_map(|n| {
            let window = &tokens[i..i + n];
            contiguous(text, window).then(|| best_match(window, &entries)).flatten().map(|e| (n, e))
        });
        match hit {
            Some((n, e)) => {
                let mut end = tokens[i + n - 1].range.end;
                out.push_str(&text[copied..tokens[i].range.start]);
                out.push_str(e.written);
                // "N.B.F.C." leaves its final dot behind; drop it unless it ends the sentence.
                if n > 1 && text[tokens[i].range.end..].starts_with('.') && text[end..].starts_with(". ")
                    && text[end + 2..].chars().next().is_some_and(char::is_lowercase)
                {
                    end += 1;
                }
                copied = end;
                i += n;
            }
            None => i += 1,
        }
    }
    out.push_str(&text[copied..]);
    out
}

/// Terms match across single spaces, hyphens or dots, never across sentences or lines.
fn contiguous(text: &str, w: &[Token]) -> bool {
    w.windows(2).all(|p| matches!(&text[p[0].range.end..p[1].range.start], " " | "-" | "." | "/"))
}

fn best_match<'a, 'b>(w: &[Token], entries: &'b [Entry<'a>]) -> Option<&'b Entry<'a>> {
    let exact = entries.iter().find(|e| e.words.len() == w.len() && e.words.iter().zip(w).all(|(a, b)| *a == b.norm));
    if exact.is_some() {
        return exact;
    }
    let joined: String = w.iter().map(|t| t.norm.as_str()).collect();
    let all_real = w.iter().all(|t| is_english_word(&t.norm));
    if w.len() > 1 {
        let letters = w.iter().all(|t| t.norm.chars().count() == 1);
        return entries.iter().find(|e| !e.is_alias && e.joined == joined && (letters || !all_real));
    }
    if all_real || !joined.is_ascii() {
        return None;
    }
    entries
        .iter()
        .filter(|e| !e.is_alias && e.words.len() == 1 && e.joined.is_ascii())
        .filter(|e| e.joined.len() >= 5 && e.joined.as_bytes()[0] == joined.as_bytes()[0])
        .map(|e| (strsim::osa_distance(&e.joined, &joined), e))
        .filter(|(d, e)| *d <= if e.joined.len() >= 8 { 2 } else { 1 })
        .min_by_key(|(d, _)| *d)
        .map(|(_, e)| e)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Deserialize)]
    struct Vectors {
        terms: Vec<Term>,
        cases: Vec<Case>,
    }
    #[derive(Deserialize)]
    struct Case {
        name: String,
        r#in: String,
        out: String,
    }

    #[test]
    fn shared_cases() {
        let v: Vectors = serde_json::from_str(include_str!("../../../packages/shared/dictionary_cases.json")).unwrap();
        for c in v.cases {
            assert_eq!(apply(&c.r#in, &v.terms), c.out, "{}", c.name);
        }
    }

    #[test]
    fn no_terms_changes_nothing() {
        assert_eq!(apply("hello  world", &[]), "hello  world");
        assert_eq!(apply("", &[Term { term: "A".into(), aliases: vec![] }]), "");
    }
}
