//! One C1 proposer role round backed by a C5 session (TECHNICAL 4, 5).
use crate::mods::attitudes::api;
use crate::watane::host::state;
use crate::{Polarity, WriteMode, open, writes};
use serde_json::{Value, json};

const STORE: &str = "deliberation-proposer-v1";
const ROLE_CLAIM: &str = "proposer-claim";
const ROLE_EDGE: &str = "proposer-edge";
const TTL_MS: u64 = 120_000;

fn load() -> Result<Value, String> {
    match state::get(STORE) {
        Some(bytes) => serde_json::from_slice(&bytes).map_err(|_| "corrupt_proposer_store".into()),
        None => Ok(json!({"rounds": {}, "failures": {}})),
    }
}

fn save(data: &Value) -> Result<(), String> {
    let bytes = serde_json::to_vec(data).map_err(|_| "encode_proposer_store".to_string())?;
    state::put(STORE, &bytes);
    Ok(())
}

fn scoped(kind: &str) -> String {
    format!("{}#{kind}", crate::CAPABILITY_IDENTITY)
}

fn role_for(space: &str, target: &str) -> Result<&'static str, String> {
    let record = api::get(&open::physical(space, target)?)?.ok_or("target_missing")?;
    if record.space != space {
        return Err("target_wrong_space".into());
    }
    if record.kind == scoped("deliberation.claim") {
        Ok(ROLE_CLAIM)
    } else if record.kind == scoped("deliberation.edge") {
        Ok(ROLE_EDGE)
    } else {
        Err("target_wrong_kind".into())
    }
}

pub(crate) fn declare(profile: &str) -> Result<(), String> {
    open::declare()?;
    for (name, kind) in [
        (ROLE_CLAIM, "deliberation.claim"),
        (ROLE_EDGE, "deliberation.edge"),
    ] {
        api::declare_role(
            name,
            profile,
            &scoped("deliberation.worklist"),
            &scoped(kind),
            &scoped("deliberation.raise"),
            "opinion",
            "stated",
        )?;
    }
    Ok(())
}

/// The roles a creator can govern, each with its C1 role on deliberation's round items
/// (`deliberation.worklist` subjects). The governance name is also the agent profile (F-ROL-1).
pub(crate) const ROUND_ROLES: [(&str, &str); 3] = [
    ("proposer", "proposer-round"),
    ("proposer-2", "proposer-2-round"),
    ("sorter", "sorter-round"),
];

/// The C1 role that runs a governed role's round items, if it is one (F-ROL-1).
pub(crate) fn round_role(name: &str) -> Option<&'static str> {
    ROUND_ROLES
        .iter()
        .find(|(governed, _)| *governed == name)
        .map(|(_, role)| *role)
}

/// Declare every round role, so the owner can enable it in Attitudes before a round asks it.
pub(crate) fn declare_rounds() -> Result<(), String> {
    open::declare()?;
    for (profile, role) in ROUND_ROLES {
        api::declare_role(
            role,
            profile,
            &scoped("deliberation.worklist"),
            &scoped("deliberation.worklist"),
            &scoped("deliberation.raise"),
            "opinion",
            "stated",
        )?;
    }
    Ok(())
}

/// C1 owner replay uses this checked role only for a recorded Jev demo answer.
/// Live C8 verdicts continue through `judge::poll` in the capability voice.
pub(crate) fn declare_demo_judge() -> Result<(), String> {
    open::declare()?;
    api::declare_role(
        "demo-judge-claim",
        "jev",
        &scoped("deliberation.worklist"),
        &scoped("deliberation.claim"),
        &scoped("deliberation.impression"),
        "assessment",
        "stated",
    )
}

pub(crate) fn start(
    space: &str,
    question: &str,
    target: &str,
    profile: &str,
) -> Result<String, String> {
    let role = role_for(space, target)?;
    declare(profile)?;
    let session = api::run_role(space, role, &open::physical(space, target)?, TTL_MS)?;
    let mut data = load()?;
    data["rounds"][space][question][target] = json!({"role":role,"session":session});
    save(&data)?;
    Ok(session)
}

#[derive(Debug, PartialEq, Eq)]
struct Proposal {
    text: String,
    polarity: Polarity,
}

fn parse_proposal(bytes: &[u8]) -> Result<Proposal, String> {
    let value: Value = serde_json::from_slice(bytes).map_err(|_| "invalid_proposal")?;
    let text = value["text"].as_str().ok_or("invalid_proposal")?.trim();
    if text.is_empty() || text.split_whitespace().count() > 25 {
        return Err("invalid_proposal_text".into());
    }
    let polarity = match value["polarity"].as_str() {
        Some("support") => Polarity::Support,
        Some("attack") => Polarity::Attack,
        _ => return Err("invalid_proposal_polarity".into()),
    };
    Ok(Proposal {
        text: text.into(),
        polarity,
    })
}

fn role_result_provenance(attitude_id: &str, session_source: &str) -> String {
    format!("{attitude_id};{session_source}")
}

