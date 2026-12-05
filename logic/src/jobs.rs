//! Creator governance and durable C7 job scheduling (TECHNICAL 1, 4, 5).

use crate::exports::mods::deliberation::api::Budget;
use crate::watane::host::{caller, state, timers};
use serde_json::{Value, json};

const STORE: &str = "deliberation-jobs-v1";
const FIRST_TICK_MS: u64 = 1_000;

pub(crate) struct View {
    pub(crate) creator: String,
    pub(crate) state: String,
    pub(crate) budget: Budget,
    pub(crate) roles: Vec<String>,
    pub(crate) judges: Vec<String>,
    pub(crate) muted: Vec<String>,
    /// The creator's per-node steers, `expand` or `stop` (F-DEL-3).
    pub(crate) steers: std::collections::BTreeMap<String, String>,
}

pub(crate) fn view(space: &str, question: &str) -> Result<View, String> {
    let data = load()?;
    let row = entry(&data, space, question)?;
    let strings = |field: &str| -> Result<Vec<String>, String> {
        row[field]
            .as_array()
            .ok_or_else(|| "corrupt_jobs_store".to_string())?
            .iter()
            .map(|value| {
                value
                    .as_str()
                    .map(str::to_string)
                    .ok_or_else(|| "corrupt_jobs_store".to_string())
            })
            .collect()
    };
    Ok(View {
        creator: row["creator"]
            .as_str()
            .ok_or("corrupt_jobs_store")?
            .to_string(),
        state: row["state"]
            .as_str()
            .ok_or("corrupt_jobs_store")?
            .to_string(),
        budget: Budget {
            claims: row["budget"]["claims"]
                .as_u64()
                .ok_or("corrupt_jobs_store")? as u32,
            rounds: row["budget"]["rounds"]
                .as_u64()
                .ok_or("corrupt_jobs_store")? as u32,
        },
        roles: strings("roles")?,
        judges: strings("judges")?,
        muted: strings("muted")?,
        steers: row["steer"]
            .as_object()
            .map(|steers| {
                steers
                    .iter()
                    .filter_map(|(node, mode)| Some((node.clone(), mode.as_str()?.to_string())))
                    .collect()
            })
            .unwrap_or_default(),
    })
}

fn load() -> Result<Value, String> {
    match state::get(STORE) {
        Some(bytes) => serde_json::from_slice(&bytes).map_err(|_| "corrupt_jobs_store".into()),
        None => Ok(json!({"next": 0, "questions": {}, "timers": {}})),
    }
}

fn save(data: &Value) -> Result<(), String> {
    let bytes = serde_json::to_vec(data).map_err(|_| "encode_jobs_store".to_string())?;
    state::put(STORE, &bytes);
    Ok(())
}

fn entry<'a>(data: &'a Value, space: &str, question: &str) -> Result<&'a Value, String> {
    let row = &data["questions"][space][question];
    if row.is_null() {
        Err("unknown_question".into())
    } else {
        Ok(row)
    }
}

fn creator_check(row: &Value, identity: &str) -> Result<(), String> {
    if row["creator"].as_str() == Some(identity) {
        Ok(())
    } else {
        Err("not_creator".into())
    }
}

fn valid_transition(from: &str, to: &str) -> bool {
    matches!(
        (from, to),
        ("exploring", "paused" | "stopped" | "archived")
            | ("paused", "exploring" | "stopped" | "archived")
            | ("stopped", "archived")
    )
}

fn validate_options(roles: Option<&[String]>, judges: Option<&[String]>) -> Result<(), String> {
    if let Some(roles) = roles {
        for (at, role) in roles.iter().enumerate() {
            if crate::proposer::round_role(role).is_none() {
                return Err(format!("unsupported_role:{role}"));
            }
            if roles[..at].contains(role) {
                return Err(format!("duplicate_role:{role}"));
            }
        }
    }
    if let Some(judges) = judges {
        for (at, judge) in judges.iter().enumerate() {
            // `jev` runs through C8; `caller:<identity>` lets that C4 caller judge (F-JDG-1).
            let outside = judge
                .strip_prefix("caller:")
                .is_some_and(|identity| !identity.trim().is_empty());
            if judge != "jev" && !outside {
                return Err(format!("unsupported_judge:{judge}"));
            }
            if judges[..at].contains(judge) {
                return Err(format!("duplicate_judge:{judge}"));
            }
        }
    }
    Ok(())
}

