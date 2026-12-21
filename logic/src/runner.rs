//! Durable one-round proposer and C8 judge dispatch (TECHNICAL 4, 5).
use crate::exports::mods::deliberation::api::{
    Bases, ExplorationRecord, Lens, MapView, Polarity, ProposalRecord, QueueItem, RoundDraft,
    RoundStep, RoundView, SteerMode, Voices,
};
use crate::mods::system_one::judge::{BasisItem, Bearing, Request};
use crate::watane::host::state;
use crate::{explore, identity, jobs, judge, open, proposer, read, round, writes};
use serde_json::{Value, json};
use std::collections::BTreeMap;

const STORE: &str = "deliberation-runner-v1";
const MAX_ATTEMPTS: u32 = 3;
fn load() -> Result<Value, String> {
    match state::get(STORE).map_err(|e| format!("state_get:{e:?}"))? {
        Some(bytes) => serde_json::from_slice(&bytes).map_err(|_| "corrupt_runner_store".into()),
        None => Ok(json!({"questions": {}})),
    }
}
fn save(data: &Value) -> Result<(), String> {
    let bytes = serde_json::to_vec(data).map_err(|_| "encode_runner_store".to_string())?;
    state::put(STORE, &bytes).map_err(|e| format!("state_put:{e:?}"))?;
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
    let target = row["target"].clone();
    *row = json!({"state":"failed", "attempts": next});
    if !target.is_null() {
        row["target"] = target;
    }
    (next < MAX_ATTEMPTS).then(|| retry_delay(next.saturating_sub(1)))
}

fn clear_issue(data: &mut Value, space: &str, question: &str, prefix: &str) {
    if let Some(items) = data["questions"][space][question]["issues"].as_array_mut() {
        items.retain(|item| item.as_str().is_none_or(|value| !value.starts_with(prefix)));
    }
}

/// Clear every governed proposer's skipped step, as when the recorded root lands (F-EXP-8).
fn clear_proposer_issues(data: &mut Value, space: &str, question: &str) {
    for (governed, _) in proposer::ROUND_ROLES {
        if governed != "sorter" {
            clear_issue(data, space, question, &format!("{governed} skipped:"));
        }
    }
}

/// Apply a newly landed recorded root in the tick path (F-EXP-8).
fn tick_recorded_root(data: &mut Value, space: &str, question: &str, root: &str) {
    record_root(&mut data["questions"][space][question], root);
    clear_proposer_issues(data, space, question);
}

/// Rounds started per node. A question whose proposer ran before rounds were
/// counted (before S331, or through the recorded demo) has the root's round
/// counted once (F-EXP-6).
fn normalize_rounds(qrow: &mut Value, root: &str) {
    let counted = qrow["rounds"]
        .as_object()
        .is_some_and(|counts| !counts.is_empty());
    if counted || qrow["proposer"]["state"].is_null() {
        return;
    }
    let target = qrow["proposer"]["target"]
        .as_str()
        .unwrap_or(root)
        .to_string();
    qrow["rounds"] = json!({ target: 1 });
}

fn rounds_of(qrow: &Value) -> BTreeMap<String, u32> {
    qrow["rounds"]
        .as_object()
        .map(|counts| {
            counts
                .iter()
                .map(|(node, n)| {
                    (
                        node.clone(),
                        n.as_u64().unwrap_or(0).min(u64::from(u32::MAX)) as u32,
                    )
                })
                .collect()
        })
        .unwrap_or_default()
}

/// Begin a round on `node`: count it and clear the proposer row for it (F-EXP-6).
fn begin_round(qrow: &mut Value, node: &str) {
    let started = rounds_of(qrow).get(node).copied().unwrap_or(0);
    qrow["rounds"][node] = json!(started.saturating_add(1));
    qrow["proposer"] = json!({ "target": node });
}

/// A recorded proposal on the root completes the root's round, but never a
/// later round on another node that is still running or retrying (F-EXP-6).
fn record_root(qrow: &mut Value, root: &str) {
    let target = qrow["proposer"]["target"].as_str();
    if target.is_none_or(|node| node == root) {
        qrow["proposer"]["state"] = json!("done");
        qrow["proposer"]["session"] = Value::Null;
        qrow["round"] = Value::Null;
    }
}

fn steers_of(governance: &jobs::View) -> BTreeMap<String, explore::Steer> {
    governance
        .steers
        .iter()
        .map(|(node, mode)| (node.clone(), explore::Steer::parse(mode)))
        .collect()
}

fn plan_for(
    qrow: &Value,
    governance: &jobs::View,
    voi: &BTreeMap<String, f64>,
    claims_used: u32,
) -> (explore::Plan, Option<String>, u32) {
    let rounds = rounds_of(qrow);
    let rounds_used = rounds.values().fold(0_u32, |sum, n| sum.saturating_add(*n));
    let pending = (qrow["proposer"]["state"] == "pending")
        .then(|| qrow["proposer"]["target"].as_str().map(str::to_string))
        .flatten();
    let steers = steers_of(governance);
    let plan = explore::plan(&explore::Input {
        voi,
        rounds: &rounds,
        steers: &steers,
        budget_claims: governance.budget.claims,
        budget_rounds: governance.budget.rounds,
        claims_used,
        rounds_used,
        state: &governance.state,
        pending: pending.as_deref(),
    });
    (plan, pending, rounds_used)
}

/// The exploration plan for any caller (F-SHW-D5, F-DEL-3).
pub(crate) async fn exploration(space: &str, question: &str) -> Result<ExplorationRecord, String> {
    let governance = jobs::view(space, question)?;
    let root = open::snapshot(space)?
        .questions
        .iter()
        .find(|row| row.question_id == question)
        .and_then(|row| row.root_ids.first().cloned())
        .ok_or("question_missing")?;
    let mut qrow = load()?["questions"][space][question].clone();
    normalize_rounds(&mut qrow, &root);
    let (voi, claims_used) = read::exploration_reads(space, question).await?;
    let (plan, pending, rounds_used) = plan_for(&qrow, &governance, &voi, claims_used);
    Ok(ExplorationRecord {
        state: governance.state,
        now: pending,
        next: plan.next,
        queue: plan
            .queue
            .into_iter()
            .map(|item| QueueItem {
                node: item.node,
                voi: item.voi,
                rounds: item.rounds,
                priority: item.priority,
                steer: match item.steer {
                    explore::Steer::Expand => SteerMode::Expand,
                    explore::Steer::Stop => SteerMode::Stop,
                    explore::Steer::Auto => SteerMode::Auto,
                },
            })
            .collect(),
        stopped: plan.stopped.map(|why| why.name().to_string()),
        claims_used,
        rounds_used,
        budget: governance.budget,
        threshold: explore::VOI_EPS,
    })
}

/// The stored outcome rows of rounds on one node, oldest first (F-EXP-3).
fn outcome_rows(rows: &Value) -> Vec<ProposalRecord> {
    rows.as_array()
        .map(|rows| {
            rows.iter()
                .filter_map(|row| {
                    Some(ProposalRecord {
                        round: u32::try_from(row["round"].as_u64()?).ok()?,
                        proposer: row["proposer"].as_str()?.to_string(),
                        text: row["text"].as_str()?.to_string(),
                        polarity: match row["polarity"].as_str()? {
                            "support" => Polarity::Support,
                            "attack" => Polarity::Attack,
                            _ => return None,
                        },
                        outcome: row["outcome"].as_str()?.to_string(),
                        node: row["node"].as_str().map(str::to_string),
                        note: row["note"].as_str().unwrap_or("").to_string(),
                    })
                })
                .collect()
        })
        .unwrap_or_default()
}

/// What each proposal of the rounds on `node` became, for any caller (F-EXP-3).
pub(crate) fn proposals(
    space: &str,
    question: &str,
    node: &str,
) -> Result<Vec<ProposalRecord>, String> {
    jobs::view(space, question)?;
    Ok(outcome_rows(
        &load()?["questions"][space][question]["outcomes"][node],
    ))
}

pub(crate) fn round_progress(space: &str, question: &str) -> Result<Option<RoundView>, String> {
    let view = jobs::view(space, question)?;
    let data = load()?;
    let row = &data["questions"][space][question];
    if row.is_null() {
        return Ok(None);
    }
    let caller = crate::watane::host::caller::identity().map_err(|e| format!("caller:{e:?}"))?;
    let owner = caller == view.creator;
    let drafts = if owner {
        row["pending"]
            .as_object()
            .into_iter()
            .flat_map(|o| o.iter())
            .filter_map(|(id, draft)| {
                Some(RoundDraft {
                    id: id.clone(),
                    node: draft["target"].as_str()?.into(),
                    proposer: draft["proposer"].as_str()?.into(),
                    text: draft["text"].as_str()?.into(),
                    polarity: polarity_of(draft["polarity"].as_str()?),
                })
            })
            .collect()
    } else {
        Vec::new()
    };
    let mut steps = Vec::new();
    if let Some(items) = row["issues"].as_array() {
        for item in items.iter().filter_map(Value::as_str) {
            steps.push(issue_step(item));
        }
    }
    let status = crate::durable::status(
        "question-round".into(),
        crate::durable::current_round_id(space, question)?,
    );
    let (state, outcome) = match status {
        Some(crate::exports::watane::workflow::workflow::RunStatus::Running(completed)) => {
            steps.push(RoundStep {
                name: format!("explore-{completed}"),
                state: "running".into(),
                failure: None,
            });
            ("running", None)
        }
        Some(crate::exports::watane::workflow::workflow::RunStatus::WaitingForOwner) => {
            ("waiting", None)
        }
        Some(crate::exports::watane::workflow::workflow::RunStatus::Done) => ("done", None),
        Some(crate::exports::watane::workflow::workflow::RunStatus::Failed(why)) => {
            ("failed", Some(why))
        }
        Some(crate::exports::watane::workflow::workflow::RunStatus::Cancelled) => {
            ("cancelled", None)
        }
        None => ("unknown", None),
    };
    let number = rounds_of(row).values().copied().sum();
    Ok(Some(RoundView {
        id: question.into(),
        number,
        state: state.into(),
        steps,
        drafts,
        outcome,
    }))
}

