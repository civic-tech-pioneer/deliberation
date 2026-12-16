//! Pure round rules: round item bodies, answers, sorting and the replace guard (TECHNICAL 4, Rounds).

use std::collections::BTreeSet;

use serde_json::{Value, json};

use crate::identity::canonical_text;

/// At most this many proposals per proposer answer (F-EXP-1).
pub(crate) const MAX_PROPOSALS: usize = 6;
/// At most this many map nodes go to the sorter (TECHNICAL 4, Rounds).
pub(crate) const MAX_NODES: usize = 24;
/// C1 refuses a subject body above this many bytes.
const MAX_BODY: usize = 8192;

pub(crate) const CLAIM_ASK: &str = "Give the strongest arguments for (support) and against (attack) the target claim. Each is one checkable proposition, a reason and not a conclusion, with explicit subject and scope, no hedges, at most 25 words. Do not repeat an earlier or a rejected proposal. Answer {\"proposals\":[{\"text\":\"...\",\"polarity\":\"support\"}]} with one to six proposals.";
pub(crate) const LINK_ASK: &str = "The target is a link: its source would bear on its target claim. Give arguments for why the link holds (support) and why it fails (attack), as if the source were true. Never argue whether the source is true. Each is one checkable proposition, a reason and not a conclusion, at most 25 words. Do not repeat an earlier or a rejected proposal. Answer {\"proposals\":[{\"text\":\"...\",\"polarity\":\"support\"}]} with one to six proposals.";
pub(crate) const SORT_ASK: &str = "Sort each proposal against the map: add (new), duplicate (same as node), replace (better words for node, give text), merge (combine with node, give text), refine (a note on node), other-side (it argues the other way), undercut (it attacks the link node), or drop. Answer {\"sorted\":[{\"proposal\":0,\"outcome\":\"add\",\"node\":\"...\",\"text\":\"...\"}]}.";

/// What a round asks about: a claim, or a link with its ends (F-EXP-5).
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum Target {
    Claim {
        text: String,
    },
    Edge {
        polarity: String,
        source: String,
        target: String,
    },
}

impl Target {
    fn json(&self) -> Value {
        match self {
            Self::Claim { text } => json!({"kind": "claim", "text": text}),
            Self::Edge {
                polarity,
                source,
                target,
            } => json!({"kind": "edge", "polarity": polarity, "source": source, "target": target}),
        }
    }

    fn ask(&self) -> &'static str {
        match self {
            Self::Claim { .. } => CLAIM_ASK,
            Self::Edge { .. } => LINK_ASK,
        }
    }
}

/// One proposal of a round: who made it, its text and polarity (`support` or `attack`).
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Proposal {
    pub(crate) by: String,
    pub(crate) text: String,
    pub(crate) polarity: String,
}

impl Proposal {
    fn json(&self) -> Value {
        json!({"by": self.by, "polarity": self.polarity, "text": self.text})
    }
}

/// A node of the map as the sorter sees it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum Candidate {
    Claim {
        id: String,
        text: String,
    },
    Edge {
        id: String,
        polarity: String,
        source: String,
        target: String,
    },
}

impl Candidate {
    pub(crate) fn id(&self) -> &str {
        match self {
            Self::Claim { id, .. } | Self::Edge { id, .. } => id,
        }
    }

    fn json(&self) -> Value {
        match self {
            Self::Claim { id, text } => json!({"id": id, "kind": "claim", "text": text}),
            Self::Edge {
                id,
                polarity,
                source,
                target,
            } => {
                json!({"id": id, "kind": "edge", "polarity": polarity, "source": source, "target": target})
            }
        }
    }
}

/// Serialize `body` and drop list entries from the end of `trim` until it fits C1's limit.
fn fitted(mut body: Value, trim: &str) -> String {
    loop {
        let text = body.to_string();
        let shorter = body[trim]
            .as_array_mut()
            .is_some_and(|items| text.len() > MAX_BODY && items.pop().is_some());
        if !shorter {
            return text;
        }
    }
}

