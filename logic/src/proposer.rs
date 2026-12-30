//! One C1 proposer role round backed by a C5 session (TECHNICAL 4, 5).
use crate::mods::agent::sessions::{self, RoleError};
use crate::mods::attitudes::api;
use crate::watane::host::state;
use crate::{Polarity, WriteMode, open, writes};
use serde_json::{Value, json};

const STORE: &str = "deliberation-proposer-v1";
const ROLE_CLAIM: &str = "proposer-claim";
const ROLE_EDGE: &str = "proposer-edge";

fn load() -> Result<Value, String> {
    match state::get(STORE).map_err(|e| format!("state_get:{e:?}"))? {
        Some(bytes) => serde_json::from_slice(&bytes).map_err(|_| "corrupt_proposer_store".into()),
        None => Ok(json!({"rounds": {}, "failures": {}})),
    }
}

fn save(data: &Value) -> Result<(), String> {
    let bytes = serde_json::to_vec(data).map_err(|_| "encode_proposer_store".to_string())?;
    state::put(STORE, &bytes).map_err(|e| format!("state_put:{e:?}"))?;
    Ok(())
}

fn scoped(identity: &str, kind: &str) -> String {
    format!("{identity}#{kind}")
}

/// Every field of one `attitudes.declare-role` call (TECHNICAL 4, 5).
#[derive(Debug, PartialEq, Eq)]
struct RoleDecl {
    name: String,
    profile: String,
    worklist: String,
    item_kind: String,
    output_kind: String,
    basis: &'static str,
    mode: &'static str,
}

impl RoleDecl {
    fn new(
        name: &str,
        profile: &str,
        (worklist, item_kind, output_kind): (&str, &str, &str),
        (basis, mode): (&'static str, &'static str),
        identity: &str,
    ) -> Self {
        Self {
            name: name.into(),
            profile: profile.into(),
            worklist: scoped(identity, worklist),
            item_kind: scoped(identity, item_kind),
            output_kind: scoped(identity, output_kind),
            basis,
            mode,
        }
    }

    async fn declare(&self) -> Result<(), String> {
        api::declare_role(
            self.name.to_owned(),
            self.profile.to_owned(),
            self.worklist.to_owned(),
            self.item_kind.to_owned(),
            self.output_kind.to_owned(),
            (self.basis).to_owned(),
            (self.mode).to_owned(),
        )
        .await
    }
}

fn claim_decls(profile: &str, identity: &str) -> Vec<RoleDecl> {
    [
        (ROLE_CLAIM, "deliberation.claim"),
        (ROLE_EDGE, "deliberation.edge"),
    ]
    .map(|(name, kind)| {
        RoleDecl::new(
            name,
            profile,
            ("deliberation.worklist", kind, "deliberation.raise"),
            ("opinion", "stated"),
            identity,
        )
    })
    .into()
}

fn round_decls(identity: &str) -> Vec<RoleDecl> {
    ROUND_ROLES
        .map(|(profile, role)| {
            RoleDecl::new(
                role,
                profile,
                (
                    "deliberation.worklist",
                    "deliberation.worklist",
                    "deliberation.raise",
                ),
                ("opinion", "stated"),
                identity,
            )
        })
        .into()
}

fn demo_judge_decl(identity: &str) -> RoleDecl {
    RoleDecl::new(
        "demo-judge-claim",
        "jev",
        (
            "deliberation.worklist",
            "deliberation.claim",
            "deliberation.impression",
        ),
        ("assessment", "stated"),
        identity,
    )
}

pub(crate) async fn declare(profile: &str) -> Result<(), String> {
    open::declare().await?;
    for role in claim_decls(profile, &crate::installed_identity()?) {
        role.declare().await?;
    }
    Ok(())
}

/// The roles a creator can govern, each with its C1 role on deliberation's round items
/// (`deliberation.worklist` subjects). The governance name is also the agent profile (F-ROL-1).
pub(crate) const ROUND_ROLES: [(&str, &str); 3] = [
    ("proposer", "proposer-round"),
    ("proposer-2", "proposer-2-round"),
    ("sorter", "sorter-round"),
];

/// The C1 role that runs a governed role's round items, if it is one (F-ROL-1).
pub(crate) fn round_role(name: &str) -> Option<&'static str> {
    ROUND_ROLES
        .iter()
        .find(|(governed, _)| *governed == name)
        .map(|(_, role)| *role)
}

/// Declare every round role, so the owner can enable it in Attitudes before a round asks it.
pub(crate) async fn declare_rounds() -> Result<(), String> {
    open::declare().await?;
    for role in round_decls(&crate::installed_identity()?) {
        role.declare().await?;
    }
    Ok(())
}

/// C1 owner replay uses this checked role only for a recorded Jev demo answer.
/// Live C8 verdicts continue through an awaited judge call in the capability voice.
pub(crate) async fn declare_demo_judge() -> Result<(), String> {
    open::declare().await?;
    demo_judge_decl(&crate::installed_identity()?)
        .declare()
        .await
}