fn issue_step(item: &str) -> RoundStep {
    let waiting = item.starts_with("judge not available [")
        && item.ends_with(": impression_store:role_disabled");
    let name = if waiting {
        item.strip_prefix("judge not available [")
            .and_then(|tail| tail.split_once("]:"))
            .map(|(node, _)| format!("judge [{node}]"))
            .unwrap_or_else(|| "judge".into())
    } else {
        item.split_once(" skipped:")
            .map(|(name, _)| name)
            .or_else(|| item.starts_with("judge").then_some("judge"))
            .unwrap_or("round")
            .into()
    };
    RoundStep {
        name,
        state: (if waiting { "waiting" } else { "failed" }).into(),
        failure: (!waiting).then(|| item.into()),
    }
}

pub(crate) async fn confirm_draft(
    space: &str,
    question: &str,
    draft: &str,
) -> Result<String, String> {
    let view = jobs::view(space, question)?;
    let caller = crate::watane::host::caller::identity().map_err(|e| format!("caller:{e:?}"))?;
    if caller != view.creator {
        return Err("not_creator".into());
    }
    let data = load()?;
    let row = &data["questions"][space][question];
    if let Some(id) = row["confirmed"][draft].as_str() {
        return Ok(id.into());
    }
    let pending = row["pending"][draft].clone();
    if pending.is_null() {
        return Err("draft_missing".into());
    }
    let target = pending["target"]
        .as_str()
        .ok_or("corrupt_runner_store")?
        .to_string();
    let outcome = match pending["outcome"].as_str() {
        Some("add") => round::Outcome::Add,
        Some("duplicate") => round::Outcome::Duplicate,
        Some("replace") => round::Outcome::Replace,
        Some("merge") => round::Outcome::Merge,
        Some("refine") => round::Outcome::Refine,
        Some("other-side") => round::Outcome::OtherSide,
        Some("undercut") => round::Outcome::Undercut,
        _ => return Err("corrupt_runner_store".into()),
    };
    let action = round::Action {
        outcome,
        node: pending["node"].as_str().map(str::to_string),
        text: pending["text"]
            .as_str()
            .ok_or("corrupt_runner_store")?
            .into(),
        polarity: pending["polarity"]
            .as_str()
            .ok_or("corrupt_runner_store")?
            .into(),
        note: pending["note"].as_str().unwrap_or("").into(),
    };
    let map = read::map(space, question, &both()).await?;
    let snapshot = open::snapshot(space)?;
    let title = snapshot
        .questions
        .iter()
        .find(|q| q.question_id == question)
        .map(|q| q.title.as_str())
        .ok_or("unknown_question")?;
    let ctx = RoundCtx {
        space,
        question,
        title,
        map: &map,
        snapshot: &snapshot,
        stopping: false,
    };
    let result = pending["result"].as_str().unwrap_or("");
    // Freeze the original edges before the first C1 change. A retry may see some of the old
    // edges already retracted, but must still finish the same replace or merge plan (#156).
    let edges = if pending["confirmation_edges"].is_array() {
        confirmation_edges(&pending["confirmation_edges"], &ctx, &action)
    } else {
        let planned = replacement_edges(&ctx, &action);
        crate::commit::committed(|| {
            let mut data = load()?;
            let slot = &mut data["questions"][space][question]["pending"][draft];
            if slot.is_null() {
                return Err("draft_missing".into());
            }
            if slot["confirmation_edges"].is_null() {
                slot["confirmation_edges"] = json!(planned);
                save(&data)?;
            }
            Ok(())
        })?;
        let fresh = load()?;
        let saved = &fresh["questions"][space][question]["pending"][draft]["confirmation_edges"];
        if !saved.is_array() {
            return Err("corrupt_runner_store".into());
        }
        confirmation_edges(saved, &ctx, &action)
    };
    let made = apply_action(&ctx, &target, &action, result, draft, &edges).await?;
    // The round may have committed this store while C1 applied the draft: record the
    // confirmation on a fresh read, retried after a conflict (F-ROL-3).
    let id = crate::commit::committed(|| {
        let mut data = load()?;
        record_confirmed(
            &mut data,
            space,
            question,
            draft,
            &target,
            &action,
            made.clone(),
        )?;
        save(&data)?;
        Ok(data["questions"][space][question]["confirmed"][draft]
            .as_str()
            .unwrap_or(draft)
            .to_string())
    })?;
    let _ = crate::mods::deliberation::changes::changed(space.into(), question.into()).await;
    Ok(id)
}

/// A creator may discard a pending role proposal that cannot be confirmed (F-ROL-3).
pub(crate) async fn dismiss_draft(space: &str, question: &str, draft: &str) -> Result<(), String> {
    let view = jobs::view(space, question)?;
    let caller = crate::watane::host::caller::identity().map_err(|e| format!("caller:{e:?}"))?;
    if caller != view.creator {
        return Err("not_creator".into());
    }
    crate::commit::committed(|| {
        let mut data = load()?;
        record_dismissed(&mut data, space, question, draft)?;
        save(&data)
    })?;
    let _ = crate::mods::deliberation::changes::changed(space.into(), question.into()).await;
    Ok(())
}

fn record_dismissed(
    data: &mut Value,
    space: &str,
    question: &str,
    draft: &str,
) -> Result<(), String> {
    let row = &mut data["questions"][space][question];
    if !row["dismissed"][draft].is_null() {
        return Ok(());
    }
    let pending = row["pending"][draft].clone();
    let target = pending["target"].as_str().ok_or("draft_missing")?;
    if let Some(rows) = row["outcomes"][target].as_array_mut()
        && let Some(record) = rows.iter_mut().find(|r| r["draft"].as_str() == Some(draft))
    {
        record["outcome"] = json!("drop");
        record["note"] = json!("dismissed by creator");
        record["draft"] = Value::Null;
    }
    if let Some(pending) = row["pending"].as_object_mut() {
        pending.remove(draft);
    }
    row["dismissed"][draft] = json!(true);
    Ok(())
}

/// Records a confirmed round draft and its outcome, once (F-ROL-3).
fn record_confirmed(
    data: &mut Value,
    space: &str,
    question: &str,
    draft: &str,
    target: &str,
    action: &round::Action,
    made: Option<String>,
) -> Result<(), String> {
    let row = &mut data["questions"][space][question];
    if row["confirmed"][draft].is_string() {
        return Ok(());
    }
    if let Some(rows) = row["outcomes"][target].as_array_mut()
        && let Some(record) = rows.iter_mut().find(|r| r["draft"].as_str() == Some(draft))
    {
        record["outcome"] = json!(action.outcome.name());
        record["node"] = json!(made);
        record["draft"] = Value::Null;
    }
    if let Some(pending) = row["pending"].as_object_mut() {
        pending.remove(draft);
    }
    row["confirmed"][draft] = json!(made.unwrap_or_else(|| draft.into()));
    Ok(())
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
        judge::JudgeStatus::Recorded => {
            data["questions"][space][question]["judges"][node]["state"] = json!("done");
            clear_judge_issue(data, space, question, node);
            None
        }
        judge::JudgeStatus::Unavailable(cause) => {
            let row = &mut data["questions"][space][question]["judges"][node];
            let wait = if cause == "judge not available: impression_store:role_disabled" {
                // A disabled C1 role is a wait, like a disabled proposer role. Keep
                // this row eligible and its request key stable across the wait.
                row["state"] = json!("failed");
                Some(60_000)
            } else {
                fail(row)
            };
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

/// What a round needs to read about its question.
struct RoundCtx<'a> {
    space: &'a str,
    question: &'a str,
    title: &'a str,
    map: &'a MapView,
    snapshot: &'a open::Snapshot,
    stopping: bool,
}

impl RoundCtx<'_> {
    fn subject(&self, id: &str) -> Option<&open::SubjectEntry> {
        self.snapshot
            .subjects
            .iter()
            .find(|row| row.public_id == id)
    }

    /// What the round on `node` asks about (F-EXP-5).
    fn target(&self, node: &str) -> Result<round::Target, String> {
        let subject = self.subject(node).ok_or("node_missing")?;
        if subject.kind != "deliberation.edge" {
            return Ok(round::Target::Claim {
                text: subject.title.clone(),
            });
        }
        let end = |id: &Option<String>| {
            id.as_deref()
                .and_then(|id| self.subject(id))
                .map(|s| s.title.clone())
                .ok_or_else(|| "edge_end_missing".to_string())
        };
        Ok(round::Target::Edge {
            polarity: subject.polarity.clone().ok_or("invalid_edge_polarity")?,
            source: end(&subject.source)?,
            target: end(&subject.target)?,
        })
    }

    /// The question's map as the sorter sees it.
    fn candidates(&self) -> Vec<round::Candidate> {
        self.map
            .nodes
            .iter()
            .map(|node| match (&node.polarity, &node.source, &node.target) {
                (Some(polarity), Some(source), Some(target)) if node.kind == "edge" => {
                    round::Candidate::Edge {
                        id: node.id.clone(),
                        polarity: polarity_name(*polarity).into(),
                        source: source.clone(),
                        target: target.clone(),
                    }
                }
                _ => round::Candidate::Claim {
                    id: node.id.clone(),
                    text: node.text.clone(),
                },
            })
            .collect()
    }
}

fn polarity_name(polarity: Polarity) -> &'static str {
    match polarity {
        Polarity::Support => "support",
        Polarity::Attack => "attack",
    }
}

fn polarity_of(name: &str) -> Polarity {
    if name == "attack" {
        Polarity::Attack
    } else {
        Polarity::Support
    }
}