/// The body of a proposer's round item; turn k carries the proposals of turns before it (F-EXP-1).
pub(crate) fn proposer_body(
    question: &str,
    target: &Target,
    earlier: &[Proposal],
    rejected: &[String],
) -> String {
    let mut rejected = rejected.to_vec();
    rejected.reverse();
    let body = json!({
        "role": "proposer",
        "question": question,
        "target": target.json(),
        "ask": target.ask(),
        "earlier": earlier.iter().map(Proposal::json).collect::<Vec<_>>(),
        "rejected": rejected,
    });
    // The newest rejections are kept when the body must shrink.
    let mut value: Value = serde_json::from_str(&fitted(body, "rejected")).unwrap_or_default();
    if let Some(items) = value["rejected"].as_array_mut() {
        items.reverse();
    }
    value.to_string()
}

/// The body of the sorter's round item (F-EXP-3).
pub(crate) fn sorter_body(
    question: &str,
    target: &Target,
    proposals: &[Proposal],
    nodes: &[Candidate],
) -> String {
    let mut nodes = nodes.to_vec();
    nodes.sort_by(|a, b| a.id().cmp(b.id()));
    nodes.truncate(MAX_NODES);
    fitted(
        json!({
            "role": "sorter",
            "question": question,
            "target": target.json(),
            "ask": SORT_ASK,
            "proposals": proposals.iter().map(Proposal::json).collect::<Vec<_>>(),
            "nodes": nodes.iter().map(Candidate::json).collect::<Vec<_>>(),
        }),
        "nodes",
    )
}

fn one_proposal(value: &Value, by: &str) -> Result<Proposal, String> {
    let text = value["text"].as_str().ok_or("invalid_proposal")?.trim();
    if text.is_empty() || text.split_whitespace().count() > 25 {
        return Err("invalid_proposal_text".into());
    }
    let polarity = match value["polarity"].as_str() {
        Some(polarity @ ("support" | "attack")) => polarity,
        _ => return Err("invalid_proposal_polarity".into()),
    };
    Ok(Proposal {
        by: by.into(),
        text: text.into(),
        polarity: polarity.into(),
    })
}

/// A proposer's answer: `{"proposals":[...]}` (one to six) or the older single proposal (F-EXP-2).
pub(crate) fn parse_proposals(bytes: &[u8], by: &str) -> Result<Vec<Proposal>, String> {
    let value: Value = serde_json::from_slice(bytes).map_err(|_| "invalid_proposal")?;
    let Some(items) = value.get("proposals") else {
        return Ok(vec![one_proposal(&value, by)?]);
    };
    let items = items.as_array().ok_or("invalid_proposal")?;
    if items.is_empty() || items.len() > MAX_PROPOSALS {
        return Err("invalid_proposal_count".into());
    }
    items.iter().map(|item| one_proposal(item, by)).collect()
}

/// What a proposal became (F-EXP-3).
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) enum Outcome {
    Add,
    Duplicate,
    Replace,
    Merge,
    Refine,
    OtherSide,
    Undercut,
    Drop,
}

impl Outcome {
    pub(crate) fn name(self) -> &'static str {
        match self {
            Self::Add => "add",
            Self::Duplicate => "duplicate",
            Self::Replace => "replace",
            Self::Merge => "merge",
            Self::Refine => "refine",
            Self::OtherSide => "other-side",
            Self::Undercut => "undercut",
            Self::Drop => "drop",
        }
    }

    fn parse(name: &str) -> Option<Self> {
        [
            Self::Add,
            Self::Duplicate,
            Self::Replace,
            Self::Merge,
            Self::Refine,
            Self::OtherSide,
            Self::Undercut,
            Self::Drop,
        ]
        .into_iter()
        .find(|outcome| outcome.name() == name)
    }
}

