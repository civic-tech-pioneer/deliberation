//! Conflict-safe commits of deliberation's own state by C4 calls (TECHNICAL 4, "Async round").

use crate::watane::host::state::{self, StateError};

/// Attempts at one change before a conflict is reported as `state_conflict`.
const ATTEMPTS: usize = 3;

/// Commits `change` on its own, retrying it on fresh state after a conflict.
///
/// Under host 0.2.0 an async C4 call commits when it returns, and a durable round step that
/// committed the same store meanwhile makes that commit fail with `conflict`. A conflict drops
/// the whole transaction, so what the call wrote before `change` is committed first; `change`
/// then reads, writes and commits alone, and runs again from a fresh read after a conflict.
/// The caller never sees a raw conflict.
pub(crate) fn committed<T>(change: impl FnMut() -> Result<T, String>) -> Result<T, String> {
    committed_with(change, &state::commit)
}

pub(crate) fn committed_with<T>(
    mut change: impl FnMut() -> Result<T, String>,
    commit: &dyn Fn() -> Result<(), StateError>,
) -> Result<T, String> {
    commit().map_err(commit_error)?;
    for _ in 0..ATTEMPTS {
        let value = change()?;
        match commit() {
            Ok(()) => return Ok(value),
            Err(StateError::Conflict) => continue,
            Err(other) => return Err(commit_error(other)),
        }
    }
    Err("state_conflict".into())
}

fn commit_error(error: StateError) -> String {
    match error {
        StateError::Conflict => "state_conflict".into(),
        other => format!("state_commit:{other:?}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::{Cell, RefCell};

    #[test]
    fn s463_f_del_7_a_conflicted_change_runs_again_on_fresh_state() {
        // F-DEL-7: a page call racing the durable round's commit gets its value, not a 409.
        let commits = RefCell::new(vec![Ok(()), Err(StateError::Conflict), Ok(())]);
        let runs = Cell::new(0);
        let result = committed_with(
            || {
                runs.set(runs.get() + 1);
                Ok(runs.get())
            },
            &|| commits.borrow_mut().remove(0),
        );
        assert_eq!(result, Ok(2));
        assert_eq!(runs.get(), 2);
    }

    #[test]
    fn s463_f_del_7_a_lasting_conflict_is_a_typed_error() {
        let runs = Cell::new(0);
        let first = Cell::new(true);
        let result = committed_with(
            || {
                runs.set(runs.get() + 1);
                Ok(())
            },
            &|| {
                if first.replace(false) {
                    Ok(())
                } else {
                    Err(StateError::Conflict)
                }
            },
        );
        assert_eq!(result, Err("state_conflict".into()));
        assert_eq!(runs.get(), ATTEMPTS);
    }

    #[test]
    fn s463_a_refused_change_is_not_retried_or_committed() {
        let commits = Cell::new(0);
        let result: Result<(), String> = committed_with(|| Err("not_creator".into()), &|| {
            commits.set(commits.get() + 1);
            Ok(())
        });
        assert_eq!(result, Err("not_creator".into()));
        assert_eq!(commits.get(), 1); // only the commit of what came before
    }
}
