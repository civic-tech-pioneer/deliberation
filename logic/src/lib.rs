//! C4 guest skeleton and checked provider bindings (TECHNICAL 5).
#![expect(unsafe_code, reason = "wit-bindgen generates component ABI exports")]
wit_bindgen::generate!({ path: "../wit", world: "deliberation", generate_all });

/// The installed owner of C1 kinds. The immediate caller is a separate identity.
pub(crate) fn installed_identity() -> Result<String, String> {
    #[cfg(test)]
    {
        if TEST_IDENTITY_FAILURE.with(std::cell::Cell::get) {
            return Err("self_identity:unavailable".into());
        }
        Ok("local/deliberation".into())
    }
    #[cfg(not(test))]
    {
        watane::host::caller::self_identity().map_err(|e| format!("self_identity:{e:?}"))
    }
}

#[cfg(test)]
thread_local! {
    static TEST_IDENTITY_FAILURE: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
}

#[cfg(test)]
pub(crate) fn with_identity_failure<T>(run: impl FnOnce() -> T) -> T {
    struct Reset;
    impl Drop for Reset {
        fn drop(&mut self) {
            TEST_IDENTITY_FAILURE.with(|failure| failure.set(false));
        }
    }
    TEST_IDENTITY_FAILURE.with(|failure| failure.set(true));
    let _reset = Reset;
    run()
}

mod answer;
pub mod attitudes_agg;
mod catalog;
mod changed;
mod commit;
mod credence;
mod crux;
mod demo;
mod durable;
mod explore;
mod identity;
mod jobs;
mod judge;
mod open;
mod proposer;
mod read;
mod round;
mod runner;
mod transcript;
mod writes;

use exports::mods::attitudes::changes::Guest as AttitudesChangedGuest;
use exports::mods::deliberation::api::{
    AttitudeTarget, BasisKind, Budget, Crux, DeliberationRecord, ExplorationRecord,
    GovernanceRecord, Guest, Lens, MapView, NodeDetail, NodeSway, Polarity, ProposalRecord,
    ResearchNode, RootCredence, SpeakerMapping, SteerMode, TranscriptNode, TranscriptRecord,
    UtteranceRecord, WorkItem, WriteMode,
};
use exports::watane::host::timer_sink::Guest as TimerGuest;
use exports::watane::workflow::workflow::Guest as WorkflowGuest;
use mods::deliberation::changes;

struct Mod;

trait OpenCompletion {
    fn commit(&mut self) -> Result<(), String>;
    async fn notify(&mut self, space: &str, question: &str);
}

struct RealOpenCompletion;

impl OpenCompletion for RealOpenCompletion {
    fn commit(&mut self) -> Result<(), String> {
        commit::committed(|| Ok(()))
    }
    async fn notify(&mut self, space: &str, question: &str) {
        let _ = changes::changed(space.into(), question.into()).await;
    }
}

async fn finish_open_committed_with(
    path: &mut impl OpenCompletion,
    space: &str,
    created_question: Option<&str>,
    result: Result<String, String>,
) -> Result<String, String> {
    // C1 can deliver its bare changed before the new question's index commits.
    // This post-commit event closes that window even if later setup failed.
    path.commit()?;
    if let Some(question) = created_question {
        path.notify(space, question).await;
    }
    result
}

async fn finish_open(space: &str, opened: Result<open::Opened, String>) -> Result<String, String> {
    let created_question = opened
        .as_ref()
        .ok()
        .filter(|opened| opened.created)
        .map(|opened| opened.question_id.clone());
    let result = match opened {
        Ok(opened) => finish_open_inner(space, opened).await,
        Err(error) => Err(error),
    };
    // Declarations and round start can fail after C1 or identity writes. Flush every exit.
    finish_open_committed_with(
        &mut RealOpenCompletion,
        space,
        created_question.as_deref(),
        result,
    )
    .await
}

async fn finish_open_inner(space: &str, opened: open::Opened) -> Result<String, String> {
    if opened.created {
        proposer::declare("proposer").await?;
        proposer::declare_demo_judge().await?;
        proposer::declare_rounds().await?;
        judge::declare_roles().await?;
        let creator = watane::host::caller::identity().map_err(|e| format!("caller:{e:?}"))?;
        commit::committed(|| jobs::initialize(space, &opened.question_id, &creator))?;
        durable::start_own_round(space, &opened.question_id).await?;
    }
    Ok(opened.question_id)
}

