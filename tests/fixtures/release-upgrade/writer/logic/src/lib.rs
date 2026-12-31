//! Old C1 writer for publisher-home upgrades (design/TECHNICAL.md sections 1 and 6).
#![expect(unsafe_code, reason = "wit-bindgen generates component ABI exports")]
wit_bindgen::generate!({ path: "../wit", world: "upgrade-writer", generate_all });
use exports::mods::upgrade_writer::probe::Guest;
use mods::attitudes::api;
use watane::host::caller;

struct Writer;

fn owner() -> Result<String, String> {
    caller::self_identity().map_err(|error| format!("identity:{error:?}"))
}

impl Guest for Writer {
    async fn ping() -> bool {
        true
    }

    async fn identity() -> String {
        owner().unwrap_or_else(|error| error)
    }

    async fn declare() -> Result<(), String> {
        let id = owner()?;
        let item = format!("{id}#subject.item");
        let score = format!("{id}#rating.score");
        api::declare(vec![item.clone(), score.clone()], vec![item, score]).await
    }

    async fn write(space: String) -> Result<String, String> {
        let id = owner()?;
        let subject = api::subject(
            space.clone(),
            format!("{id}#subject.item"),
            "Saved item".into(),
            "".into(),
            vec![],
        )
        .await?;
        let statement = api::state(
            space,
            subject.clone(),
            format!("{id}#rating.score"),
            vec![7],
            "opinion".into(),
            api::SourceProvenance {
                source: "release upgrade".into(),
            },
            format!("agent:{id}"),
        )
        .await?;
        Ok(format!("{subject}|{statement}"))
    }
}

export!(Writer);
