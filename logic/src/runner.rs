//! Durable one-round proposer and C8 judge dispatch (TECHNICAL 4, 5).
use crate::exports::mods::deliberation::api::{Bases, Lens, Voices};
use crate::mods::system_one::judge::{BasisItem, Bearing, Request};
use crate::watane::host::state;
use crate::{identity, jobs, judge, open, proposer, read};
use serde_json::{Value, json};

const STORE: &str = "deliberation-runner-v1";
const MAX_ATTEMPTS: u32 = 3;
fn load() -> Result<Value, String> {
    match state::get(STORE) {
        Some(bytes) => serde_json::from_slice(&bytes).map_err(|_| "corrupt_runner_store".into()),
        None => Ok(json!({"questions": {}})),
    }
}
fn save(data: &Value) -> Result<(), String> {
    let bytes = serde_json::to_vec(data).map_err(|_| "encode_runner_store".to_string())?;
    state::put(STORE, &bytes);
    Ok(())
}
fn both() -> Lens {
    Lens {
        voices: Voices::Both,
        basis: Bases::Both,
        dropped: vec![],
    }
}
pub(crate) fn issues(space: &str, question: &str) -> Result<Vec<String>, String> {
    let data = load()?;
    Ok(data["questions"][space][question]["issues"]
        .as_array()
        .map(|items| {
            items
                .iter()
                .filter_map(|v| v.as_str().map(str::to_string))
                .collect()
        })
        .unwrap_or_default())
}
fn issue(data: &mut Value, space: &str, question: &str, message: impl Into<String>) {
    let row = &mut data["questions"][space][question];
    if !row["issues"].is_array() {
        row["issues"] = json!([]);
    }
    let message = message.into();
    if let Some(items) = row["issues"].as_array_mut()
        && !items.iter().any(|item| item.as_str() == Some(&message))
    {
        items.push(json!(message));
    }
}

fn retry_delay(attempts: u32) -> u64 {
    2_000_u64
        .saturating_mul(1_u64 << attempts.min(5))
        .min(60_000)
}

fn attempts(row: &Value) -> u32 {
    row["attempts"]
        .as_u64()
        .unwrap_or(0)
        .min(u64::from(u32::MAX)) as u32
}

fn can_retry(row: &Value) -> bool {
    attempts(row) < MAX_ATTEMPTS
}

fn fail(row: &mut Value) -> Option<u64> {
    let next = attempts(row).saturating_add(1).min(MAX_ATTEMPTS);
    *row = json!({"state":"failed", "attempts": next});
    (next < MAX_ATTEMPTS).then(|| retry_delay(next.saturating_sub(1)))
}

fn proposer_failure(row: &mut Value, cause: &str) -> Option<u64> {
    if cause == "role_disabled" {
        *row = json!({"state":"failed", "attempts":attempts(row)});
        Some(60_000)
    } else {
        fail(row)
    }
}

fn clear_issue(data: &mut Value, space: &str, question: &str, prefix: &str) {
    if let Some(items) = data["questions"][space][question]["issues"].as_array_mut() {
        items.retain(|item| item.as_str().is_none_or(|value| !value.starts_with(prefix)));
    }
}

fn proposer_issue(data: &mut Value, space: &str, question: &str, cause: &str) {
    clear_issue(data, space, question, "proposer skipped:");
    issue(data, space, question, format!("proposer skipped: {cause}"));
}

fn apply_proposer_start(
    data: &mut Value,
    space: &str,
    question: &str,
    root: &str,
    result: Result<String, String>,
) -> Option<u64> {
    let row = &mut data["questions"][space][question]["proposer"];
    let prior = attempts(row);
    match result {
        Ok(session) => {
            *row = json!({"state":"pending", "target":root, "session":session, "attempts":prior});
            clear_issue(data, space, question, "proposer skipped:");
            Some(1_000)
        }
        Err(cause) => {
            let wait = proposer_failure(row, &cause);
            proposer_issue(data, space, question, &cause);
            wait
        }
    }
}

fn judge_issue(data: &mut Value, space: &str, question: &str, node: &str, cause: &str) {
    clear_issue(
        data,
        space,
        question,
        &format!("judge not available [{node}]:"),
    );
    let detail = cause.strip_prefix("judge not available: ").unwrap_or(cause);
    issue(
        data,
        space,
        question,
        format!("judge not available [{node}]: {detail}"),
    );
}

fn clear_judge_issue(data: &mut Value, space: &str, question: &str, node: &str) {
    clear_issue(
        data,
        space,
        question,
        &format!("judge not available [{node}]:"),
    );
}