/// Exploration goes on after a creator's change: a new round run when the last has ended.
async fn explore_on(space: &str, question: &str) -> Result<(), String> {
    let creator = jobs::view(space, question)?.creator;
    durable::continue_round(space, question, &creator).await
}

impl Guest for Mod {
    async fn identity() -> Result<String, String> {
        installed_identity()
    }
    async fn list(space: String) -> Result<Vec<DeliberationRecord>, String> {
        read::list(&space)
    }
    async fn open(
        space: String,
        subject: Option<String>,
        question: Option<String>,
        positions: Vec<String>,
    ) -> Result<String, String> {
        let opened = open::open(&space, subject.as_deref(), question.as_deref(), &positions).await;
        finish_open(&space, opened).await
    }
    async fn open_readings(
        space: String,
        subject: Option<String>,
        question: Option<String>,
        readings: Vec<String>,
    ) -> Result<String, String> {
        let opened =
            open::open_readings(&space, subject.as_deref(), question.as_deref(), &readings).await;
        finish_open(&space, opened).await
    }
    async fn governance(space: String, question: String) -> Result<GovernanceRecord, String> {
        let saved = jobs::view(&space, &question)?;
        Ok(GovernanceRecord {
            budget: saved.budget,
            roles: saved.roles,
            judges: saved.judges,
            muted: saved.muted,
        })
    }
    async fn govern(
        space: String,
        question: String,
        budget: Option<Budget>,
        roles: Option<Vec<String>>,
        judges: Option<Vec<String>>,
        muted: Option<Vec<String>>,
    ) -> Result<(), String> {
        commit::committed(|| {
            jobs::govern(
                &space,
                &question,
                budget,
                roles.clone(),
                judges.clone(),
                muted.clone(),
            )
        })?;
        proposer::declare_rounds().await?;
        judge::declare_roles().await?;
        explore_on(&space, &question).await?;
        let _ = changes::changed(space.to_owned(), question.to_owned()).await;
        Ok(())
    }
    async fn pause(space: String, question: String) -> Result<(), String> {
        commit::committed(|| {
            jobs::pause(&space, &question, runner::in_flight(&space, &question)?)
        })?;
        let _ = changes::changed(space.to_owned(), question.to_owned()).await;
        Ok(())
    }
    async fn resume(space: String, question: String) -> Result<(), String> {
        commit::committed(|| jobs::resume(&space, &question))?;
        explore_on(&space, &question).await?;
        let _ = changes::changed(space.to_owned(), question.to_owned()).await;
        Ok(())
    }
    async fn stop(space: String, question: String) -> Result<(), String> {
        commit::committed(|| jobs::stop(&space, &question, runner::in_flight(&space, &question)?))?;
        let _ = changes::changed(space.to_owned(), question.to_owned()).await;
        Ok(())
    }
    async fn archive(space: String, question: String) -> Result<(), String> {
        commit::committed(|| {
            jobs::archive(&space, &question, runner::in_flight(&space, &question)?)
        })?;
        let _ = changes::changed(space.to_owned(), question.to_owned()).await;
        Ok(())
    }
    async fn map(space: String, question: String, lens: Lens) -> Result<MapView, String> {
        read::map(&space, &question, &lens).await
    }
    async fn answer(
        space: String,
        question: String,
        lens: Lens,
        semantics: Option<String>,
    ) -> Result<Vec<RootCredence>, String> {
        read::answer(&space, &question, &lens, semantics.as_deref()).await
    }
    async fn research(
        space: String,
        question: String,
        lens: Lens,
    ) -> Result<Vec<ResearchNode>, String> {
        read::research(&space, &question, &lens).await
    }
    async fn cruxes(space: String, question: String, lens: Lens) -> Result<Vec<Crux>, String> {
        read::cruxes(&space, &question, &lens).await
    }
    async fn sways(space: String, question: String, lens: Lens) -> Result<Vec<NodeSway>, String> {
        read::sways(&space, &question, &lens).await
    }
    async fn exploration(space: String, question: String) -> Result<ExplorationRecord, String> {
        runner::exploration(&space, &question).await
    }
    async fn steer(
        space: String,
        question: String,
        node: String,
        mode: SteerMode,
    ) -> Result<(), String> {
        let mode = match mode {
            SteerMode::Auto => "auto",
            SteerMode::Expand => "expand",
            SteerMode::Stop => "stop",
        };
        let view = jobs::view(&space, &question)?;
        let caller = watane::host::caller::identity().map_err(|e| format!("caller:{e:?}"))?;
        if view.creator != caller {
            return Err("not_creator".into());
        }
        let known = read::in_map(&space, &question, &node).await?;
        commit::committed(|| jobs::steer(&space, &question, &node, mode, || Ok(known)))?;
        explore_on(&space, &question).await?;
        let _ = changes::changed(space.to_owned(), question.to_owned()).await;
        Ok(())
    }
    async fn proposals(
        space: String,
        question: String,
        node: String,
    ) -> Result<Vec<ProposalRecord>, String> {
        runner::proposals(&space, &question, &node)
    }
    async fn round_progress(
        space: String,
        question: String,
    ) -> Result<Option<exports::mods::deliberation::api::RoundView>, String> {
        runner::round_progress(&space, &question)
    }
    async fn confirm_round_draft(
        space: String,
        question: String,
        draft: String,
    ) -> Result<String, String> {
        runner::confirm_draft(&space, &question, &draft).await
    }
    async fn dismiss_round_draft(
        space: String,
        question: String,
        draft: String,
    ) -> Result<(), String> {
        runner::dismiss_draft(&space, &question, &draft).await
    }
    async fn worklist(
        space: String,
        question: String,
        lens: Lens,
    ) -> Result<Vec<WorkItem>, String> {
        read::worklist(&space, &question, &lens).await
    }
    async fn inspect(space: String, node: String, lens: Lens) -> Result<NodeDetail, String> {
        read::inspect(&space, &node, &lens).await
    }
    async fn inspect_question(
        space: String,
        question: String,
        node: String,
        lens: Lens,
    ) -> Result<NodeDetail, String> {
        read::inspect_question(&space, &question, &node, &lens).await
    }
    async fn raise_claim(
        space: String,
        question: String,
        text: String,
        target: Option<String>,
        polarity: Option<Polarity>,
        mode: WriteMode,
    ) -> Result<String, String> {
        let id = writes::raise_claim(&space, &question, &text, target.as_deref(), polarity, mode)
            .await?;
        commit::committed(|| jobs::reschedule(&space, &question))?;
        // The raise has landed; a round run that cannot start again is seen on the page.
        let _ = explore_on(&space, &question).await;
        let _ = changes::changed(space.to_owned(), question.to_owned()).await;
        Ok(id)
    }
    async fn raise_edge(
        space: String,
        question: String,
        polarity: Polarity,
        source: String,
        target: String,
        mode: WriteMode,
    ) -> Result<String, String> {
        let id = writes::raise_edge(&space, &question, polarity, &source, &target, mode).await?;
        commit::committed(|| jobs::reschedule(&space, &question))?;
        // The raise has landed; a round run that cannot start again is seen on the page.
        let _ = explore_on(&space, &question).await;
        let _ = changes::changed(space.to_owned(), question.to_owned()).await;
        Ok(id)
    }
    async fn stance(
        space: String,
        node: String,
        per_mille: u16,
        basis: BasisKind,
        mode: WriteMode,
    ) -> Result<String, String> {
        let id = writes::stance(&space, &node, per_mille, basis, mode).await?;
        for row in open::snapshot(&space)?.questions {
            let _ = changes::changed(space.to_owned(), row.question_id.to_owned()).await;
        }
        Ok(id)
    }
    async fn impression(
        space: String,
        question: String,
        node: String,
        per_mille: Option<u16>,
        model: String,
    ) -> Result<String, String> {
        let id = writes::impression(&space, &question, &node, per_mille, &model).await?;
        for row in open::snapshot(&space)?.questions {
            let _ = changes::changed(space.to_owned(), row.question_id.to_owned()).await;
        }
        Ok(id)
    }
    async fn retract(
        space: String,
        node: String,
        kind: String,
        mode: WriteMode,
    ) -> Result<(), String> {
        writes::retract(&space, &node, &kind, mode).await?;
        for row in open::snapshot(&space)?.questions {
            let _ = changes::changed(space.to_owned(), row.question_id.to_owned()).await;
        }
        Ok(())
    }
    async fn demo_item(space: String, node: String) -> Result<String, String> {
        open::demo_item(&space, &node).await
    }
    async fn run_demo(space: String) -> Result<String, String> {
        demo::run(&space).await
    }
    async fn stance_target(space: String, node: String) -> Result<AttitudeTarget, String> {
        let subject = open::physical(&space, &node)?;
        Ok(AttitudeTarget {
            subject,
            kind: format!("{}#deliberation.stance", installed_identity()?),
        })
    }
    async fn import_transcript(
        space: String,
        question: String,
        text: String,
        speakers: Vec<SpeakerMapping>,
        quotes: bool,
        agent: bool,
    ) -> Result<TranscriptRecord, String> {
        let record = transcript::import(&space, &question, &text, &speakers, quotes, agent).await?;
        let _ = changes::changed(space.to_owned(), question.to_owned()).await;
        Ok(record)
    }
    async fn transcripts(space: String, question: String) -> Result<Vec<TranscriptRecord>, String> {
        transcript::transcripts(&space, &question)
    }
    async fn transcript_nodes(
        space: String,
        question: String,
    ) -> Result<Vec<TranscriptNode>, String> {
        transcript::nodes(&space, &question)
    }
    async fn utterances(space: String, node: String) -> Result<Vec<UtteranceRecord>, String> {
        transcript::utterances(&space, &node)
    }
    async fn claim_id(text: String) -> String {
        format!("deliberation.claim:{}", identity::claim_key(&text))
    }
}