fn timer_id(data: &mut Value) -> Result<String, String> {
    let n = data["next"].as_u64().ok_or("corrupt_jobs_store")?;
    data["next"] = json!(n.checked_add(1).ok_or("jobs_counter_exhausted")?);
    Ok(format!("deliberation-job-{n}"))
}

fn schedule(data: &mut Value, space: &str, question: &str, delay_ms: u64) -> Result<(), String> {
    let id = timer_id(data)?;
    timers::after(&id, delay_ms).map_err(|e| format!("timer_schedule:{e:?}"))?;
    data["timers"][&id] = json!({"space": space, "question": question});
    data["questions"][space][question]["timer"] = json!(id);
    Ok(())
}

fn unschedule(data: &mut Value, space: &str, question: &str) {
    if let Some(id) = data["questions"][space][question]["timer"]
        .as_str()
        .map(str::to_string)
    {
        timers::cancel(&id);
        data["timers"]
            .as_object_mut()
            .map(|timers| timers.remove(&id));
        data["questions"][space][question]["timer"] = Value::Null;
    }
}

pub(crate) fn initialize(space: &str, question: &str, creator: &str) -> Result<(), String> {
    initialize_with_state(space, question, creator, "exploring")
}

/// Keep a question opened by a refused recorded replay readable without asking C7 to run it.
pub(crate) fn initialize_paused(space: &str, question: &str, creator: &str) -> Result<(), String> {
    initialize_with_state(space, question, creator, "paused")
}

fn initialize_with_state(
    space: &str,
    question: &str,
    creator: &str,
    initial_state: &str,
) -> Result<(), String> {
    let mut data = load()?;
    if !data["questions"][space][question].is_null() {
        return Ok(());
    }
    data["questions"][space][question] = json!({
        "creator": creator, "state": initial_state, "budget": {"claims": 60, "rounds": 1},
        "roles": ["proposer"], "judges": ["jev"], "muted": [], "timer": null
    });
    if initial_state == "exploring" {
        schedule(&mut data, space, question, FIRST_TICK_MS)?;
    }
    save(&data)
}

pub(crate) fn govern(
    space: &str,
    question: &str,
    budget: Option<Budget>,
    roles: Option<Vec<String>>,
    judges: Option<Vec<String>>,
    muted: Option<Vec<String>>,
) -> Result<(), String> {
    validate_options(roles.as_deref(), judges.as_deref())?;
    if let Some(budget) = &budget
        && (budget.claims == 0 || budget.rounds == 0)
    {
        return Err("invalid_budget".into());
    }
    let mut data = load()?;
    entry(&data, space, question)?;
    let row = &mut data["questions"][space][question];
    apply_govern(row, &caller::identity(), budget, roles, judges, muted)?;
    if data["questions"][space][question]["state"] == "exploring"
        && data["questions"][space][question]["timer"].is_null()
    {
        schedule(&mut data, space, question, FIRST_TICK_MS)?;
    }
    save(&data)
}

fn apply_govern(
    row: &mut Value,
    identity: &str,
    budget: Option<Budget>,
    roles: Option<Vec<String>>,
    judges: Option<Vec<String>>,
    muted: Option<Vec<String>>,
) -> Result<(), String> {
    creator_check(row, identity)?;
    if row["state"] == "archived" {
        return Err("question_archived".into());
    }
    if let Some(budget) = budget {
        row["budget"] = json!({"claims": budget.claims, "rounds": budget.rounds});
    }
    if let Some(roles) = roles {
        row["roles"] = json!(roles);
    }
    if let Some(judges) = judges {
        row["judges"] = json!(judges);
    }
    if let Some(muted) = muted {
        row["muted"] = json!(muted);
    }
    Ok(())
}

/// Store the creator's steer of `node`; `auto` clears it (F-DEL-3). `known` says whether the
/// node is in the question's map and is asked only of the creator of a live question.
pub(crate) fn steer(
    space: &str,
    question: &str,
    node: &str,
    mode: &str,
    known: impl FnOnce() -> Result<bool, String>,
) -> Result<(), String> {
    let mut data = load()?;
    entry(&data, space, question)?;
    let row = &mut data["questions"][space][question];
    apply_steer(row, &caller::identity(), node, mode, known)?;
    if row["state"] == "exploring" && row["timer"].is_null() {
        schedule(&mut data, space, question, FIRST_TICK_MS)?;
    }
    save(&data)
}

