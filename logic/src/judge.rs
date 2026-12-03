//! C8 judge polling and C1 impression storage (TECHNICAL 2, 5).

use crate::mods::attitudes::api::{self, SourceProvenance};
use crate::mods::system_one::judge::{self, PollState, Request, Verdict};
use crate::open;

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum JudgeStatus {
    Pending(String),
    Recorded,
    Unavailable(String),
}

fn unavailable(cause: impl std::fmt::Display) -> JudgeStatus {
    JudgeStatus::Unavailable(format!("judge not available: {cause}"))
}

fn provenance(request_id: &str, participant: &str) -> SourceProvenance {
    SourceProvenance {
        source: format!("judge:jev;request:{request_id};participant:{participant}"),
    }
}

/// Start one idempotent C8 request. The caller retains the ID for a later C7 tick.
pub(crate) fn start(request: &Request) -> JudgeStatus {
    match judge::start(request) {
        Ok(id) => JudgeStatus::Pending(id),
        Err(cause) => unavailable(format!("{cause:?}")),
    }
}

fn score(verdict: &Verdict) -> u16 {
    let value = verdict.score.unwrap_or(0.5);
    let value = if value.is_finite() { value } else { 0.5 };
    (value.clamp(0.0, 1.0) * 1000.0).round_ties_even() as u16
}

/// Poll once and save a ready verdict as an assessment. `capability_identity`
/// is the installed deliberation mod identity, not the current page caller.
pub(crate) fn poll(
    space: &str,
    node: &str,
    participant: &str,
    capability_identity: &str,
    request_id: &str,
) -> JudgeStatus {
    match judge::poll(request_id) {
        Ok(PollState::Pending) => JudgeStatus::Pending(request_id.to_owned()),
        Ok(PollState::Ready(verdict)) => {
            let physical = match open::physical(space, node) {
                Ok(physical) => physical,
                Err(cause) => return unavailable(format!("node:{cause}")),
            };
            let provenance = provenance(request_id, participant);
            let kind = format!("{capability_identity}#deliberation.impression");
            let voice = format!("agent:{capability_identity}");
            match api::state(
                space,
                &physical,
                &kind,
                &score(&verdict).to_le_bytes(),
                "assessment",
                &provenance,
                &voice,
            ) {
                Ok(_) => JudgeStatus::Recorded,
                Err(cause) => unavailable(format!("impression_store:{cause}")),
            }
        }
        Err(cause) => unavailable(format!("{cause:?}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mods::system_one::judge::{Reason, Stance};

    #[test]
    fn ac1_judge_refusal_and_assessment_score() {
        // F-JDG-2: the assertions below pin this behavior.
        let verdict = Verdict {
            stance: Stance::Unsettled,
            score: None,
            reasons: Vec::<Reason>::new(),
        };
        assert_eq!(score(&verdict), 500);
        let verdict = Verdict {
            stance: Stance::Supports,
            score: Some(0.721),
            reasons: Vec::new(),
        };
        assert_eq!(score(&verdict), 721);
        assert_eq!(
            unavailable("grant_refused"),
            JudgeStatus::Unavailable("judge not available: grant_refused".into())
        );
        assert_eq!(
            provenance("req-1", "alice").source,
            "judge:jev;request:req-1;participant:alice"
        );
    }
}
