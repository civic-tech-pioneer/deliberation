//! Idempotent opening of a deliberation over C1 subjects (TECHNICAL 1, 5).
use crate::identity;
use crate::mods::attitudes::api;
use crate::watane::host::{caller, state};
use serde_json::{Value, json};

const STORE: &str = "deliberation-identity-v1";

pub(crate) fn declare() -> Result<(), String> {
    let owner = caller::identity();
    let kinds: Vec<String> = [
        "deliberation.claim",
        "deliberation.edge",
        "deliberation.question",
        "deliberation.setup",
        "deliberation.raise",
        "deliberation.stance",
        "deliberation.impression",
        "deliberation.worklist",
    ]
    .iter()
    .map(|name| format!("{owner}#{name}"))
    .collect();
    api::declare(&kinds, &kinds)
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Opened {
    pub(crate) question_id: String,
    pub(crate) root_ids: Vec<String>,
    pub(crate) created: bool,
}

fn load() -> Result<Value, String> {
    match state::get(STORE) {
        Some(bytes) => serde_json::from_slice(&bytes).map_err(|_| "corrupt_identity_store".into()),
        None => Ok(json!({"subjects": {}, "questions": {}})),
    }
}

fn save(data: &Value) -> Result<(), String> {
    let bytes = serde_json::to_vec(data).map_err(|_| "encode_identity_store".to_string())?;
    state::put(STORE, &bytes);
    Ok(())
}

fn lookup(data: &Value, space: &str, kind: &str, key: &str) -> Option<String> {
    data["subjects"][space][kind][key]
        .as_str()
        .map(str::to_string)
}

fn subject(
    data: &mut Value,
    space: &str,
    kind: &str,
    key: &str,
    title: &str,
    body: &str,
    refs: Vec<String>,
) -> Result<String, String> {
    if let Some(id) = lookup(data, space, kind, key) {
        return Ok(id);
    }
    let owned_kind = format!("{}#{kind}", caller::identity());
    let id = api::subject(space, &owned_kind, title, body, &refs)?;
    data["subjects"][space][kind][key] = json!(id);
    Ok(id)
}

pub(crate) fn claim(space: &str, text: &str) -> Result<String, String> {
    declare()?;
    if identity::canonical_text(text).is_empty() {
        return Err("empty_claim".into());
    }
    let mut data = load()?;
    let id = subject(
        &mut data,
        space,
        "deliberation.claim",
        &identity::claim_key(text),
        text,
        "",
        vec![],
    )?;
    save(&data)?;
    Ok(id)
}

pub(crate) fn edge(
    space: &str,
    polarity: &str,
    source: &str,
    target: &str,
) -> Result<String, String> {
    declare()?;
    if !matches!(polarity, "support" | "attack") {
        return Err("invalid_polarity".into());
    }
    let mut data = load()?;
    let key = identity::edge_key(polarity, source, target);
    let id = subject(
        &mut data,
        space,
        "deliberation.edge",
        &key,
        polarity,
        polarity,
        vec![source.into(), target.into()],
    )?;
    save(&data)?;
    Ok(id)
}

pub(crate) fn open(
    space: &str,
    external_subject: Option<&str>,
    question: Option<&str>,
    positions: &[String],
) -> Result<Opened, String> {
    if external_subject.is_some() == question.is_some() {
        return Err("provide_exactly_one_subject_or_question".into());
    }
    if positions.len() > 5 {
        return Err("too_many_positions".into());
    }
    declare()?;
    let subject_id = match (external_subject, question) {
        (Some(id), None) => {
            let record = api::get(id)?.ok_or("subject_missing")?;
            if record.space != space {
                return Err("subject_wrong_space".into());
            }
            id.to_string()
        }
        (None, Some(text)) => claim(space, text)?,
        _ => return Err("provide_exactly_one_subject_or_question".into()),
    };
    let mut data = load()?;
    let key = identity::question_key(&subject_id);
    if let Some(existing) = data["questions"][space][&key].as_object() {
        let question_id = existing["id"]
            .as_str()
            .ok_or("corrupt_identity_store")?
            .to_string();
        let root_ids = existing["roots"]
            .as_array()
            .ok_or("corrupt_identity_store")?
            .iter()
            .map(|value| {
                value
                    .as_str()
                    .map(str::to_string)
                    .ok_or_else(|| "corrupt_identity_store".to_string())
            })
            .collect::<Result<Vec<_>, _>>()?;
        return Ok(Opened {
            question_id,
            root_ids,
            created: false,
        });
    }
    let mut root_ids = Vec::new();
    if positions.is_empty() {
        root_ids.push(subject_id.clone());
    } else {
        for position in positions {
            let id = claim(space, position)?;
            root_ids.push(id);
        }
        data = load()?;
    }
    let question_id = subject(
        &mut data,
        space,
        "deliberation.question",
        &key,
        "Question",
        "",
        vec![subject_id],
    )?;
    data["questions"][space][&key] = json!({"id": question_id, "roots": root_ids});
    save(&data)?;
    Ok(Opened {
        question_id,
        root_ids,
        created: true,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ac1_identity_and_open_lookup_is_scoped_to_space() {
        let data = json!({"subjects": {"one": {"deliberation.claim": {"key": "claim:1"}}}});
        assert_eq!(
            lookup(&data, "one", "deliberation.claim", "key"),
            Some("claim:1".into())
        );
        assert_eq!(lookup(&data, "two", "deliberation.claim", "key"), None);
    }
}
