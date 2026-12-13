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

pub(crate) fn round_id(space: &str, question: &str) -> String {
    format!("{}:{space}{question}", space.len())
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
        .start(NAME, &round_id(space, question), &input, &owner)
        .await
        .map_err(|e| format!("workflow:{e:?}"))?;
    drop(wait);
    Ok(())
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