fn apply_judge_status(
    data: &mut Value,
    space: &str,
    question: &str,
    node: &str,
    status: judge::JudgeStatus,
) -> Option<u64> {
    match status {
        judge::JudgeStatus::Pending(id) => {
            let prior = attempts(&data["questions"][space][question]["judges"][node]);
            data["questions"][space][question]["judges"][node] =
                json!({"state":"pending", "request":id, "attempts":prior});
            clear_judge_issue(data, space, question, node);
            Some(1_000)
        }
        judge::JudgeStatus::Recorded => {
            data["questions"][space][question]["judges"][node]["state"] = json!("done");
            clear_judge_issue(data, space, question, node);
            None
        }
        judge::JudgeStatus::Unavailable(cause) => {
            let wait = fail(&mut data["questions"][space][question]["judges"][node]);
            judge_issue(data, space, question, node, &cause);
            wait
        }
    }
}

fn judge_request(
    space: &str,
    question: &str,
    context: &str,
    node: &open::SubjectEntry,
    subjects: &[open::SubjectEntry],
) -> Result<Request, String> {
    let id = format!(
        "d-{}",
        identity::claim_key(&format!("{space}:{question}:{}", node.public_id))
    );
    if node.kind == "deliberation.edge" {
        let source = subjects
            .iter()
            .find(|row| Some(&row.public_id) == node.source.as_ref())
            .ok_or("edge_source_missing")?;
        let target = subjects
            .iter()
            .find(|row| Some(&row.public_id) == node.target.as_ref())
            .ok_or("edge_target_missing")?;
        let relation = match node.polarity.as_deref() {
            Some("support") => "for",
            Some("attack") => "against",
            _ => return Err("invalid_edge_polarity".into()),
        };
        return Ok(Request {
            id,
            claim: format!(
                "If \"{}\" is true, it is a strong reason {relation} \"{}\".",
                source.title, target.title
            ),
            basis: vec![BasisItem {
                id: source.public_id.clone(),
                text: source.title.clone(),
                bearing: Bearing::For,
                answered_by_asker: false,
            }],
            context: Some(context.to_string()),
        });
    }
    Ok(Request {
        id,
        claim: node.title.clone(),
        basis: vec![],
        context: Some(context.to_string()),
    })
}