/// Start the round state on `node`: the proposers in governance order, and the sorter if named.
fn open_round(qrow: &mut Value, node: &str, governance: &jobs::View) {
    let n = rounds_of(qrow).get(node).copied().unwrap_or(1);
    let proposers = governance
        .roles
        .iter()
        .filter(|role| role.as_str() != "sorter")
        .collect::<Vec<_>>();
    qrow["round"] = json!({
        "target": node, "n": n, "proposers": proposers,
        "sorter": governance.roles.iter().any(|role| role == "sorter"),
        "turn": 0, "proposals": [], "item": null, "sorted": false, "answer": null,
    });
    qrow["proposer"] = json!({"state": "pending", "target": node, "attempts": 0});
}

fn texts(value: &Value) -> Vec<String> {
    value
        .as_array()
        .map(|items| {
            items
                .iter()
                .filter_map(|v| v.as_str().map(str::to_string))
                .collect()
        })
        .unwrap_or_default()
}

fn proposals_of(round: &Value) -> Vec<(round::Proposal, String)> {
    round["proposals"]
        .as_array()
        .map(|items| {
            items
                .iter()
                .filter_map(|p| {
                    Some((
                        round::Proposal {
                            by: p["by"].as_str()?.into(),
                            text: p["text"].as_str()?.into(),
                            polarity: p["polarity"].as_str()?.into(),
                        },
                        p["result"].as_str().unwrap_or("").to_string(),
                    ))
                })
                .collect()
        })
        .unwrap_or_default()
}

/// The proposals that go to the sorter, by index into the round's proposals, and the actions of
/// those dropped before sorting (F-EXP-9, F-EXP-5).
fn prefiltered(
    proposals: &[(round::Proposal, String)],
    rejected: &[String],
    target: &round::Target,
) -> (Vec<usize>, BTreeMap<usize, round::Action>) {
    let source = match target {
        round::Target::Edge { source, .. } => Some(source.as_str()),
        round::Target::Claim { .. } => None,
    };
    let mut kept = Vec::new();
    let mut dropped = BTreeMap::new();
    for (index, (proposal, _)) in proposals.iter().enumerate() {
        match round::prefilter(proposal, rejected, source) {
            Some(action) => {
                dropped.insert(index, action);
            }
            None => kept.push(index),
        }
    }
    (kept, dropped)
}

/// Distinguish a proposal awaiting confirmation from one the sorter rejected (P1.1).
fn prefiltered_pending(
    proposals: &[(round::Proposal, String)],
    rejected: &[String],
    pending: &[String],
    target: &round::Target,
) -> (Vec<usize>, BTreeMap<usize, round::Action>) {
    let already = rejected
        .iter()
        .cloned()
        .chain(pending.iter().cloned())
        .collect::<Vec<_>>();
    let (kept, mut dropped) = prefiltered(proposals, &already, target);
    for (index, action) in &mut dropped {
        let key = identity::canonical_text(&proposals[*index].0.text);
        if action.note == round::REJECTED_BEFORE
            && !rejected
                .iter()
                .any(|text| identity::canonical_text(text) == key)
            && pending
                .iter()
                .any(|text| identity::canonical_text(text) == key)
        {
            action.note = round::PENDING_BEFORE.into();
        }
    }
    (kept, dropped)
}

/// The sorter must keep the original proposal indices across creator draft actions (F-EXP-3).
fn frozen_kept(state: &Value, fallback: Vec<usize>, count: usize) -> Result<Vec<usize>, String> {
    if state["sorter_kept"].is_null() {
        return Ok(fallback);
    }
    let kept: Vec<usize> = serde_json::from_value(state["sorter_kept"].clone())
        .map_err(|_| "corrupt_runner_store".to_string())?;
    if kept.iter().any(|index| *index >= count) || kept.windows(2).any(|pair| pair[0] >= pair[1]) {
        return Err("corrupt_runner_store".into());
    }
    Ok(kept)
}

/// Still-private proposals for this target count as earlier work in a later round (#184).
fn pending_proposals(qrow: &Value, target: &str) -> Vec<round::Proposal> {
    qrow["pending"]
        .as_object()
        .into_iter()
        .flat_map(|drafts| drafts.values())
        .filter(|draft| draft["target"].as_str() == Some(target))
        .filter_map(|draft| {
            Some(round::Proposal {
                by: draft["proposer"].as_str()?.into(),
                text: draft["text"].as_str()?.into(),
                polarity: draft["polarity"].as_str()?.into(),
            })
        })
        .collect()
}

/// C5's durable key for one role turn in this round. A sorter replay with a different
/// proposal set must ask again after a creator's concurrent draft decision (F-EXP-3).
fn round_request_key(
    space: &str,
    question: &str,
    node: &str,
    round: u64,
    role: &str,
    attempt: u32,
    kept: &[usize],
) -> String {
    let base = format!("round:{space}:{question}:{node}:{round}:{role}:{attempt}");
    if role == "sorter" {
        let indices = kept
            .iter()
            .map(usize::to_string)
            .collect::<Vec<_>>()
            .join(",");
        format!("{base}:kept:{indices}")
    } else {
        base
    }
}

/// One step of a round failed: wait, retry, or skip it (F-EXP-8). Returns the wait, or none
/// when the step is skipped and the round goes on.
fn step_failed(data: &mut Value, ctx: &RoundCtx<'_>, label: &str, cause: &str) -> Option<u64> {
    let (space, question) = (ctx.space, ctx.question);
    clear_issue(data, space, question, &format!("{label} skipped:"));
    issue(data, space, question, format!("{label} skipped: {cause}"));
    let qrow = &mut data["questions"][space][question];
    qrow["proposer"]["session"] = Value::Null;
    if cause == "role_disabled" && !ctx.stopping {
        return Some(60_000);
    }
    let next = attempts(&qrow["proposer"]).saturating_add(1);
    if next < MAX_ATTEMPTS && !ctx.stopping {
        qrow["proposer"]["attempts"] = json!(next);
        return Some(retry_delay(next.saturating_sub(1)));
    }
    qrow["proposer"]["attempts"] = json!(0);
    qrow["round"]["item"] = Value::Null;
    if label == "sorter" {
        qrow["round"]["sorted"] = json!(true);
    } else {
        let turn = qrow["round"]["turn"].as_u64().unwrap_or(0);
        qrow["round"]["turn"] = json!(turn.saturating_add(1));
    }
    None
}

/// Drive the round in flight as far as it goes now: start or poll its step, take each answer,
/// and apply the round when its turns and sorting are done (F-EXP-1, F-EXP-3).
async fn advance(data: &mut Value, ctx: &RoundCtx<'_>) -> Result<Option<u64>, String> {
    let (space, question) = (ctx.space, ctx.question);
    loop {
        let qrow = data["questions"][space][question].clone();
        let state = qrow["round"].clone();
        let node = state["target"]
            .as_str()
            .ok_or("corrupt_runner_store")?
            .to_string();
        let target = ctx.target(&node)?;
        let proposers = texts(&state["proposers"]);
        let turn = usize::try_from(state["turn"].as_u64().unwrap_or(0)).unwrap_or(usize::MAX);
        let proposals = proposals_of(&state);
        let rejected = texts(&qrow["rejected"][&node]);
        let pending = pending_proposals(&qrow, &node);
        let pending_texts = pending.iter().map(|p| p.text.clone()).collect::<Vec<_>>();
        let (current_kept, _) = prefiltered_pending(&proposals, &rejected, &pending_texts, &target);
        let kept = frozen_kept(&state, current_kept, proposals.len())?;
        let sorting = turn >= proposers.len();
        if sorting && (state["sorter"] != true || state["sorted"] == true || kept.is_empty()) {
            finish_round(data, ctx).await?;
            return Ok(Some(1_000));
        }
        let (by, role) = if sorting {
            ("sorter".to_string(), "sorter-round")
        } else {
            let by = proposers[turn].clone();
            let role = proposer::round_role(&by).ok_or("unsupported_role")?;
            (by, role)
        };
        let label = by.as_str();
        let item = match state["item"].as_str() {
            Some(item) => item.to_string(),
            None => {
                let n = state["n"].as_u64().unwrap_or(1);
                let body = if sorting {
                    // This snapshot belongs to the sorter item, not the current pending set.
                    let round = &mut data["questions"][space][question]["round"];
                    round["sorter_kept"] = json!(kept);
                    round["sorter_pending"] = json!(pending_texts);
                    let chosen = kept
                        .iter()
                        .map(|i| proposals[*i].0.clone())
                        .collect::<Vec<_>>();
                    round::sorter_body(ctx.title, &target, &chosen, &ctx.candidates())
                } else {
                    let earlier = pending
                        .iter()
                        .cloned()
                        .chain(proposals.iter().map(|p| p.0.clone()))
                        .collect::<Vec<_>>();
                    round::proposer_body(ctx.title, &target, &earlier, &rejected)
                };
                let item = proposer::create_item(space, &format!("{by} round {n}"), &body).await?;
                data["questions"][space][question]["round"]["item"] = json!(item);
                item
            }
        };
        let n = state["n"].as_u64().unwrap_or(1);
        let attempt = attempts(&qrow["proposer"]);
        let key = round_request_key(space, question, &node, n, &by, attempt, &kept);
        let answer = proposer::run(space, role, &item, &key)
            .await
            .and_then(|(value, result)| {
                if sorting {
                    round::parse_sorted(&value, kept.len())
                        .map(|_| json!(String::from_utf8_lossy(&value)))
                } else {
                    round::parse_proposals(&value, &by).map(|items| {
                        json!(items.into_iter().map(|p| json!({
                        "by": p.by, "text": p.text, "polarity": p.polarity, "result": result
                    })).collect::<Vec<_>>())
                    })
                }
            });
        match answer {
            Ok(value) => {
                let qrow = &mut data["questions"][space][question];
                if sorting {
                    qrow["round"]["answer"] = value;
                    qrow["round"]["sorted"] = json!(true);
                } else {
                    if let (Some(list), Some(new)) =
                        (qrow["round"]["proposals"].as_array_mut(), value.as_array())
                    {
                        list.extend(new.iter().cloned());
                    }
                    qrow["round"]["turn"] = json!(turn.saturating_add(1));
                }
                qrow["round"]["item"] = Value::Null;
                qrow["proposer"]["session"] = Value::Null;
                qrow["proposer"]["attempts"] = json!(0);
                clear_issue(data, space, question, &format!("{label} skipped:"));
            }
            Err(cause) => {
                if let Some(wait) = step_failed(data, ctx, label, &cause) {
                    return Ok(Some(wait));
                }
            }
        }
    }
}

