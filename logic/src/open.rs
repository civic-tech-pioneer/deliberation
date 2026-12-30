//! Idempotent opening of a deliberation over C1 subjects (TECHNICAL 1, 5).
use crate::identity;
use crate::mods::attitudes::api;
use crate::watane::host::state;
use serde_json::{Value, json};

const STORE: &str = "deliberation-identity-v1";
const QUESTION_INDEX: &str = "deliberation-question-ids-v1:";
type StateGet<'a> = dyn Fn(&str) -> Result<Option<Vec<u8>>, String> + 'a;
type StatePut<'a> = dyn Fn(&str, &[u8]) -> Result<(), String> + 'a;
type StoreRead<'a> = dyn Fn() -> Result<Value, String> + 'a;

// Match C1's bounded host-key encoding (attitudes store TECHNICAL 7). The
// digest path keeps a long space name from refusing the entire event frame.
fn question_index_key(space: &str) -> String {
    let encoded: String = space.bytes().map(|byte| format!("{byte:02x}")).collect();
    if QUESTION_INDEX.len() + 2 + encoded.len() <= 1_024 {
        return format!("{QUESTION_INDEX}h:{encoded}");
    }
    let mut first = 0xcbf29ce484222325_u64;
    let mut second = 0x84222325cbf29ce4_u64;
    for byte in space.bytes() {
        first = (first ^ u64::from(byte)).wrapping_mul(0x100000001b3);
        second = (second ^ u64::from(byte)).wrapping_mul(0x100000001b3);
    }
    format!(
        "{QUESTION_INDEX}d:{}{first:016x}{second:016x}",
        &encoded[..480]
    )
}

// Mirrors C1 valid_kind/format_character in ../attitudes/logic/src/access.rs,
// including the declaration length limit. Keep this in sync with C1.
fn valid_external_kind(kind: &str) -> bool {
    kind.split_once('#').is_some_and(|(owner, display)| {
        !owner.is_empty() && !display.is_empty() && display.contains('.') && !display.contains('#')
            && kind.len() <= 256
            && !kind.chars().any(|ch| ch.is_control() || matches!(ch as u32,
                0x00ad | 0x061c | 0x06dd | 0x070f | 0x08e2 | 0x180e | 0xfeff | 0x110bd | 0x110cd | 0xe0001
                | 0x0600..=0x0605 | 0x0890..=0x0891 | 0x200b..=0x200f | 0x202a..=0x202e
                | 0x2060..=0x2064 | 0x2066..=0x206f | 0xfff9..=0xfffb | 0x13430..=0x13440
                | 0x1bca0..=0x1bca3 | 0x1d173..=0x1d17a | 0xe0020..=0xe007f))
    })
}

