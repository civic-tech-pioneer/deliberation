//! Canonical subject keys for claims, edges, and questions (TECHNICAL 1).

pub(crate) fn canonical_text(text: &str) -> String {
    let collapsed = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let stripped = collapsed.strip_suffix(['.', '!']).unwrap_or(&collapsed);
    stripped.to_lowercase()
}

pub(crate) fn claim_key(text: &str) -> String {
    canonical_text(text)
}

pub(crate) fn question_key(subject: &str) -> String {
    subject.to_string()
}

pub(crate) fn edge_key(polarity: &str, source: &str, target: &str) -> String {
    format!("{polarity}\0{source}\0{target}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ac1_same_normalized_text_has_stable_claim_key() {
        assert_eq!(claim_key("  Café  is good. "), claim_key("café is good!"));
        assert_ne!(claim_key("Is it good?"), claim_key("Is it good."));
    }

    #[test]
    fn ac1_same_subject_has_stable_question_key() {
        assert_eq!(question_key("external:42"), question_key("external:42"));
        assert_ne!(question_key("external:42"), question_key("external:43"));
    }

    #[test]
    fn ac1_edges_key_on_order_and_polarity() {
        assert_eq!(edge_key("support", "a", "b"), edge_key("support", "a", "b"));
        assert_ne!(edge_key("support", "a", "b"), edge_key("attack", "a", "b"));
        assert_ne!(edge_key("support", "a", "b"), edge_key("support", "b", "a"));
    }
}