/// One timer firing performs bounded calls and schedules another for pending or retryable work.
pub(crate) fn tick(space: &str, question: &str) -> Result<(), String> {
    let governance = jobs::view(space, question)?;
    if governance.state != "exploring" {
        return Ok(());
    }
    let map = read::map(space, question, &both())?;
    let snapshot = open::snapshot(space)?;
    let question_row = snapshot
        .questions
        .iter()
        .find(|row| row.question_id == question)
        .ok_or("question_missing")?;
    let root = question_row.root_ids.first().ok_or("root_missing")?.clone();
    let mut data = load()?;
    let mut delay: Option<u64> = None;
    let mut schedule = |ms: u64| delay = Some(delay.map_or(ms, |before| before.min(ms)));
    if governance.roles.iter().any(|role| role == "proposer") {
        if proposer::recorded(space, question, &root)?.is_some() {
            data["questions"][space][question]["proposer"]["state"] = json!("done");
            clear_issue(&mut data, space, question, "proposer skipped:");
            schedule(1_000);
        }
        let status = data["questions"][space][question]["proposer"]["state"]
            .as_str()
            .map(str::to_string);
        match status.as_deref() {
            None | Some("failed") if can_retry(&data["questions"][space][question]["proposer"]) => {
                if let Some(wait) = apply_proposer_start(
                    &mut data,
                    space,
                    question,
                    &root,
                    proposer::start(space, question, &root, "proposer"),
                ) {
                    schedule(wait);
                }
            }
            Some("pending") => {
                let target = data["questions"][space][question]["proposer"]["target"]
                    .as_str()
                    .ok_or("corrupt_runner_store")?
                    .to_string();
                match proposer::finish(space, question, &target) {
                    Ok(Some(_)) => {
                        data["questions"][space][question]["proposer"]["state"] = json!("done");
                        clear_issue(&mut data, space, question, "proposer skipped:");
                    }
                    Ok(None) => {
                        if let Some(cause) = proposer::failure(space, question, &target)? {
                            if let Some(wait) = proposer_failure(
                                &mut data["questions"][space][question]["proposer"],
                                &cause,
                            ) {
                                schedule(wait);
                            }
                            proposer_issue(&mut data, space, question, &cause);
                        } else {
                            schedule(1_000);
                        }
                    }
                    Err(cause) => {
                        if let Some(wait) = proposer_failure(
                            &mut data["questions"][space][question]["proposer"],
                            &cause,
                        ) {
                            schedule(wait);
                        }
                        proposer_issue(&mut data, space, question, &cause);
                    }
                }
            }
            _ => {}
        }
    }
    if governance.judges.iter().any(|name| name == "jev") {
        for node in map.nodes {
            let status = data["questions"][space][question]["judges"][&node.id]["state"]
                .as_str()
                .map(str::to_string);
            match status.as_deref() {
                None | Some("failed")
                    if can_retry(&data["questions"][space][question]["judges"][&node.id]) =>
                {
                    let subject = snapshot
                        .subjects
                        .iter()
                        .find(|row| row.public_id == node.id)
                        .ok_or("node_missing")?;
                    let request = judge_request(
                        space,
                        question,
                        &question_row.title,
                        subject,
                        &snapshot.subjects,
                    )?;
                    if let Some(wait) = apply_judge_status(
                        &mut data,
                        space,
                        question,
                        &node.id,
                        judge::start(&request),
                    ) {
                        schedule(wait);
                    }
                }
                Some("pending") => {
                    let id = data["questions"][space][question]["judges"][&node.id]["request"]
                        .as_str()
                        .ok_or("corrupt_runner_store")?
                        .to_string();
                    if let Some(wait) = apply_judge_status(
                        &mut data,
                        space,
                        question,
                        &node.id,
                        judge::poll(
                            space,
                            &node.id,
                            &governance.creator,
                            crate::CAPABILITY_IDENTITY,
                            &id,
                        ),
                    ) {
                        schedule(wait);
                    }
                }
                _ => {}
            }
        }
    }
    save(&data)?;
    if let Some(ms) = delay {
        jobs::reschedule_after(space, question, ms)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn f_exp_8_regress_s269_failed_job_stops_after_three_attempts() {
        // F-EXP-8 (part): assertion below pins this behavior.
        let mut row = json!({});
        assert!(can_retry(&row));
        for _ in 0..MAX_ATTEMPTS {
            fail(&mut row);
        }
        assert!(!can_retry(&row));
        assert_eq!(attempts(&row), MAX_ATTEMPTS);
    }

    #[test]
    fn regress_s269_judge_edge_request_names_its_polarity() {
        let entry =
            |id: &str, kind: &str, title: &str, polarity: Option<&str>| crate::open::SubjectEntry {
                public_id: id.into(),
                physical_id: format!("physical-{id}"),
                kind: kind.into(),
                title: title.into(),
                source: (kind == "deliberation.edge").then(|| "source".into()),
                target: (kind == "deliberation.edge").then(|| "target".into()),
                polarity: polarity.map(Into::into),
            };
        let ends = [
            entry("source", "deliberation.claim", "The pool is costly", None),
            entry("target", "deliberation.claim", "Keep the pool open", None),
        ];
        let question = "Should the pool stay open?";
        let attack = judge_request(
            "s",
            "q",
            question,
            &entry("edge", "deliberation.edge", "attack", Some("attack")),
            &ends,
        )
        .unwrap();
        let support = judge_request(
            "s",
            "q",
            question,
            &entry("edge", "deliberation.edge", "support", Some("support")),
            &ends,
        )
        .unwrap();
        assert_ne!(
            format!("{:?} {:?} {:?}", attack.claim, attack.basis, attack.context),
            format!(
                "{:?} {:?} {:?}",
                support.claim, support.basis, support.context
            )
        );
    }

    #[test]
    fn regress_s269_retry_failed_jobs_with_backoff() {
        assert_eq!(retry_delay(0), 2_000);
        assert_eq!(retry_delay(1), 4_000);
        assert_eq!(retry_delay(2), 8_000);
        assert!(retry_delay(20) <= 60_000);
        assert!(can_retry(&json!({"state":"failed","attempts":2})));
        assert!(!can_retry(&json!({"state":"failed","attempts":3})));
    }

    #[test]
    fn ac1_role_disabled_keeps_proposer_retryable() {
        let mut row = json!({"state":"failed", "attempts":2});
        assert_eq!(proposer_failure(&mut row, "role_disabled"), Some(60_000));
        assert!(can_retry(&row));
        assert_eq!(attempts(&row), 2);
        assert_eq!(proposer_failure(&mut row, "session_refused"), None);
    }

    #[test]
    fn regress_s303_latest_proposer_issue_replaces_stale_role_disabled() {
        let mut data = json!({"questions":{"s":{"q":{"issues":[],"proposer":null}}}});
        assert_eq!(
            apply_proposer_start(&mut data, "s", "q", "root", Err("role_disabled".into())),
            Some(60_000)
        );
        assert_eq!(
            apply_proposer_start(&mut data, "s", "q", "root", Err("session_refused".into())),
            Some(2_000)
        );
        assert_eq!(
            data["questions"]["s"]["q"]["issues"],
            json!(["proposer skipped: session_refused"])
        );
        assert_eq!(
            apply_proposer_start(&mut data, "s", "q", "root", Ok("session-1".into())),
            Some(1_000)
        );
        assert_eq!(data["questions"]["s"]["q"]["issues"], json!([]));
        assert_eq!(data["questions"]["s"]["q"]["proposer"]["state"], "pending");
        assert_eq!(
            data["questions"]["s"]["q"]["proposer"]["session"],
            "session-1"
        );
        assert_eq!(data["questions"]["s"]["q"]["proposer"]["target"], "root");
    }

    #[test]
    fn regress_s269_judge_asks_edge_strength_with_question_context() {
        // F-JDG-2: an edge is judged with its question and true source premise.
        let question = "Should the pool stay open?";
        let edge = crate::open::SubjectEntry {
            public_id: "edge".into(),
            physical_id: "physical-edge".into(),
            kind: "deliberation.edge".into(),
            title: "attack".into(),
            source: Some("source".into()),
            target: Some("target".into()),
            polarity: Some("attack".into()),
        };
        let source = crate::open::SubjectEntry {
            public_id: "source".into(),
            physical_id: "physical-source".into(),
            kind: "deliberation.claim".into(),
            title: "The pool is costly".into(),
            source: None,
            target: None,
            polarity: None,
        };
        let target = crate::open::SubjectEntry {
            public_id: "target".into(),
            physical_id: "physical-target".into(),
            kind: "deliberation.claim".into(),
            title: "Keep the pool open".into(),
            source: None,
            target: None,
            polarity: None,
        };
        let request = judge_request("s", "q", question, &edge, &[source, target]).unwrap();
        assert!(request.claim.contains("The pool is costly"));
        assert!(request.claim.contains("Keep the pool open"));
        assert_eq!(
            request.claim,
            "If \"The pool is costly\" is true, it is a strong reason against \"Keep the pool open\"."
        );
        assert_eq!(request.context.as_deref(), Some(question));
        assert_eq!(request.basis.len(), 1);
        assert_eq!(request.basis[0].text, "The pool is costly");
        assert!(matches!(
            request.basis[0].bearing,
            crate::mods::system_one::judge::Bearing::For
        ));
        assert!(!request.basis[0].answered_by_asker);
        assert!(!format!("{request:?}").contains("participant"));
    }

    #[test]
    fn ac1_runner_request_is_bounded_and_stable() {
        let key = identity::claim_key("s:q:n");
        assert_eq!(format!("d-{key}").len(), 66);
        assert_eq!(both().dropped, Vec::<String>::new());
    }

    #[test]
    fn ac1_judge_success_only_clears_its_node_issue() {
        let mut data = json!({"questions":{"s":{"q":{"issues":[]}}}});
        judge_issue(&mut data, "s", "q", "one", "capped");
        judge_issue(&mut data, "s", "q", "two", "refused");
        apply_judge_status(&mut data, "s", "q", "two", judge::JudgeStatus::Recorded);
        assert_eq!(
            data["questions"]["s"]["q"]["judges"]["two"]["state"],
            "done"
        );
        assert_eq!(
            data["questions"]["s"]["q"]["issues"],
            json!(["judge not available [one]: capped"])
        );
    }

    #[test]
    fn ac2_recorded_keeps_other_nodes_capped_issue() {
        let mut data = json!({"questions":{"s":{"q":{"issues":[],
            "judges":{"two":{"state":"pending","request":"r","attempts":0}}}}}});
        for _ in 0..MAX_ATTEMPTS {
            apply_judge_status(
                &mut data,
                "s",
                "q",
                "one",
                judge::JudgeStatus::Unavailable("judge not available: capped".into()),
            );
        }
        apply_judge_status(&mut data, "s", "q", "two", judge::JudgeStatus::Recorded);
        assert_eq!(
            data["questions"]["s"]["q"]["judges"]["two"]["state"],
            "done"
        );
        assert_eq!(
            data["questions"]["s"]["q"]["issues"],
            json!(["judge not available [one]: capped"])
        );
        apply_judge_status(
            &mut data,
            "s",
            "q",
            "two",
            judge::JudgeStatus::Unavailable("judge not available: retry".into()),
        );
        assert!(
            data["questions"]["s"]["q"]["issues"]
                .as_array()
                .is_some_and(|items| items.len() == 2)
        );
        apply_judge_status(
            &mut data,
            "s",
            "q",
            "two",
            judge::JudgeStatus::Pending("next".into()),
        );
        assert_eq!(
            data["questions"]["s"]["q"]["issues"],
            json!(["judge not available [one]: capped"])
        );
        assert_eq!(
            data["questions"]["s"]["q"]["judges"]["two"]["request"],
            "next"
        );
    }
}