fn owned_kinds_for(identity: &str) -> Vec<String> {
    [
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
    .map(|name| format!("{identity}#{name}"))
    .collect()
}

async fn declare_data(data: &mut Value) -> Result<(), String> {
    let kinds = owned_kinds_for(&crate::installed_identity()?);
    let mut reads = kinds.clone();
    let external = data["external_kinds"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    let valid: Vec<Value> = external
        .into_iter()
        .filter(|kind| kind.as_str().is_some_and(valid_external_kind))
        .collect();
    data["external_kinds"] = json!(valid);
    reads.extend(
        valid
            .iter()
            .filter_map(|kind| kind.as_str().map(str::to_string)),
    );
    reads.sort();
    if data["declaration"] == json!(reads) {
        return Ok(());
    }
    api::declare(reads.to_vec(), kinds.to_vec()).await?;
    data["declaration"] = json!(reads);
    Ok(())
}

pub(crate) async fn declare() -> Result<(), String> {
    let mut data = load()?;
    let before = data.clone();
    declare_data(&mut data).await?;
    if data != before {
        save(&data)?;
    }
    Ok(())
}

async fn register_external_kind(id: &str) -> Result<(), String> {
    let (kind, _) = id.rsplit_once(':').ok_or("invalid_subject_id")?;
    if !kind.contains('#') {
        return Err("invalid_subject_id".into());
    }
    if !valid_external_kind(kind) {
        return Err("invalid_kind".into());
    }
    let mut data = load()?;
    if !data["external_kinds"]
        .as_array()
        .is_some_and(|kinds| kinds.iter().any(|value| value.as_str() == Some(kind)))
    {
        if !data["external_kinds"].is_array() {
            data["external_kinds"] = json!([]);
        }
        data["external_kinds"]
            .as_array_mut()
            .ok_or("corrupt_identity_store")?
            .push(json!(kind));
    }
    declare_data(&mut data).await?;
    save(&data)
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Opened {
    pub(crate) question_id: String,
    pub(crate) root_ids: Vec<String>,
    pub(crate) created: bool,
}

#[derive(Debug, Clone)]
pub(crate) struct SubjectEntry {
    pub(crate) public_id: String,
    pub(crate) physical_id: String,
    pub(crate) kind: String,
    pub(crate) title: String,
    pub(crate) source: Option<String>,
    pub(crate) target: Option<String>,
    pub(crate) polarity: Option<String>,
}

#[derive(Debug, Clone)]
pub(crate) struct QuestionEntry {
    pub(crate) question_id: String,
    pub(crate) subject_id: String,
    pub(crate) title: String,
    pub(crate) root_ids: Vec<String>,
}

#[derive(Debug, Clone)]
pub(crate) struct Snapshot {
    pub(crate) subjects: Vec<SubjectEntry>,
    pub(crate) questions: Vec<QuestionEntry>,
}

fn load() -> Result<Value, String> {
    match state::get(STORE).map_err(|e| format!("state_get:{e:?}"))? {
        Some(bytes) => serde_json::from_slice(&bytes).map_err(|_| "corrupt_identity_store".into()),
        None => Ok(json!({"subjects": {}, "questions": {}})),
    }
}

fn save(data: &Value) -> Result<(), String> {
    let bytes = serde_json::to_vec(data).map_err(|_| "encode_identity_store".to_string())?;
    state::put(STORE, &bytes).map_err(|e| format!("state_put:{e:?}"))?;
    Ok(())
}

fn question_ids_from(data: &Value, space: &str) -> Result<Vec<String>, String> {
    data["questions"][space]
        .as_object()
        .map(|entries| {
            entries
                .values()
                .map(|entry| {
                    entry["id"]
                        .as_str()
                        .map(str::to_string)
                        .ok_or_else(|| "corrupt_identity_store".to_string())
                })
                .collect()
        })
        .unwrap_or_else(|| Ok(Vec::new()))
}

fn write_question_index_with(data: &Value, space: &str, put: &StatePut<'_>) -> Result<(), String> {
    let ids = question_ids_from(data, space)?;
    let bytes = serde_json::to_vec(&json!({"space": space, "ids": ids}))
        .map_err(|_| "encode_identity_store".to_string())?;
    put(&question_index_key(space), &bytes)
}

fn insert_question_and_save_with(
    data: &mut Value,
    space: &str,
    key: &str,
    row: Value,
    save_store: &dyn Fn(&Value) -> Result<(), String>,
    put_index: &StatePut<'_>,
) -> Result<(), String> {
    data["questions"][space][key] = row;
    save_store(data)?;
    write_question_index_with(data, space, put_index)
}

/// A small host-state index for C1 changed-event notifications. An older home
/// populates a missing or damaged index from its identity store on first use.
fn question_ids_with(
    space: &str,
    get: &StateGet<'_>,
    put: &StatePut<'_>,
    read_store: &StoreRead<'_>,
) -> Result<Vec<String>, String> {
    let key = question_index_key(space);
    if let Some(bytes) = get(&key)?
        && let Ok(index) = serde_json::from_slice::<Value>(&bytes)
        && index["space"].as_str() == Some(space)
        && let Ok(ids) = serde_json::from_value::<Vec<String>>(index["ids"].clone())
    {
        return Ok(ids);
    }
    let ids = question_ids_from(&read_store()?, space)?;
    let bytes = serde_json::to_vec(&json!({"space": space, "ids": ids}))
        .map_err(|_| "encode_identity_store".to_string())?;
    put(&key, &bytes)?;
    Ok(ids)
}

pub(crate) fn question_ids(space: &str) -> Result<Vec<String>, String> {
    question_ids_with(
        space,
        &|key| state::get(key).map_err(|e| format!("state_get:{e:?}")),
        &|key, bytes| state::put(key, bytes).map_err(|e| format!("state_put:{e:?}")),
        &load,
    )
}

pub(crate) fn spaces() -> Result<Vec<String>, String> {
    Ok(load()?["questions"]
        .as_object()
        .map(|spaces| spaces.keys().cloned().collect())
        .unwrap_or_default())
}

/// Kinds whose approval can make a space readable under C1-SP. A failed
/// changed-spaces call checks these kinds separately before any notification.
pub(crate) fn read_kinds() -> Result<Vec<String>, String> {
    load()?["declaration"]
        .as_array()
        .map(|values| {
            values
                .iter()
                .map(|value| {
                    value
                        .as_str()
                        .map(str::to_string)
                        .ok_or_else(|| "corrupt_identity_store".to_string())
                })
                .collect()
        })
        .unwrap_or_else(|| Ok(Vec::new()))
}

fn lookup(data: &Value, space: &str, public_id: &str) -> Option<String> {
    data["subjects"][space][public_id]["id"]
        .as_str()
        .or_else(|| data["subjects"][space][public_id].as_str())
        .map(str::to_string)
}

/// Resolve a deterministic public node ID to C1's physical subject ID.
/// Foreign subject IDs pass through unchanged.
pub(crate) fn physical(space: &str, public_id: &str) -> Result<String, String> {
    let data = load()?;
    if public_id.starts_with("deliberation.") {
        lookup(&data, space, public_id).ok_or_else(|| "subject_missing".into())
    } else {
        Ok(public_id.to_string())
    }
}

/// A physical C1 item ID for owner replay of a C4-created claim in a demo space.
pub(crate) async fn demo_item(space: &str, node: &str) -> Result<String, String> {
    declare().await?;
    if !node.starts_with("deliberation.claim:") {
        return Err("demo_item_requires_claim".into());
    }
    let id = physical(space, node)?;
    let record = api::get(id.to_owned()).await?.ok_or("subject_missing")?;
    if record.space != space
        || record.kind != format!("{}#deliberation.claim", crate::installed_identity()?)
    {
        return Err("demo_item_wrong_space_or_kind".into());
    }
    Ok(id)
}

pub(crate) fn public_for(space: &str, physical_id: &str) -> Result<Option<String>, String> {
    let data = load()?;
    let Some(entries) = data["subjects"][space].as_object() else {
        return Ok(None);
    };
    Ok(entries
        .keys()
        .find(|id| lookup(&data, space, id).as_deref() == Some(physical_id))
        .cloned())
}

pub(crate) fn snapshot(space: &str) -> Result<Snapshot, String> {
    let data = load()?;
    let mut subjects = Vec::new();
    if let Some(entries) = data["subjects"][space].as_object() {
        for (public_id, entry) in entries {
            let physical_id = lookup(&data, space, public_id).ok_or("corrupt_identity_store")?;
            subjects.push(SubjectEntry {
                public_id: public_id.clone(),
                physical_id,
                kind: entry["kind"]
                    .as_str()
                    .unwrap_or_else(|| public_id.split(':').next().unwrap_or(""))
                    .to_string(),
                title: entry["title"].as_str().unwrap_or("").to_string(),
                source: entry["source"].as_str().map(str::to_string),
                target: entry["target"].as_str().map(str::to_string),
                polarity: entry["polarity"].as_str().map(str::to_string),
            });
        }
    }
    let mut questions = Vec::new();
    if let Some(entries) = data["questions"][space].as_object() {
        for entry in entries.values() {
            let question_id = entry["id"]
                .as_str()
                .ok_or("corrupt_identity_store")?
                .to_string();
            let root_ids = entry["roots"]
                .as_array()
                .ok_or("corrupt_identity_store")?
                .iter()
                .map(|r| {
                    r.as_str()
                        .map(str::to_string)
                        .ok_or_else(|| "corrupt_identity_store".to_string())
                })
                .collect::<Result<Vec<_>, _>>()?;
            questions.push(QuestionEntry {
                question_id,
                subject_id: entry["subject"]
                    .as_str()
                    .ok_or("corrupt_identity_store")?
                    .to_string(),
                title: entry["title"]
                    .as_str()
                    .ok_or("corrupt_identity_store")?
                    .to_string(),
                root_ids,
            });
        }
    }
    Ok(Snapshot {
        subjects,
        questions,
    })
}

/// A refused first statement must not leave a newly allocated node in the page's known subjects.
/// C1's physical subject is immutable, but without an attitude or this mapping it is not exposed.
pub(crate) fn forget_new_subject(space: &str, public_id: &str) -> Result<(), String> {
    let mut data = load()?;
    if let Some(subjects) = data["subjects"][space].as_object_mut() {
        subjects.remove(public_id);
    }
    save(&data)
}

#[expect(
    clippy::too_many_arguments,
    reason = "C1 subject fields plus edge metadata form one identity write"
)]
async fn subject(
    data: &mut Value,
    space: &str,
    kind: &str,
    key: &str,
    title: &str,
    body: &str,
    refs: Vec<String>,
    source: Option<&str>,
    target: Option<&str>,
    polarity: Option<&str>,
) -> Result<(String, bool), String> {
    let public_id = format!("{kind}:{key}");
    if lookup(data, space, &public_id).is_some() {
        return Ok((public_id, false));
    }
    let owned_kind = format!("{}#{kind}", crate::installed_identity()?);
    let physical_id = api::subject(
        (space).to_owned(),
        owned_kind.to_owned(),
        (title).to_owned(),
        (body).to_owned(),
        refs.to_vec(),
    )
    .await?;
    data["subjects"][space][&public_id] = json!({"id": physical_id, "kind": kind, "title": title, "source": source, "target": target, "polarity": polarity});
    Ok((public_id, true))
}

pub(crate) async fn claim(space: &str, text: &str) -> Result<(String, bool), String> {
    declare().await?;
    keyed_claim(space, &identity::claim_key(text), text).await
}

async fn keyed_claim(space: &str, key: &str, text: &str) -> Result<(String, bool), String> {
    if identity::canonical_text(text).is_empty() {
        return Err("empty_claim".into());
    }
    let mut data = load()?;
    let id = subject(
        &mut data,
        space,
        "deliberation.claim",
        key,
        text,
        "",
        vec![],
        None,
        None,
        None,
    )
    .await?;
    save(&data)?;
    Ok(id)
}

async fn position_claim(space: &str, question_key: &str, text: &str) -> Result<String, String> {
    keyed_claim(space, &identity::position_key(question_key, text), text)
        .await
        .map(|(id, _)| id)
}

pub(crate) async fn edge(
    space: &str,
    polarity: &str,
    source: &str,
    target: &str,
) -> Result<(String, bool), String> {
    declare().await?;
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
        vec![physical(space, source)?, physical(space, target)?],
        Some(source),
        Some(target),
        Some(polarity),
    )
    .await?;
    save(&data)?;
    Ok(id)
}