fn apply_steer(
    row: &mut Value,
    identity: &str,
    node: &str,
    mode: &str,
    known: impl FnOnce() -> Result<bool, String>,
) -> Result<(), String> {
    creator_check(row, identity)?;
    if row["state"] == "archived" {
        return Err("question_archived".into());
    }
    if !known()? {
        return Err("unknown_node".into());
    }
    if mode == "auto" {
        row["steer"]
            .as_object_mut()
            .map(|steers| steers.remove(node));
    } else {
        row["steer"][node] = json!(mode);
    }
    Ok(())
}

/// An `expand` is used up when its round starts; `stop` stays (F-EXP-6).
pub(crate) fn consume_expand(space: &str, question: &str, node: &str) -> Result<(), String> {
    let mut data = load()?;
    let steers = &mut data["questions"][space][question]["steer"];
    if steers[node] == "expand" {
        steers.as_object_mut().map(|steers| steers.remove(node));
        save(&data)?;
    }
    Ok(())
}

pub(crate) fn reschedule_after(space: &str, question: &str, delay_ms: u64) -> Result<(), String> {
    let mut data = load()?;
    let row = entry(&data, space, question)?;
    if row["state"] == "exploring" && row["timer"].is_null() {
        schedule(&mut data, space, question, delay_ms)?;
        save(&data)?;
    }
    Ok(())
}

pub(crate) fn reschedule(space: &str, question: &str) -> Result<(), String> {
    reschedule_after(space, question, FIRST_TICK_MS)
}

/// Whether the question keeps a timer after moving to `to`: while exploring, or while a round
/// is in flight and must finish (F-DEL-4).
fn keeps_timer(to: &str, finishing: bool) -> bool {
    to == "exploring" || finishing
}

fn transition(space: &str, question: &str, to: &str, finishing: bool) -> Result<(), String> {
    let mut data = load()?;
    entry(&data, space, question)?;
    // Validate and mutate a copy before touching the durable timer.
    let mut row = data["questions"][space][question].clone();
    apply_transition(&mut row, &caller::identity(), to)?;
    unschedule(&mut data, space, question);
    data["questions"][space][question]["state"] = row["state"].clone();
    if keeps_timer(to, finishing) {
        schedule(&mut data, space, question, FIRST_TICK_MS)?;
    }
    save(&data)
}

fn apply_transition(row: &mut Value, identity: &str, to: &str) -> Result<(), String> {
    creator_check(row, identity)?;
    let from = row["state"].as_str().ok_or("corrupt_jobs_store")?;
    if !valid_transition(from, to) {
        return Err(format!("invalid_transition:{from}:{to}"));
    }
    row["state"] = json!(to);
    Ok(())
}

/// Pause: no new round; a round in flight (`finishing`) still finishes (F-DEL-4).
pub(crate) fn pause(space: &str, question: &str, finishing: bool) -> Result<(), String> {
    transition(space, question, "paused", finishing)
}
pub(crate) fn resume(space: &str, question: &str) -> Result<(), String> {
    transition(space, question, "exploring", false)
}
/// Stop cancels queued rounds; a round in flight (`finishing`) still finishes (F-DEL-4).
pub(crate) fn stop(space: &str, question: &str, finishing: bool) -> Result<(), String> {
    transition(space, question, "stopped", finishing)
}
pub(crate) fn archive(space: &str, question: &str, finishing: bool) -> Result<(), String> {
    transition(space, question, "archived", finishing)
}

/// Keep ticking a question that is not exploring while its round in flight finishes (F-DEL-4).
pub(crate) fn keep_finishing(space: &str, question: &str, delay_ms: u64) -> Result<(), String> {
    let mut data = load()?;
    if entry(&data, space, question)?["timer"].is_null() {
        schedule(&mut data, space, question, delay_ms)?;
        save(&data)?;
    }
    Ok(())
}

