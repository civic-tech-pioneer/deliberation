//! The question round journal and Watane workflow adapter (TECHNICAL 4–5).

use crate::exports::watane::workflow::workflow::{Failure as WireFailure, RunStatus};
use crate::watane::host::{caller, state, timers};
use crate::wit_future;
use serde::{Deserialize, Serialize};
use std::rc::Rc;
use std::sync::OnceLock;
use std::time::Duration;
use watane_durable::{Backend, Durable, Failure, Fire, Registry, Shared, Workflow};
use wit_bindgen::rt::async_support::{FutureReader, spawn_local};

const NAME: &str = "question-round";
const VERSION: &str = "v1";

/// Which run of a question's round is current: the creator starts a new one when the last one
/// has finished and exploration goes on (resume, govern, steer, raise).
const GENERATIONS: &str = "deliberation-round-generations-v1";
/// The pause before a new run's first exploration step, so that its creator can still govern
/// or pause a question just opened (as the first timer tick did before S463).
const FIRST_STEP: Duration = Duration::from_millis(1_000);

pub(crate) fn round_id(space: &str, question: &str) -> String {
    format!("{}:{space}{question}", space.len())
}

/// The run id of the question's current round; generation 0 keeps the first run's id.
pub(crate) fn current_round_id(space: &str, question: &str) -> Result<String, String> {
    let base = round_id(space, question);
    Ok(generation_id(&base, generation(&base)?))
}

fn generation_id(base: &str, generation: u64) -> String {
    if generation == 0 {
        base.to_string()
    } else {
        format!("{base}#{generation}")
    }
}

fn generations() -> Result<serde_json::Value, String> {
    match state::get(GENERATIONS).map_err(|e| format!("state_get:{e:?}"))? {
        Some(bytes) => serde_json::from_slice(&bytes).map_err(|_| "corrupt_round_store".into()),
        None => Ok(serde_json::json!({})),
    }
}

fn generation(base: &str) -> Result<u64, String> {
    Ok(generations()?[base].as_u64().unwrap_or(0))
}