async fn apply_action(
    ctx: &RoundCtx<'_>,
    node: &str,
    action: &round::Action,
    result: &str,
    draft: &str,
    edges: &[Value],
) -> Result<Option<String>, String> {
    apply_action_with_store(
        ctx,
        node,
        action,
        result,
        draft,
        edges,
        &mut C1ConfirmationStore,
    )
    .await
}

trait ConfirmationStore {
    async fn raise(
        &mut self,
        ctx: &RoundCtx<'_>,
        text: &str,
        on: &str,
        polarity: &str,
        draft: &str,
        result: &str,
    ) -> Result<String, String>;
    async fn retract(&mut self, space: &str, node: &str) -> Result<(), String>;
}

struct C1ConfirmationStore;

impl ConfirmationStore for C1ConfirmationStore {
    async fn raise(
        &mut self,
        ctx: &RoundCtx<'_>,
        text: &str,
        on: &str,
        polarity: &str,
        draft: &str,
        result: &str,
    ) -> Result<String, String> {
        writes::raise_confirmed_claim(
            ctx.space,
            ctx.question,
            text,
            on,
            polarity_of(polarity),
            draft,
            result,
        )
        .await
    }

    async fn retract(&mut self, space: &str, node: &str) -> Result<(), String> {
        writes::retract_confirmed(space, node).await
    }
}

async fn apply_action_with_store(
    ctx: &RoundCtx<'_>,
    node: &str,
    action: &round::Action,
    result: &str,
    draft: &str,
    edges: &[Value],
    store: &mut impl ConfirmationStore,
) -> Result<Option<String>, String> {
    match action.outcome {
        round::Outcome::Add | round::Outcome::OtherSide => store
            .raise(ctx, &action.text, node, &action.polarity, draft, result)
            .await
            .map(Some),
        round::Outcome::Undercut => {
            let edge = action.node.as_deref().ok_or("node_missing")?;
            store
                .raise(ctx, &action.text, edge, "attack", draft, result)
                .await
                .map(Some)
        }
        round::Outcome::Duplicate | round::Outcome::Refine => Ok(action.node.clone()),
        round::Outcome::Drop => Ok(None),
        round::Outcome::Replace | round::Outcome::Merge => {
            let old = action.node.as_deref().ok_or("node_missing")?;
            let mut made = None;
            for edge in edges {
                let to = edge["target"].as_str().ok_or("corrupt_runner_store")?;
                let polarity = edge["polarity"].as_str().ok_or("corrupt_runner_store")?;
                let id = store
                    .raise(ctx, &action.text, to, polarity, draft, result)
                    .await?;
                made.get_or_insert(id);
            }
            if made.is_none() {
                made = Some(
                    store
                        .raise(ctx, &action.text, node, &action.polarity, draft, result)
                        .await?,
                );
            }
            for edge in edges {
                store
                    .retract(
                        ctx.space,
                        edge["id"].as_str().ok_or("corrupt_runner_store")?,
                    )
                    .await?;
            }
            store.retract(ctx.space, old).await?;
            Ok(made)
        }
    }
}

fn replacement_edges(ctx: &RoundCtx<'_>, action: &round::Action) -> Vec<Value> {
    if !matches!(
        action.outcome,
        round::Outcome::Replace | round::Outcome::Merge
    ) {
        return vec![];
    }
    let Some(old) = action.node.as_deref() else {
        return vec![];
    };
    ctx.map.nodes.iter()
        .filter(|n| n.kind == "edge" && n.source.as_deref() == Some(old))
        .filter_map(|n| Some((n.id.as_str(), n.target.as_deref()?, n.polarity?)))
        .filter(|(_, to, _)| *to != old)
        .map(|(id, target, polarity)| json!({"id": id, "target": target, "polarity": polarity_name(polarity)}))
        .collect()
}

/// A retry must reuse the destinations committed before C1 writes, even if the map moved.
fn confirmation_edges(saved: &Value, ctx: &RoundCtx<'_>, action: &round::Action) -> Vec<Value> {
    saved
        .as_array()
        .cloned()
        .unwrap_or_else(|| replacement_edges(ctx, action))
}

/// Apply the round: one action per proposal, its outcome stored, a drop remembered (F-EXP-3,
/// F-EXP-4, F-EXP-9).
fn stage_action(
    qrow: &mut Value,
    node: &str,
    round: u64,
    index: usize,
    proposer: &str,
    action: &round::Action,
    result: &str,
) -> String {
    let id = format!("round:{round}:{node}:{index}");
    if !qrow["pending"][&id].is_null()
        || !qrow["confirmed"][&id].is_null()
        || !qrow["dismissed"][&id].is_null()
    {
        return id;
    }
    qrow["pending"][&id] = json!({
        "round": round, "target": node, "proposer": proposer,
        "text": action.text, "polarity": action.polarity,
        "outcome": action.outcome.name(), "node": action.node,
        "note": action.note, "result": result,
    });
    let rows = &mut qrow["outcomes"][node];
    if !rows.is_array() {
        *rows = json!([]);
    }
    if let Some(items) = rows.as_array_mut() {
        items.push(json!({
            "round": round, "proposer": proposer, "text": action.text,
            "polarity": action.polarity, "outcome": "draft", "node": null,
            "note": action.note, "draft": id,
        }));
    }
    id
}

async fn finish_round(data: &mut Value, ctx: &RoundCtx<'_>) -> Result<(), String> {
    let (space, question) = (ctx.space, ctx.question);
    let state = data["questions"][space][question]["round"].clone();
    let node = state["target"]
        .as_str()
        .ok_or("corrupt_runner_store")?
        .to_string();
    let target = ctx.target(&node)?;
    let proposals = proposals_of(&state);
    let qrow = &data["questions"][space][question];
    let rejected = texts(&qrow["rejected"][&node]);
    let pending = if state["sorter_pending"].is_array() {
        texts(&state["sorter_pending"])
    } else {
        pending_proposals(qrow, &node)
            .iter()
            .map(|p| p.text.clone())
            .collect()
    };
    let (current_kept, mut actions) = prefiltered_pending(&proposals, &rejected, &pending, &target);
    let kept = frozen_kept(&state, current_kept, proposals.len())?;
    let sorted = state["answer"]
        .as_str()
        .and_then(|answer| round::parse_sorted(answer.as_bytes(), kept.len()).ok())
        .unwrap_or_else(|| vec![None; kept.len()]);
    let candidates = ctx.candidates();
    let guarded = sorted.iter().flatten().any(|line| {
        matches!(
            line.outcome,
            round::Outcome::Replace | round::Outcome::Merge
        )
    });
    let mut protected = if guarded {
        let claims = candidates
            .iter()
            .filter(|c| matches!(c, round::Candidate::Claim { .. }))
            .map(|c| c.id().to_string())
            .collect::<Vec<_>>();
        read::person_touched(space, &claims).await?
    } else {
        Default::default()
    };
    protected.extend(
        ctx.snapshot
            .questions
            .iter()
            .flat_map(|q| q.root_ids.clone()),
    );
    for (line, index) in sorted.iter().zip(&kept) {
        actions.insert(
            *index,
            round::decide(&proposals[*index].0, line.as_ref(), &candidates, &protected),
        );
    }
    let n = state["n"].as_u64().unwrap_or(1);
    for (index, (proposal, result)) in proposals.iter().enumerate() {
        let Some(action) = actions.get(&index) else {
            continue;
        };
        if action.outcome == round::Outcome::Drop
            && action.note != round::REJECTED_BEFORE
            && action.note != round::PENDING_BEFORE
        {
            let list = &mut data["questions"][space][question]["rejected"][&node];
            if !list.is_array() {
                *list = json!([]);
            }
            if let Some(items) = list.as_array_mut() {
                items.push(json!(proposal.text));
            }
        }
        let qrow = &mut data["questions"][space][question];
        if action.outcome == round::Outcome::Drop {
            let rows = &mut qrow["outcomes"][&node];
            if !rows.is_array() {
                *rows = json!([]);
            }
            if let Some(items) = rows.as_array_mut() {
                items.push(json!({
                    "round": n, "proposer": proposal.by, "text": proposal.text,
                    "polarity": proposal.polarity, "outcome": "drop", "node": null,
                    "note": action.note,
                }));
            }
        } else {
            stage_action(qrow, &node, n, index, &proposal.by, action, result);
        }
    }
    let qrow = &mut data["questions"][space][question];
    qrow["round"] = Value::Null;
    qrow["proposer"] = json!({"state": "done", "target": node, "attempts": 0});
    Ok(())
}

/// The judge work one tick does for a node (TECHNICAL 4, F-DEL-4).
#[derive(Debug, PartialEq, Eq)]
enum JudgeStep {
    /// Ask the judge, first or again after a retryable failure.
    Start,
}

/// What a tick does for one node's judge row: nothing unless the question is exploring, since a
/// paused or stopped question only finishes its round in flight (F-DEL-4).
fn judge_step(exploring: bool, judges: &[String], row: &Value) -> Option<JudgeStep> {
    if !exploring || !judges.iter().any(|name| name == "jev") {
        return None;
    }
    match row["state"].as_str() {
        None | Some("failed") if can_retry(row) => Some(JudgeStep::Start),
        _ => None,
    }
}

fn drive_round(roles: &[String], round: &Value) -> bool {
    roles.iter().any(|role| role != "sorter") || !round.is_null()
}