pub(crate) async fn open(
    space: &str,
    external_subject: Option<&str>,
    question: Option<&str>,
    positions: &[String],
) -> Result<Opened, String> {
    open_with_roots(space, external_subject, question, positions, false).await
}

pub(crate) async fn open_readings(
    space: &str,
    external_subject: Option<&str>,
    question: Option<&str>,
    readings: &[String],
) -> Result<Opened, String> {
    if readings.is_empty() {
        return Err("too_few_readings".into());
    }
    if readings.len() > 3 {
        return Err("too_many_readings".into());
    }
    open_with_roots(space, external_subject, question, readings, true).await
}

async fn open_with_roots(
    space: &str,
    external_subject: Option<&str>,
    question: Option<&str>,
    positions: &[String],
    readings: bool,
) -> Result<Opened, String> {
    if external_subject.is_some() == question.is_some() {
        return Err("provide_exactly_one_subject_or_question".into());
    }
    if positions.len() > 5 {
        return Err("too_many_positions".into());
    }
    // Validate canonical roots before C1 calls so duplicates do not create side effects.
    let subject_key = match (external_subject, question) {
        (Some(id), None) => id.to_string(),
        (None, Some(text)) => format!("deliberation.claim:{}", identity::claim_key(text)),
        _ => return Err("provide_exactly_one_subject_or_question".into()),
    };
    let key = identity::question_key(&subject_key);
    let distinct = positions
        .iter()
        .map(|text| identity::position_key(&key, text))
        .collect::<std::collections::BTreeSet<_>>();
    if distinct.len() != positions.len() {
        return Err(if readings {
            "duplicate_readings"
        } else {
            "duplicate_positions"
        }
        .into());
    }
    if let Some(id) = external_subject {
        register_external_kind(id).await?;
    }
    declare().await?;
    let (subject_id, title) = match (external_subject, question) {
        (Some(id), None) => {
            let record = api::get(physical(space, id)?.to_owned())
                .await?
                .ok_or("subject_missing")?;
            if record.space != space {
                return Err("subject_wrong_space".into());
            }
            (id.to_string(), record.title)
        }
        (None, Some(text)) => (claim(space, text).await?.0, text.to_string()),
        _ => return Err("provide_exactly_one_subject_or_question".into()),
    };
    let mut data = load()?;
    let key = identity::question_key(&subject_id);
    if let Some(existing) = data["questions"][space][&key].as_object() {
        let existing_framing = existing["framing"].as_str().unwrap_or(
            if existing["roots"]
                .as_array()
                .is_some_and(|roots| roots.len() > 1)
            {
                "positions"
            } else {
                "none"
            },
        );
        if !positions.is_empty() && readings != (existing_framing == "readings") {
            return Err("mixed_positions_and_readings".into());
        }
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
        if external_subject.is_some() {
            let root_text = if title.trim().is_empty() {
                &subject_id
            } else {
                &title
            };
            root_ids.push(claim(space, root_text).await?.0);
            data = load()?;
        } else {
            root_ids.push(subject_id.clone());
        }
    } else {
        for position in positions {
            let id = position_claim(space, &key, position).await?;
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
        vec![physical(space, &subject_id)?],
        None,
        None,
        None,
    )
    .await?
    .0;
    let framing = if readings {
        "readings"
    } else if positions.is_empty() {
        "none"
    } else {
        "positions"
    };
    insert_question_and_save_with(
        &mut data,
        space,
        &key,
        json!({"id": question_id, "subject": subject_id, "title": title, "roots": root_ids, "framing": framing}),
        &save,
        &|index_key, bytes| state::put(index_key, bytes).map_err(|e| format!("state_put:{e:?}")),
    )?;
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
    fn s651_ac1_declaration_uses_only_installed_owner() {
        // F-DEL-1: the published owner declares its own kinds; local homes keep exact names.
        let local = owned_kinds_for("local/deliberation");
        let published = owned_kinds_for("publisher-key/deliberation");
        assert!(local.contains(&"local/deliberation#deliberation.claim".into()));
        assert!(published.contains(&"publisher-key/deliberation#deliberation.claim".into()));
        assert!(
            published
                .iter()
                .all(|kind| kind.starts_with("publisher-key/deliberation#"))
        );
    }

    #[test]
    fn s595_f1_1_question_index_key_fits_host_limit() {
        for len in [1, 995, 2_000] {
            assert!(question_index_key(&"s".repeat(len)).len() <= 1_024);
        }
        assert_ne!(question_index_key("a:b"), question_index_key("a"));
        assert_ne!(
            question_index_key(&format!("{}a", "s".repeat(1_000))),
            question_index_key(&format!("{}b", "s".repeat(1_000)))
        );
    }

    #[test]
    fn s595_ac1_per_space_question_index_ignores_sixteen_other_spaces() {
        // F-USE-1: the notification index for one space has only that space's IDs.
        let mut data = json!({"questions": {}});
        for i in 0..17 {
            data["questions"][format!("space-{i}")] =
                json!({"key": {"id": format!("question-{i}")}});
        }
        assert_eq!(
            question_ids_from(&data, "space-8"),
            Ok(vec!["question-8".into()])
        );
        assert_eq!(question_ids_from(&data, "missing"), Ok(vec![]));
    }

    #[test]
    fn s595_p1_1_new_question_is_read_from_its_index() {
        // F-PAG-1: opening adds a question; its index is saved in the same
        // transaction and the handler need not decode the global store.
        use std::cell::RefCell;
        use std::collections::BTreeMap;
        let data = json!({"questions": {"a": {"key": {"id": "new"}}}});
        let saved = RefCell::new(BTreeMap::new());
        write_question_index_with(&data, "a", &|key, bytes| {
            saved.borrow_mut().insert(key.to_string(), bytes.to_vec());
            Ok(())
        })
        .unwrap();
        let ids = question_ids_with(
            "a",
            &|key| Ok(saved.borrow().get(key).cloned()),
            &|_, _| panic!("a fresh index must need no write"),
            &|| panic!("a fresh index must need no global decode"),
        );
        assert_eq!(ids, Ok(vec!["new".into()]));
    }

    #[test]
    fn regress_s595_empty_space_decodes_identity_store_once() {
        use std::cell::{Cell, RefCell};
        use std::collections::BTreeMap;
        let saved = RefCell::new(BTreeMap::<String, Vec<u8>>::new());
        let decodes = Cell::new(0);
        for _ in 0..30 {
            let ids = question_ids_with(
                "import",
                &|key| Ok(saved.borrow().get(key).cloned()),
                &|key, bytes| {
                    saved.borrow_mut().insert(key.to_string(), bytes.to_vec());
                    Ok(())
                },
                &|| {
                    decodes.set(decodes.get() + 1);
                    Ok(json!({"questions": {"other": {"key": {"id": "question"}}}}))
                },
            );
            assert_eq!(ids, Ok(Vec::new()));
        }
        assert!(
            decodes.get() <= 1,
            "decoded the identity store {} times",
            decodes.get()
        );
    }

    #[test]
    fn regress_s595_new_question_updates_existing_index() {
        use std::cell::RefCell;
        use std::collections::BTreeMap;
        let saved = RefCell::new(BTreeMap::<String, Vec<u8>>::new());
        let mut data = json!({"questions": {"space": {"q1": {"id": "q1"}}}});
        write_question_index_with(&data, "space", &|key, bytes| {
            saved.borrow_mut().insert(key.to_string(), bytes.to_vec());
            Ok(())
        })
        .unwrap();
        insert_question_and_save_with(
            &mut data,
            "space",
            "q2",
            json!({"id": "q2"}),
            &|_| Ok(()),
            &|key, bytes| {
                saved.borrow_mut().insert(key.to_string(), bytes.to_vec());
                Ok(())
            },
        )
        .unwrap();
        let ids = question_ids_with(
            "space",
            &|key| Ok(saved.borrow().get(key).cloned()),
            &|_, _| panic!("fresh index must need no write"),
            &|| panic!("fresh index must need no store decode"),
        );
        assert_eq!(ids, Ok(vec!["q1".into(), "q2".into()]));
    }

    #[test]
    fn s595_p2_1_mismatched_index_cannot_emit_other_space_question() {
        use std::cell::{Cell, RefCell};
        let value =
            RefCell::new(serde_json::to_vec(&json!({"space": "other", "ids": ["wrong"]})).unwrap());
        let decodes = Cell::new(0);
        let ids = question_ids_with(
            "target",
            &|_| Ok(Some(value.borrow().clone())),
            &|_, bytes| {
                *value.borrow_mut() = bytes.to_vec();
                Ok(())
            },
            &|| {
                decodes.set(decodes.get() + 1);
                Ok(json!({"questions": {"target": {"key": {"id": "right"}}}}))
            },
        );
        assert_eq!(ids, Ok(vec!["right".into()]));
        assert_eq!(decodes.get(), 1);
        assert_eq!(
            serde_json::from_slice::<Value>(&value.borrow()).unwrap()["space"],
            "target"
        );
    }

    #[test]
    fn ac1_refused_external_kind_is_not_accepted() {
        // F-USE-4: a value from another capability enters only through a well-formed kind.
        let prefix = "local/other#other.";
        assert!(valid_external_kind(&format!(
            "{prefix}{}",
            "a".repeat(256 - prefix.len())
        )));
        assert!(!valid_external_kind(&format!(
            "{prefix}{}",
            "a".repeat(257 - prefix.len())
        )));
        assert!(!valid_external_kind("local/other#thing"));
        assert!(valid_external_kind("local/other#other.thing"));
        assert!(!valid_external_kind("local/other#other.\u{200b}thing"));
        assert!(!valid_external_kind("local/other#other.\nthing"));
    }

    #[test]
    fn ac2_declare_data_drops_legacy_invalid_kind() {
        let mut reads = owned_kinds_for("local/deliberation");
        reads.push("local/other#other.thing".into());
        reads.sort();
        let mut data = json!({
            "external_kinds": ["local/other#thing", "local/other#other.thing"],
            "declaration": reads,
        });
        assert_eq!(futures::executor::block_on(declare_data(&mut data)), Ok(()));
        assert_eq!(data["external_kinds"], json!(["local/other#other.thing"]));
        assert_eq!(data["declaration"], json!(reads));
    }

    #[test]
    fn ac1_identity_and_open_lookup_is_scoped_to_space() {
        let data = json!({"subjects": {"one": {"deliberation.claim:key": {"id": "claim:1"}}}});
        assert_eq!(
            lookup(&data, "one", "deliberation.claim:key"),
            Some("claim:1".into())
        );
        assert_eq!(lookup(&data, "two", "deliberation.claim:key"), None);
    }

    #[test]
    fn s380_3_f_map_4_a_second_raise_of_a_kept_claim_never_rewrites_it() {
        // F-MAP-4: a second author using another spelling of the same key
        // reuses the first title without creating or changing a C1 subject.
        let first = identity::claim_key("Trees cool streets");
        let second = identity::claim_key("trees cool streets.");
        assert_eq!(first, second);
        let public_id = format!("deliberation.claim:{first}");
        let mut data = json!({"subjects": {"one": {public_id.clone(): {
            "id": "physical:1", "kind": "deliberation.claim", "title": "Trees cool streets",
            "source": null, "target": null, "polarity": null
        }}}});
        let before = data.clone();
        assert_eq!(
            futures::executor::block_on(subject(
                &mut data,
                "one",
                "deliberation.claim",
                &second,
                "trees cool streets.",
                "",
                vec![],
                None,
                None,
                None
            )),
            Ok((public_id.clone(), false))
        );
        assert_eq!(data, before);
        assert_eq!(
            data["subjects"]["one"][&public_id]["title"],
            "Trees cool streets"
        );
    }
}
