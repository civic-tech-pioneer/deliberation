//! C1-SP selection and the C1 changed-event walk (TECHNICAL 5).

use crate::mods::attitudes::api;
use crate::mods::deliberation::changes;
use crate::open;
use crate::watane::host::state;
use std::collections::BTreeSet;

const MARKER: &str = "deliberation-c1-sp-marker-v1";

#[derive(Clone)]
struct Selection {
    marker: String,
    spaces: Vec<String>,
    reread_all: bool,
}

trait Ports {
    fn marker_bytes(&mut self) -> Option<Vec<u8>>;
    async fn changed_spaces(&mut self, marker: Option<String>) -> Result<Selection, ()>;
    fn local_spaces(&mut self) -> Result<Vec<String>, ()>;
    fn read_kinds(&mut self) -> Result<Vec<String>, ()>;
    async fn can_read(&mut self, space: &str, kind: &str) -> bool;
    fn question_ids(&mut self, space: &str) -> Result<Vec<String>, ()>;
    async fn emit(&mut self, space: &str, question: &str) -> Result<(), ()>;
    fn put_marker(&mut self, marker: &str) -> Result<(), ()>;
    fn commit(&mut self) -> Result<(), ()>;
}

struct RealPorts;

impl Ports for RealPorts {
    fn marker_bytes(&mut self) -> Option<Vec<u8>> {
        state::get(MARKER).ok().flatten()
    }
    async fn changed_spaces(&mut self, marker: Option<String>) -> Result<Selection, ()> {
        api::changed_spaces(marker)
            .await
            .map(|set| Selection {
                marker: set.marker,
                spaces: set.spaces,
                reread_all: set.reread_all,
            })
            .map_err(|_| ())
    }
    fn local_spaces(&mut self) -> Result<Vec<String>, ()> {
        open::spaces().map_err(|_| ())
    }
    fn read_kinds(&mut self) -> Result<Vec<String>, ()> {
        open::read_kinds().map_err(|_| ())
    }
    async fn can_read(&mut self, space: &str, kind: &str) -> bool {
        api::current(space.into(), vec![kind.into()], None)
            .await
            .is_ok()
    }
    fn question_ids(&mut self, space: &str) -> Result<Vec<String>, ()> {
        open::question_ids(space).map_err(|_| ())
    }
    async fn emit(&mut self, space: &str, question: &str) -> Result<(), ()> {
        changes::changed(space.into(), question.into())
            .await
            .map_err(|_| ())
    }
    fn put_marker(&mut self, marker: &str) -> Result<(), ()> {
        state::put(MARKER, marker.as_bytes()).map_err(|_| ())
    }
    fn commit(&mut self) -> Result<(), ()> {
        state::commit().map_err(|_| ())
    }
}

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

async fn emit_space(path: &mut impl Ports, space: &str) -> bool {
    let Ok(ids) = path.question_ids(space) else {
        return false;
    };
    for question in ids {
        if path.emit(space, &question).await.is_err() {
            return false;
        }
    }
    true
}

/// A lost marker triggers C1's checked full selection. Failed C1 reads use a
/// checked per-space read before any notification, so revoked access cannot
/// leak a locally remembered question even during recovery.
async fn handle_with(path: &mut impl Ports) {
    let marker = saved_marker(path.marker_bytes());
    match path.changed_spaces(marker).await {
        Ok(set) => {
            // C1-SP fills `spaces` with every readable space when `reread_all` is true.
            // A full walk intersects locally known spaces once, so spaces
            // without a deliberation never need an empty question index.
            let spaces = if set.reread_all {
                let Ok(local) = path.local_spaces() else {
                    return;
                };
                let local: BTreeSet<_> = local.into_iter().collect();
                visit_spaces(set.spaces)
                    .into_iter()
                    .filter(|space| local.contains(space))
                    .collect()
            } else {
                visit_spaces(set.spaces)
            };
            let mut complete = true;
            for space in spaces {
                complete &= emit_space(path, &space).await;
            }
            if complete && path.put_marker(&set.marker).is_ok() {
                let _ = path.commit();
            }
        }
        Err(_) => {
            let local = match path.local_spaces() {
                Ok(spaces) => spaces,
                Err(_) => return,
            };
            let kinds = match path.read_kinds() {
                Ok(kinds) => kinds,
                Err(_) => return,
            };
            for space in local {
                let mut readable = false;
                for kind in &kinds {
                    if path.can_read(&space, kind).await {
                        readable = true;
                        break;
                    }
                }
                if readable {
                    let _ = emit_space(path, &space).await;
                }
            }
        }
    }
}

