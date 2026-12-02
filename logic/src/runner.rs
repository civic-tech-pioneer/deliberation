//! Durable one-round proposer and C8 judge dispatch (TECHNICAL 4, 5).
use crate::exports::mods::deliberation::api::{Bases, Lens, Voices};
use crate::mods::system_one::judge::Request;
use crate::watane::host::state;
use crate::{identity, jobs, judge, open, proposer, read};
use serde_json::{Value, json};

const STORE: &str = "deliberation-runner-v1";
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

/// One timer firing performs bounded calls and schedules another only for pending work.
pub(crate) fn tick(space: &str, question: &str) -> Result<(), String> {
    let governance = jobs::view(space, question)?;
    if governance.state != "exploring" {
        return Ok(());
    }
    let map = read::map(space, question, &both())?;
    let mut data = load()?;
    let mut pending = false;
    if governance.roles.iter().any(|role| role == "proposer") {
        let snapshot = open::snapshot(space)?;
        let root = snapshot
            .questions
            .iter()
            .find(|row| row.question_id == question)
            .and_then(|row| row.root_ids.first())
            .cloned()
            .ok_or("root_missing")?;
        let status = data["questions"][space][question]["proposer"]["state"]
            .as_str()
            .map(str::to_string);
        match status.as_deref() {
            None => match proposer::start(space, question, &root, "proposer") {
                Ok(session) => {
                    data["questions"][space][question]["proposer"] =
                        json!({"state":"pending", "target":root, "session":session});
                    pending = true;
                }
                Err(cause) => {
                    data["questions"][space][question]["proposer"] = json!({"state":"failed"});
                    issue(
                        &mut data,
                        space,
                        question,
                        format!("proposer skipped: {cause}"),
                    );
                }
            },
            Some("pending") => {
                let target = data["questions"][space][question]["proposer"]["target"]
                    .as_str()
                    .ok_or("corrupt_runner_store")?
                    .to_string();
                match proposer::finish(space, question, &target) {
                    Ok(Some(_)) => {
                        data["questions"][space][question]["proposer"]["state"] = json!("done")
                    }
                    Ok(None) => {
                        if let Some(cause) = proposer::failure(space, question, &target)? {
                            data["questions"][space][question]["proposer"]["state"] =
                                json!("failed");
                            issue(
                                &mut data,
                                space,
                                question,
                                format!("proposer skipped: {cause}"),
                            );
                        } else {
                            pending = true;
                        }
                    }
                    Err(cause) => {
                        data["questions"][space][question]["proposer"]["state"] = json!("failed");
                        issue(
                            &mut data,
                            space,
                            question,
                            format!("proposer skipped: {cause}"),
                        );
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
                None => {
                    let request = Request {
                        id: format!(
                            "d-{}",
                            identity::claim_key(&format!("{space}:{question}:{}", node.id))
                        ),
                        claim: node.text.clone(),
                        basis: vec![],
                        context: Some(governance.creator.clone()),
                    };
                    match judge::start(&request) {
                        judge::JudgeStatus::Pending(id) => {
                            data["questions"][space][question]["judges"][&node.id] =
                                json!({"state":"pending", "request":id});
                            pending = true;
                        }
                        judge::JudgeStatus::Unavailable(cause) => {
                            data["questions"][space][question]["judges"][&node.id] =
                                json!({"state":"failed"});
                            issue(&mut data, space, question, cause);
                        }
                        judge::JudgeStatus::Recorded => {}
                    }
                }
                Some("pending") => {
                    let id = data["questions"][space][question]["judges"][&node.id]["request"]
                        .as_str()
                        .ok_or("corrupt_runner_store")?
                        .to_string();
                    match judge::poll(
                        space,
                        &node.id,
                        &governance.creator,
                        crate::CAPABILITY_IDENTITY,
                        &id,
                    ) {
                        judge::JudgeStatus::Pending(_) => pending = true,
                        judge::JudgeStatus::Recorded => {
                            data["questions"][space][question]["judges"][&node.id]["state"] =
                                json!("done")
                        }
                        judge::JudgeStatus::Unavailable(cause) => {
                            data["questions"][space][question]["judges"][&node.id]["state"] =
                                json!("failed");
                            issue(&mut data, space, question, cause);
                        }
                    }
                }
                _ => {}
            }
        }
    }
    save(&data)?;
    if pending {
        jobs::reschedule(space, question)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn regress_s269_retry_failed_jobs_with_backoff() {
        assert_eq!(retry_delay(0), 2_000);
        assert_eq!(retry_delay(1), 4_000);
        assert_eq!(retry_delay(2), 8_000);
        assert!(retry_delay(20) <= 60_000);
        assert!(retryable("failed"));
        assert!(!retryable("done"));
    }

    #[test]
    fn regress_s269_judge_asks_edge_strength_with_question_context() {
        let question = "Should the pool stay open?";
        let edge = crate::open::SubjectEntry {
            public_id: "edge".into(), physical_id: "physical-edge".into(),
            kind: "deliberation.edge".into(), title: "attack".into(),
            source: Some("source".into()), target: Some("target".into()),
            polarity: Some("attack".into()),
        };
        let source = crate::open::SubjectEntry {
            public_id: "source".into(), physical_id: "physical-source".into(),
            kind: "deliberation.claim".into(), title: "The pool is costly".into(),
            source: None, target: None, polarity: None,
        };
        let target = crate::open::SubjectEntry {
            public_id: "target".into(), physical_id: "physical-target".into(),
            kind: "deliberation.claim".into(), title: "Keep the pool open".into(),
            source: None, target: None, polarity: None,
        };
        let request = judge_request("s", "q", question, &edge, &[source, target]).unwrap();
        assert!(request.claim.contains("The pool is costly"));
        assert!(request.claim.contains("Keep the pool open"));
        assert_ne!(request.claim, "attack");
        assert_eq!(request.context.as_deref(), Some(question));
        assert_eq!(request.basis.len(), 1);
        assert_eq!(request.basis[0].text, "The pool is costly");
        assert!(matches!(request.basis[0].bearing, crate::mods::system_one::judge::Bearing::For));
        assert!(!request.basis[0].answered_by_asker);
        assert!(!format!("{request:?}").contains("participant"));
    }

    #[test]
    fn ac1_runner_request_is_bounded_and_stable() {
        let key = identity::claim_key("s:q:n");
        assert_eq!(format!("d-{key}").len(), 66);
        assert_eq!(both().dropped, Vec::<String>::new());
    }
}