/// One journaled workflow step performs bounded work and returns its next exploration delay.
pub(crate) async fn tick(space: &str, question: &str) -> Result<Option<u64>, String> {
    let governance = jobs::view(space, question)?;
    let exploring = governance.state == "exploring";
    if !exploring && !in_flight(space, question)? {
        // Paused, stopped or archived with nothing in flight: nothing more is added (F-DEL-4).
        return Ok(None);
    }
    let map = read::map(space, question, &both()).await?;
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
    // A round keeps its own proposer list. Turning all roles off while it is
    // in flight must not discard its result (F-DEL-4, F-DEL-5).
    if drive_round(
        &governance.roles,
        &data["questions"][space][question]["round"],
    ) {
        if proposer::recorded(space, question, &root).await?.is_some() {
            tick_recorded_root(&mut data, space, question, &root);
            schedule(1_000);
        }
        normalize_rounds(&mut data["questions"][space][question], &root);
        let ctx = RoundCtx {
            space,
            question,
            title: &question_row.title,
            map: &map,
            snapshot: &snapshot,
            stopping: governance.state != "exploring",
        };
        let status = data["questions"][space][question]["proposer"]["state"]
            .as_str()
            .map(str::to_string);
        let next = match status.as_deref() {
            _ if !exploring => None,
            None => Some(root.clone()),
            Some("done") => {
                let (voi, claims_used) = read::exploration_reads(space, question).await?;
                plan_for(
                    &data["questions"][space][question],
                    &governance,
                    &voi,
                    claims_used,
                )
                .0
                .next
            }
            _ => None,
        };
        if let Some(node) = next {
            jobs::consume_expand(space, question, &node)?;
            begin_round(&mut data["questions"][space][question], &node);
            open_round(&mut data["questions"][space][question], &node, &governance);
        } else if matches!(status.as_deref(), Some("pending" | "failed"))
            && data["questions"][space][question]["round"].is_null()
        {
            // A round in flight from before S336: go on with it as a fresh round on its node.
            let node = data["questions"][space][question]["proposer"]["target"]
                .as_str()
                .unwrap_or(&root)
                .to_string();
            open_round(&mut data["questions"][space][question], &node, &governance);
        }
        if !data["questions"][space][question]["round"].is_null()
            && let Some(wait) = advance(&mut data, &ctx).await?
        {
            schedule(wait);
        }
    }
    for node in map.nodes {
        let row = &data["questions"][space][question]["judges"][&node.id];
        if let Some(JudgeStep::Start) = judge_step(exploring, &governance.judges, row) {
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
                judge::ask(space, &node.id, crate::CAPABILITY_IDENTITY, &request).await,
            ) {
                schedule(wait);
            }
        }
    }
    save(&data)?;
    Ok(delay)
}