/// Whether a run in this state has ended, so a new one is needed to explore again.
fn finished(status: Option<&watane_durable::Status>) -> bool {
    !matches!(
        status,
        Some(watane_durable::Status::Running(_) | watane_durable::Status::WaitingForOwner)
    )
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct Input {
    space: String,
    question: String,
}

fn failure(error: Failure) -> WireFailure {
    match error {
        Failure::UnknownWorkflow => WireFailure::UnknownWorkflow,
        Failure::BadInput(why) => WireFailure::BadInput(why),
        Failure::IdReused => WireFailure::IdReused,
        Failure::NotYours => WireFailure::NotYours,
        Failure::Failed(why) => WireFailure::Failed(why),
        Failure::Cancelled => WireFailure::Cancelled,
        Failure::Conflict => WireFailure::Failed("conflict".into()),
    }
}

struct HostBackend;

fn state_failure(error: state::StateError) -> Failure {
    match error {
        state::StateError::Conflict => Failure::Conflict,
        other => Failure::Failed(format!("state:{other:?}")),
    }
}

impl Backend for HostBackend {
    fn get(&self, key: &str) -> Result<Option<Vec<u8>>, Failure> {
        state::get(key).map_err(state_failure)
    }
    fn put(&self, key: &str, value: &[u8]) -> Result<(), Failure> {
        state::put(key, value).map_err(state_failure)
    }
    fn delete(&self, key: &str) -> Result<(), Failure> {
        state::delete(key).map_err(state_failure)
    }
    fn commit(&self) -> Result<(), Failure> {
        state::commit().map_err(state_failure)
    }
    fn after(&self, id: &str, delay: Duration) -> Result<(), Failure> {
        let ms = u64::try_from(delay.as_millis())
            .map_err(|_| Failure::Failed("delay too large".into()))?;
        timers::after(id, ms).map_err(|e| Failure::Failed(format!("timer:{e:?}")))
    }
    fn cancel_timer(&self, id: &str) -> Result<(), Failure> {
        timers::cancel(id).map_err(|e| Failure::Failed(format!("timer:{e:?}")))
    }
    fn firing_origin(&self) -> Result<Option<String>, Failure> {
        timers::firing_origin().map_err(|e| Failure::Failed(format!("timer:{e:?}")))
    }
    fn now_millis(&self) -> Result<u64, Failure> {
        let elapsed = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_err(|e| Failure::Failed(format!("clock:{e}")))?;
        u64::try_from(elapsed.as_millis()).map_err(|_| Failure::Failed("clock overflow".into()))
    }
}

async fn question_round(mut wf: Workflow, input: Input) -> Result<(), Failure> {
    // Each tick and its outcome are a named step. A replay reads a finished tick
    // from the journal, while the C5 and C8 keys also survive an unfinished tick.
    wf.sleep("explore-start", FIRST_STEP).await?;
    for index in 0..1000_u32 {
        let step = format!("explore-{index}");
        let delay = wf
            .step(&step, || async {
                crate::runner::tick(&input.space, &input.question)
                    .await
                    .map_err(Failure::Failed)
            })
            .await?;
        let Some(delay) = delay else {
            return Ok(());
        };
        wf.sleep(
            &format!("explore-wait-{index}"),
            Duration::from_millis(delay),
        )
        .await?;
    }
    Err(Failure::Failed("round step limit".into()))
}

static SHARED: OnceLock<Shared> = OnceLock::new();

fn engine() -> Rc<Durable> {
    let mut registry = Registry::default();
    watane_durable::register(&mut registry, NAME, VERSION, question_round)
        .recover_after(Duration::from_secs(2))
        .max_attempts(10);
    Rc::new(Durable::new_with_shared(
        Rc::new(HostBackend),
        registry,
        SHARED.get_or_init(Shared::default),
    ))
}

pub(crate) async fn start_own_round(space: &str, question: &str) -> Result<(), String> {
    let owner = caller::identity().map_err(|e| format!("caller:{e:?}"))?;
    let input = serde_json::to_vec(&Input {
        space: space.into(),
        question: question.into(),
    })
    .map_err(|e| format!("round_input:{e}"))?;
    let wait = engine()
        .start(NAME, &current_round_id(space, question)?, &input, &owner)
        .await
        .map_err(|e| format!("workflow:{e:?}"))?;
    drop(wait);
    Ok(())
}

/// Starts the question's next round run when its creator asks for more exploration and the
/// current run has ended (F-DEL-4, F-DEL-7). A running run reads the new governance at its next
/// step. Only the creator's own run is looked at; any other caller changes nothing here.
pub(crate) async fn continue_round(
    space: &str,
    question: &str,
    creator: &str,
) -> Result<(), String> {
    let owner = caller::identity().map_err(|e| format!("caller:{e:?}"))?;
    if owner != creator {
        return Ok(());
    }
    let base = round_id(space, question);
    let status = engine()
        .status(NAME, &current_round_id(space, question)?, &owner)
        .map_err(|e| format!("workflow:{e:?}"))?;
    if !finished(status.as_ref()) {
        return Ok(());
    }
    crate::commit::committed(|| {
        let mut data = generations()?;
        let next = data[&base].as_u64().unwrap_or(0).saturating_add(1);
        data[&base] = serde_json::json!(next);
        let bytes = serde_json::to_vec(&data).map_err(|e| format!("round_store:{e}"))?;
        state::put(GENERATIONS, &bytes).map_err(|e| format!("state_put:{e:?}"))
    })?;
    start_own_round(space, question).await
}

pub(crate) async fn start(
    workflow: String,
    id: String,
    input: Vec<u8>,
) -> FutureReader<Result<Vec<u8>, WireFailure>> {
    let owner = caller::identity().map_err(|e| Failure::Failed(format!("caller:{e:?}")));
    let wait = match owner {
        Ok(owner) => engine().start(&workflow, &id, &input, &owner).await,
        Err(error) => Err(error),
    };
    let (writer, reader) = wit_future::new(|| Err(WireFailure::Cancelled));
    drop(spawn_local(async move {
        let result = match wait {
            Ok(wait) => wait.await.unwrap_or(Err(Failure::Cancelled)),
            Err(error) => Err(error),
        }
        .map_err(failure);
        let _ = writer.write(result).await;
    }));
    reader
}

pub(crate) fn status(workflow: String, id: String) -> Option<RunStatus> {
    let owner = caller::identity().ok()?;
    engine()
        .status(&workflow, &id, &owner)
        .ok()
        .flatten()
        .map(|status| match status {
            watane_durable::Status::Running(n) => RunStatus::Running(n),
            watane_durable::Status::WaitingForOwner => RunStatus::WaitingForOwner,
            watane_durable::Status::Done => RunStatus::Done,
            watane_durable::Status::Failed(why) => RunStatus::Failed(why),
            watane_durable::Status::Cancelled => RunStatus::Cancelled,
        })
}

pub(crate) async fn cancel(workflow: String, id: String) -> Result<(), WireFailure> {
    let owner = caller::identity().map_err(|e| WireFailure::Failed(format!("caller:{e:?}")))?;
    engine()
        .cancel(&workflow, &id, &owner)
        .await
        .map_err(failure)
}

pub(crate) fn fired(id: &str) -> Result<(), Failure> {
    let own =
        caller::self_identity().map_err(|e| Failure::Failed(format!("self_identity:{e:?}")))?;
    let engine = engine();
    if matches!(engine.fired(id, &own)?, Fire::Run)
        && let Some(key) = id.strip_prefix("wf:")
    {
        let key = key.to_owned();
        drop(spawn_local(async move {
            let _ = engine.run(&key).await;
        }));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn s463_f_del_7_a_reopened_question_rejoins_its_own_round() {
        // F-DEL-7: after a quit, starting the round again names the same run, so the
        // engine rejoins it from its journal instead of running finished steps again.
        assert_eq!(round_id("space", "q1"), round_id("space", "q1"));
        assert_ne!(round_id("space", "q1"), round_id("space", "q2"));
        // The space's length keeps "ab"+"c" and "a"+"bc" apart.
        assert_ne!(round_id("ab", "c"), round_id("a", "bc"));
        // F-DEL-7: a later run of the same question has its own id; the first keeps the old one.
        assert_eq!(generation_id("1:sq", 0), "1:sq");
        assert_eq!(generation_id("1:sq", 2), "1:sq#2");
    }

    #[test]
    fn s463_f_del_4_only_an_ended_run_is_followed_by_a_new_one() {
        use watane_durable::Status;
        assert!(!finished(Some(&Status::Running(3))));
        assert!(!finished(Some(&Status::WaitingForOwner)));
        assert!(finished(Some(&Status::Done)));
        assert!(finished(Some(&Status::Failed("x".into()))));
        assert!(finished(Some(&Status::Cancelled)));
        assert!(finished(None));
    }
}
