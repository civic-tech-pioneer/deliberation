//! Awaited C8 judge and C1 impression storage (TECHNICAL 2, 5).

use crate::mods::attitudes::api::{self, SourceProvenance};
use crate::mods::system_one::judge::{self, Request, Verdict};
use crate::open;

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum JudgeStatus {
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

fn score(verdict: &Verdict) -> u16 {
    let value = verdict.score.unwrap_or(0.5);
    let value = if value.is_finite() { value } else { 0.5 };
    (value.clamp(0.0, 1.0) * 1000.0).round_ties_even() as u16
}

/// Await the idempotent C8 request and save its verdict as an assessment.
/// `capability_identity` is the installed mod identity, not the page caller.
pub(crate) async fn ask(
    space: &str,
    node: &str,
    participant: &str,
    capability_identity: &str,
    request: &Request,
) -> JudgeStatus {
    match judge::judge((request).to_owned()).await {
        Ok(verdict) => {
            let physical = match open::physical(space, node) {
                Ok(physical) => physical,
                Err(cause) => return unavailable(format!("node:{cause}")),
            };
            let provenance = provenance(&request.id, participant);
            let kind = format!("{capability_identity}#deliberation.impression");
            let voice = format!("agent:{capability_identity}");
            match api::state(
                (space).to_owned(),
                physical.to_owned(),
                kind.to_owned(),
                score(&verdict).to_le_bytes().to_vec(),
                ("assessment").to_owned(),
                provenance.to_owned(),
                voice.to_owned(),
            )
            .await
            {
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