/// Whether a round is in flight on the question: started, not yet applied (F-DEL-4).
pub(crate) fn in_flight(space: &str, question: &str) -> Result<bool, String> {
    Ok(!load()?["questions"][space][question]["round"].is_null())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::exports::mods::deliberation::api::MapNode;

    #[test]
    fn f_rol_3_ac1_a_round_action_is_a_private_draft_until_confirmation() {
        let mut row = json!({"pending": {}, "outcomes": {"root": []}});
        let action = round::Action {
            outcome: round::Outcome::Add,
            node: None,
            text: "Trees cool streets".into(),
            polarity: "support".into(),
            note: "".into(),
        };
        let id = stage_action(&mut row, "root", 1, 0, "proposer", &action, "session:s1");
        assert_eq!(row["pending"][&id]["text"], "Trees cool streets");
        assert_eq!(row["outcomes"]["root"][0]["outcome"], "draft");
        assert!(row["outcomes"]["root"][0]["node"].is_null());
    }

    #[test]
    fn s557_3_ac1_ac2_f_exp_9_pending_drafts_are_earlier_only_for_their_target() {
        let row = json!({"pending": {
            "d1": {"target":"root", "proposer":"proposer", "text":"Trees cool streets", "polarity":"support"},
            "d2": {"target":"other", "proposer":"proposer-2", "text":"Buses cool streets", "polarity":"attack"}
        }});
        let pending = pending_proposals(&row, "root");
        assert_eq!(pending.len(), 1); // #184 F-EXP-9
        assert_eq!(pending[0].text, "Trees cool streets");
        let target = round::Target::Claim {
            text: "Root".into(),
        };
        let body: Value = serde_json::from_str(&round::proposer_body("Q?", &target, &pending, &[]))
            .expect("prompt JSON");
        assert_eq!(
            body["earlier"],
            json!([{"by":"proposer", "text":"Trees cool streets", "polarity":"support"}])
        );
        let proposed = vec![(pending[0].clone(), "result".into())];
        assert_eq!(
            prefiltered(&proposed, &[pending[0].text.clone()], &target).0,
            Vec::<usize>::new()
        );
    }

    #[test]
    fn s557_r1_p1_1_pending_repeat_has_its_own_drop_note() {
        let proposal = round::Proposal {
            by: "proposer".into(),
            text: "Already pending".into(),
            polarity: "support".into(),
        };
        let (kept, dropped) = prefiltered_pending(
            &[(proposal, "result".into())],
            &[],
            &["already pending.".into()],
            &round::Target::Claim {
                text: "Root".into(),
            },
        );
        assert!(kept.is_empty());
        assert_eq!(dropped[&0].note, round::PENDING_BEFORE);
    }

    #[test]
    fn s557_r1_f1_1_f_exp_3_sorter_keeps_the_proposal_it_saw_after_pending_draft_leaves() {
        let (map, mut snapshot) = ctx_parts();
        snapshot.subjects.push(open::SubjectEntry {
            public_id: "root".into(),
            physical_id: "physical-root".into(),
            kind: "deliberation.claim".into(),
            title: "Root".into(),
            source: None,
            target: None,
            polarity: None,
        });
        let ctx = RoundCtx {
            space: "s",
            question: "q",
            title: "Q?",
            map: &map,
            snapshot: &snapshot,
            stopping: false,
        };
        let mut data = json!({"questions":{"s":{"q":{
            "pending":{"d":{"target":"root","proposer":"proposer","text":"Already pending","polarity":"support"}},
            "rejected":{"root":[]}, "outcomes":{"root":[]},
            "round":{"target":"root","n":2,"proposals":[
                {"by":"proposer","text":"Already pending","polarity":"support","result":"r0"},
                {"by":"proposer-2","text":"New reason","polarity":"support","result":"r1"}
            ],"sorter":true,"sorted":true,"answer":"{\"sorted\":[{\"proposal\":0,\"outcome\":\"add\"}]}"}
        }}}});
        let row = &mut data["questions"]["s"]["q"];
        let proposals = proposals_of(&row["round"]);
        let pending = pending_proposals(row, "root");
        let (kept, _) = prefiltered(
            &proposals,
            &[pending[0].text.clone()],
            &round::Target::Claim {
                text: "Root".into(),
            },
        );
        assert_eq!(kept, vec![1]);
        row["round"]["sorter_kept"] = json!(kept);
        row["round"]["sorter_pending"] = json!([pending[0].text.clone()]);
        row["pending"]
            .as_object_mut()
            .expect("pending drafts")
            .remove("d");

        futures::executor::block_on(finish_round(&mut data, &ctx)).expect("finish round");
        let row = &data["questions"]["s"]["q"];
        assert!(row["pending"]["round:2:root:0"].is_null()); // F1.1: sorter did not see this proposal
        assert_eq!(row["pending"]["round:2:root:1"]["text"], "New reason"); // F-EXP-3
        assert_eq!(row["outcomes"]["root"][0]["note"], round::PENDING_BEFORE); // P2.1
        assert_eq!(row["rejected"]["root"], json!([])); // P2.1
    }

    #[test]
    fn regress_s557_sorter_verdict_follows_replayed_snapshot() {
        // A creator dismisses a draft while the sorter turn is in flight. Its step conflicts,
        // so advance reruns with a new kept set. The C5 key must change with that view (F2.1).
        let mut row = json!({
            "pending":{"d":{"target":"root","proposer":"proposer","text":"Already pending","polarity":"support"}},
            "rejected":{"root":[]},
            "round":{"proposals":[
                {"by":"proposer","text":"Already pending","polarity":"support","result":"r0"},
                {"by":"proposer-2","text":"New reason","polarity":"support","result":"r1"}
            ]}
        });
        let target = round::Target::Claim {
            text: "Root".into(),
        };
        let kept = |row: &Value| {
            let pending = pending_proposals(row, "root");
            prefiltered_pending(
                &proposals_of(&row["round"]),
                &[],
                &pending.iter().map(|p| p.text.clone()).collect::<Vec<_>>(),
                &target,
            )
            .0
        };
        let before = kept(&row);
        assert_eq!(before, vec![1]);
        row["pending"].as_object_mut().expect("pending").remove("d");
        let after = kept(&row);
        assert_eq!(after, vec![0, 1]);
        assert_ne!(
            round_request_key("s", "q", "root", 2, "sorter", 0, &before),
            round_request_key("s", "q", "root", 2, "sorter", 0, &after),
            "a replay must not return the verdict for a different sorter proposal set",
        );
        assert_eq!(
            round_request_key("s", "q", "root", 2, "proposer", 0, &before),
            round_request_key("s", "q", "root", 2, "proposer", 0, &after),
        );
    }

    #[test]
    fn s555_2_ac2_f_rol_3_dismissal_removes_only_selected_draft() {
        let mut data = json!({"questions": {"s": {"q": {
            "pending": {"d1": {"target": "root"}, "d2": {"target": "root"}},
            "outcomes": {"root": [{"draft": "d1", "outcome": "draft"},
                                  {"draft": "d2", "outcome": "draft"}]},
        }}}});
        assert_eq!(record_dismissed(&mut data, "s", "q", "d1"), Ok(())); // F-ROL-3
        let row = &data["questions"]["s"]["q"];
        assert!(row["pending"]["d1"].is_null());
        assert!(!row["pending"]["d2"].is_null());
        assert_eq!(row["outcomes"]["root"][0]["outcome"], "drop");
        assert_eq!(record_dismissed(&mut data, "s", "q", "d1"), Ok(()));
    }

    #[test]
    fn s557_2_ac2_f_rol_3_stage_does_not_restore_dismissed_draft() {
        let mut row =
            json!({"pending": {}, "dismissed": {"round:1:root:0": true}, "outcomes": {"root": []}});
        let action = round::Action {
            outcome: round::Outcome::Add,
            node: None,
            text: "Trees cool streets".into(),
            polarity: "support".into(),
            note: "".into(),
        };
        let id = stage_action(&mut row, "root", 1, 0, "proposer", &action, "session:s1");
        assert!(row["pending"][&id].is_null()); // #183 F-ROL-3
        assert_eq!(row["outcomes"]["root"], json!([]));
    }

    #[test]
    fn f_del_4_f_del_5_ac1_disabled_roles_still_finish_in_flight_round() {
        // F-DEL-4, F-DEL-5: a creator can turn roles off mid-round without dropping its result.
        assert!(drive_round(
            &[],
            &json!({"target": "root", "proposers": ["proposer"]})
        ));
        assert!(!drive_round(&[], &Value::Null));
        assert!(!drive_round(&["sorter".into()], &Value::Null));
        assert!(drive_round(&["proposer".into()], &Value::Null));
    }

    #[test]
    fn s365_ac1_f_exp_3_sorter_actions_write_and_retract_expected_nodes() {
        let (mut map, snapshot) = ctx_parts();
        map.nodes.push(MapNode {
            id: "edge-old".into(),
            text: "attack".into(),
            kind: "edge".into(),
            polarity: Some(Polarity::Attack),
            source: Some("old".into()),
            target: Some("root".into()),
            credence: 500,
            settled: true,
            raised: true,
        });
        let ctx = RoundCtx {
            space: "s",
            question: "q",
            title: "Q?",
            map: &map,
            snapshot: &snapshot,
            stopping: false,
        };
        for (outcome, named, expected_write, expected_retract) in [
            (
                round::Outcome::Add,
                None,
                Some(("new", "root", "support")),
                vec![],
            ),
            (
                round::Outcome::OtherSide,
                None,
                Some(("new", "root", "attack")),
                vec![],
            ),
            (
                round::Outcome::Undercut,
                Some("edge-old"),
                Some(("new", "edge-old", "attack")),
                vec![],
            ),
            (round::Outcome::Duplicate, Some("old"), None, vec![]),
            (round::Outcome::Refine, Some("old"), None, vec![]),
            (round::Outcome::Drop, None, None, vec![]),
            (
                round::Outcome::Replace,
                Some("old"),
                Some(("new", "root", "attack")),
                vec!["edge-old", "old"],
            ),
            (
                round::Outcome::Merge,
                Some("old"),
                Some(("new", "root", "attack")),
                vec!["edge-old", "old"],
            ),
        ] {
            let mut store = RecordingStore::default();
            let action = round::Action {
                outcome,
                node: named.map(str::to_string),
                text: "new".into(),
                polarity: if outcome == round::Outcome::OtherSide {
                    "attack"
                } else {
                    "support"
                }
                .into(),
                note: "".into(),
            };
            let result = futures::executor::block_on(apply_action_with_store(
                &ctx,
                "root",
                &action,
                "r1",
                "d1",
                &confirmation_edges(&Value::Null, &ctx, &action),
                &mut store,
            ))
            .unwrap();
            assert_eq!(
                store.writes,
                expected_write
                    .into_iter()
                    .map(|(text, on, polarity)| (text.into(), on.into(), polarity.into()))
                    .collect::<Vec<_>>(),
                "{outcome:?}"
            ); // F-EXP-3
            assert_eq!(store.retractions, expected_retract, "{outcome:?}");
            assert_eq!(
                result.as_deref(),
                if expected_write.is_some() {
                    Some("made-1")
                } else {
                    named
                }
            );
        }
    }

    #[test]
    fn s369_4_ac3_f_exp_3_no_stored_rows_read_back_as_an_empty_list() {
        // The path `api.proposals` takes for a known question with no rounds on the node.
        assert!(outcome_rows(&Value::Null).is_empty());
        assert!(outcome_rows(&json!([])).is_empty());
    }

    #[test]
    fn s369_4_ac1_f_exp_3_replace_and_merge_follow_every_edge_and_touch_nothing_else() {
        let (mut map, snapshot) = ctx_parts();
        let edge = |id: &str, source: &str, target: &str, polarity| MapNode {
            id: id.into(),
            text: "".into(),
            kind: "edge".into(),
            polarity: Some(polarity),
            source: Some(source.into()),
            target: Some(target.into()),
            credence: 500,
            settled: true,
            raised: true,
        };
        map.nodes.extend([
            edge("e-a", "old", "a", Polarity::Support),
            edge("e-b", "old", "b", Polarity::Attack),
            edge("e-self", "old", "old", Polarity::Support), // not followed
            edge("e-in", "other", "old", Polarity::Support), // not retracted
        ]);
        let ctx = RoundCtx {
            space: "s",
            question: "q",
            title: "Q?",
            map: &map,
            snapshot: &snapshot,
            stopping: false,
        };
        for outcome in [round::Outcome::Replace, round::Outcome::Merge] {
            let mut store = RecordingStore::default();
            let action = round::Action {
                outcome,
                node: Some("old".into()),
                text: "new".into(),
                polarity: "support".into(),
                note: "".into(),
            };
            let made = futures::executor::block_on(apply_action_with_store(
                &ctx,
                "root",
                &action,
                "r1",
                "d1",
                &confirmation_edges(&Value::Null, &ctx, &action),
                &mut store,
            ))
            .unwrap();
            let owned = |t: &str, on: &str, p: &str| (t.to_string(), on.to_string(), p.to_string());
            assert_eq!(
                store.writes,
                vec![owned("new", "a", "support"), owned("new", "b", "attack")],
                "{outcome:?}"
            );
            // Edges first, then the old claim; never the self edge or the incoming edge.
            assert_eq!(store.retractions, ["e-a", "e-b", "old"], "{outcome:?}");
            assert_eq!(made.as_deref(), Some("made-1"));
        }
    }

    #[test]
    fn s527_ac2_f_exp_3_killed_replace_uses_its_original_edge_plan_on_retry() {
        // The first C1 raise may land before the app quits. Re-reading the map then can omit
        // retracted edges; the saved plan still names both original destinations.
        let (mut map, snapshot) = ctx_parts();
        let edge = |id: &str, target: &str| MapNode {
            id: id.into(),
            text: "".into(),
            kind: "edge".into(),
            polarity: Some(Polarity::Support),
            source: Some("old".into()),
            target: Some(target.into()),
            credence: 500,
            settled: true,
            raised: true,
        };
        map.nodes.extend([edge("e-a", "a"), edge("e-b", "b")]);
        let action = round::Action {
            outcome: round::Outcome::Replace,
            node: Some("old".into()),
            text: "new".into(),
            polarity: "support".into(),
            note: "".into(),
        };
        let ctx = RoundCtx {
            space: "s",
            question: "q",
            title: "Q?",
            map: &map,
            snapshot: &snapshot,
            stopping: false,
        };
        let saved = confirmation_edges(&Value::Null, &ctx, &action);
        assert_eq!(
            saved,
            vec![
                json!({"id":"e-a", "target":"a", "polarity":"support"}),
                json!({"id":"e-b", "target":"b", "polarity":"support"})
            ]
        );
        // C1 has applied and retracted the first branch when the process dies.
        map.nodes.retain(|node| node.id != "e-a");
        let resumed = RoundCtx {
            space: "s",
            question: "q",
            title: "Q?",
            map: &map,
            snapshot: &snapshot,
            stopping: false,
        };
        assert_ne!(replacement_edges(&resumed, &action), saved);
        assert_eq!(
            confirmation_edges(&json!(saved.clone()), &resumed, &action),
            saved
        );
    }

    #[test]
    fn s369_4_ac1_f_exp_3_a_failed_write_retracts_nothing_and_a_missing_node_writes_nothing() {
        let (map, snapshot) = ctx_parts();
        let ctx = RoundCtx {
            space: "s",
            question: "q",
            title: "Q?",
            map: &map,
            snapshot: &snapshot,
            stopping: false,
        };
        let action = |outcome| round::Action {
            outcome,
            node: None,
            text: "new".into(),
            polarity: "support".into(),
            note: "".into(),
        };
        for outcome in [
            round::Outcome::Replace,
            round::Outcome::Merge,
            round::Outcome::Undercut,
        ] {
            let mut store = RecordingStore::default();
            let next = action(outcome);
            let result = futures::executor::block_on(apply_action_with_store(
                &ctx,
                "root",
                &next,
                "r1",
                "d1",
                &confirmation_edges(&Value::Null, &ctx, &next),
                &mut store,
            ));
            assert_eq!(result, Err("node_missing".into()), "{outcome:?}");
            assert!(store.writes.is_empty());
            assert!(store.retractions.is_empty());
        }
        let mut with_old = action(round::Outcome::Replace);
        with_old.node = Some("old".into());
        let mut store = RecordingStore {
            fail_raise: true,
            ..Default::default()
        };
        let result = futures::executor::block_on(apply_action_with_store(
            &ctx,
            "root",
            &with_old,
            "r1",
            "d1",
            &confirmation_edges(&Value::Null, &ctx, &with_old),
            &mut store,
        ));
        assert_eq!(result, Err("refused".into()));
        assert!(store.retractions.is_empty());
    }

    #[derive(Default)]
    struct RecordingStore {
        writes: Vec<(String, String, String)>,
        retractions: Vec<String>,
        fail_raise: bool,
    }

    impl ConfirmationStore for RecordingStore {
        async fn raise(
            &mut self,
            _: &RoundCtx<'_>,
            text: &str,
            on: &str,
            polarity: &str,
            _: &str,
            _: &str,
        ) -> Result<String, String> {
            if self.fail_raise {
                return Err("refused".into());
            }
            self.writes.push((text.into(), on.into(), polarity.into()));
            Ok(format!("made-{}", self.writes.len()))
        }

        async fn retract(&mut self, _: &str, node: &str) -> Result<(), String> {
            self.retractions.push(node.into());
            Ok(())
        }
    }

    fn ctx_parts() -> (MapView, open::Snapshot) {
        (
            MapView {
                question: "q".into(),
                nodes: vec![],
            },
            open::Snapshot {
                subjects: vec![],
                questions: vec![],
            },
        )
    }

    fn round_data() -> Value {
        json!({"questions":{"s":{"q":{"issues":[],
            "proposer":{"state":"pending","target":"claim-x","session":"s1","attempts":0},
            "round":{"target":"claim-x","turn":0,"proposers":["proposer","proposer-2"],"item":"i1"}}}}})
    }

    #[test]
    fn regress_s336_r1_f1_2_a_round_finishing_after_stop_starts_no_judge_work() {
        // F-DEL-4: paused or stopped, only the round in flight finishes; the Jev judge neither
        // starts, retries nor polls, so no new judge request or result follows.
        let retryable = json!({"state": "failed", "attempts": 1});
        let pending = json!({"state": "pending", "request": "r1", "attempts": 0});
        for (row, exploring_step) in [
            (Value::Null, Some(JudgeStep::Start)),
            (retryable, Some(JudgeStep::Start)),
            (pending, None),
        ] {
            assert_eq!(
                judge_step(true, &["jev".into()], &row),
                exploring_step,
                "{row}"
            );
            assert_eq!(judge_step(false, &["jev".into()], &row), None, "{row}");
            assert_eq!(judge_step(true, &[], &row), None, "{row}"); // F-DEL-5, #126 P2.1
        }
    }

    #[test]
    fn ac1_role_disabled_keeps_proposer_retryable() {
        // S303: a disabled role waits a minute without using an attempt.
        let (map, snapshot) = ctx_parts();
        let ctx = RoundCtx {
            space: "s",
            question: "q",
            title: "Q?",
            map: &map,
            snapshot: &snapshot,
            stopping: false,
        };
        let mut data = round_data();
        data["questions"]["s"]["q"]["proposer"]["attempts"] = json!(2);
        assert_eq!(
            step_failed(&mut data, &ctx, "proposer", "role_disabled"),
            Some(60_000)
        );
        let row = &data["questions"]["s"]["q"]["proposer"];
        assert_eq!(
            (attempts(row), row["target"].as_str()),
            (2, Some("claim-x"))
        );
        assert_eq!(data["questions"]["s"]["q"]["round"]["turn"], 0);
    }

    #[test]
    fn s392_r1_f1_2_names_the_second_proposer_and_clears_its_own_issue() {
        let (map, snapshot) = ctx_parts();
        let ctx = RoundCtx {
            space: "s",
            question: "q",
            title: "Q?",
            map: &map,
            snapshot: &snapshot,
            stopping: false,
        };
        let mut data = round_data();
        step_failed(&mut data, &ctx, "proposer-2", "role_disabled");
        assert_eq!(
            data["questions"]["s"]["q"]["issues"],
            json!(["proposer-2 skipped: role_disabled"])
        );
        clear_issue(&mut data, "s", "q", "proposer-2 skipped:");
        assert_eq!(data["questions"]["s"]["q"]["issues"], json!([]));
    }

    #[test]
    fn s417_f_exp_8_recorded_root_clears_each_proposer_skip() {
        // #135 P2.5: a landed recorded root clears both proposers' skips, not the sorter's.
        let mut data = json!({"questions": {"s": {"q": {"issues": [
            "proposer skipped: role_disabled",
            "proposer-2 skipped: role_disabled",
            "sorter skipped: invalid_sort"
        ]}}}});
        clear_proposer_issues(&mut data, "s", "q");
        assert_eq!(
            data["questions"]["s"]["q"]["issues"],
            json!(["sorter skipped: invalid_sort"])
        );
    }

    #[test]
    fn s476_ac1_f_exp_8_tick_recorded_root_clears_proposers_only() {
        // #146: exercise the recorded-root branch that tick takes after C1 replay lands.
        let mut data = json!({"questions": {"s": {"q": {
            "proposer": {"state": "pending", "target": "root", "session": "old"},
            "round": {"target": "root"},
            "issues": [
                "proposer skipped: role_disabled",
                "proposer-2 skipped: role_disabled",
                "sorter skipped: invalid_sort"
            ]
        }}}});
        tick_recorded_root(&mut data, "s", "q", "root");
        let row = &data["questions"]["s"]["q"];
        assert_eq!(row["issues"], json!(["sorter skipped: invalid_sort"])); // F-EXP-8
        assert_eq!(row["proposer"]["state"], "done");
        assert!(row["round"].is_null());
    }

    #[test]
    fn regress_s303_latest_proposer_issue_replaces_stale_role_disabled() {
        let (map, snapshot) = ctx_parts();
        let ctx = RoundCtx {
            space: "s",
            question: "q",
            title: "Q?",
            map: &map,
            snapshot: &snapshot,
            stopping: false,
        };
        let mut data = round_data();
        step_failed(&mut data, &ctx, "proposer", "role_disabled");
        assert_eq!(
            step_failed(&mut data, &ctx, "proposer", "session_refused"),
            Some(2_000)
        );
        assert_eq!(
            data["questions"]["s"]["q"]["issues"],
            json!(["proposer skipped: session_refused"])
        );
    }

    #[test]
    fn f_exp_8_ac7_a_step_failing_three_times_is_skipped_and_the_round_goes_on() {
        // F-EXP-8: a failed proposer or sorter is skipped and shown; it never stops the round.
        let (map, snapshot) = ctx_parts();
        let ctx = RoundCtx {
            space: "s",
            question: "q",
            title: "Q?",
            map: &map,
            snapshot: &snapshot,
            stopping: false,
        };
        let mut data = round_data();
        assert_eq!(
            step_failed(&mut data, &ctx, "proposer", "invalid_response"),
            Some(2_000)
        );
        assert_eq!(
            step_failed(&mut data, &ctx, "proposer", "invalid_response"),
            Some(4_000)
        );
        assert_eq!(data["questions"]["s"]["q"]["round"]["item"], "i1");
        assert_eq!(
            step_failed(&mut data, &ctx, "proposer", "invalid_response"),
            None
        );
        let q = &data["questions"]["s"]["q"];
        assert_eq!(
            (q["round"]["turn"].as_u64(), q["round"]["item"].is_null()),
            (Some(1), true)
        );
        assert_eq!(attempts(&q["proposer"]), 0);
        assert_eq!(q["issues"], json!(["proposer skipped: invalid_response"]));
        let mut sorter = round_data();
        for _ in 0..MAX_ATTEMPTS {
            step_failed(&mut sorter, &ctx, "sorter", "invalid_sort");
        }
        assert_eq!(sorter["questions"]["s"]["q"]["round"]["sorted"], true);
        assert_eq!(
            sorter["questions"]["s"]["q"]["issues"],
            json!(["sorter skipped: invalid_sort"])
        );
    }

    #[test]
    fn f_del_4_ac3_after_stop_a_failed_step_is_not_retried() {
        // F-DEL-4: the round in flight finishes with what it has; nothing waits or retries.
        let (map, snapshot) = ctx_parts();
        let ctx = RoundCtx {
            space: "s",
            question: "q",
            title: "Q?",
            map: &map,
            snapshot: &snapshot,
            stopping: true,
        };
        for cause in ["session_refused", "role_disabled"] {
            let mut data = round_data();
            assert_eq!(step_failed(&mut data, &ctx, "proposer", cause), None);
            assert_eq!(data["questions"]["s"]["q"]["round"]["turn"], 1);
        }
    }

    #[test]
    fn f_exp_6_ac4_failed_round_keeps_its_target_for_the_retry() {
        let mut row = json!({"state":"pending","target":"claim-x","session":"s"});
        assert_eq!(fail(&mut row), Some(2_000));
        assert_eq!(
            (row["state"].as_str(), row["target"].as_str()),
            (Some("failed"), Some("claim-x"))
        );
        let (map, snapshot) = ctx_parts();
        let ctx = RoundCtx {
            space: "s",
            question: "q",
            title: "Q?",
            map: &map,
            snapshot: &snapshot,
            stopping: false,
        };
        let mut data = round_data();
        step_failed(&mut data, &ctx, "proposer", "session_refused");
        assert_eq!(data["questions"]["s"]["q"]["proposer"]["target"], "claim-x");
        assert_eq!(data["questions"]["s"]["q"]["round"]["target"], "claim-x");
    }

    #[test]
    fn f_exp_1_ac1_a_round_takes_the_proposers_in_governance_order() {
        // F-EXP-1, F-ROL-1: each governed proposer takes a turn, in order; the sorter last.
        let governance = jobs::View {
            creator: "c".into(),
            state: "exploring".into(),
            budget: crate::exports::mods::deliberation::api::Budget {
                claims: 60,
                rounds: 3,
            },
            roles: vec!["sorter".into(), "proposer-2".into(), "proposer".into()],
            judges: vec![],
            muted: vec![],
            steers: BTreeMap::new(),
        };
        let mut qrow = json!({});
        begin_round(&mut qrow, "root");
        open_round(&mut qrow, "root", &governance);
        assert_eq!(
            qrow["round"]["proposers"],
            json!(["proposer-2", "proposer"])
        );
        assert_eq!(qrow["round"]["sorter"], true);
        assert_eq!(
            (
                qrow["round"]["n"].as_u64(),
                qrow["proposer"]["state"].as_str()
            ),
            (Some(1), Some("pending"))
        );
    }

    #[test]
    fn f_exp_9_ac5_prefilter_keeps_indices_for_the_sorter() {
        let p = |text: &str| {
            (
                round::Proposal {
                    by: "proposer".into(),
                    text: text.into(),
                    polarity: "support".into(),
                },
                String::new(),
            )
        };
        let (kept, dropped) = prefiltered(
            &[p("New"), p("Old reason."), p("Other")],
            &["old reason".into()],
            &round::Target::Claim {
                text: "Root".into(),
            },
        );
        assert_eq!(kept, vec![0, 2]);
        assert_eq!(dropped[&1].note, round::REJECTED_BEFORE);
    }

    #[test]
    fn f_exp_3_ac3_outcome_rows_read_back_in_order() {
        // F-EXP-3: each stored row reads back as what its proposal became.
        let rows = json!([
            {"round":1,"proposer":"proposer","text":"A","polarity":"support","outcome":"add","node":"n1","note":""},
            {"round":1,"proposer":"proposer-2","text":"B","polarity":"attack","outcome":"drop","node":null,"note":"rejected before"},
            {"round":1,"proposer":"proposer-2","text":"C","polarity":"sideways","outcome":"add"}
        ]);
        let read = outcome_rows(&rows);
        assert_eq!(read.len(), 2);
        assert_eq!(
            (read[0].outcome.as_str(), read[0].node.as_deref()),
            ("add", Some("n1"))
        );
        assert_eq!(
            (
                read[1].proposer.as_str(),
                read[1].outcome.as_str(),
                read[1].node.as_deref()
            ),
            ("proposer-2", "drop", None)
        );
        assert!(matches!(read[1].polarity, Polarity::Attack));
        assert!(outcome_rows(&Value::Null).is_empty());
    }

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
    fn f_exp_6_ac4_a_round_is_counted_once_and_a_retry_is_not_a_new_round() {
        let mut qrow = json!({});
        begin_round(&mut qrow, "root");
        begin_round(&mut qrow, "claim-x");
        begin_round(&mut qrow, "claim-x");
        assert_eq!(
            rounds_of(&qrow),
            BTreeMap::from([("claim-x".into(), 2), ("root".into(), 1)])
        );
        // A failed retry restarts the same row without begin_round, so counts stay.
        qrow["proposer"] = json!({"state":"failed","target":"claim-x","attempts":1});
        normalize_rounds(&mut qrow, "root");
        assert_eq!(rounds_of(&qrow)["claim-x"], 2);
    }

    #[test]
    fn f_exp_6_ac4_a_finished_root_round_without_counts_counts_once() {
        let mut recorded = json!({"proposer":{"state":"done"}});
        normalize_rounds(&mut recorded, "root");
        assert_eq!(rounds_of(&recorded), BTreeMap::from([("root".into(), 1)]));
        let mut legacy = json!({"proposer":{"state":"done","target":"root","attempts":0}});
        normalize_rounds(&mut legacy, "root");
        assert_eq!(rounds_of(&legacy), BTreeMap::from([("root".into(), 1)]));
        let mut fresh = json!({});
        normalize_rounds(&mut fresh, "root");
        assert!(rounds_of(&fresh).is_empty());
    }

    #[test]
    fn f_exp_7_ac2_plan_for_counts_rounds_and_reports_pending() {
        let governance = jobs::View {
            creator: "c".into(),
            state: "exploring".into(),
            budget: crate::exports::mods::deliberation::api::Budget {
                claims: 60,
                rounds: 1,
            },
            roles: vec![],
            judges: vec![],
            muted: vec![],
            steers: BTreeMap::new(),
        };
        let voi = BTreeMap::from([("root".to_string(), 0.5)]);
        let done = json!({"rounds":{"root":1},"proposer":{"state":"done","target":"root"}});
        let (plan, pending, used) = plan_for(&done, &governance, &voi, 0);
        assert_eq!((pending, used), (None, 1));
        assert_eq!(plan.stopped, Some(explore::Stopped::Budget));
        let live = json!({"rounds":{"root":1},"proposer":{"state":"pending","target":"root"}});
        let (plan, pending, _) = plan_for(&live, &governance, &voi, 0);
        assert_eq!((pending.as_deref(), plan.stopped), (Some("root"), None));
    }

    #[test]
    fn s463_f_jdg_5_judge_request_key_survives_a_restart_and_is_asked_once() {
        let claim = |title: &str| crate::open::SubjectEntry {
            public_id: "node".into(),
            physical_id: "physical-node".into(),
            kind: "deliberation.claim".into(),
            title: title.into(),
            source: None,
            target: None,
            polarity: None,
        };
        // F-JDG-5: the request key depends only on space, question and node, so a resumed
        // step after a restart asks C8 with the same key and C8 returns the recorded verdict.
        let first = judge_request("s", "q", "Q?", &claim("A"), &[]).unwrap();
        let resumed = judge_request("s", "q", "Q?", &claim("A"), &[]).unwrap();
        assert_eq!(first.id, resumed.id);
        assert!(first.id.starts_with("d-"));
        assert_ne!(
            first.id,
            judge_request("s", "q2", "Q?", &claim("A"), &[]).unwrap().id
        );
        // F-JDG-5: a recorded judgment is not asked again, and no row waits to be polled.
        let judges = ["jev".to_string()];
        assert_eq!(judge_step(true, &judges, &json!({"state": "done"})), None);
        assert_eq!(
            judge_step(true, &judges, &json!({})),
            Some(JudgeStep::Start)
        );
        let mut data = json!({});
        apply_judge_status(&mut data, "s", "q", "node", judge::JudgeStatus::Recorded);
        let row = &data["questions"]["s"]["q"]["judges"]["node"];
        assert_eq!(judge_step(true, &judges, row), None, "{row}");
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
    fn regress_s331_recorded_root_keeps_a_later_pending_round() {
        // F1.2: a later claim round stays pending when the root's recording lands.
        let mut qrow = json!({"rounds": {"root": 1, "c": 1},
            "proposer": {"state": "pending", "target": "c", "session": "s2", "attempts": 0}});
        record_root(&mut qrow, "root");
        assert_eq!(qrow["proposer"]["state"], "pending");
        assert_eq!(qrow["proposer"]["target"], "c");
        let mut first = json!({});
        record_root(&mut first, "root");
        assert_eq!(first["proposer"]["state"], "done");
        let mut on_root = json!({"proposer": {"state": "pending", "target": "root"},
            "round": {"target": "root", "turn": 0}});
        record_root(&mut on_root, "root");
        assert_eq!(on_root["proposer"]["state"], "done");
        // S336: the live round on the root ends with the recording.
        assert!(on_root["round"].is_null());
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
        apply_judge_status(&mut data, "s", "q", "two", judge::JudgeStatus::Recorded);
        assert_eq!(
            data["questions"]["s"]["q"]["issues"],
            json!(["judge not available [one]: capped"])
        );
        assert_eq!(
            data["questions"]["s"]["q"]["judges"]["two"]["state"],
            "done"
        );
    }

    #[test]
    fn s614_ac1_ac2_disabled_judge_waits_without_attempts_or_rounds() {
        // F-JDG-2, F-DEL-3, F-EXP-6: the same request remains eligible after any number of
        // C1 role refusals, while the independent exploration budget is untouched.
        let mut data = json!({"questions":{"s":{"q":{"rounds":{"root":1},
            "judges":{"root":{"state":"pending","request":"stable","attempts":2}}}}}});
        for _ in 0..MAX_ATTEMPTS + 1 {
            assert_eq!(
                apply_judge_status(
                    &mut data,
                    "s",
                    "q",
                    "root",
                    judge::JudgeStatus::Unavailable(
                        "judge not available: impression_store:role_disabled".into()
                    )
                ),
                Some(60_000)
            );
            let q = &data["questions"]["s"]["q"];
            assert_eq!(attempts(&q["judges"]["root"]), 2);
            assert_eq!(q["judges"]["root"]["request"], "stable");
            assert_eq!(q["rounds"]["root"], 1);
            assert_eq!(
                judge_step(true, &["jev".into()], &q["judges"]["root"]),
                Some(JudgeStep::Start)
            );
        }
        apply_judge_status(&mut data, "s", "q", "root", judge::JudgeStatus::Recorded);
        assert_eq!(
            data["questions"]["s"]["q"]["judges"]["root"]["state"],
            "done"
        );
    }

    #[test]
    fn s615_ac1_other_judge_failures_cap_after_three_attempts() {
        // F-EXP-8: unlike role_disabled, an unavailable provider spends the judge budget.
        let mut data = json!({"questions":{"s":{"q":{"issues":[],
            "judges":{"root":{"state":"pending","request":"stable","attempts":0}}}}}});
        for attempt in 1..=MAX_ATTEMPTS {
            let delay = apply_judge_status(
                &mut data,
                "s",
                "q",
                "root",
                judge::JudgeStatus::Unavailable("judge not available: judge-unavailable".into()),
            );
            let row = &data["questions"]["s"]["q"]["judges"]["root"];
            assert_eq!(attempts(row), attempt);
            assert_eq!(delay.is_some(), attempt < MAX_ATTEMPTS);
            assert_eq!(
                judge_step(true, &["jev".into()], row),
                (attempt < MAX_ATTEMPTS).then_some(JudgeStep::Start)
            );
        }
    }

    #[test]
    fn s615_ac2_round_progress_calls_disabled_judge_waiting() {
        // F-EXP-10: a C1 role wait must not be reported as a judge failure.
        let mut data = json!({"questions":{"s":{"q":{"issues":[],
            "judges":{"root":{"state":"pending","request":"stable","attempts":0}}}}}});
        apply_judge_status(
            &mut data,
            "s",
            "q",
            "root",
            judge::JudgeStatus::Unavailable(
                "judge not available: impression_store:role_disabled".into(),
            ),
        );
        let issue = data["questions"]["s"]["q"]["issues"][0].as_str().unwrap();
        let waiting = issue_step(issue);
        assert_eq!(waiting.name, "judge [root]");
        assert_eq!(waiting.state, "waiting");
        assert_eq!(waiting.failure, None);
        let failed = issue_step("judge not available [root]: judge-unavailable");
        assert_eq!(failed.state, "failed");
        assert_eq!(
            failed.failure.as_deref(),
            Some("judge not available [root]: judge-unavailable")
        );
    }
}