/// A durable firing releases its id. The caller decides which job to run next.
pub(crate) fn fired(id: &str) -> Result<Option<(String, String)>, String> {
    let mut data = load()?;
    let item = &data["timers"][id];
    let Some(space) = item["space"].as_str().map(str::to_string) else {
        return Ok(None);
    };
    let Some(question) = item["question"].as_str().map(str::to_string) else {
        return Ok(None);
    };
    data["timers"]
        .as_object_mut()
        .map(|timers| timers.remove(id));
    let row = &mut data["questions"][&space][&question];
    // Any state: the runner decides whether a round in flight still has work (F-DEL-4).
    if row["timer"] != id {
        save(&data)?;
        return Ok(None);
    }
    row["timer"] = Value::Null;
    save(&data)?;
    Ok(Some((space, question)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ac1_governance_and_timers() {
        assert_eq!(
            validate_options(Some(&["extractor".into()]), None),
            Err("unsupported_role:extractor".into())
        );
        // F-ROL-1, F-DEL-5: two proposers and the sorter are the roles a creator can name.
        assert_eq!(
            validate_options(
                Some(&["sorter".into(), "proposer".into(), "proposer-2".into()]),
                None
            ),
            Ok(())
        );
        assert_eq!(
            validate_options(Some(&["proposer".into(), "proposer".into()]), None),
            Err("duplicate_role:proposer".into())
        );
        assert_eq!(
            validate_options(None, Some(&["other".into()])),
            Err("unsupported_judge:other".into())
        );
        assert_eq!(
            validate_options(Some(&["proposer".into()]), Some(&["jev".into()])),
            Ok(())
        );
        // S360-1 AC3, F-DEL-5, F-ROL-1: the creator lets an outside C4 caller judge.
        assert_eq!(
            validate_options(None, Some(&["jev".into(), "caller:local/agent".into()])),
            Ok(())
        );
        assert_eq!(
            validate_options(None, Some(&["caller: ".into()])),
            Err("unsupported_judge:caller: ".into())
        );
        assert_eq!(
            validate_options(None, Some(&["jev".into(), "jev".into()])),
            Err("duplicate_judge:jev".into())
        );
        assert_eq!(
            creator_check(&json!({"creator":"a"}), "b"),
            Err("not_creator".into())
        );
        let data = json!({"questions":{"s":{"q":{"state":"paused"}}}});
        assert_eq!(entry(&data, "s", "missing"), Err("unknown_question".into()));
        assert!(valid_transition("exploring", "paused"));
        assert!(valid_transition("paused", "exploring"));
        assert!(valid_transition("exploring", "stopped"));
        assert!(valid_transition("stopped", "archived"));
        assert!(!valid_transition("stopped", "exploring"));
        assert!(!valid_transition("archived", "paused"));
    }

    #[test]
    fn f_del_4_ac1_a_round_in_flight_keeps_the_timer_after_pause_or_stop() {
        // F-DEL-4: stop cancels queued rounds; a round in flight keeps its ticks and finishes.
        for to in ["paused", "stopped", "archived"] {
            assert!(keeps_timer(to, true));
            assert!(!keeps_timer(to, false));
        }
        assert!(keeps_timer("exploring", false));
    }

    #[test]
    fn f_del_5_ac4_non_creator_cannot_govern_or_steer() {
        // F-DEL-5: each attempted entry point leaves the stored row unchanged.
        let before = json!({"creator": "page", "state": "exploring", "budget": {"claims": 60, "rounds": 1},
            "roles": ["proposer"], "judges": ["jev"], "muted": [], "steer": {}, "timer": null});
        let mut row = before.clone();
        assert_eq!(
            apply_govern(
                &mut row,
                "agent:other",
                None,
                Some(vec![]),
                Some(vec![]),
                Some(vec!["agent:voice".into()])
            ),
            Err("not_creator".into())
        );
        assert_eq!(row, before);
        assert_eq!(
            apply_steer(&mut row, "agent:other", "root", "stop", || Ok(true)),
            Err("not_creator".into())
        );
        assert_eq!(row, before);
    }

    #[test]
    fn f_del_5_ac5_non_creator_cannot_pause_resume_stop_or_archive() {
        // F-DEL-5: transition is shared by all four state entry points.
        for (from, to) in [
            ("exploring", "paused"),
            ("paused", "exploring"),
            ("exploring", "stopped"),
            ("exploring", "archived"),
        ] {
            let before = json!({"creator": "page", "state": from, "timer": null});
            let mut row = before.clone();
            assert_eq!(
                apply_transition(&mut row, "agent:other", to),
                Err("not_creator".into())
            );
            assert_eq!(row, before);
        }
    }
}