/// One sorter line, checked for shape only.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Sorted {
    pub(crate) outcome: Outcome,
    pub(crate) node: Option<String>,
    pub(crate) text: Option<String>,
}

/// The sorter's answer, one entry per proposal index (`None`: left out) (F-EXP-3).
pub(crate) fn parse_sorted(bytes: &[u8], count: usize) -> Result<Vec<Option<Sorted>>, String> {
    let value: Value = serde_json::from_slice(bytes).map_err(|_| "invalid_sort")?;
    let mut out = vec![None; count];
    for line in value["sorted"].as_array().ok_or("invalid_sort")? {
        let index = line["proposal"]
            .as_u64()
            .and_then(|i| usize::try_from(i).ok())
            .filter(|i| *i < count)
            .ok_or("invalid_sort_proposal")?;
        let outcome = line["outcome"]
            .as_str()
            .and_then(Outcome::parse)
            .ok_or("invalid_sort_outcome")?;
        out[index] = Some(Sorted {
            outcome,
            node: line["node"].as_str().map(str::to_string),
            text: line["text"]
                .as_str()
                .map(str::trim)
                .filter(|t| !t.is_empty())
                .map(str::to_string),
        });
    }
    Ok(out)
}

/// What to do with one proposal: the outcome, the node it names, the text and polarity to raise.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Action {
    pub(crate) outcome: Outcome,
    pub(crate) node: Option<String>,
    pub(crate) text: String,
    pub(crate) polarity: String,
    pub(crate) note: String,
}

pub(crate) const KEPT: &str = "kept: a person raised or took a stance on it";
pub(crate) const REJECTED_BEFORE: &str = "rejected before";
pub(crate) const PENDING_BEFORE: &str = "already proposed, awaiting confirmation";
pub(crate) const ARGUES_SOURCE: &str = "argues the source, not the link";
const UNKNOWN_NODE: &str = "the sorter named a node that is not in the map";

fn add(proposal: &Proposal, note: &str) -> Action {
    Action {
        outcome: Outcome::Add,
        node: None,
        text: proposal.text.clone(),
        polarity: proposal.polarity.clone(),
        note: note.into(),
    }
}

/// The checks before sorting: a text dropped for this node before, or a link proposal that only
/// restates its source, is dropped (F-EXP-9, F-EXP-5).
pub(crate) fn prefilter(
    proposal: &Proposal,
    rejected: &[String],
    edge_source: Option<&str>,
) -> Option<Action> {
    let key = canonical_text(&proposal.text);
    let note = if rejected.iter().any(|text| canonical_text(text) == key) {
        REJECTED_BEFORE
    } else if edge_source.is_some_and(|source| canonical_text(source) == key) {
        ARGUES_SOURCE
    } else {
        return None;
    };
    Some(Action {
        outcome: Outcome::Drop,
        node: None,
        text: proposal.text.clone(),
        polarity: proposal.polarity.clone(),
        note: note.into(),
    })
}

/// `id` when it names a claim (or, with `edge`, an edge) of `nodes`.
fn known(nodes: &[Candidate], id: Option<&String>, edge: bool) -> Option<String> {
    let id = id?;
    nodes
        .iter()
        .any(|n| n.id() == id && matches!(n, Candidate::Edge { .. }) == edge)
        .then(|| id.clone())
}

