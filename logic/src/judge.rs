//! Awaited C8 judge and C1 impression storage (TECHNICAL 2, 5).

use crate::mods::attitudes::api;
#[cfg(test)]
use crate::mods::attitudes::api::SourceProvenance;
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

#[cfg(test)]
fn provenance(request_id: &str, participant: &str) -> SourceProvenance {
    SourceProvenance {
        source: format!("judge:jev;request:{request_id};participant:{participant}"),
    }
}

const CLAIM_ROLE: &str = "judge-claim";
const EDGE_ROLE: &str = "judge-edge";

fn role_for_kind(kind: &str) -> Result<&'static str, String> {
    match kind {
        "deliberation.claim" => Ok(CLAIM_ROLE),
        "deliberation.edge" => Ok(EDGE_ROLE),
        _ => Err("invalid_judge_item_kind".into()),
    }
}

/// The owner enables both roles in Attitudes for this space before judging.
pub(crate) async fn declare_roles() -> Result<(), String> {
    open::declare().await?;
    for (name, kind) in [
        (CLAIM_ROLE, "deliberation.claim"),
        (EDGE_ROLE, "deliberation.edge"),
    ] {
        api::declare_role(
            name.into(),
            "jev".into(),
            format!("{}#deliberation.worklist", crate::CAPABILITY_IDENTITY),
            format!("{}#{kind}", crate::CAPABILITY_IDENTITY),
            format!("{}#deliberation.impression", crate::CAPABILITY_IDENTITY),
            "assessment".into(),
            "stated".into(),
        )
        .await?;
    }
    Ok(())
}

/// A label is derived only from the host-authenticated C4 caller. It fits C1's 64-byte grammar.
pub(crate) fn label_for_caller(caller: &str) -> String {
    format!("c{}", &crate::identity::digest(caller.as_bytes())[..63])
}

/// The physical node selects the declared C1 role, not a caller-supplied kind.
pub(crate) async fn relay(
    space: &str,
    physical: &str,
    value: u16,
    request: &str,
    label: &str,
) -> Result<String, String> {
    // Older spaces may have been created before these roles were declared.
    declare_roles().await?;
    let subject = api::get(physical.to_owned()).await?.ok_or("node_missing")?;
    if subject.space != space || subject.origin.capability != crate::CAPABILITY_IDENTITY {
        return Err("node_wrong_space_or_kind".into());
    }
    let kind = subject
        .kind
        .strip_prefix(&format!("{}#", crate::CAPABILITY_IDENTITY))
        .ok_or("node_wrong_space_or_kind")?;
    let role = role_for_kind(kind)?;
    api::relay_role_labelled(
        space.into(),
        role.into(),
        physical.into(),
        value.to_le_bytes().to_vec(),
        request.into(),
        label.into(),
    )
    .await
}

fn score(verdict: &Verdict) -> u16 {
    let value = verdict.score.unwrap_or(0.5);
    let value = if value.is_finite() { value } else { 0.5 };
    (value.clamp(0.0, 1.0) * 1000.0).round_ties_even() as u16
}

/// A failed C8 call keeps its typed cause, in the words the page explains (F-EXP-10).
fn failed(cause: &judge::JudgeError) -> JudgeStatus {
    unavailable(cause.name())
}

/// Await the idempotent C8 request and save its verdict as an assessment.
/// `capability_identity` is the installed mod identity, not the page caller.
pub(crate) async fn ask(
    space: &str,
    node: &str,
    participant: &str,
    _capability_identity: &str,
    request: &Request,
) -> JudgeStatus {
    match judge::judge((request).to_owned()).await {
        Ok(verdict) => {
            let physical = match open::physical(space, node) {
                Ok(physical) => physical,
                Err(cause) => return unavailable(format!("node:{cause}")),
            };
            let key = format!("jev:{}", crate::identity::digest(request.id.as_bytes()));
            // C1 stamps `relay:<key>`; Jev's participant is kept in the
            // durable request and the page's current question governance.
            let _ = participant;
            match relay(space, &physical, score(&verdict), &key, "jev").await {
                Ok(_) => JudgeStatus::Recorded,
                Err(cause) => unavailable(format!("impression_store:{cause}")),
            }
        }
        Err(cause) => failed(&cause),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mods::system_one::judge::{Reason, Stance};

    #[test]
    fn s463_f_exp_10_a_failed_judge_step_names_its_typed_cause() {
        // F-EXP-10: each C8 error kind stays apart in the judge step's failure.
        let causes = [
            judge::JudgeError::OverBudget,
            judge::JudgeError::BasisRefused,
            judge::JudgeError::JudgeUnavailable,
            judge::JudgeError::NoAccount,
            judge::JudgeError::NoApp,
            judge::JudgeError::ConsentRefused,
            judge::JudgeError::Destination,
        ];
        let texts: Vec<String> = causes
            .iter()
            .map(|cause| match failed(cause) {
                JudgeStatus::Unavailable(text) => text,
                JudgeStatus::Recorded => String::new(),
            })
            .collect();
        assert_eq!(texts[0], "judge not available: over-budget");
        assert_eq!(texts[5], "judge not available: consent-refused");
        let distinct: std::collections::BTreeSet<_> = texts.iter().collect();
        assert_eq!(distinct.len(), causes.len());
    }

    #[test]
    fn s583_ac1_f_jdg_4_distinct_authenticated_callers_have_distinct_c1_labels() {
        let a = label_for_caller("local/alpha");
        let b = label_for_caller("local/beta");
        assert_ne!(a, b);
        assert_ne!(a, "jev");
        assert_eq!(a, label_for_caller("local/alpha"));
        assert_eq!(a.len(), 64);
        assert!(a.chars().all(|ch| ch.is_ascii_alphanumeric()));
        assert_eq!(role_for_kind("deliberation.claim"), Ok(CLAIM_ROLE));
        assert_eq!(role_for_kind("deliberation.edge"), Ok(EDGE_ROLE));
        assert_eq!(
            role_for_kind("deliberation.question"),
            Err("invalid_judge_item_kind".into())
        );
    }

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