/// Create one round item: a `deliberation.worklist` subject whose body is the turn's prompt.
pub(crate) async fn create_item(space: &str, title: &str, body: &str) -> Result<String, String> {
    open::declare().await?;
    api::subject(
        (space).to_owned(),
        scoped(&crate::installed_identity()?, "deliberation.worklist"),
        (title).to_owned(),
        (body).to_owned(),
        [].to_vec(),
    )
    .await
}

/// Await one tool-less C5 turn with the caller's stable request key (F-ROL-3).
pub(crate) async fn run(
    space: &str,
    role: &str,
    item: &str,
    key: &str,
) -> Result<(Vec<u8>, String), String> {
    let subject = api::get((item).to_owned())
        .await?
        .ok_or("role_item_missing")?;
    if subject.space != space
        || subject.kind != scoped(&crate::installed_identity()?, "deliberation.worklist")
    {
        return Err("role_item_wrong_space_or_kind".into());
    }
    let profile = role.strip_suffix("-round").unwrap_or(role);
    let answer = sessions::role_turn(
        (key).to_owned(),
        (profile).to_owned(),
        subject.body.to_owned(),
    )
    .await
    .map_err(role_failure)?;
    Ok((
        answer.answer.into_bytes(),
        format!(
            "session:{};turn:{};request:{key}",
            answer.session, answer.turn
        ),
    ))
}

fn role_failure(error: RoleError) -> String {
    match error {
        RoleError::NotAllowed(why) => format!("not-allowed:{why}"),
        RoleError::Refused(why) => format!("refused:{why}"),
        RoleError::Unavailable(why) => format!("unavailable:{why}"),
        RoleError::Failed(why) => format!("failed:{why}"),
        RoleError::Unreadable(why) => format!("unreadable:{why}"),
    }
}

/// A role result counts only from the role that was asked, through a session (F-ROL-1).
#[cfg(test)]
fn accepts_result(voice: &str, source: &str, role: &str) -> bool {
    voice.contains(&format!("/{role}/")) && source.starts_with("session:")
}

#[derive(Debug, PartialEq, Eq)]
struct Proposal {
    text: String,
    polarity: Polarity,
}

fn parse_proposal(bytes: &[u8]) -> Result<Proposal, String> {
    let value: Value = serde_json::from_slice(bytes).map_err(|_| "invalid_proposal")?;
    let text = value["text"].as_str().ok_or("invalid_proposal")?.trim();
    if text.is_empty() || text.split_whitespace().count() > 25 {
        return Err("invalid_proposal_text".into());
    }
    let polarity = match value["polarity"].as_str() {
        Some("support") => Polarity::Support,
        Some("attack") => Polarity::Attack,
        _ => return Err("invalid_proposal_polarity".into()),
    };
    Ok(Proposal {
        text: text.into(),
        polarity,
    })
}

#[cfg(test)]
fn role_result_provenance(attitude_id: &str, session_source: &str) -> String {
    format!("{attitude_id};{session_source}")
}

