//! C4 guest skeleton and checked provider bindings (TECHNICAL 5).
#![expect(unsafe_code, reason = "wit-bindgen generates component ABI exports")]
wit_bindgen::generate!({ path: "../wit", world: "deliberation", generate_all });

#[cfg(test)]
mod credence;
mod identity;
mod open;
mod writes;

use exports::mods::deliberation::api::{
    BasisKind, Budget, Crux, DeliberationRecord, Guest, Lens, MapView, NodeDetail, Polarity,
    RootCredence, WorkItem, WriteMode,
};
use exports::watane::host::timer_sink::Guest as TimerGuest;

struct Mod;

fn pending<T>() -> Result<T, String> {
    Err("deliberation is not implemented yet".to_string())
}

impl Guest for Mod {
    fn list(_: String) -> Result<Vec<DeliberationRecord>, String> {
        pending()
    }
    fn open(
        space: String,
        subject: Option<String>,
        question: Option<String>,
        positions: Vec<String>,
    ) -> Result<String, String> {
        open::open(&space, subject.as_deref(), question.as_deref(), &positions)
            .map(|opened| opened.question_id)
    }
    fn govern(
        _: String,
        _: String,
        _: Option<Budget>,
        _: Option<Vec<String>>,
        _: Option<Vec<String>>,
        _: Option<Vec<String>>,
    ) -> Result<(), String> {
        pending()
    }
    fn pause(_: String, _: String) -> Result<(), String> {
        pending()
    }
    fn resume(_: String, _: String) -> Result<(), String> {
        pending()
    }
    fn stop(_: String, _: String) -> Result<(), String> {
        pending()
    }
    fn archive(_: String, _: String) -> Result<(), String> {
        pending()
    }
    fn map(_: String, _: String, _: Lens) -> Result<MapView, String> {
        pending()
    }
    fn answer(
        _: String,
        _: String,
        _: Lens,
        _: Option<String>,
    ) -> Result<Vec<RootCredence>, String> {
        pending()
    }
    fn cruxes(_: String, _: String, _: Lens) -> Result<Vec<Crux>, String> {
        pending()
    }
    fn worklist(_: String, _: String, _: Lens) -> Result<Vec<WorkItem>, String> {
        pending()
    }
    fn inspect(_: String, _: String, _: Lens) -> Result<NodeDetail, String> {
        pending()
    }
    fn raise_claim(
        space: String,
        question: String,
        text: String,
        target: Option<String>,
        polarity: Option<Polarity>,
        mode: WriteMode,
    ) -> Result<String, String> {
        writes::raise_claim(&space, &question, &text, target.as_deref(), polarity, mode)
    }
    fn raise_edge(
        space: String,
        question: String,
        polarity: Polarity,
        source: String,
        target: String,
        mode: WriteMode,
    ) -> Result<String, String> {
        writes::raise_edge(&space, &question, polarity, &source, &target, mode)
    }
    fn stance(
        space: String,
        node: String,
        per_mille: u16,
        basis: BasisKind,
        mode: WriteMode,
    ) -> Result<String, String> {
        writes::stance(&space, &node, per_mille, basis, mode)
    }
    fn retract(space: String, node: String, kind: String, mode: WriteMode) -> Result<(), String> {
        writes::retract(&space, &node, &kind, mode)
    }
    fn claim_id(text: String) -> String {
        identity::claim_key(&text)
    }
}

impl TimerGuest for Mod {
    fn fired(_: String) {}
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
        assert!(super::pending::<()>().is_err());
    }
}
