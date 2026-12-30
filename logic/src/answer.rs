//! Root answers and judge disagreement under a reader lens (TECHNICAL 2).

use std::collections::{BTreeMap, BTreeSet};

use crate::credence::{self, Argument, Credence};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum VoiceSelection {
    People,
    Agents,
    Both,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BasisSelection {
    Opinion,
    Assessment,
    Both,
}

#[derive(Clone, Debug)]
pub struct Lens {
    pub voices: VoiceSelection,
    pub basis: BasisSelection,
    pub weights: BTreeMap<String, u32>,
    pub dropped_authors: BTreeSet<String>,
    pub dropped_voices: BTreeSet<String>,
}

impl Default for Lens {
    fn default() -> Self {
        Self {
            voices: VoiceSelection::Both,
            basis: BasisSelection::Both,
            weights: BTreeMap::new(),
            dropped_authors: BTreeSet::new(),
            dropped_voices: BTreeSet::new(),
        }
    }
}

#[derive(Clone, Debug)]
pub struct Stance {
    pub node: String,
    pub author: String,
    pub voice: String,
    pub basis: BasisSelection,
    pub per_mille: u16,
    pub impression: bool,
}

impl Lens {
    fn weight(&self, identity: &str, stance: &Stance) -> Option<u32> {
        if self.dropped_authors.contains(&stance.author)
            || self.dropped_voices.iter().any(|voice| {
                voice == &stance.voice
                    || crate::read::same_judge_voice_for(identity, voice, &stance.voice)
            })
        {
            return None;
        }
        let agent = stance.voice.starts_with("agent:");
        if matches!(
            (self.voices, agent),
            (VoiceSelection::People, true) | (VoiceSelection::Agents, false)
        ) {
            return None;
        }
        if !matches!(
            (self.basis, stance.basis),
            (BasisSelection::Both, _)
                | (BasisSelection::Opinion, BasisSelection::Opinion)
                | (BasisSelection::Assessment, BasisSelection::Assessment)
        ) {
            return None;
        }
        let weight = self
            .weights
            .get(&stance.voice)
            .or_else(|| self.weights.get(&stance.author))
            .copied()
            .unwrap_or(1000);
        (weight > 0).then_some(weight)
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct RootAnswer {
    pub root: String,
    pub per_mille: u16,
    pub settled: bool,
    pub judge_disagrees: bool,
}

/// A report contains the per-node values too, for the map and inspect views.
#[derive(Clone, Debug, PartialEq)]
pub struct Report {
    pub nodes: BTreeMap<String, Credence>,
    pub roots: Vec<RootAnswer>,
}

fn judge_key(identity: &str, voice: &str) -> String {
    crate::read::labelled_judge_for(identity, voice).map_or_else(
        || format!("voice:{voice}"),
        |label| format!("label:{label}"),
    )
}

pub fn compute_for(
    identity: &str,
    node_ids: &BTreeSet<String>,
    roots: &BTreeSet<String>,
    arguments: &[Argument],
    stances: &[Stance],
    lens: &Lens,
    judge_voice: Option<&str>,
) -> Report {
    let mut grouped: BTreeMap<&str, Vec<(u16, u32)>> = BTreeMap::new();
    for stance in stances {
        if let Some(weight) = lens.weight(identity, stance) {
            grouped
                .entry(&stance.node)
                .or_default()
                .push((stance.per_mille, weight));
        }
    }
    let bases: BTreeMap<String, f64> = node_ids
        .iter()
        .map(|id| {
            (
                id.clone(),
                credence::base(grouped.get(id.as_str()).map_or(&[], Vec::as_slice)),
            )
        })
        .collect();
    let nodes = credence::solve(&bases, arguments);
    // A judge label is one judge across the claim and edge relay roles.
    let judge_keys: BTreeSet<String> = judge_voice
        .into_iter()
        .flat_map(|base| {
            stances
                .iter()
                .filter(move |stance| {
                    stance.impression
                        && (stance.voice == base
                            || crate::read::labelled_judge_for(identity, &stance.voice).is_some())
                        && lens.weight(identity, stance).is_some()
                })
                .map(|stance| judge_key(identity, &stance.voice))
        })
        .collect();
    let without_judge: BTreeMap<String, BTreeMap<String, Credence>> = judge_keys
        .iter()
        .map(|key| {
            let mut grouped: BTreeMap<&str, Vec<(u16, u32)>> = BTreeMap::new();
            for stance in stances {
                if !(stance.impression && judge_key(identity, &stance.voice) == *key)
                    && let Some(weight) = lens.weight(identity, stance)
                {
                    grouped
                        .entry(&stance.node)
                        .or_default()
                        .push((stance.per_mille, weight));
                }
            }
            let bases: BTreeMap<String, f64> = node_ids
                .iter()
                .map(|id| {
                    (
                        id.clone(),
                        credence::base(grouped.get(id.as_str()).map_or(&[], Vec::as_slice)),
                    )
                })
                .collect();
            (key.clone(), credence::solve(&bases, arguments))
        })
        .collect();
    let roots = roots
        .iter()
        .filter_map(|root| {
            let node = nodes.get(root)?;
            let judge_disagrees = judge_keys.iter().any(|key| {
                let judge = stances.iter().find(|stance| {
                    stance.node == *root
                        && judge_key(identity, &stance.voice) == *key
                        && stance.impression
                        && lens.weight(identity, stance).is_some()
                });
                judge
                    .zip(without_judge.get(key).and_then(|nodes| nodes.get(root)))
                    .is_some_and(|(judge, other)| {
                        (judge.per_mille > 500 && other.value < 0.5)
                            || (judge.per_mille < 500 && other.value > 0.5)
                    })
            });
            Some(RootAnswer {
                root: root.clone(),
                per_mille: credence::per_mille(node.value),
                settled: node.settled,
                judge_disagrees,
            })
        })
        .collect();
    Report { nodes, roots }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn compute(
        node_ids: &BTreeSet<String>,
        roots: &BTreeSet<String>,
        arguments: &[Argument],
        stances: &[Stance],
        lens: &Lens,
        judge_voice: Option<&str>,
    ) -> Report {
        compute_for(
            "local/deliberation",
            node_ids,
            roots,
            arguments,
            stances,
            lens,
            judge_voice,
        )
    }

    #[test]
    fn s583_r2_without_judge_and_mute_take_out_its_claim_and_edge_impressions() {
        let ids = BTreeSet::from(["root".into(), "source".into(), "link".into()]);
        let roots = BTreeSet::from(["root".into()]);
        let edges = [Argument {
            id: "link".into(),
            source: "source".into(),
            target: "root".into(),
            supports: true,
        }];
        let base = "agent:local/deliberation";
        let claim = format!("{base}/judge-claim/jev/judge/c1");
        let edge = format!("{base}/judge-edge/jev/judge/c1");
        let stances = [
            stance("root", "self", BasisSelection::Opinion, 100, false),
            stance("source", "self", BasisSelection::Opinion, 1000, false),
            stance("link", "self", BasisSelection::Opinion, 0, false),
            stance("root", &claim, BasisSelection::Assessment, 900, true),
            stance("link", &edge, BasisSelection::Assessment, 1000, true),
        ];
        let all = compute(&ids, &roots, &edges, &stances, &Lens::default(), Some(base));
        assert!(all.roots[0].judge_disagrees);
        let mut muted = Lens::default();
        muted.dropped_voices.insert(claim);
        let report = compute(&ids, &roots, &edges, &stances, &muted, Some(base));
        let none = compute(
            &ids,
            &roots,
            &edges,
            &stances[..3],
            &Lens::default(),
            Some(base),
        );
        assert_eq!(report.roots[0].per_mille, none.roots[0].per_mille);
    }

    fn stance(
        node: &str,
        voice: &str,
        basis: BasisSelection,
        value: u16,
        impression: bool,
    ) -> Stance {
        Stance {
            node: node.into(),
            author: voice.into(),
            voice: voice.into(),
            basis,
            per_mille: value,
            impression,
        }
    }

    #[test]
    fn s583_ac2_f_crd_6_each_judge_voice_compares_once_and_muting_is_local() {
        let ids = BTreeSet::from(["root".into()]);
        let base = "agent:local/deliberation";
        let high = format!("{base}/judge-claim/jev/judge/jev");
        let low = format!("{base}/judge-claim/jev/judge/caller");
        let stances = [
            stance("root", "self", BasisSelection::Opinion, 100, false),
            stance("root", &high, BasisSelection::Assessment, 900, true),
            stance("root", &low, BasisSelection::Assessment, 100, true),
        ];
        let all = compute(&ids, &ids, &[], &stances, &Lens::default(), Some(base));
        assert!(all.roots[0].judge_disagrees); // F-CRD-6: high judge differs from other voices.
        let mut muted = Lens::default();
        muted.dropped_voices.insert(high);
        let kept = compute(&ids, &ids, &[], &stances, &muted, Some(base));
        assert!(!kept.roots[0].judge_disagrees);
        assert_eq!(kept.roots[0].per_mille, 100);
    }

    #[test]
    fn regress_s269_judge_disagrees_ignores_non_impression_in_shared_voice() {
        let ids = BTreeSet::from(["root".into()]);
        let roots = ids.clone();
        let stances = [
            stance("root", "self", BasisSelection::Opinion, 100, false),
            stance("root", "agent:judge", BasisSelection::Assessment, 900, true),
            stance("root", "agent:judge", BasisSelection::Opinion, 1000, false),
        ];
        let report = compute(
            &ids,
            &roots,
            &[],
            &stances,
            &Lens::default(),
            Some("agent:judge"),
        );
        assert!(!report.roots[0].judge_disagrees);
    }

    #[test]
    fn f_crd_1_f_crd_6_ac1_answer_lenses_basis_and_judge_signal() {
        // F-CRD-1 (part) F-CRD-6: assertions below pin lens selection and judge disagreement.
        let ids = BTreeSet::from(["root".into(), "source".into(), "link".into()]);
        let roots = BTreeSet::from(["root".into()]);
        let edges = [Argument {
            id: "link".into(),
            source: "source".into(),
            target: "root".into(),
            supports: false,
        }];
        let stances = [
            stance("root", "self", BasisSelection::Opinion, 800, false),
            stance("root", "agent:judge", BasisSelection::Assessment, 900, true),
            stance("source", "self", BasisSelection::Opinion, 1000, false),
            stance("link", "self", BasisSelection::Opinion, 1000, false),
        ];
        let all = compute(
            &ids,
            &roots,
            &edges,
            &stances,
            &Lens::default(),
            Some("agent:judge"),
        );
        assert_eq!(all.roots[0].per_mille, 17); // .85 base, .99 × .99 attack
        assert!(all.roots[0].judge_disagrees);
        assert!(all.roots[0].settled);
        let people = Lens {
            voices: VoiceSelection::People,
            ..Lens::default()
        };
        assert_eq!(
            compute(&ids, &roots, &edges, &stances, &people, Some("agent:judge")).roots[0]
                .per_mille,
            16
        );
        let agents = Lens {
            voices: VoiceSelection::Agents,
            ..Lens::default()
        };
        assert_eq!(
            compute(&ids, &roots, &edges, &stances, &agents, Some("agent:judge")).roots[0]
                .per_mille,
            675
        );
        let opinion = Lens {
            basis: BasisSelection::Opinion,
            ..Lens::default()
        };
        assert_eq!(
            compute(
                &ids,
                &roots,
                &edges,
                &stances,
                &opinion,
                Some("agent:judge")
            )
            .roots[0]
                .per_mille,
            16
        );
        let assessment = Lens {
            basis: BasisSelection::Assessment,
            ..Lens::default()
        };
        assert_eq!(
            compute(
                &ids,
                &roots,
                &edges,
                &stances,
                &assessment,
                Some("agent:judge")
            )
            .roots[0]
                .per_mille,
            675
        );
    }
}