impl TimerGuest for Mod {
    async fn fired(id: String) {
        if id.starts_with("wf:") || id.starts_with("wc:") {
            let _ = durable::fired(&id);
            return;
        }
        if let Ok(Some((space, question))) = jobs::fired(&id) {
            let _ = changes::changed(space, question).await;
        }
    }
}

impl WorkflowGuest for Mod {
    async fn start(
        workflow: String,
        id: String,
        input: Vec<u8>,
    ) -> wit_bindgen::rt::async_support::FutureReader<
        Result<Vec<u8>, exports::watane::workflow::workflow::Failure>,
    > {
        durable::start(workflow, id, input).await
    }
    fn status(
        workflow: String,
        id: String,
    ) -> Option<exports::watane::workflow::workflow::RunStatus> {
        durable::status(workflow, id)
    }
    async fn cancel(
        workflow: String,
        id: String,
    ) -> Result<(), exports::watane::workflow::workflow::Failure> {
        durable::cancel(workflow, id).await
    }
}

impl AttitudesChangedGuest for Mod {
    async fn changed() -> Result<(), watane::host::refusal::Code> {
        changed::handle().await;
        Ok(())
    }
}

export!(Mod);

#[cfg(test)]
mod tests {
    #[test]
    fn s595_r1_new_question_notifies_after_index_commit_even_if_setup_fails() {
        // F-USE-1: C1 may signal before the new question's index commits;
        // a post-commit C4 event closes that window even if later setup fails.
        struct Recorder {
            committed: bool,
            notified: Vec<String>,
        }
        impl super::OpenCompletion for Recorder {
            fn commit(&mut self) -> Result<(), String> {
                self.committed = true;
                Ok(())
            }
            async fn notify(&mut self, _space: &str, question: &str) {
                assert!(
                    self.committed,
                    "question notification preceded index commit"
                );
                self.notified.push(question.into());
            }
        }
        let mut path = Recorder {
            committed: false,
            notified: Vec::new(),
        };
        let result = futures::executor::block_on(super::finish_open_committed_with(
            &mut path,
            "one",
            Some("new-question"),
            Err("role_unavailable".into()),
        ));
        assert_eq!(result, Err("role_unavailable".into()));
        assert_eq!(path.notified, ["new-question"]);
    }

    #[test]
    fn ac1_mod_skeleton() {
        let _ = super::mods::attitudes::api::declare;
        let _ = super::mods::agent::sessions::profiles;
        let _ = super::mods::system_one::judge::judge;
        let _ = super::watane::host::timers::cancel;
        assert_eq!(
            super::identity::claim_key(" A. "),
            super::identity::claim_key("a")
        );
    }
}
