//! C4 guest skeleton and checked provider bindings (TECHNICAL 5).
#![expect(unsafe_code, reason = "wit-bindgen generates component ABI exports")]
wit_bindgen::generate!({ path: "../wit", world: "deliberation", generate_all });

pub(crate) const CAPABILITY_IDENTITY: &str = "local/deliberation";

mod answer;
pub mod attitudes_agg;
mod catalog;
mod credence;
mod crux;
mod demo;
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
    AttitudeTarget, BasisKind, Budget, Crux, DeliberationRecord, ExplorationRecord, Guest, Lens,
    MapView, NodeDetail, NodeSway, Polarity, ProposalRecord, ResearchNode, RootCredence,
    SpeakerMapping, SteerMode, TranscriptNode, TranscriptRecord, UtteranceRecord, WorkItem,
    WriteMode,
};
use exports::watane::host::timer_sink::Guest as TimerGuest;
use mods::deliberation::changes;

struct Mod;

impl Guest for Mod {
    fn list(space: String) -> Result<Vec<DeliberationRecord>, String> {
        read::list(&space)
    }
    fn open(
        space: String,
        subject: Option<String>,
        question: Option<String>,
        positions: Vec<String>,
    ) -> Result<String, String> {
        let opened = open::open(&space, subject.as_deref(), question.as_deref(), &positions)?;
        if opened.created {
            proposer::declare("proposer")?;
            proposer::declare_demo_judge()?;
            proposer::declare_rounds()?;
            jobs::initialize(
                &space,
                &opened.question_id,
                &watane::host::caller::identity(),
            )?;
            changes::changed(&space, &opened.question_id);
        }
        Ok(opened.question_id)
    }
    fn open_readings(
        space: String,
        subject: Option<String>,
        question: Option<String>,
        readings: Vec<String>,
    ) -> Result<String, String> {
        let opened =
            open::open_readings(&space, subject.as_deref(), question.as_deref(), &readings)?;
        if opened.created {
            proposer::declare("proposer")?;
            proposer::declare_demo_judge()?;
            proposer::declare_rounds()?;
            jobs::initialize(
                &space,
                &opened.question_id,
                &watane::host::caller::identity(),
            )?;
            changes::changed(&space, &opened.question_id);
        }
        Ok(opened.question_id)
    }
    fn govern(
        space: String,
        question: String,
        budget: Option<Budget>,
        roles: Option<Vec<String>>,
        judges: Option<Vec<String>>,
        muted: Option<Vec<String>>,
    ) -> Result<(), String> {
        jobs::govern(&space, &question, budget, roles, judges, muted)?;
        proposer::declare_rounds()?;
        changes::changed(&space, &question);
        Ok(())
    }
    fn pause(space: String, question: String) -> Result<(), String> {
        jobs::pause(&space, &question, runner::in_flight(&space, &question)?)?;
        changes::changed(&space, &question);
        Ok(())
    }
    fn resume(space: String, question: String) -> Result<(), String> {
        jobs::resume(&space, &question)?;
        changes::changed(&space, &question);
        Ok(())
    }
    fn stop(space: String, question: String) -> Result<(), String> {
        jobs::stop(&space, &question, runner::in_flight(&space, &question)?)?;
        changes::changed(&space, &question);
        Ok(())
    }
    fn archive(space: String, question: String) -> Result<(), String> {
        jobs::archive(&space, &question, runner::in_flight(&space, &question)?)?;
        changes::changed(&space, &question);
        Ok(())
    }
    fn map(space: String, question: String, lens: Lens) -> Result<MapView, String> {
        read::map(&space, &question, &lens)
    }
    fn answer(
        space: String,
        question: String,
        lens: Lens,
        semantics: Option<String>,
    ) -> Result<Vec<RootCredence>, String> {
        read::answer(&space, &question, &lens, semantics.as_deref())
    }
    fn research(space: String, question: String, lens: Lens) -> Result<Vec<ResearchNode>, String> {
        read::research(&space, &question, &lens)
    }
    fn cruxes(space: String, question: String, lens: Lens) -> Result<Vec<Crux>, String> {
        read::cruxes(&space, &question, &lens)
    }
    fn sways(space: String, question: String, lens: Lens) -> Result<Vec<NodeSway>, String> {
        read::sways(&space, &question, &lens)
    }
    fn exploration(space: String, question: String) -> Result<ExplorationRecord, String> {
        runner::exploration(&space, &question)
    }
    fn steer(space: String, question: String, node: String, mode: SteerMode) -> Result<(), String> {
        let mode = match mode {
            SteerMode::Auto => "auto",
            SteerMode::Expand => "expand",
            SteerMode::Stop => "stop",
        };
        jobs::steer(&space, &question, &node, mode, || {
            read::in_map(&space, &question, &node)
        })?;
        changes::changed(&space, &question);
        Ok(())
    }
    fn proposals(
        space: String,
        question: String,
        node: String,
    ) -> Result<Vec<ProposalRecord>, String> {
        runner::proposals(&space, &question, &node)
    }
    fn worklist(space: String, question: String, lens: Lens) -> Result<Vec<WorkItem>, String> {
        read::worklist(&space, &question, &lens)
    }
    fn inspect(space: String, node: String, lens: Lens) -> Result<NodeDetail, String> {
        read::inspect(&space, &node, &lens)
    }
    fn raise_claim(
        space: String,
        question: String,
        text: String,
        target: Option<String>,
        polarity: Option<Polarity>,
        mode: WriteMode,
    ) -> Result<String, String> {
        let id = writes::raise_claim(&space, &question, &text, target.as_deref(), polarity, mode)?;
        jobs::reschedule(&space, &question)?;
        changes::changed(&space, &question);
        Ok(id)
    }
    fn raise_edge(
        space: String,
        question: String,
        polarity: Polarity,
        source: String,
        target: String,
        mode: WriteMode,
    ) -> Result<String, String> {
        let id = writes::raise_edge(&space, &question, polarity, &source, &target, mode)?;
        jobs::reschedule(&space, &question)?;
        changes::changed(&space, &question);
        Ok(id)
    }
    fn stance(
        space: String,
        node: String,
        per_mille: u16,
        basis: BasisKind,
        mode: WriteMode,
    ) -> Result<String, String> {
        let id = writes::stance(&space, &node, per_mille, basis, mode)?;
        for row in open::snapshot(&space)?.questions {
            changes::changed(&space, &row.question_id);
        }
        Ok(id)
    }
    fn impression(
        space: String,
        question: String,
        node: String,
        per_mille: Option<u16>,
        model: String,
    ) -> Result<String, String> {
        let id = writes::impression(&space, &question, &node, per_mille, &model)?;
        for row in open::snapshot(&space)?.questions {
            changes::changed(&space, &row.question_id);
        }
        Ok(id)
    }
    fn retract(space: String, node: String, kind: String, mode: WriteMode) -> Result<(), String> {
        writes::retract(&space, &node, &kind, mode)?;
        for row in open::snapshot(&space)?.questions {
            changes::changed(&space, &row.question_id);
        }
        Ok(())
    }
    fn demo_item(space: String, node: String) -> Result<String, String> {
        open::demo_item(&space, &node)
    }
    fn run_demo(space: String) -> Result<String, String> {
        demo::run(&space)
    }
    fn stance_target(space: String, node: String) -> Result<AttitudeTarget, String> {
        let subject = open::physical(&space, &node)?;
        Ok(AttitudeTarget {
            subject,
            kind: format!("{}#deliberation.stance", CAPABILITY_IDENTITY),
        })
    }
    fn import_transcript(
        space: String,
        question: String,
        text: String,
        speakers: Vec<SpeakerMapping>,
        quotes: bool,
        agent: bool,
    ) -> Result<TranscriptRecord, String> {
        let record = transcript::import(&space, &question, &text, &speakers, quotes, agent)?;
        changes::changed(&space, &question);
        Ok(record)
    }
    fn transcripts(space: String, question: String) -> Result<Vec<TranscriptRecord>, String> {
        transcript::transcripts(&space, &question)
    }
    fn transcript_nodes(space: String, question: String) -> Result<Vec<TranscriptNode>, String> {
        transcript::nodes(&space, &question)
    }
    fn utterances(space: String, node: String) -> Result<Vec<UtteranceRecord>, String> {
        transcript::utterances(&space, &node)
    }
    fn claim_id(text: String) -> String {
        format!("deliberation.claim:{}", identity::claim_key(&text))
    }
}

impl TimerGuest for Mod {
    fn fired(id: String) {
        if let Ok(Some((space, question))) = jobs::fired(&id) {
            if runner::tick(&space, &question).is_err() {
                let _ = jobs::reschedule_after(&space, &question, 5_000);
            }
            changes::changed(&space, &question);
        }
    }
}

impl AttitudesChangedGuest for Mod {
    fn changed() {
        if let Ok(spaces) = open::spaces() {
            for space in spaces {
                if let Ok(snapshot) = open::snapshot(&space) {
                    for row in snapshot.questions {
                        let _ = jobs::reschedule(&space, &row.question_id);
                        changes::changed(&space, &row.question_id);
                    }
                }
            }
        }
    }
}

export!(Mod);

#[cfg(test)]
mod tests {
    #[test]
    fn ac1_mod_skeleton() {
        let _ = super::mods::attitudes::api::declare;
        let _ = super::mods::agent::sessions::profiles;
        let _ = super::mods::system_one::judge::poll;
        let _ = super::watane::host::timers::cancel;
        assert_eq!(
            super::identity::claim_key(" A. "),
            super::identity::claim_key("a")
        );
    }
}
