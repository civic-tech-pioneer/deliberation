//! Capability-owned recorded demo replay (TECHNICAL 5–6, D-S309).
use crate::mods::attitudes::api;
use crate::watane::host::{caller, state};
use crate::{jobs, open, proposer};
use serde_json::{Value, json};

const STORE: &str = "deliberation-demo-v1";
const QUESTION: &str = "Should our street plant shade trees?";
const PROPOSAL: &[u8] =
    br#"{"text":"Shade trees can cool the walking route.","polarity":"support"}"#;
const JUDGE: &[u8] = &[32, 3];

fn load() -> Result<Value, String> {
    match state::get(STORE) {
        Some(bytes) => serde_json::from_slice(&bytes).map_err(|_| "corrupt_demo_store".into()),
        None => Ok(json!({})),
    }
}

fn save(data: &Value) -> Result<(), String> {
    let bytes = serde_json::to_vec(data).map_err(|_| "encode_demo_store".to_string())?;
    state::put(STORE, &bytes);
    Ok(())
}

fn has_recorded(space: &str, item: &str, kind: &str, role: &str) -> Result<bool, String> {
    let current = api::current(
        space,
        &[format!("{}#{kind}", crate::CAPABILITY_IDENTITY)],
        Some(&[item.to_string()]),
    )?;
    Ok(current
        .iter()
        .any(|entry| entry.prov.source == "recorded" && entry.voice.contains(role)))
}

pub(crate) fn run(space: &str) -> Result<String, String> {
    if space.trim().is_empty() {
        return Err("invalid_space".into());
    }
    // Opening creates C1 subjects and private governance, but no live C1 attitude.
    let opened = open::open(space, None, Some(QUESTION), &[])?;
    let question = opened.question_id;
    let root = opened.root_ids.first().ok_or("demo_root_missing")?;
    let item = open::demo_item(space, root)?;
    let mut progress = load()?;
    if progress[space][&question]["done"] == true {
        return Ok(question);
    }
    proposer::declare("proposer")?;
    proposer::declare_demo_judge()?;
    if !has_recorded(space, &item, "deliberation.raise", "/proposer-claim/")? {
        api::replay(space, "proposer-claim", &item, PROPOSAL)?;
    }
    if !has_recorded(
        space,
        &item,
        "deliberation.impression",
        "/demo-judge-claim/",
    )? {
        api::replay(space, "demo-judge-claim", &item, JUDGE)?;
    }
    let _ = proposer::recorded(space, &question, root)?;
    jobs::initialize(space, &question, &caller::identity())?;
    progress[space][&question]["done"] = json!(true);
    save(&progress)?;
    crate::mods::deliberation::changes::changed(space, &question);
    Ok(question)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ac1_shipped_proposer_answer_is_the_public_cassette() {
        let value: Value = serde_json::from_slice(PROPOSAL).expect("valid proposal");
        assert_eq!(value["polarity"], "support");
        assert_eq!(value["text"], "Shade trees can cool the walking route.");
        assert_eq!(JUDGE, &[32, 3]);
        let cassette: Value =
            serde_json::from_str(include_str!("../../ui-src/public/demo/cassette.json"))
                .expect("valid cassette");
        let judge: Value =
            serde_json::from_str(include_str!("../../ui-src/public/demo/judge.json"))
                .expect("valid judge cassette");
        let bytes = |item: &Value| -> Vec<u8> {
            item["answer"]
                .as_array()
                .expect("answer bytes")
                .iter()
                .map(|byte| byte.as_u64().expect("byte") as u8)
                .collect()
        };
        assert_eq!(bytes(&cassette), PROPOSAL);
        assert_eq!(bytes(&judge), JUDGE);
    }
}