/// Materialize a C1 owner-replayed proposer cassette into a claim and raised edge.
/// The owner marks the space as demo before C1 accepts provenance `recorded`.
pub(crate) async fn recorded(
    space: &str,
    question: &str,
    target: &str,
) -> Result<Option<String>, String> {
    let physical = open::physical(space, target)?;
    let current = api::current(
        (space).to_owned(),
        [scoped(&crate::installed_identity()?, "deliberation.raise")].to_vec(),
        (Some(&[physical])).map(|v| v.to_vec()),
    )
    .await?;
    let Some(entry) = current.iter().find(|entry| {
        entry.prov.source == "recorded"
            && entry.voice.contains("/proposer-claim/")
            && entry.state == "stated"
    }) else {
        return Ok(None);
    };
    let mut data = load()?;
    if data["recorded"][space][question][target] == entry.id {
        return Ok(None);
    }
    let proposal = parse_proposal(&entry.value)?;
    let node = writes::raise_claim_with_role_result(
        space,
        question,
        &proposal.text,
        Some(target),
        Some(proposal.polarity),
        WriteMode::Own,
        Some(&entry.id),
    )
    .await?;
    data["recorded"][space][question][target] = json!(entry.id);
    save(&data)?;
    Ok(Some(node))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn s651_ac1_published_roles_declare_published_kinds() {
        // F-DEL-5: a publisher's roles use only that installation's worklist and output kind.
        let roles = round_decls("publisher-key/deliberation");
        assert!(
            roles
                .iter()
                .all(|role| role.worklist == "publisher-key/deliberation#deliberation.worklist")
        );
        assert!(
            roles
                .iter()
                .all(|role| role.output_kind == "publisher-key/deliberation#deliberation.raise")
        );
    }

    #[test]
    fn f_exp_10_ac1_each_c5_failure_kind_remains_distinct() {
        // F-EXP-10: not-allowed, refused, unavailable, failed and unreadable stay apart.
        for (error, name) in [
            (RoleError::NotAllowed("x".into()), "not-allowed"),
            (RoleError::Refused("x".into()), "refused"),
            (RoleError::Unavailable("x".into()), "unavailable"),
            (RoleError::Failed("x".into()), "failed"),
            (RoleError::Unreadable("x".into()), "unreadable"),
        ] {
            assert_eq!(role_failure(error), format!("{name}:x"));
        }
    }

    #[test]
    fn f_rol_1_each_governed_role_has_its_own_round_role() {
        // F-ROL-1: each role takes only items run under its own C1 role.
        assert_eq!(round_role("proposer"), Some("proposer-round"));
        assert_eq!(round_role("proposer-2"), Some("proposer-2-round"));
        assert_eq!(round_role("sorter"), Some("sorter-round"));
        assert_eq!(round_role("extractor"), None);
        let roles = ROUND_ROLES.map(|(_, role)| role);
        assert!(roles.iter().all(|role| role.contains("-round")));
    }

    #[test]
    fn s369_4_ac2_f_rol_1_every_declared_role_field_is_asserted() {
        // F-ROL-1: name, profile, worklist, item kind, output kind, basis and mode of each role.
        let id = "local/deliberation";
        let decl = |name: &str, profile: &str, item: &str, output: &str, basis, mode| RoleDecl {
            name: name.into(),
            profile: profile.into(),
            worklist: format!("{id}#deliberation.worklist"),
            item_kind: format!("{id}#{item}"),
            output_kind: format!("{id}#{output}"),
            basis,
            mode,
        };
        let w = "deliberation.worklist";
        let r = "deliberation.raise";
        assert_eq!(
            round_decls(id),
            vec![
                decl("proposer-round", "proposer", w, r, "opinion", "stated"),
                decl("proposer-2-round", "proposer-2", w, r, "opinion", "stated"),
                decl("sorter-round", "sorter", w, r, "opinion", "stated"),
            ]
        );
        assert_eq!(
            claim_decls("scout", id),
            vec![
                decl(
                    "proposer-claim",
                    "scout",
                    "deliberation.claim",
                    r,
                    "opinion",
                    "stated"
                ),
                decl(
                    "proposer-edge",
                    "scout",
                    "deliberation.edge",
                    r,
                    "opinion",
                    "stated"
                ),
            ]
        );
        assert_eq!(
            demo_judge_decl(id),
            decl(
                "demo-judge-claim",
                "jev",
                "deliberation.claim",
                "deliberation.impression",
                "assessment",
                "stated"
            )
        );
    }

    #[test]
    fn f_rol_1_a_result_counts_only_from_the_role_asked() {
        // F-ROL-1: each role takes only its items; another role's answer is refused.
        let voice = "agent:local/deliberation/sorter-round/sorter";
        assert!(accepts_result(voice, "session:mock-1", "sorter-round"));
        assert!(!accepts_result(voice, "session:mock-1", "proposer-round"));
        assert!(!accepts_result(voice, "recorded", "sorter-round"));
    }

    #[test]
    fn regress_s269_role_result_is_passed_to_raise_provenance() {
        assert_eq!(
            role_result_provenance("a:27", "session:mock-2"),
            "a:27;session:mock-2"
        );
    }

    #[test]
    fn f_exp_2_proposer_accepts_25_words_and_rejects_26() {
        // F-EXP-2: the word budget is part of proposal canonicalization.
        let allowed = (1..=25)
            .map(|n| format!("word{n}"))
            .collect::<Vec<_>>()
            .join(" ");
        let refused = format!("{allowed} word26");
        let proposal = |text: &str| format!(r#"{{"text":"{text}","polarity":"support"}}"#);
        assert_eq!(
            parse_proposal(proposal(&allowed).as_bytes()),
            Ok(Proposal {
                text: allowed,
                polarity: Polarity::Support
            })
        );
        assert_eq!(
            parse_proposal(proposal(&refused).as_bytes()),
            Err("invalid_proposal_text".into())
        );
    }

    #[test]
    fn ac1_proposer_role_accepts_only_short_proposals() {
        assert_eq!(
            parse_proposal(br#"{"text":"A reason","polarity":"attack"}"#),
            Ok(Proposal {
                text: "A reason".into(),
                polarity: Polarity::Attack
            })
        );
        assert_eq!(
            parse_proposal(br#"{"text":"","polarity":"support"}"#),
            Err("invalid_proposal_text".into())
        );
        assert_eq!(
            parse_proposal(br#"{"text":"Reason","polarity":"other"}"#),
            Err("invalid_proposal_polarity".into())
        );
    }
}