/// Turn one sorter line into an action; a line that does not hold becomes `add` (F-EXP-3, F-EXP-4).
pub(crate) fn decide(
    proposal: &Proposal,
    sorted: Option<&Sorted>,
    nodes: &[Candidate],
    protected: &BTreeSet<String>,
) -> Action {
    let Some(sorted) = sorted else {
        return add(proposal, "");
    };
    let claim = |id: &Option<String>| known(nodes, id.as_ref(), false);
    let edge = |id: &Option<String>| known(nodes, id.as_ref(), true);
    let action = |outcome, node: Option<String>, text: &str, polarity: &str| Action {
        outcome,
        node,
        text: text.into(),
        polarity: polarity.into(),
        note: String::new(),
    };
    let flipped = if proposal.polarity == "support" {
        "attack"
    } else {
        "support"
    };
    match sorted.outcome {
        Outcome::Add => add(proposal, ""),
        Outcome::Drop => action(Outcome::Drop, None, &proposal.text, &proposal.polarity),
        Outcome::OtherSide => action(Outcome::OtherSide, None, &proposal.text, flipped),
        Outcome::Refine => match (&sorted.node, claim(&sorted.node).or(edge(&sorted.node))) {
            (Some(_), None) => add(proposal, UNKNOWN_NODE),
            (_, node) => action(Outcome::Refine, node, &proposal.text, &proposal.polarity),
        },
        Outcome::Duplicate => match claim(&sorted.node) {
            Some(node) => action(
                Outcome::Duplicate,
                Some(node),
                &proposal.text,
                &proposal.polarity,
            ),
            None => add(proposal, UNKNOWN_NODE),
        },
        Outcome::Undercut => match edge(&sorted.node) {
            Some(node) => action(Outcome::Undercut, Some(node), &proposal.text, "attack"),
            None => add(proposal, UNKNOWN_NODE),
        },
        Outcome::Replace | Outcome::Merge => match claim(&sorted.node) {
            None => add(proposal, UNKNOWN_NODE),
            Some(node) if protected.contains(&node) => add(proposal, KEPT),
            Some(node) => {
                let text = sorted.text.as_deref().unwrap_or(&proposal.text);
                if text.split_whitespace().count() > 25 {
                    return add(proposal, "the sorter's text is longer than 25 words");
                }
                action(sorted.outcome, Some(node), text, &proposal.polarity)
            }
        },
    }
}