/// Materialize a C1 owner-replayed proposer cassette into a claim and raised edge.
/// The owner marks the space as demo before C1 accepts provenance `recorded`.
pub(crate) fn recorded(
    space: &str,
    question: &str,
    target: &str,
) -> Result<Option<String>, String> {
    let physical = open::physical(space, target)?;
    let current = api::current(space, &[scoped("deliberation.raise")], Some(&[physical]))?;
    let Some(entry) = current.iter().find(|entry| {
        entry.prov.source == "recorded"
            && entry.voice.contains("/proposer-claim/")
            && entry.state == "stated"
    }) else {
        return Ok(None);
    };
    let mut data = load()?;
    if data["recorded"][space][question][target] == entry.id {
        return Ok(None);
    }
    let proposal = parse_proposal(&entry.value)?;
    let node = writes::raise_claim_with_role_result(
        space,
        question,
        &proposal.text,
        Some(target),
        Some(proposal.polarity),
        WriteMode::Own,
        Some(&entry.id),
    )?;
    data["recorded"][space][question][target] = json!(entry.id);
    save(&data)?;
    Ok(Some(node))
}

/// Complete a session and add its checked proposal. Failures are retained for the worklist.
pub(crate) fn finish(space: &str, question: &str, target: &str) -> Result<Option<String>, String> {
    let mut data = load()?;
    let row = &data["rounds"][space][question][target];
    let role = row["role"].as_str().ok_or("round_missing")?.to_string();
    let result = (|| {
        let physical = open::physical(space, target)?;
        let attitude_id = api::complete_role(space, &role, &physical)?;
        let current = api::current(space, &[scoped("deliberation.raise")], Some(&[physical]))?;
        let entry = current
            .iter()
            .find(|entry| entry.id == attitude_id)
            .ok_or("role_result_missing")?;
        if !entry.voice.contains("/proposer-") || !entry.prov.source.starts_with("session:") {
            return Err("role_result_invalid".into());
        }
        let proposal = parse_proposal(&entry.value)?;
        writes::raise_claim_with_role_result(
            space,
            question,
            &proposal.text,
            Some(target),
            Some(proposal.polarity),
            WriteMode::Own,
            Some(&role_result_provenance(&attitude_id, &entry.prov.source)),
        )
    })();
    if matches!(&result, Err(reason) if reason == "session_incomplete" || reason == "session_unavailable")
    {
        return Ok(None);
    }
    data["rounds"][space][question]
        .as_object_mut()
        .map(|rounds| rounds.remove(target));
    match result {
        Ok(node) => {
            save(&data)?;
            Ok(Some(node))
        }
        Err(reason) => {
            data["failures"][space][question][target] = json!(reason);
            save(&data)?;
            Ok(None)
        }
    }
}

pub(crate) fn failure(space: &str, question: &str, target: &str) -> Result<Option<String>, String> {
    Ok(load()?["failures"][space][question][target]
        .as_str()
        .map(str::to_string))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn f_rol_1_each_governed_role_has_its_own_round_role() {
        // F-ROL-1: each role takes only items run under its own C1 role.
        assert_eq!(round_role("proposer"), Some("proposer-round"));
        assert_eq!(round_role("proposer-2"), Some("proposer-2-round"));
        assert_eq!(round_role("sorter"), Some("sorter-round"));
        assert_eq!(round_role("extractor"), None);
        let roles = ROUND_ROLES.map(|(_, role)| role);
        assert!(roles.iter().all(|role| role.contains("-round")));
    }

    #[test]
    fn regress_s269_role_result_is_passed_to_raise_provenance() {
        assert_eq!(
            role_result_provenance("a:27", "session:mock-2"),
            "a:27;session:mock-2"
        );
    }

    #[test]
    fn f_exp_2_proposer_accepts_25_words_and_rejects_26() {
        // F-EXP-2: the word budget is part of proposal canonicalization.
        let allowed = (1..=25)
            .map(|n| format!("word{n}"))
            .collect::<Vec<_>>()
            .join(" ");
        let refused = format!("{allowed} word26");
        let proposal = |text: &str| format!(r#"{{"text":"{text}","polarity":"support"}}"#);
        assert_eq!(
            parse_proposal(proposal(&allowed).as_bytes()),
            Ok(Proposal {
                text: allowed,
                polarity: Polarity::Support
            })
        );
        assert_eq!(
            parse_proposal(proposal(&refused).as_bytes()),
            Err("invalid_proposal_text".into())
        );
    }

    #[test]
    fn ac1_proposer_role_accepts_only_short_proposals() {
        assert_eq!(
            parse_proposal(br#"{"text":"A reason","polarity":"attack"}"#),
            Ok(Proposal {
                text: "A reason".into(),
                polarity: Polarity::Attack
            })
        );
        assert_eq!(
            parse_proposal(br#"{"text":"","polarity":"support"}"#),
            Err("invalid_proposal_text".into())
        );
        assert_eq!(
            parse_proposal(br#"{"text":"Reason","polarity":"other"}"#),
            Err("invalid_proposal_polarity".into())
        );
    }
}
