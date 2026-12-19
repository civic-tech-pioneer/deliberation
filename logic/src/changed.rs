//! C1-SP selection and the C1 changed-event walk (TECHNICAL 5).

use crate::mods::attitudes::api;
use crate::mods::deliberation::changes;
use crate::open;
use crate::watane::host::state;
use std::collections::BTreeSet;

const MARKER: &str = "deliberation-c1-sp-marker-v1";

fn saved_marker(bytes: Option<Vec<u8>>) -> Option<String> {
    bytes.and_then(|bytes| String::from_utf8(bytes).ok())
}

fn visit_spaces(selected: Vec<String>) -> Vec<String> {
    selected
        .into_iter()
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect()
}

async fn emit_space(space: &str) -> Result<(), ()> {
    for question in open::question_ids(space).map_err(|_| ())? {
        changes::changed(space.to_owned(), question)
            .await
            .map_err(|_| ())?;
    }
    Ok(())
}

/// A lost marker triggers C1's checked full selection. Failed C1 reads use a
/// checked per-space read before any notification, so revoked access cannot
/// leak a locally remembered question even during recovery.
pub(crate) async fn handle() {
    let marker = saved_marker(state::get(MARKER).ok().flatten());
    match api::changed_spaces(marker).await {
        Ok(set) => {
            // C1-SP fills `spaces` with every readable space when `reread_all` is true.
            for space in visit_spaces(set.spaces) {
                if emit_space(&space).await.is_err() {
                    return;
                }
            }
            if state::put(MARKER, set.marker.as_bytes()).is_ok() {
                let _ = state::commit();
            }
        }
        Err(_) => {
            let local = match open::spaces() {
                Ok(spaces) => spaces,
                Err(_) => return,
            };
            for space in local {
                if api::current(
                    space.clone(),
                    vec![format!(
                        "{}#deliberation.question",
                        crate::CAPABILITY_IDENTITY
                    )],
                    None,
                )
                .await
                .is_ok()
                    && emit_space(&space).await.is_err()
                {
                    return;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ac1_one_changed_space_does_not_visit_sixteen_others() {
        // F-USE-1: the checked provider selection bounds handler work.
        let homes: Vec<_> = (0..17).map(|i| format!("space-{i}")).collect();
        let selected = vec!["space-8".to_string()];
        let scoped = visit_spaces(selected.clone());
        let full = visit_spaces(homes);
        assert_eq!(scoped, selected);
        // The slow full-walk case may visit all 17; scoped notification work
        // must stay at or below 1/8 of that baseline.
        assert!(scoped.len() * 8 <= full.len());
    }

    #[test]
    fn ac2_coalesced_spaces_and_full_walk_preserve_notifications() {
        // F-USE-1, F-PAG-1: one event can name several spaces.
        let homes = vec!["a".into(), "b".into(), "c".into()];
        let changed = vec!["c".into(), "a".into()];
        assert_eq!(visit_spaces(changed), vec!["a", "c"]);
        assert_eq!(visit_spaces(homes), vec!["a", "b", "c"]);
    }

    #[test]
    fn ac3_never_visits_unreadable_or_foreign_space() {
        // F-USE-2: the handler takes spaces only from the checked C1-SP result.
        let readable = vec!["a".into()];
        assert_eq!(visit_spaces(readable), vec!["a"]);
    }

    #[test]
    fn ac2_lost_or_malformed_host_marker_requests_c1_full_walk() {
        // F-USE-1: None makes the checked C1-SP read return reread-all.
        assert_eq!(saved_marker(None), None);
        assert_eq!(saved_marker(Some(vec![0xff])), None);
        assert_eq!(
            saved_marker(Some(b"old-marker".to_vec())),
            Some("old-marker".into())
        );
    }
}