pub(crate) async fn handle() {
    handle_with(&mut RealPorts).await;
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;

    struct Fake {
        marker: Option<Vec<u8>>,
        selection: Result<Selection, ()>,
        local: Vec<String>,
        kinds: Vec<String>,
        readable: BTreeSet<(String, String)>,
        ids: BTreeMap<String, Vec<String>>,
        fail_index: Option<String>,
        fail_emit: Option<(String, String)>,
        asked_marker: Option<Option<String>>,
        local_reads: usize,
        index_reads: Vec<String>,
        events: Vec<(String, String)>,
        pending_marker: Option<String>,
        stored_marker: Option<String>,
    }

    impl Fake {
        fn home() -> Self {
            let mut local: Vec<_> = (0..17).map(|i| format!("space-{i}")).collect();
            local.sort(); // serde_json's object keys, as returned by open::spaces().
            let ids = local
                .iter()
                .map(|space| {
                    (
                        space.clone(),
                        (0..30).map(|i| format!("question-{i}")).collect(),
                    )
                })
                .collect();
            Self {
                marker: Some(b"before".to_vec()),
                selection: Ok(Selection {
                    marker: "after".into(),
                    spaces: vec!["space-8".into()],
                    reread_all: false,
                }),
                local,
                kinds: vec!["question".into(), "claim".into()],
                readable: BTreeSet::new(),
                ids,
                fail_index: None,
                fail_emit: None,
                asked_marker: None,
                local_reads: 0,
                index_reads: Vec::new(),
                events: Vec::new(),
                pending_marker: None,
                stored_marker: None,
            }
        }
    }

    impl Ports for Fake {
        fn marker_bytes(&mut self) -> Option<Vec<u8>> {
            self.marker.clone()
        }
        async fn changed_spaces(&mut self, marker: Option<String>) -> Result<Selection, ()> {
            self.asked_marker = Some(marker);
            self.selection.clone()
        }
        fn local_spaces(&mut self) -> Result<Vec<String>, ()> {
            self.local_reads += 1;
            Ok(self.local.clone())
        }
        fn read_kinds(&mut self) -> Result<Vec<String>, ()> {
            Ok(self.kinds.clone())
        }
        async fn can_read(&mut self, space: &str, kind: &str) -> bool {
            self.readable.contains(&(space.into(), kind.into()))
        }
        fn question_ids(&mut self, space: &str) -> Result<Vec<String>, ()> {
            self.index_reads.push(space.into());
            if self.fail_index.as_deref() == Some(space) {
                return Err(());
            }
            Ok(self.ids.get(space).cloned().unwrap_or_default())
        }
        async fn emit(&mut self, space: &str, question: &str) -> Result<(), ()> {
            if self.fail_emit.as_ref() == Some(&(space.into(), question.into())) {
                return Err(());
            }
            self.events.push((space.into(), question.into()));
            Ok(())
        }
        fn put_marker(&mut self, marker: &str) -> Result<(), ()> {
            self.pending_marker = Some(marker.into());
            Ok(())
        }
        fn commit(&mut self) -> Result<(), ()> {
            self.stored_marker = self.pending_marker.take();
            Ok(())
        }
    }

    #[test]
    fn s595_f1_2_scoped_handler_reads_one_of_seventeen_spaces() {
        // F-USE-1: the actual handler path reads one index, emits its 30 questions, and saves C1's marker.
        let mut path = Fake::home();
        futures::executor::block_on(handle_with(&mut path));
        assert_eq!(path.asked_marker, Some(Some("before".into())));
        assert_eq!(path.index_reads, ["space-8"]);
        assert_eq!(path.events.len(), 30);
        assert!(path.events.iter().all(|(space, _)| space == "space-8"));
        assert_eq!(path.local_reads, 0);
        assert_eq!(path.stored_marker.as_deref(), Some("after"));
    }

    #[test]
    fn s595_f1_2_coalesced_and_reread_all_match_full_walk() {
        // F-USE-1, F-PAG-1: coalesced writes select both spaces; reread-all covers every local question.
        let mut path = Fake::home();
        path.selection.as_mut().unwrap().spaces = vec!["space-5".into(), "space-3".into()];
        futures::executor::block_on(handle_with(&mut path));
        assert_eq!(path.index_reads, ["space-3", "space-5"]);
        assert_eq!(path.events.len(), 60);
        let mut full = Fake::home();
        full.selection.as_mut().unwrap().spaces = full.local.clone();
        full.selection.as_mut().unwrap().reread_all = true;
        futures::executor::block_on(handle_with(&mut full));
        assert_eq!(full.index_reads, full.local);
        assert_eq!(full.events.len(), 510);
        assert_eq!(full.stored_marker.as_deref(), Some("after"));
    }

    #[test]
    fn s595_ac3_reread_all_skips_local_space_c1_does_not_name() {
        let mut path = Fake::home();
        let readable: Vec<String> = path
            .local
            .iter()
            .filter(|s| *s != "space-4")
            .cloned()
            .collect();
        path.selection = Ok(Selection {
            marker: "after".into(),
            spaces: readable,
            reread_all: true,
        });
        futures::executor::block_on(handle_with(&mut path));
        assert!(!path.index_reads.contains(&"space-4".to_string()));
        assert!(path.events.iter().all(|(space, _)| space != "space-4"));
        assert_eq!(path.events.len(), 480);
    }

    #[test]
    fn s595_f1_2_lost_malformed_and_old_markers_get_checked_full_walk() {
        // F-USE-1: old UTF-8 markers reach C1; absent or invalid bytes ask C1 with None.
        for (marker, asked) in [
            (None, None),
            (Some(vec![0xff]), None),
            (Some(b"old".to_vec()), Some("old".into())),
        ] {
            let mut path = Fake::home();
            path.marker = marker;
            path.selection.as_mut().unwrap().spaces = path.local.clone();
            path.selection.as_mut().unwrap().reread_all = true;
            futures::executor::block_on(handle_with(&mut path));
            assert_eq!(path.asked_marker, Some(asked));
            assert_eq!(path.events.len(), 510);
            assert_eq!(path.stored_marker.as_deref(), Some("after"));
        }
    }

    #[test]
    fn s595_f1_2_failed_emit_keeps_marker_and_continues_later_spaces() {
        // F-USE-1: a failed notification must not acknowledge the C1 marker.
        let mut path = Fake::home();
        path.selection.as_mut().unwrap().spaces = vec!["space-1".into(), "space-2".into()];
        path.fail_emit = Some(("space-1".into(), "question-0".into()));
        futures::executor::block_on(handle_with(&mut path));
        assert!(path.events.iter().any(|(space, _)| space == "space-2"));
        assert!(path.stored_marker.is_none());
    }

    #[test]
    fn s595_f1_2_failed_c1_read_checks_each_space_before_index_access() {
        // F-USE-2: any approved read kind counts, and unreadable spaces are never indexed.
        let mut path = Fake::home();
        path.selection = Err(());
        path.readable.insert(("space-2".into(), "claim".into()));
        futures::executor::block_on(handle_with(&mut path));
        assert_eq!(path.index_reads, ["space-2"]);
        assert_eq!(path.events.len(), 30);
        assert!(path.stored_marker.is_none());
    }

    #[test]
    fn s595_f1_1_one_bad_index_does_not_silence_later_space() {
        let mut path = Fake::home();
        path.selection.as_mut().unwrap().spaces = vec!["space-1".into(), "space-2".into()];
        path.fail_index = Some("space-1".into());
        futures::executor::block_on(handle_with(&mut path));
        assert!(path.events.iter().any(|(space, _)| space == "space-2"));
        assert!(path.stored_marker.is_none());
    }

    #[test]
    fn s595_slow_f1_2_handler_one_space_work_within_one_eighth_full_walk() {
        // F-USE-1: measure the handler itself, with 17 spaces and 30 questions each.
        let full_home = || {
            let mut full = Fake::home();
            full.selection.as_mut().unwrap().spaces = full.local.clone();
            full.selection.as_mut().unwrap().reread_all = true;
            full
        };
        let time = |make: &dyn Fn() -> Fake| {
            let mut best = std::time::Duration::MAX;
            for _ in 0..20 {
                let mut path = make();
                let start = std::time::Instant::now();
                futures::executor::block_on(handle_with(&mut path));
                best = best.min(start.elapsed());
            }
            best
        };
        let (scoped_time, full_time) = (time(&Fake::home), time(&full_home));
        let (mut scoped, mut full) = (Fake::home(), full_home());
        futures::executor::block_on(handle_with(&mut scoped));
        futures::executor::block_on(handle_with(&mut full));
        assert_eq!((scoped.index_reads.len(), scoped.events.len()), (1, 30));
        assert_eq!((full.index_reads.len(), full.events.len()), (17, 510));
        assert!(
            scoped_time.as_nanos() * 8 <= full_time.as_nanos(),
            "scoped {scoped_time:?} exceeds 1/8 of full {full_time:?}"
        );
    }
}
