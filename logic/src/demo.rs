//! Capability-owned recorded demo replay (TECHNICAL 5–6, D-S309).
use crate::mods::attitudes::api;
use crate::watane::host::{caller, state};
use crate::{commit, jobs, open, proposer};
use serde_json::{Value, json};

const STORE: &str = "deliberation-demo-v1";
const QUESTION: &str = "Should our street plant shade trees?";
const PROPOSAL: &[u8] =
    br#"{"text":"Shade trees can cool the walking route.","polarity":"support"}"#;
const JUDGE: &[u8] = &[32, 3];

fn load() -> Result<Value, String> {
    match state::get(STORE).map_err(|e| format!("state_get:{e:?}"))? {
        Some(bytes) => serde_json::from_slice(&bytes).map_err(|_| "corrupt_demo_store".into()),
        None => Ok(json!({})),
    }
}

fn save(data: &Value) -> Result<(), String> {
    let bytes = serde_json::to_vec(data).map_err(|_| "encode_demo_store".to_string())?;
    state::put(STORE, &bytes).map_err(|e| format!("state_put:{e:?}"))?;
    Ok(())
}

/// Flush earlier C1 work, then retry a demo state change on fresh state (F-DEL-7).
fn commit_demo_state<T>(change: impl FnMut() -> Result<T, String>) -> Result<T, String> {
    commit_demo_state_with(change, &state::commit)
}

fn commit_demo_state_with<T>(
    change: impl FnMut() -> Result<T, String>,
    commit: &dyn Fn() -> Result<(), state::StateError>,
) -> Result<T, String> {
    commit::committed_with(change, commit)
}

async fn has_recorded(space: &str, item: &str, kind: &str, role: &str) -> Result<bool, String> {
    let current = api::current(
        (space).to_owned(),
        [format!("{}#{kind}", crate::CAPABILITY_IDENTITY)].to_vec(),
        (Some(&[item.to_string()])).map(|v| v.to_vec()),
    )
    .await?;
    Ok(current
        .iter()
        .any(|entry| entry.prov.source == "recorded" && entry.voice.contains(role)))
}

async fn has_live_attitudes(space: &str) -> Result<bool, String> {
    let kinds = [
        "deliberation.raise",
        "deliberation.stance",
        "deliberation.impression",
    ]
    .map(|name| format!("{}#{name}", crate::CAPABILITY_IDENTITY));
    let history = api::history((space).to_owned(), kinds.to_vec(), None).await?;
    Ok(history.iter().any(|entry| {
        let attitude = &entry.attitude;
        attitude.prov.source != "recorded"
            || !attitude
                .voice
                .starts_with(&format!("agent:{}/", crate::CAPABILITY_IDENTITY))
    }))
}

pub(crate) async fn run(space: &str) -> Result<String, String> {
    let result = replay(space).await;
    // C1 work may have left local identity writes pending on any refusal or
    // error path. Flush them before the host commits this call (F-DEL-7).
    commit::committed(|| Ok(()))?;
    result
}

async fn replay(space: &str) -> Result<String, String> {
    if space.trim().is_empty() {
        return Err("invalid_space".into());
    }
    // The owned claim can be seeded without adding a question to the live list.
    // C1 decides whether the whole space is eligible for recorded replay.
    let root = open::claim(space, QUESTION).await?.0;
    let item = open::demo_item(space, &root).await?;
    let replayed: Result<(), String> = async {
        proposer::declare("proposer").await?;
        proposer::declare_demo_judge().await?;
        if !has_recorded(space, &item, "deliberation.raise", "/proposer-claim/").await? {
            api::replay(
                space.to_owned(),
                "proposer-claim".into(),
                item.clone(),
                PROPOSAL.to_vec(),
            )
            .await?;
        }
        if !has_recorded(
            space,
            &item,
            "deliberation.impression",
            "/demo-judge-claim/",
        )
        .await?
        {
            api::replay(
                space.to_owned(),
                "demo-judge-claim".into(),
                item.clone(),
                JUDGE.to_vec(),
            )
            .await?;
        }
        Ok(())
    }
    .await;
    // A role refusal in an empty preview space leaves a readable, paused question.
    // A live space stays untouched even when C1 checks roles before live logs.
    if let Err(reason) = replayed {
        if reason == "live_attitudes_present"
            || has_live_attitudes(space).await?
            || open::snapshot(space)?
                .questions
                .iter()
                .any(|question| question.title != QUESTION)
        {
            return Err(reason);
        }
        let opened = open::open(space, None, Some(QUESTION), &[]).await?;
        let question = opened.question_id;
        let creator = caller::identity().map_err(|e| format!("caller:{e:?}"))?;
        commit_demo_state(|| jobs::initialize_paused(space, &question, &creator))?;
        return Err(reason);
    }
    let opened = open::open(space, None, Some(QUESTION), &[]).await?;
    let question = opened.question_id;
    let creator = caller::identity().map_err(|e| format!("caller:{e:?}"))?;
    let done = commit_demo_state(|| {
        if load()?[space][&question]["done"] == true {
            return Ok(true);
        }
        jobs::initialize(space, &question, &creator)?;
        Ok(false)
    })?;
    if done {
        return Ok(question);
    }
    let _ = proposer::recorded(space, &question, &root).await?;
    commit_demo_state(|| {
        let mut progress = load()?;
        if progress[space][&question]["done"] != true {
            if jobs::view(space, &question)?.state == "paused" {
                jobs::resume(space, &question)?;
            }
            progress[space][&question]["done"] = json!(true);
            save(&progress)?;
        }
        Ok(())
    })?;
    let _ = crate::mods::deliberation::changes::changed(space.to_owned(), question.clone()).await;
    Ok(question)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::watane::host::state::StateError;
    use std::cell::{Cell, RefCell};

    #[test]
    fn regress_s558_f1_1_run_demo_retries_jobs_and_progress_after_conflict() {
        // F-DEL-7: both run-demo state changes must use the same conflict-safe
        // commit path as other C4 writes; a live round can commit between them.
        let commits = RefCell::new(vec![Ok(()), Err(StateError::Conflict), Ok(())]);
        let jobs_updates = Cell::new(0);
        let progress_updates = Cell::new(0);
        let result = commit_demo_state_with(
            || {
                jobs_updates.set(jobs_updates.get() + 1);
                progress_updates.set(progress_updates.get() + 1);
                Ok("demo-question")
            },
            &|| commits.borrow_mut().remove(0),
        );
        assert_eq!(result, Ok("demo-question"));
        assert_eq!(jobs_updates.get(), 2);
        assert_eq!(progress_updates.get(), 2);
        assert!(commits.borrow().is_empty());
    }

    #[test]
    fn ac1_shipped_proposer_answer_is_the_public_cassette() {
        let value: Value = serde_json::from_slice(PROPOSAL).expect("valid proposal");
        assert_eq!(value["polarity"], "support");
        assert_eq!(value["text"], "Shade trees can cool the walking route.");
        assert_eq!(JUDGE, &[32, 3]);
    }
}