/// A node a person touched: a raise without a role result in its history, a stance in a voice
/// that is not an agent's, or a draft stance in such a voice (F-EXP-4).
pub(crate) fn person_touched(
    raise_sources: &[&str],
    stance_voices: &[&str],
    draft_voices: &[&str],
) -> bool {
    draft_voices
        .iter()
        .chain(stance_voices)
        .any(|voice| !voice.starts_with("agent:"))
        || raise_sources
            .iter()
            .any(|source| !source.contains(";role-result:"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn proposal(by: &str, text: &str, polarity: &str) -> Proposal {
        Proposal {
            by: by.into(),
            text: text.into(),
            polarity: polarity.into(),
        }
    }

    fn claim(id: &str, text: &str) -> Candidate {
        Candidate::Claim {
            id: id.into(),
            text: text.into(),
        }
    }

    fn edge(id: &str) -> Candidate {
        Candidate::Edge {
            id: id.into(),
            polarity: "support".into(),
            source: "a".into(),
            target: "root".into(),
        }
    }

    fn sorted(outcome: Outcome, node: Option<&str>, text: Option<&str>) -> Sorted {
        Sorted {
            outcome,
            node: node.map(Into::into),
            text: text.map(Into::into),
        }
    }

    #[test]
    fn f_exp_1_ac1_second_turn_body_carries_the_first_turns_proposals() {
        // F-EXP-1: the second proposer sees the first's proposals, byte for byte.
        let target = Target::Claim {
            text: "Should the pool stay open?".into(),
        };
        let first = proposer_body("Should the pool stay open?", &target, &[], &[]);
        let earlier = [proposal(
            "proposer",
            "Evening swimmers need access",
            "support",
        )];
        let second = proposer_body("Should the pool stay open?", &target, &earlier, &[]);
        assert_eq!(
            first,
            format!(
                r#"{{"ask":{},"earlier":[],"question":"Should the pool stay open?","rejected":[],"role":"proposer","target":{{"kind":"claim","text":"Should the pool stay open?"}}}}"#,
                json!(CLAIM_ASK)
            )
        );
        assert_eq!(
            second,
            format!(
                r#"{{"ask":{},"earlier":[{{"by":"proposer","polarity":"support","text":"Evening swimmers need access"}}],"question":"Should the pool stay open?","rejected":[],"role":"proposer","target":{{"kind":"claim","text":"Should the pool stay open?"}}}}"#,
                json!(CLAIM_ASK)
            )
        );
    }

    #[test]
    fn f_exp_5_ac6_a_link_round_asks_whether_the_link_holds_not_the_source() {
        // F-EXP-5: a link is explored for why it holds or fails, never whether its source is true.
        let target = Target::Edge {
            polarity: "attack".into(),
            source: "Bob is away in March".into(),
            target: "Bob can review every release".into(),
        };
        let body: Value =
            serde_json::from_str(&proposer_body("Ship weekly?", &target, &[], &[])).expect("json");
        assert_eq!(body["ask"], LINK_ASK);
        assert!(LINK_ASK.contains("Never argue whether the source is true"));
        assert_eq!(body["target"]["kind"], "edge");
        assert_eq!(body["target"]["source"], "Bob is away in March");
        assert_eq!(body["target"]["polarity"], "attack");
        let restated = proposal("proposer", "Bob is away in March.", "attack");
        assert_eq!(
            prefilter(&restated, &[], Some("bob is away in march")).map(|a| (a.outcome, a.note)),
            Some((Outcome::Drop, ARGUES_SOURCE.to_string()))
        );
        let fair = proposal("proposer", "Carol can review in his place", "attack");
        assert_eq!(prefilter(&fair, &[], Some("Bob is away in March")), None);
    }

    #[test]
    fn f_exp_9_ac5_a_rejected_text_is_listed_and_never_sorted_again() {
        // F-EXP-9: a proposal dropped for a node is listed as rejected and dropped again.
        let target = Target::Claim {
            text: "Root".into(),
        };
        let body: Value = serde_json::from_str(&proposer_body(
            "Q?",
            &target,
            &[],
            &["Trees cost too much".into()],
        ))
        .expect("json");
        assert_eq!(body["rejected"], json!(["Trees cost too much"]));
        let again = proposal("proposer-2", "  trees cost too much. ", "attack");
        let action = prefilter(&again, &["Trees cost too much".into()], None).expect("dropped");
        assert_eq!(
            (action.outcome, action.note.as_str()),
            (Outcome::Drop, REJECTED_BEFORE)
        );
        assert_eq!(
            prefilter(
                &proposal("p", "Trees lower heat", "support"),
                &["Trees cost too much".into()],
                None
            ),
            None
        );
    }

    #[test]
    fn ac1_bodies_stay_within_the_c1_limit() {
        let target = Target::Claim {
            text: "Root".into(),
        };
        let rejected = (0..400)
            .map(|n| format!("rejected proposal number {n} with some words"))
            .collect::<Vec<_>>();
        let body = proposer_body("Q?", &target, &[], &rejected);
        assert!(body.len() <= MAX_BODY);
        let kept: Value = serde_json::from_str(&body).expect("json");
        // The newest rejections stay.
        assert_eq!(
            kept["rejected"].as_array().and_then(|r| r.last()).cloned(),
            Some(json!("rejected proposal number 399 with some words"))
        );
        let nodes = (0..40)
            .map(|n| claim(&format!("n{n:02}"), &"word ".repeat(60)))
            .collect::<Vec<_>>();
        let sorter = sorter_body("Q?", &target, &[], &nodes);
        assert!(sorter.len() <= MAX_BODY);
        let value: Value = serde_json::from_str(&sorter).expect("json");
        assert_eq!(value["nodes"][0]["id"], "n00");
        assert!(
            value["nodes"]
                .as_array()
                .is_some_and(|n| n.len() <= MAX_NODES)
        );
    }

    #[test]
    fn f_exp_2_ac2_proposer_answers_hold_one_to_six_canonical_proposals() {
        // F-EXP-2: each proposal is at most 25 words; F-EXP-1: a turn gives several arguments.
        let many = br#"{"proposals":[{"text":"A","polarity":"support"},{"text":"B","polarity":"attack"}]}"#;
        assert_eq!(
            parse_proposals(many, "proposer-2"),
            Ok(vec![
                proposal("proposer-2", "A", "support"),
                proposal("proposer-2", "B", "attack")
            ])
        );
        assert_eq!(
            parse_proposals(br#"{"text":"Old form","polarity":"support"}"#, "proposer"),
            Ok(vec![proposal("proposer", "Old form", "support")])
        );
        assert_eq!(
            parse_proposals(br#"{"proposals":[]}"#, "p"),
            Err("invalid_proposal_count".into())
        );
        let seven = format!(
            r#"{{"proposals":[{}]}}"#,
            [r#"{"text":"x","polarity":"support"}"#; 7].join(",")
        );
        assert_eq!(
            parse_proposals(seven.as_bytes(), "p"),
            Err("invalid_proposal_count".into())
        );
        let long = format!(
            r#"{{"proposals":[{{"text":"{}","polarity":"attack"}}]}}"#,
            "w ".repeat(26)
        );
        assert_eq!(
            parse_proposals(long.as_bytes(), "p"),
            Err("invalid_proposal_text".into())
        );
        assert_eq!(
            parse_proposals(br#"{"proposals":[{"text":"x","polarity":"maybe"}]}"#, "p"),
            Err("invalid_proposal_polarity".into())
        );
    }

    #[test]
    fn f_exp_3_ac3_every_outcome_becomes_its_action() {
        // F-EXP-3: the sorter's eight outcomes, each applied as TECHNICAL 4 says.
        let nodes = [claim("c1", "Trees cost money"), edge("e1")];
        let none = BTreeSet::new();
        let p = proposal("proposer", "Trees cool streets", "support");
        let run = |s: Sorted| decide(&p, Some(&s), &nodes, &none);
        let add = run(sorted(Outcome::Add, None, None));
        assert_eq!(
            (add.outcome, add.polarity.as_str()),
            (Outcome::Add, "support")
        );
        let dup = run(sorted(Outcome::Duplicate, Some("c1"), None));
        assert_eq!(
            (dup.outcome, dup.node.as_deref()),
            (Outcome::Duplicate, Some("c1"))
        );
        let replace = run(sorted(
            Outcome::Replace,
            Some("c1"),
            Some("Trees cost little"),
        ));
        assert_eq!(
            (
                replace.outcome,
                replace.node.as_deref(),
                replace.text.as_str()
            ),
            (Outcome::Replace, Some("c1"), "Trees cost little")
        );
        let merge = run(sorted(Outcome::Merge, Some("c1"), None));
        assert_eq!(
            (merge.outcome, merge.text.as_str()),
            (Outcome::Merge, "Trees cool streets")
        );
        let refine = run(sorted(Outcome::Refine, Some("c1"), None));
        assert_eq!(
            (refine.outcome, refine.node.as_deref()),
            (Outcome::Refine, Some("c1"))
        );
        let flip = run(sorted(Outcome::OtherSide, None, None));
        assert_eq!(
            (flip.outcome, flip.polarity.as_str()),
            (Outcome::OtherSide, "attack")
        );
        let undercut = run(sorted(Outcome::Undercut, Some("e1"), None));
        assert_eq!(
            (
                undercut.outcome,
                undercut.node.as_deref(),
                undercut.polarity.as_str()
            ),
            (Outcome::Undercut, Some("e1"), "attack")
        );
        let drop = run(sorted(Outcome::Drop, None, None));
        assert_eq!(drop.outcome, Outcome::Drop);
        // Left out by the sorter, or a node not in the map: added.
        assert_eq!(decide(&p, None, &nodes, &none).outcome, Outcome::Add);
        let stray = run(sorted(Outcome::Undercut, Some("c1"), None));
        assert_eq!(
            (stray.outcome, stray.note.as_str()),
            (Outcome::Add, UNKNOWN_NODE)
        );
        let missing = run(sorted(Outcome::Duplicate, Some("nowhere"), None));
        assert_eq!(missing.outcome, Outcome::Add);
    }

    #[test]
    fn f_exp_3_ac3_sorter_answers_are_checked() {
        let answer = br#"{"sorted":[{"proposal":1,"outcome":"other-side"},{"proposal":0,"outcome":"replace","node":"c1","text":" New words "}]}"#;
        let parsed = parse_sorted(answer, 3).expect("valid");
        assert_eq!(
            parsed[0],
            Some(sorted(Outcome::Replace, Some("c1"), Some("New words")))
        );
        assert_eq!(parsed[1], Some(sorted(Outcome::OtherSide, None, None)));
        assert_eq!(parsed[2], None);
        assert_eq!(
            parse_sorted(br#"{"sorted":[{"proposal":3,"outcome":"add"}]}"#, 3),
            Err("invalid_sort_proposal".into())
        );
        assert_eq!(
            parse_sorted(br#"{"sorted":[{"proposal":0,"outcome":"keep"}]}"#, 3),
            Err("invalid_sort_outcome".into())
        );
        assert_eq!(parse_sorted(b"{}", 1), Err("invalid_sort".into()));
    }

    #[test]
    fn f_exp_4_ac4_replace_and_merge_never_touch_a_persons_node() {
        // F-EXP-4: replace and merge touch only nodes that only agents raised and stanced.
        let nodes = [
            claim("mine", "Trees cost money"),
            claim("agents", "Trees are cheap"),
        ];
        let protected = BTreeSet::from(["mine".to_string()]);
        let p = proposal("proposer", "Trees cost little to keep", "attack");
        for outcome in [Outcome::Replace, Outcome::Merge] {
            let kept = decide(
                &p,
                Some(&sorted(outcome, Some("mine"), None)),
                &nodes,
                &protected,
            );
            assert_eq!(
                (kept.outcome, kept.node.as_deref(), kept.note.as_str()),
                (Outcome::Add, None, KEPT)
            );
            let applied = decide(
                &p,
                Some(&sorted(outcome, Some("agents"), None)),
                &nodes,
                &protected,
            );
            assert_eq!(applied.outcome, outcome);
        }
        let role = "caller:local/deliberation;operation:raise-claim;role-result:a:1%3Bsession:s";
        assert!(!person_touched(&[role], &["agent:local/deliberation"], &[]));
        assert!(person_touched(
            &[role, "caller:page;operation:raise-claim"],
            &[],
            &[]
        ));
        assert!(person_touched(&[role], &["self"], &[]));
        assert!(person_touched(&[role], &[], &["self"]));
    }

    #[test]
    fn regress_s336_r1_f1_1_only_a_persons_draft_protects_a_node() {
        // F-EXP-4: a draft in an agent: voice leaves an agent-only claim open to replace and
        // merge; a draft in a person's voice keeps it, and the proposal is added instead.
        let role = "caller:local/deliberation;operation:raise-claim;role-result:a:1%3Bsession:s";
        let nodes = [claim("c1", "Trees cost money")];
        let p = proposal("proposer", "Trees cost little to keep", "attack");
        for (drafts, expected) in [
            (["agent:local/deliberation"], Outcome::Replace),
            (["self"], Outcome::Add),
        ] {
            let protected = if person_touched(&[role], &["agent:x"], &drafts) {
                BTreeSet::from(["c1".to_string()])
            } else {
                BTreeSet::new()
            };
            let decided = decide(
                &p,
                Some(&sorted(Outcome::Replace, Some("c1"), Some("New words"))),
                &nodes,
                &protected,
            );
            assert_eq!(decided.outcome, expected, "drafts {drafts:?}");
        }
    }
}
