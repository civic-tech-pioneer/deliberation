//! Calls the published C4 list interface after an update (TECHNICAL 13).
#![expect(unsafe_code, reason = "wit-bindgen generates component ABI exports")]

wit_bindgen::generate!({ path: "../wit", world: "deliberation-upgrade-probe", generate_all });

use exports::mods::deliberation_upgrade_probe::probe::Guest;

struct Probe;

impl Guest for Probe {
    async fn ping() -> bool {
        true
    }

    async fn list_count(space: String) -> String {
        match mods::deliberation::api::list(space).await {
            Ok(rows) => rows.len().to_string(),
            Err(error) => format!("error:{error}"),
        }
    }

    async fn open_refusal(space: String) -> String {
        match mods::deliberation::api::open(space, None, None, vec![]).await {
            Ok(id) => format!("unexpected:{id}"),
            Err(error) => format!("error:{error}"),
        }
    }
}

export!(Probe);
