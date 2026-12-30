//! Checked C4 map, answer, crux and inspection reads (TECHNICAL 2, 3, 5).
use std::collections::{BTreeMap, BTreeSet};

use crate::answer::{self, BasisSelection, VoiceSelection};
use crate::attitudes_agg::{self, Attitude as AggregateAttitude};
use crate::credence::{self, Argument as SolvedArgument};
use crate::exports::mods::deliberation::api::{
    Argument, AttitudeEntry, Bases, Crux, DeliberationRecord, Lens, MapNode, MapView, NodeDetail,
    NodeSway, Polarity, ResearchNode, RootCredence, SemanticsReading, Voices, WorkItem,
};
use crate::mods::attitudes::api::{self, Attitude};
use crate::{catalog, crux, jobs, open, transcript};

fn scoped_kind(identity: &str, name: &str) -> String {
    format!("{identity}#{name}")
}

fn selection(lens: &Lens) -> attitudes_agg::Lens {
    let voices = match lens.voices {
        Voices::People => attitudes_agg::Selection::People,
        Voices::Agents => attitudes_agg::Selection::Agents,
        Voices::Both => attitudes_agg::Selection::Both,
    };
    let basis = match lens.basis {
        Bases::Opinion => attitudes_agg::Basis::Opinion,
        Bases::Assessment => attitudes_agg::Basis::Assessment,
        Bases::Both => attitudes_agg::Basis::Both,
    };
    attitudes_agg::Lens {
        voices,
        basis,
        weights: BTreeMap::new(),
        dropped_authors: lens.dropped.iter().cloned().collect(),
    }
}

fn decode(value: &[u8]) -> Option<u16> {
    let bytes: [u8; 2] = value.try_into().ok()?;
    let number = u16::from_le_bytes(bytes);
    (number <= 1000).then_some(number)
}

fn attitude_lens(identity: &str, attitude: &Attitude, kind: &str, lens: &Lens) -> bool {
    if voice_dropped(identity, &attitude.voice, &lens.dropped) {
        return false;
    }
    let mapped = AggregateAttitude {
        id: attitude.id.clone(),
        author: attitude.author.clone(),
        voice: attitude.voice.clone(),
        basis: attitude.basis.clone(),
        subject: attitude.subject.clone(),
        subject_type: kind.to_string(),
        kind: attitude.kind.clone(),
        value: attitude.value.clone(),
    };
    selection(lens).weight(&mapped).is_some()
}

/// The judge an impression's provenance names (TECHNICAL 5): `caller:<identity>` for an outside
/// caller, `jev` for C8 Jev verdicts and the recorded demo judge.
fn impression_judge(source: &str) -> &str {
    source
        .split(';')
        .find_map(|field| field.strip_prefix("judge:"))
        .filter(|judge| judge.starts_with("caller:"))
        .unwrap_or("jev")
}

/// Parse only C1's labelled relay form, with the role immediately after the
/// capability identity's two segments (attitudes TECHNICAL 3, 5).
pub(crate) fn labelled_judge_for<'a>(identity: &str, voice: &'a str) -> Option<&'a str> {
    let prefix = format!("agent:{identity}/");
    let rest = voice.strip_prefix(&prefix)?;
    let mut parts = rest.split('/');
    let role = parts.next()?;
    let profile = parts.next()?;
    let marker = parts.next()?;
    let label = parts.next()?;
    (matches!(role, "judge-claim" | "judge-edge")
        && profile == "jev"
        && marker == "judge"
        && !label.is_empty()
        && parts.next().is_none())
    .then_some(label)
}

/// A judge owns a claim and an edge relay voice under the same checked label.
pub(crate) fn same_judge_voice_for(identity: &str, left: &str, right: &str) -> bool {
    labelled_judge_for(identity, left)
        .zip(labelled_judge_for(identity, right))
        .is_some_and(|(a, b)| a == b)
}

fn voice_dropped(identity: &str, voice: &str, dropped: &[String]) -> bool {
    dropped
        .iter()
        .any(|name| name == voice || same_judge_voice_for(identity, name, voice))
}

fn judge_for_attitude(identity: &str, attitude: &Attitude, judges: &[String]) -> Option<String> {
    if let Some(label) = labelled_judge_for(identity, &attitude.voice) {
        if label == "jev" && judges.iter().any(|judge| judge == "jev") {
            return Some("jev".into());
        }
        return judges
            .iter()
            .find(|judge| {
                judge
                    .strip_prefix("caller:")
                    .is_some_and(|identity| crate::judge::label_for_caller(identity) == label)
            })
            .cloned();
    }
    if attitude.voice.starts_with(&format!("agent:{identity}/"))
        && attitude.voice != format!("agent:{identity}/demo-judge-claim/jev")
    {
        return None;
    }
    let judge = impression_judge(&attitude.prov.source);
    judges
        .iter()
        .any(|enabled| enabled == judge)
        .then(|| judge.into())
}

/// A labelled C1 relay is the current value for its judge even while the
/// older direct or recorded voice remains current as a separate C1 key.
fn labelled_impression_keys(
    identity: &str,
    current: &[Attitude],
    impression_kind: &str,
    judges: &[String],
) -> BTreeSet<(String, String)> {
    current
        .iter()
        .filter(|a| a.kind == impression_kind && labelled_judge_for(identity, &a.voice).is_some())
        .filter_map(|a| Some((a.subject.clone(), judge_for_attitude(identity, a, judges)?)))
        .collect()
}

fn superseded_legacy(
    identity: &str,
    attitude: &Attitude,
    impression_kind: &str,
    judges: &[String],
    labelled: &BTreeSet<(String, String)>,
) -> bool {
    attitude.kind == impression_kind
        && labelled_judge_for(identity, &attitude.voice).is_none()
        && judge_for_attitude(identity, attitude, judges)
            .is_some_and(|judge| labelled.contains(&(attitude.subject.clone(), judge)))
}

fn visible_impression(
    identity: &str,
    attitude: &Attitude,
    current: &[Attitude],
    kind: &str,
    lens: &Lens,
    governances: &[jobs::View],
) -> bool {
    !voice_dropped(identity, &attitude.voice, &lens.dropped)
        && governances.iter().all(|view| {
            let labelled = labelled_impression_keys(identity, current, kind, &view.judges);
            !superseded_legacy(identity, attitude, kind, &view.judges, &labelled)
                && judge_for_attitude(identity, attitude, &view.judges).is_some()
                && !voice_dropped(identity, &attitude.voice, &view.muted)
        })
}

fn inspection_participant(governances: &[jobs::View]) -> &str {
    if governances.len() == 1 {
        &governances[0].creator
    } else {
        "multiple-questions"
    }
}

fn missing_judge_impression(
    identity: &str,
    current: &[Attitude],
    physical: &str,
    judges: &[String],
) -> bool {
    judges.iter().any(|judge| {
        !current.iter().any(|attitude| {
            attitude.subject == physical
                && attitude.kind == scoped_kind(identity, "deliberation.impression")
                && judge_for_attitude(identity, attitude, judges).as_ref() == Some(judge)
        })
    })
}

fn counted_stances(
    identity: &str,
    current: &[Attitude],
    kinds: (&str, &str),
    active: &BTreeSet<String>,
    lens: &Lens,
    judges: &[String],
    mut resolve: impl FnMut(&str) -> Option<String>,
) -> Vec<answer::Stance> {
    let (stance_kind, impression_kind) = kinds;
    let labelled = labelled_impression_keys(identity, current, impression_kind, judges);
    current
        .iter()
        .filter(|a| a.kind == stance_kind || a.kind == impression_kind)
        .filter(|a| !superseded_legacy(identity, a, impression_kind, judges, &labelled))
        .filter_map(|a| {
            let node = resolve(&a.subject)?;
            if !active.contains(&node) || !attitude_lens(identity, a, &node, lens) {
                return None;
            }
            if a.kind == impression_kind && judge_for_attitude(identity, a, judges).is_none() {
                return None;
            }
            Some(answer::Stance {
                node,
                author: a.author.clone(),
                voice: a.voice.clone(),
                basis: if a.basis == "assessment" {
                    BasisSelection::Assessment
                } else {
                    BasisSelection::Opinion
                },
                per_mille: decode(&a.value)?,
                impression: a.kind == impression_kind,
            })
        })
        .collect()
}

struct Computed {
    identity: String,
    question: String,
    roots: Vec<String>,
    subjects: BTreeMap<String, open::SubjectEntry>,
    current: Vec<Attitude>,
    drafts: Vec<Attitude>,
    raised: BTreeSet<String>,
    active: BTreeSet<String>,
    arguments: Vec<SolvedArgument>,
    report: answer::Report,
}

async fn computed(
    identity: &str,
    space: &str,
    question: &str,
    lens: &Lens,
) -> Result<Computed, String> {
    open::declare().await?;
    let governance = jobs::view(space, question)?;
    let mut effective_lens = lens.clone();
    effective_lens.dropped.extend(governance.muted.clone());
    let snapshot = open::snapshot(space)?;
    let row = snapshot
        .questions
        .iter()
        .find(|row| row.question_id == question)
        .ok_or("question_missing")?;
    let subjects: BTreeMap<_, _> = snapshot
        .subjects
        .into_iter()
        .map(|row| (row.public_id.clone(), row))
        .collect();
    let physical_ids = subjects
        .values()
        .map(|row| row.physical_id.clone())
        .collect::<Vec<_>>();
    let kinds = [
        "deliberation.raise",
        "deliberation.stance",
        "deliberation.impression",
    ]
    .iter()
    .map(|kind| scoped_kind(identity, kind))
    .collect::<Vec<_>>();
    let current = api::current(
        (space).to_owned(),
        kinds.to_vec(),
        (Some(&physical_ids)).map(|v| v.to_vec()),
    )
    .await?;
    let drafts = api::drafts((space).to_owned()).await?;
    let raised_physical = current
        .iter()
        .filter(|a| a.kind == kinds[0])
        .map(|a| a.subject.as_str())
        .collect::<BTreeSet<_>>();
    let raised = subjects
        .values()
        .filter(|s| raised_physical.contains(s.physical_id.as_str()))
        .map(|s| s.public_id.clone())
        .collect::<BTreeSet<_>>();
    let active = active_raised_nodes(&subjects, &row.root_ids, &raised);
    let mut arguments = Vec::new();
    for id in &active {
        if let Some(edge) = subjects.get(id).filter(|s| s.kind == "deliberation.edge")
            && let (Some(source), Some(target), Some(polarity)) =
                (&edge.source, &edge.target, &edge.polarity)
            && active.contains(source)
            && active.contains(target)
        {
            arguments.push(SolvedArgument {
                id: id.clone(),
                source: source.clone(),
                target: target.clone(),
                supports: polarity == "support",
            });
        }
    }
    let stances = counted_stances(
        identity,
        &current,
        (&kinds[1], &kinds[2]),
        &active,
        &effective_lens,
        &governance.judges,
        |subject| open::public_for(space, subject).ok().flatten(),
    );
    let judge_voice = format!("agent:{identity}");
    let answer_lens = answer::Lens {
        voices: match effective_lens.voices {
            Voices::People => VoiceSelection::People,
            Voices::Agents => VoiceSelection::Agents,
            Voices::Both => VoiceSelection::Both,
        },
        basis: match effective_lens.basis {
            Bases::Opinion => BasisSelection::Opinion,
            Bases::Assessment => BasisSelection::Assessment,
            Bases::Both => BasisSelection::Both,
        },
        dropped_authors: effective_lens.dropped.iter().cloned().collect(),
        dropped_voices: effective_lens.dropped.iter().cloned().collect(),
        ..answer::Lens::default()
    };
    let report = answer::compute_for(
        identity,
        &active,
        &row.root_ids.iter().cloned().collect(),
        &arguments,
        &stances,
        &answer_lens,
        Some(&judge_voice),
    );
    Ok(Computed {
        identity: identity.to_owned(),
        question: question.to_string(),
        roots: row.root_ids.clone(),
        subjects,
        current,
        drafts,
        raised,
        active,
        arguments,
        report,
    })
}

fn active_raised_nodes(
    subjects: &BTreeMap<String, open::SubjectEntry>,
    roots: &[String],
    raised: &BTreeSet<String>,
) -> BTreeSet<String> {
    let mut active = roots.iter().cloned().collect::<BTreeSet<_>>();
    loop {
        let before = active.len();
        for edge in subjects
            .values()
            .filter(|s| s.kind == "deliberation.edge" && raised.contains(&s.public_id))
        {
            if edge
                .target
                .as_ref()
                .is_some_and(|target| active.contains(target))
            {
                active.insert(edge.public_id.clone());
                if let Some(source) = &edge.source
                    && (raised.contains(source) || roots.contains(source))
                {
                    active.insert(source.clone());
                }
            }
        }
        if active.len() == before {
            break;
        }
    }
    active
}

pub(crate) fn list(space: &str) -> Result<Vec<DeliberationRecord>, String> {
    crate::installed_identity()?;
    let snapshot = open::snapshot(space)?;
    snapshot
        .questions
        .iter()
        .map(|q| {
            let job = jobs::view(space, &q.question_id)?;
            Ok(DeliberationRecord {
                id: q.question_id.clone(),
                subject: q.subject_id.clone(),
                title: q.title.clone(),
                roots: q.root_ids.clone(),
                creator: job.creator,
                state: job.state,
                budget: job.budget,
            })
        })
        .collect()
}

pub(crate) async fn map(space: &str, question: &str, lens: &Lens) -> Result<MapView, String> {
    let identity = crate::installed_identity()?;
    let data = computed(&identity, space, question, lens).await?;
    let mut nodes = Vec::new();
    for id in &data.active {
        let subject = data.subjects.get(id);
        let text = if let Some(s) = subject {
            s.title.clone()
        } else {
            api::get(open::physical(space, id)?.to_owned())
                .await?
                .ok_or("subject_missing")?
                .title
        };
        let kind = if subject.is_some_and(|s| s.kind == "deliberation.edge") {
            "edge"
        } else {
            "claim"
        };
        let credence = data.report.nodes.get(id).ok_or("node_missing")?;
        nodes.push(MapNode {
            id: id.clone(),
            text,
            kind: kind.into(),
            polarity: subject.and_then(|s| s.polarity.as_deref()).map(|p| {
                if p == "support" {
                    Polarity::Support
                } else {
                    Polarity::Attack
                }
            }),
            source: subject.and_then(|s| s.source.clone()),
            target: subject.and_then(|s| s.target.clone()),
            credence: credence::per_mille(credence.value),
            settled: credence.settled,
            raised: data.raised.contains(id),
        });
    }
    Ok(MapView {
        question: data.question,
        nodes,
    })
}

fn catalog_readings(data: &Computed) -> Option<BTreeMap<String, catalog::Reading>> {
    let bases = data
        .report
        .nodes
        .iter()
        .map(|(id, c)| (id.clone(), c.base))
        .collect();
    let dfquad = data
        .report
        .nodes
        .iter()
        .map(|(id, c)| (id.clone(), c.value))
        .collect();
    catalog::solve(&bases, &data.arguments, &dfquad)
}

pub(crate) async fn answer(
    space: &str,
    question: &str,
    lens: &Lens,
    semantics: Option<&str>,
) -> Result<Vec<RootCredence>, String> {
    let identity = crate::installed_identity()?;
    let layer = semantics.unwrap_or("dfquad-1");
    if layer != "dfquad-1" && !catalog::LAYERS.contains(&layer) {
        return Err("unsupported_semantics".into());
    }
    answer_from(computed(&identity, space, question, lens).await?, layer)
}

/// The answer under one supported layer; a cyclic map has no catalog layer (F-CRD-7).
fn answer_from(data: Computed, layer: &str) -> Result<Vec<RootCredence>, String> {
    let catalog = if layer == "dfquad-1" {
        None
    } else {
        Some(catalog_readings(&data).ok_or("semantics_unavailable")?)
    };
    Ok(data
        .report
        .roots
        .into_iter()
        .map(|root| RootCredence {
            per_mille: catalog.as_ref().map_or(root.per_mille, |values| {
                credence::per_mille(values[&root.root].values[layer])
            }),
            root: root.root,
            semantics: layer.into(),
            settled: root.settled,
            judge_disagrees: if layer == "dfquad-1" {
                root.judge_disagrees
            } else {
                false
            },
        })
        .collect())
}

/// F-CRD-7 and F-CRD-8: all active nodes under one lens. Cyclic catalog
/// layers have absent values, while the default DF-QuAD reading remains.
pub(crate) async fn research(
    space: &str,
    question: &str,
    lens: &Lens,
) -> Result<Vec<ResearchNode>, String> {
    let identity = crate::installed_identity()?;
    let data = computed(&identity, space, question, lens).await?;
    Ok(research_rows(&data))
}

fn research_rows(data: &Computed) -> Vec<ResearchNode> {
    let catalog = catalog_readings(data);
    data.report
        .nodes
        .iter()
        .map(|(id, dfquad)| {
            let reading = catalog.as_ref().and_then(|values| values.get(id));
            let mut readings = vec![SemanticsReading {
                semantics: "dfquad-1".into(),
                per_mille: Some(credence::per_mille(dfquad.value)),
            }];
            readings.extend(catalog::LAYERS.into_iter().map(|layer| SemanticsReading {
                semantics: layer.into(),
                per_mille: reading.map(|row| credence::per_mille(row.values[layer])),
            }));
            ResearchNode {
                node: id.clone(),
                readings,
                consensus: reading.map(|row| credence::per_mille(row.consensus)),
                spread_low: reading.map(|row| credence::per_mille(row.low)),
                spread_high: reading.map(|row| credence::per_mille(row.high)),
            }
        })
        .collect()
}

pub(crate) async fn cruxes(space: &str, question: &str, lens: &Lens) -> Result<Vec<Crux>, String> {
    let identity = crate::installed_identity()?;
    let data = computed(&identity, space, question, lens).await?;
    let bases = data
        .report
        .nodes
        .iter()
        .map(|(id, c)| (id.clone(), c.base))
        .collect();
    Ok(crux::top_three(&bases, &data.arguments, &data.roots)
        .into_iter()
        .map(|c| Crux {
            node: c.node,
            voi: c.voi,
            sway: c.sway,
        })
        .collect())
}

/// Every node's VoI under the lens `both` and the claim nodes used besides the
/// positions: the reads the exploration plan needs (TECHNICAL 4, F-SHW-D5).
pub(crate) async fn exploration_reads(
    space: &str,
    question: &str,
) -> Result<(BTreeMap<String, f64>, u32), String> {
    let identity = crate::installed_identity()?;
    let lens = Lens {
        voices: Voices::Both,
        basis: Bases::Both,
        dropped: vec![],
    };
    let data = computed(&identity, space, question, &lens).await?;
    let bases = data
        .report
        .nodes
        .iter()
        .map(|(id, c)| (id.clone(), c.base))
        .collect();
    let voi = crux::rank(&bases, &data.arguments, &data.roots)
        .into_iter()
        .map(|r| (r.node, r.voi))
        .collect();
    let claims = data
        .active
        .iter()
        .filter(|id| !data.roots.contains(id))
        .filter(|id| {
            data.subjects
                .get(*id)
                .is_none_or(|s| s.kind != "deliberation.edge")
        })
        .count();
    Ok((voi, u32::try_from(claims).unwrap_or(u32::MAX)))
}

/// The nodes among `nodes` that a person raised or took a stance on, from their C1 history and
/// the space's drafts in a non-agent voice (F-EXP-4).
pub(crate) async fn person_touched(
    space: &str,
    nodes: &[String],
) -> Result<BTreeSet<String>, String> {
    let identity = crate::installed_identity()?;
    if nodes.is_empty() {
        return Ok(BTreeSet::new());
    }
    let physical = nodes
        .iter()
        .map(|node| Ok((node.clone(), open::physical(space, node)?)))
        .collect::<Result<Vec<_>, String>>()?;
    let raise = scoped_kind(&identity, "deliberation.raise");
    let stance = scoped_kind(&identity, "deliberation.stance");
    let history = api::history(
        (space).to_owned(),
        [raise.clone(), stance.clone()].to_vec(),
        (Some(&physical.iter().map(|(_, p)| p.clone()).collect::<Vec<_>>())).map(|v| v.to_vec()),
    )
    .await?;
    let drafts = api::drafts((space).to_owned()).await?;
    Ok(physical
        .into_iter()
        .filter(|(_, p)| {
            let entries = history
                .iter()
                .map(|entry| &entry.attitude)
                .filter(|a| a.subject == *p)
                .collect::<Vec<_>>();
            let sources = entries
                .iter()
                .filter(|a| a.kind == raise)
                .map(|a| a.prov.source.as_str())
                .collect::<Vec<_>>();
            let voices = entries
                .iter()
                .filter(|a| a.kind == stance)
                .map(|a| a.voice.as_str())
                .collect::<Vec<_>>();
            let pending = drafts
                .iter()
                .filter(|a| a.subject == *p && a.kind == stance)
                .map(|a| a.voice.as_str())
                .collect::<Vec<_>>();
            crate::round::person_touched(&sources, &voices, &pending)
        })
        .map(|(node, _)| node)
        .collect())
}

/// Whether `node` is in the question's map (any lens that keeps every raised node).
pub(crate) async fn in_map(space: &str, question: &str, node: &str) -> Result<bool, String> {
    let identity = crate::installed_identity()?;
    let lens = Lens {
        voices: Voices::Both,
        basis: Bases::Both,
        dropped: vec![],
    };
    Ok(node_in_map(
        &computed(&identity, space, question, &lens).await?,
        node,
    ))
}

/// Raised graph membership without stances, drafts, or credence (F-ROL-3).
pub(crate) async fn raised_in_map(space: &str, question: &str, node: &str) -> Result<bool, String> {
    let identity = crate::installed_identity()?;
    open::declare().await?;
    let snapshot = open::snapshot(space)?;
    let row = snapshot
        .questions
        .iter()
        .find(|row| row.question_id == question)
        .ok_or("question_missing")?;
    let subjects: BTreeMap<_, _> = snapshot
        .subjects
        .into_iter()
        .map(|subject| (subject.public_id.clone(), subject))
        .collect();
    let physical_ids = subjects
        .values()
        .map(|subject| subject.physical_id.clone())
        .collect();
    let current = api::current(
        space.to_owned(),
        vec![scoped_kind(&identity, "deliberation.raise")],
        Some(physical_ids),
    )
    .await?;
    let raised_physical = current
        .iter()
        .map(|attitude| attitude.subject.as_str())
        .collect::<BTreeSet<_>>();
    let raised = subjects
        .values()
        .filter(|subject| raised_physical.contains(subject.physical_id.as_str()))
        .map(|subject| subject.public_id.clone())
        .collect();
    Ok(active_raised_nodes(&subjects, &row.root_ids, &raised).contains(node))
}

/// The decision of [`in_map`]: the node is in the question's active set (F-MAP-1).
fn node_in_map(data: &Computed, node: &str) -> bool {
    data.active.contains(node)
}

/// A stance as the worklist sees it: the node it is on and whose voice it is.
struct Held<'a> {
    node: &'a str,
    voice: &'a str,
    draft: bool,
}

/// Whether the reader has a current or pending stance on `node` (F-WLS-1).
fn reader_has_stance(held: &[Held], node: &str) -> bool {
    held.iter()
        .any(|h| h.node == node && (h.draft || h.voice == "self"))
}

/// Whether any person (a voice that is not an agent's) has a current stance on `node` (F-WLS-1).
fn person_has_stance(held: &[Held], node: &str) -> bool {
    held.iter()
        .any(|h| h.node == node && !h.draft && !h.voice.starts_with("agent:"))
}

/// The per-mille pair of one ranked node (TECHNICAL 3, F-SHW-D4).
fn sway_of(ranked: crux::Ranked) -> NodeSway {
    NodeSway {
        node: ranked.node,
        root: ranked.root,
        voi: if ranked.voi.is_finite() {
            ranked.voi
        } else {
            0.0
        },
        if_true: credence::per_mille(ranked.if_true),
        if_false: credence::per_mille(ranked.if_false),
    }
}

pub(crate) async fn sways(
    space: &str,
    question: &str,
    lens: &Lens,
) -> Result<Vec<NodeSway>, String> {
    let identity = crate::installed_identity()?;
    let data = computed(&identity, space, question, lens).await?;
    let bases = data
        .report
        .nodes
        .iter()
        .map(|(id, c)| (id.clone(), c.base))
        .collect();
    let mut out = crux::rank(&bases, &data.arguments, &data.roots)
        .into_iter()
        .map(sway_of)
        .collect::<Vec<_>>();
    out.sort_by(|a, b| a.node.cmp(&b.node));
    Ok(out)
}

pub(crate) async fn worklist(
    space: &str,
    question: &str,
    lens: &Lens,
) -> Result<Vec<WorkItem>, String> {
    let identity = crate::installed_identity()?;
    let data = computed(&identity, space, question, lens).await?;
    let bases = data
        .report
        .nodes
        .iter()
        .map(|(id, c)| (id.clone(), c.base))
        .collect();
    let governance = jobs::view(space, question)?;
    let stance_kind = scoped_kind(&identity, "deliberation.stance");
    let held = data
        .current
        .iter()
        .map(|a| (a, false))
        .chain(data.drafts.iter().map(|a| (a, true)))
        .filter(|(a, _)| a.kind == stance_kind)
        .map(|(a, draft)| Held {
            node: a.subject.as_str(),
            voice: a.voice.as_str(),
            draft,
        })
        .collect::<Vec<_>>();
    let mut items = crux::top_three(&bases, &data.arguments, &data.roots)
        .into_iter()
        .filter(|c| {
            open::physical(space, &c.node)
                .map_or(true, |physical| !reader_has_stance(&held, &physical))
        })
        .map(|c| WorkItem {
            kind: "crux".into(),
            node: c.node,
            priority: c.voi,
            detail: format!("sway {:+.3}", c.sway),
        })
        .collect::<Vec<_>>();
    for id in &data.active {
        let physical = open::physical(space, id)?;
        if !person_has_stance(&held, &physical) {
            items.push(WorkItem {
                kind: "stance".into(),
                node: id.clone(),
                priority: 0.0,
                detail: "No current stance".into(),
            });
        }
        if missing_judge_impression(&identity, &data.current, &physical, &governance.judges) {
            items.push(WorkItem {
                kind: "impression".into(),
                node: id.clone(),
                priority: 1.0,
                detail: "Judge not available".into(),
            });
        }
    }
    for draft in &data.drafts {
        if let Some(node) = open::public_for(space, &draft.subject)?
            && data.active.contains(&node)
        {
            items.push(WorkItem {
                kind: "confirm".into(),
                node,
                priority: 1.0,
                detail: "Confirm this draft on the attitudes page".into(),
            });
        }
    }
    for issue in crate::runner::issues(space, question)? {
        items.push(WorkItem {
            kind: "failure".into(),
            node: question.into(),
            priority: 0.0,
            detail: issue,
        });
    }
    Ok(items)
}

pub(crate) async fn inspect(space: &str, node: &str, lens: &Lens) -> Result<NodeDetail, String> {
    let identity = crate::installed_identity()?;
    let snapshot = open::snapshot(space)?;
    let mut data = None;
    let mut governances = Vec::new();
    for row in &snapshot.questions {
        let candidate = computed(&identity, space, &row.question_id, lens).await?;
        if candidate.active.contains(node) {
            governances.push(jobs::view(space, &row.question_id)?);
            if data.is_none() {
                data = Some(candidate);
            }
        }
    }
    let Some(data) = data else {
        return inspect_transcript(&identity, space, node).await;
    };
    inspect_data(space, node, lens, &data, &governances).await
}

pub(crate) async fn inspect_question(
    space: &str,
    question: &str,
    node: &str,
    lens: &Lens,
) -> Result<NodeDetail, String> {
    let identity = crate::installed_identity()?;
    let data = computed(&identity, space, question, lens).await?;
    if !data.active.contains(node) {
        return inspect_transcript(&identity, space, node).await;
    }
    inspect_data(space, node, lens, &data, &[jobs::view(space, question)?]).await
}

async fn inspect_data(
    space: &str,
    node: &str,
    lens: &Lens,
    data: &Computed,
    governances: &[jobs::View],
) -> Result<NodeDetail, String> {
    let identity = &data.identity;
    let raise_kind = scoped_kind(identity, "deliberation.raise");
    let stance_kind = scoped_kind(identity, "deliberation.stance");
    let impression_kind = scoped_kind(identity, "deliberation.impression");
    let governance = &governances[0];
    let physical = open::physical(space, node)?;
    let entries = data
        .current
        .iter()
        .chain(data.drafts.iter())
        .filter(|a| {
            a.subject == physical
                && (a.kind == raise_kind
                    || a.kind == stance_kind
                    || a.kind == impression_kind)
        })
        .filter(|a| {
            let is_impression = a.kind == impression_kind;
            !is_impression
                || visible_impression(identity, a, &data.current, &impression_kind, lens, governances)
        })
        .map(|a| {
            let source = if a.kind == impression_kind
                && a.prov.source.starts_with("relay:")
                && let Some(judge) = judge_for_attitude(identity, a, &governance.judges)
            {
                let outside = if a.prov.source.ends_with(":outside-knowledge") {
                    ";outside-knowledge"
                } else {
                    ""
                };
                format!(
                    "resolved-from-governance;operation:impression;judge:{judge};participant:{};{}{outside}",
                    inspection_participant(governances), a.prov.source
                )
            } else {
                a.prov.source.clone()
            };
            AttitudeEntry {
                author: a.author.clone(),
                voice: a.voice.clone(),
                kind: a.kind.clone(),
                per_mille: decode(&a.value).unwrap_or(500),
                basis: a.basis.clone(),
                state: a.state.clone(),
                provenance: format!("{}:{}:{}", a.prov.capability, a.prov.space, source),
            }
        })
        .collect();
    let arguments = data
        .arguments
        .iter()
        .filter(|a| a.target == node)
        .filter_map(|a| {
            let edge = data.report.nodes.get(&a.id)?;
            let source = data.report.nodes.get(&a.source)?;
            Some(Argument {
                edge: a.id.clone(),
                source: a.source.clone(),
                polarity: if a.supports {
                    Polarity::Support
                } else {
                    Polarity::Attack
                },
                weight: edge.value * source.value,
            })
        })
        .collect();
    let c = data.report.nodes.get(node).ok_or("node_missing")?;
    Ok(NodeDetail {
        id: node.into(),
        base: credence::per_mille(c.base),
        credence: credence::per_mille(c.value),
        settled: c.settled,
        semantics: "dfquad-1".into(),
        entries,
        arguments,
    })
}

async fn inspect_transcript(identity: &str, space: &str, node: &str) -> Result<NodeDetail, String> {
    if !transcript::contains(space, node)? {
        return Err("node_not_in_map".into());
    }
    open::declare().await?;
    let physical = open::physical(space, node)?;
    let kinds =
        ["deliberation.raise", "deliberation.stance"].map(|kind| scoped_kind(identity, kind));
    let current = api::current(
        (space).to_owned(),
        kinds.to_vec(),
        (Some(std::slice::from_ref(&physical))).map(|v| v.to_vec()),
    )
    .await?;
    let drafts = api::drafts((space).to_owned()).await?;
    let entries = current
        .iter()
        .chain(drafts.iter())
        .filter(|attitude| attitude.subject == physical && kinds.contains(&attitude.kind))
        .map(|attitude| AttitudeEntry {
            author: attitude.author.clone(),
            voice: attitude.voice.clone(),
            kind: attitude.kind.clone(),
            per_mille: decode(&attitude.value).unwrap_or(500),
            basis: attitude.basis.clone(),
            state: attitude.state.clone(),
            provenance: format!(
                "{}:{}:{}",
                attitude.prov.capability, attitude.prov.space, attitude.prov.source,
            ),
        })
        .collect();
    Ok(NodeDetail {
        id: node.into(),
        base: 500,
        credence: 500,
        settled: true,
        semantics: "dfquad-1".into(),
        entries,
        arguments: Vec::new(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn owned_kind(name: &str) -> String {
        scoped_kind(TEST_IDENTITY, name)
    }
    fn labelled_judge(voice: &str) -> Option<&str> {
        labelled_judge_for(TEST_IDENTITY, voice)
    }

    #[test]
    fn s651_r0b_every_public_read_refuses_failed_identity() {
        fn refused<T>(result: Result<T, String>) {
            assert_eq!(result.err().as_deref(), Some("self_identity:unavailable"));
        }
        let lens = Lens {
            voices: Voices::Both,
            basis: Bases::Both,
            dropped: vec![],
        };
        crate::with_identity_failure(|| {
            refused(list("space"));
            refused(futures::executor::block_on(map("space", "question", &lens)));
            refused(futures::executor::block_on(answer(
                "space", "question", &lens, None,
            )));
            refused(futures::executor::block_on(research(
                "space", "question", &lens,
            )));
            refused(futures::executor::block_on(cruxes(
                "space", "question", &lens,
            )));
            refused(futures::executor::block_on(exploration_reads(
                "space", "question",
            )));
            refused(futures::executor::block_on(person_touched("space", &[])));
            refused(futures::executor::block_on(in_map(
                "space", "question", "node",
            )));
            refused(futures::executor::block_on(raised_in_map(
                "space", "question", "node",
            )));
            refused(futures::executor::block_on(sways(
                "space", "question", &lens,
            )));
            refused(futures::executor::block_on(worklist(
                "space", "question", &lens,
            )));
            refused(futures::executor::block_on(inspect("space", "node", &lens)));
            refused(futures::executor::block_on(inspect_question(
                "space", "question", "node", &lens,
            )));
        });
    }

    const TEST_IDENTITY: &str = "local/deliberation";
    fn judge_for_attitude(attitude: &Attitude, judges: &[String]) -> Option<String> {
        super::judge_for_attitude(TEST_IDENTITY, attitude, judges)
    }
    fn missing_judge_impression(current: &[Attitude], physical: &str, judges: &[String]) -> bool {
        super::missing_judge_impression(TEST_IDENTITY, current, physical, judges)
    }
    fn visible_impression(
        attitude: &Attitude,
        current: &[Attitude],
        kind: &str,
        lens: &Lens,
        governances: &[jobs::View],
    ) -> bool {
        super::visible_impression(TEST_IDENTITY, attitude, current, kind, lens, governances)
    }
    fn counted_stances(
        current: &[Attitude],
        stance_kind: &str,
        impression_kind: &str,
        active: &BTreeSet<String>,
        lens: &Lens,
        judges: &[String],
        resolve: impl FnMut(&str) -> Option<String>,
    ) -> Vec<answer::Stance> {
        super::counted_stances(
            TEST_IDENTITY,
            current,
            (stance_kind, impression_kind),
            active,
            lens,
            judges,
            resolve,
        )
    }

    #[test]
    fn s651_ac1_published_judges_are_distinct_and_local_voice_stays_valid() {
        // F-JDG-4, F-CRD-6: a labelled judge is accepted only beneath this installed owner.
        let label = crate::judge::label_for_caller("local/alpha");
        let published = format!("agent:publisher-key/deliberation/judge-claim/jev/judge/{label}");
        let local = format!("agent:local/deliberation/judge-claim/jev/judge/{label}");
        assert_eq!(
            labelled_judge_for("publisher-key/deliberation", &published),
            Some(label.as_str())
        );
        assert_eq!(
            labelled_judge_for("publisher-key/deliberation", &local),
            None
        );
        assert_eq!(
            labelled_judge_for("local/deliberation", &local),
            Some(label.as_str())
        );
    }

    fn s586_view(creator: &str, judges: &[&str], muted: &[&str]) -> jobs::View {
        jobs::View {
            creator: creator.into(),
            state: "exploring".into(),
            budget: crate::exports::mods::deliberation::api::Budget {
                claims: 60,
                rounds: 1,
            },
            roles: vec![],
            judges: judges.iter().map(|value| (*value).into()).collect(),
            muted: muted.iter().map(|value| (*value).into()).collect(),
            steers: BTreeMap::new(),
        }
    }

    #[test]
    fn regress_s586_unscoped_inspect_filters_legacy_and_each_view() {
        let mut legacy = s369_attitude("deliberation.impression", "p-root", 900);
        legacy.voice = format!("agent:{}", "local/deliberation");
        legacy.prov.source = "caller:local/alpha;operation:impression;judge:caller:local/alpha;participant:page;model:m".into();
        let mut labelled = legacy.clone();
        labelled.id = "a-new".into();
        labelled.voice = format!(
            "agent:{}/judge-claim/jev/judge/{}",
            "local/deliberation",
            crate::judge::label_for_caller("local/alpha")
        );
        labelled.prov.source = "relay:outside:x".into();
        let a = s586_view("alice", &["caller:local/alpha"], &[]);
        let b = s586_view("bob", &["caller:local/alpha"], &[]);
        let kind = owned_kind("deliberation.impression");
        assert!(!visible_impression(
            &legacy,
            &[legacy.clone(), labelled.clone()],
            &kind,
            &s369_both(),
            &[a, b]
        ));
        assert!(visible_impression(
            &legacy,
            &[legacy.clone()],
            &kind,
            &s369_both(),
            &[s586_view("alice", &["caller:local/alpha"], &[])]
        ));
        let mut second_view_legacy = legacy.clone();
        second_view_legacy.prov.source = "caller:local/beta;operation:impression;judge:caller:local/beta;participant:page;model:m".into();
        assert!(visible_impression(
            &second_view_legacy,
            &[second_view_legacy.clone(), labelled.clone()],
            &kind,
            &s369_both(),
            &[s586_view("alice", &["caller:local/beta"], &[])]
        ));
        assert!(!visible_impression(
            &second_view_legacy,
            &[second_view_legacy.clone(), labelled.clone()],
            &kind,
            &s369_both(),
            &[
                s586_view("alice", &["caller:local/beta"], &[]),
                s586_view("bob", &["caller:local/alpha"], &[]),
            ]
        ));
        assert!(!visible_impression(
            &labelled,
            &[labelled.clone()],
            &kind,
            &s369_both(),
            &[
                s586_view("alice", &["caller:local/alpha"], &[]),
                s586_view("bob", &["caller:local/alpha"], &[&labelled.voice]),
            ]
        ));
        assert_eq!(
            inspection_participant(&[s586_view("alice", &["jev"], &[])]),
            "alice"
        );
        assert_eq!(
            inspection_participant(&[
                s586_view("alice", &["jev"], &[]),
                s586_view("bob", &["jev"], &[]),
            ]),
            "multiple-questions"
        );
    }

    #[test]
    fn s365_ac1_f_crd_7_research_rows_show_catalog_and_cycle_absence() {
        let active = ["root".to_string()].into();
        let roots = ["root".to_string()].into();
        let report = answer::compute_for(
            TEST_IDENTITY,
            &active,
            &roots,
            &[],
            &[],
            &answer::Lens::default(),
            None,
        );
        let mut data = Computed {
            identity: TEST_IDENTITY.into(),
            question: "q".into(),
            roots: vec!["root".into()],
            subjects: BTreeMap::new(),
            current: vec![],
            drafts: vec![],
            raised: BTreeSet::new(),
            active,
            arguments: vec![],
            report,
        };
        let rows = research_rows(&data);
        assert_eq!(rows.len(), 1);
        assert_eq!(
            rows[0]
                .readings
                .iter()
                .map(|r| r.semantics.as_str())
                .collect::<Vec<_>>(),
            ["dfquad-1", "wlo", "jnb", "woe", "glo", "euler", "qe", "mlp"]
        ); // F-CRD-7
        assert!(rows[0].readings.iter().all(|r| r.per_mille == Some(500)));
        assert_eq!(
            (rows[0].consensus, rows[0].spread_low, rows[0].spread_high),
            (Some(500), Some(500), Some(500))
        );
        data.arguments.push(SolvedArgument {
            id: "root".into(),
            source: "root".into(),
            target: "root".into(),
            supports: true,
        });
        let cyclic = research_rows(&data);
        assert_eq!(cyclic[0].readings[0].per_mille, Some(500));
        assert!(
            cyclic[0]
                .readings
                .iter()
                .skip(1)
                .all(|r| r.per_mille.is_none())
        );
        assert_eq!(cyclic[0].consensus, None);
    }

    #[test]
    fn s365_ac1_f_del_5_answer_drops_and_restores_disabled_judge() {
        let nodes = ["root".to_string()].into();
        let impression = Attitude {
            id: "a1".into(),
            space: "s".into(),
            author: "judge".into(),
            voice: "agent:local/deliberation".into(),
            subject: "physical-root".into(),
            kind: owned_kind("deliberation.impression"),
            value: 900_u16.to_le_bytes().to_vec(),
            basis: "assessment".into(),
            prov: api::Provenance {
                capability: "local/deliberation".into(),
                space: "s".into(),
                source: "caller:page;operation:impression;judge:caller:page".into(),
            },
            seq: 1,
            state: "stated".into(),
        };
        let result = |judges: &[String]| {
            let stances = counted_stances(
                std::slice::from_ref(&impression),
                &owned_kind("deliberation.stance"),
                &owned_kind("deliberation.impression"),
                &nodes,
                &Lens {
                    voices: Voices::Both,
                    basis: Bases::Both,
                    dropped: vec![],
                },
                judges,
                |subject| (subject == "physical-root").then(|| "root".into()),
            );
            answer::compute_for(
                TEST_IDENTITY,
                &nodes,
                &nodes,
                &[],
                &stances,
                &answer::Lens::default(),
                None,
            )
            .roots[0]
                .per_mille
        };
        assert_eq!(result(&["caller:page".into()]), 900); // F-DEL-5
        assert_eq!(result(&[]), 500); // F-DEL-5
        assert_eq!(result(&["caller:page".into()]), 900); // F-DEL-5
    }

    fn s369_attitude(kind: &str, subject: &str, value: u16) -> Attitude {
        Attitude {
            id: format!("a-{subject}"),
            space: "s".into(),
            author: "alice".into(),
            voice: "alice".into(),
            subject: subject.into(),
            kind: owned_kind(kind),
            value: value.to_le_bytes().to_vec(),
            basis: "opinion".into(),
            prov: api::Provenance {
                capability: "local/deliberation".into(),
                space: "s".into(),
                source: "page".into(),
            },
            seq: 1,
            state: "stated".into(),
        }
    }

    fn s369_both() -> Lens {
        Lens {
            voices: Voices::Both,
            basis: Bases::Both,
            dropped: vec![],
        }
    }

    /// Computed data over a root with a supporting edge `e1` from `s1`, bases 0.5/0.8/0.9.
    fn s369_support_data(with_cycle: bool) -> Computed {
        let active: BTreeSet<String> = ["root", "s1", "e1"].map(String::from).into();
        let roots = ["root".to_string()].into();
        let mut arguments = vec![SolvedArgument {
            id: "e1".into(),
            source: "s1".into(),
            target: "root".into(),
            supports: true,
        }];
        if with_cycle {
            arguments.push(SolvedArgument {
                id: "s1".into(),
                source: "root".into(),
                target: "s1".into(),
                supports: false,
            });
        }
        let stances = ["root", "s1", "e1"]
            .iter()
            .zip([500_u16, 800, 900])
            .map(|(node, per_mille)| answer::Stance {
                node: (*node).into(),
                author: "alice".into(),
                voice: "alice".into(),
                basis: BasisSelection::Opinion,
                per_mille,
                impression: false,
            })
            .collect::<Vec<_>>();
        let report = answer::compute_for(
            TEST_IDENTITY,
            &active,
            &roots,
            &arguments,
            &stances,
            &answer::Lens::default(),
            None,
        );
        Computed {
            identity: TEST_IDENTITY.into(),
            question: "q".into(),
            roots: vec!["root".into()],
            subjects: BTreeMap::new(),
            current: vec![],
            drafts: vec![],
            raised: BTreeSet::new(),
            active,
            arguments,
            report,
        }
    }

    #[test]
    fn s369_1_ac1_f_del_5_stance_outside_the_active_set_is_not_counted() {
        let stance = owned_kind("deliberation.stance");
        let impression = owned_kind("deliberation.impression");
        let active: BTreeSet<String> = ["root".to_string()].into();
        let current = [
            s369_attitude("deliberation.stance", "p-root", 700),
            s369_attitude("deliberation.stance", "p-away", 300),
        ];
        let counted = counted_stances(
            &current,
            &stance,
            &impression,
            &active,
            &s369_both(),
            &[],
            |subject| Some(subject.trim_start_matches("p-").to_string()),
        );
        assert_eq!(counted.len(), 1); // F-DEL-5
        assert_eq!(counted[0].node, "root");
        assert_eq!(counted[0].per_mille, 700);
    }

    #[test]
    fn s369_1_ac2_f_del_5_f_jdg_1_judge_off_then_on_is_pinned_by_the_s365_test() {
        // S365 already pins this on `counted_stances`, the helper `computed` uses:
        // `s365_ac1_f_del_5_answer_drops_and_restores_disabled_judge` (900, 500, 900), and
        // The enabled judge determines whether an impression counts.
        // Here: the same step for a Jev impression, which has no `caller:` judge.
        let stance = owned_kind("deliberation.stance");
        let impression = owned_kind("deliberation.impression");
        let active: BTreeSet<String> = ["root".to_string()].into();
        let mut jev = s369_attitude("deliberation.impression", "p-root", 800);
        jev.prov.source = "judge:jev;request:r".into();
        let count = |judges: &[String]| {
            counted_stances(
                std::slice::from_ref(&jev),
                &stance,
                &impression,
                &active,
                &s369_both(),
                judges,
                |_| Some("root".to_string()),
            )
        };
        assert_eq!(count(&["jev".into()]).len(), 1); // F-JDG-1
        assert!(count(&[]).is_empty()); // F-DEL-5
        assert_eq!(count(&["jev".into()])[0].per_mille, 800);
    }

    #[test]
    fn s369_1_ac3_f_map_1_node_outside_the_map_is_refused() {
        let mut data = s369_support_data(false);
        // `away` exists in the space but is not raised into this question's map.
        data.subjects.insert(
            "away".into(),
            open::SubjectEntry {
                public_id: "away".into(),
                physical_id: "p-away".into(),
                kind: "deliberation.claim".into(),
                title: "away".into(),
                source: None,
                target: None,
                polarity: None,
            },
        );
        assert!(node_in_map(&data, "s1")); // F-MAP-1
        assert!(node_in_map(&data, "root"));
        assert!(!node_in_map(&data, "away"));
        assert!(!node_in_map(&data, "missing"));
    }

    #[test]
    fn ac1_raised_graph_membership_requires_path_to_root() {
        let subjects = [
            ("e1", "s1", "root"),
            ("cut", "away", "root"),
            ("orphan", "retracted-source", "root"),
        ]
        .into_iter()
        .map(|(id, source, target)| {
            (
                id.to_string(),
                open::SubjectEntry {
                    public_id: id.into(),
                    physical_id: format!("p-{id}"),
                    kind: "deliberation.edge".into(),
                    title: id.into(),
                    source: Some(source.into()),
                    target: Some(target.into()),
                    polarity: Some("support".into()),
                },
            )
        })
        .collect();
        let roots = vec!["root".to_string()];
        let raised = ["s1", "e1", "away", "orphan"]
            .map(String::from)
            .into_iter()
            .collect();
        let active = active_raised_nodes(&subjects, &roots, &raised);
        assert!(active.contains("s1"));
        assert!(active.contains("e1"));
        assert!(!active.contains("away"));
        assert!(!active.contains("cut"));
        assert!(active.contains("orphan"));
        assert!(!active.contains("retracted-source")); // its raise was retracted (P1.4)
    }

    #[test]
    fn s369_1_ac4_f_crd_7_catalog_reads_bases_not_dfquad_values() {
        let data = s369_support_data(false);
        // The review's reference: root 0.5, s1 0.8, e1 0.9, one support.
        let readings = catalog_readings(&data).expect("acyclic");
        let root = &readings["root"];
        assert_eq!(credence::per_mille(root.values["wlo"]), 827); // F-CRD-7
        // A mutant that feeds `c.value` for `c.base` moves the root off 827.
        assert_ne!(
            data.report.nodes["root"].base,
            data.report.nodes["root"].value
        );
    }

    #[test]
    fn s369_1_ac4_f_crd_7_research_rows_order_consensus_and_spread() {
        let data = s369_support_data(false);
        let readings = catalog_readings(&data).expect("acyclic");
        let rows = research_rows(&data);
        let root = rows.iter().find(|r| r.node == "root").expect("root row");
        assert_eq!(
            root.readings
                .iter()
                .map(|r| r.semantics.as_str())
                .collect::<Vec<_>>(),
            ["dfquad-1", "wlo", "jnb", "woe", "glo", "euler", "qe", "mlp"]
        ); // F-CRD-7
        assert_eq!(root.readings[1].per_mille, Some(827));
        assert_eq!(
            root.readings[0].per_mille,
            Some(credence::per_mille(data.report.nodes["root"].value))
        );
        assert_eq!(root.consensus, Some(811));
        let layers = root
            .readings
            .iter()
            .skip(1)
            .map(|r| r.per_mille.expect("layer"))
            .collect::<Vec<_>>();
        assert_eq!(root.spread_low, layers.iter().copied().min());
        assert_eq!(root.spread_high, layers.iter().copied().max());
        assert_eq!(
            root.consensus,
            Some(credence::per_mille(readings["root"].consensus))
        );
    }

    #[test]
    fn s369_1_ac4_f_crd_7_cycle_has_no_catalog_reading() {
        let data = s369_support_data(true);
        assert!(catalog_readings(&data).is_none());
        // #123 F1.2: the answer path refuses every catalog layer of a cyclic map...
        for layer in catalog::LAYERS {
            assert_eq!(
                answer_from(s369_support_data(true), layer).map(|_| ()),
                Err("semantics_unavailable".into())
            ); // F-CRD-7
        }
        // ...while DF-QuAD still answers it, and the acyclic map has every layer.
        let dfquad = answer_from(s369_support_data(true), "dfquad-1").expect("dfquad answers");
        assert_eq!(dfquad.len(), 1);
        let wlo = answer_from(s369_support_data(false), "wlo").expect("acyclic layer");
        assert_eq!(wlo[0].per_mille, 827);
        let rows = research_rows(&data);
        assert!(rows.iter().all(|row| {
            row.readings[0].per_mille.is_some()
                && row.readings.iter().skip(1).all(|r| r.per_mille.is_none())
                && row.consensus.is_none()
                && row.spread_low.is_none()
                && row.spread_high.is_none()
        }));
    }

    #[test]
    fn f_wls_1_ac1_reader_stance_or_draft_clears_crux() {
        let held = [
            Held {
                node: "a",
                voice: "self",
                draft: false,
            },
            Held {
                node: "b",
                voice: "other",
                draft: true,
            },
            Held {
                node: "c",
                voice: "someone",
                draft: false,
            },
            Held {
                node: "d",
                voice: "agent:x",
                draft: false,
            },
        ];
        assert!(reader_has_stance(&held, "a"));
        assert!(reader_has_stance(&held, "b"));
        assert!(!reader_has_stance(&held, "c"));
        assert!(!reader_has_stance(&held, "d"));
        assert!(!reader_has_stance(&held, "e"));
    }

    #[test]
    fn f_wls_1_ac2_only_a_person_clears_stance_need() {
        let held = [
            Held {
                node: "a",
                voice: "agent:local/deliberation",
                draft: false,
            },
            Held {
                node: "b",
                voice: "self",
                draft: false,
            },
            Held {
                node: "c",
                voice: "alice",
                draft: false,
            },
            Held {
                node: "d",
                voice: "self",
                draft: true,
            },
        ];
        assert!(!person_has_stance(&held, "a"));
        assert!(person_has_stance(&held, "b"));
        assert!(person_has_stance(&held, "c"));
        assert!(!person_has_stance(&held, "d"));
    }

    #[test]
    fn f_shw_d4_ac2_sway_of_rounds_and_orders_per_mille() {
        let sway = sway_of(crux::Ranked {
            node: "n".into(),
            voi: f64::NAN,
            root: "r".into(),
            if_true: 0.7504,
            if_false: -0.2,
        });
        assert_eq!((sway.if_true, sway.if_false, sway.voi), (750, 0, 0.0));
        assert_eq!(sway.root, "r");
    }

    #[test]
    fn s583_ac1_f_wls_1_worklist_waits_for_each_enabled_judge() {
        let mut jev = s369_attitude("deliberation.impression", "p-root", 500);
        jev.voice = format!("agent:{}/judge-claim/jev/judge/jev", "local/deliberation");
        jev.prov.source = "relay:jev:key".into();
        let judges = ["jev".into(), "caller:local/alpha".into()];
        assert!(missing_judge_impression(&[jev.clone()], "p-root", &judges));
        let mut outside = jev.clone();
        outside.voice = format!(
            "agent:{}/judge-claim/jev/judge/{}",
            "local/deliberation",
            crate::judge::label_for_caller("local/alpha")
        );
        outside.prov.source = "relay:outside:key".into();
        assert!(!missing_judge_impression(
            &[jev, outside],
            "p-root",
            &judges
        ));
    }

    #[test]
    fn s583_ac1_f_jdg_4_labelled_voices_are_separate_and_muted_independently() {
        let label_a = crate::judge::label_for_caller("local/alpha");
        let label_b = crate::judge::label_for_caller("local/beta");
        let voice = |label: &str| {
            format!(
                "agent:{}/judge-claim/jev/judge/{label}",
                "local/deliberation"
            )
        };
        let mut a = s369_attitude("deliberation.impression", "p-root", 900);
        a.voice = voice(&label_a);
        a.prov.source = "relay:outside:a".into();
        let mut b = s369_attitude("deliberation.impression", "p-root", 100);
        b.voice = voice(&label_b);
        b.prov.source = "relay:outside:b".into();
        let judges = ["caller:local/alpha".into(), "caller:local/beta".into()];
        let active = BTreeSet::from(["root".into()]);
        let count = |lens: &Lens| {
            counted_stances(
                &[a.clone(), b.clone()],
                &owned_kind("deliberation.stance"),
                &owned_kind("deliberation.impression"),
                &active,
                lens,
                &judges,
                |_| Some("root".into()),
            )
        };
        assert_eq!(count(&s369_both()).len(), 2); // F-JDG-4: same node, two current voices.
        let mut muted = s369_both();
        muted.dropped.push(a.voice.clone());
        assert_eq!(
            count(&muted)
                .iter()
                .map(|row| row.per_mille)
                .collect::<Vec<_>>(),
            vec![100]
        );
        assert_eq!(judge_for_attitude(&a, &["caller:local/beta".into()]), None);
        let mut recorded = a.clone();
        recorded.voice = format!("agent:{}/demo-judge-claim/jev", "local/deliberation");
        recorded.prov.source = "recorded".into();
        assert_eq!(
            judge_for_attitude(&recorded, &["jev".into()]),
            Some("jev".into())
        );
        assert_eq!(labelled_judge(&voice("jev")), Some("jev"));
        assert_eq!(labelled_judge(&format!("{}/extra", voice("jev"))), None);
    }

    #[test]
    fn s583_red_f1_2_muting_one_judge_claim_voice_drops_its_edge_voice() {
        let label = crate::judge::label_for_caller("local/alpha");
        let base = format!("agent:{}/judge-", "local/deliberation");
        let claim_voice = format!("{base}claim/jev/judge/{label}");
        let edge_voice = format!("{base}edge/jev/judge/{label}");
        let mut claim = s369_attitude("deliberation.impression", "p-root", 900);
        claim.voice = claim_voice.clone();
        claim.prov.source = "relay:claim".into();
        let mut edge = s369_attitude("deliberation.impression", "p-edge", 900);
        edge.voice = edge_voice;
        edge.prov.source = "relay:edge".into();
        let mut lens = s369_both();
        lens.dropped.push(claim_voice);
        let rows = counted_stances(
            &[claim, edge],
            &owned_kind("deliberation.stance"),
            &owned_kind("deliberation.impression"),
            &BTreeSet::from(["root".into(), "edge".into()]),
            &lens,
            &["caller:local/alpha".into()],
            |physical| Some(physical.trim_start_matches("p-").into()),
        );
        assert_eq!(
            rows.len(),
            0,
            "F-JDG-4: one muted judge hides both node kinds"
        );
    }

    #[test]
    fn s583_red_f1_3_one_judge_counts_once_across_legacy_and_labelled_voice() {
        let mut legacy = s369_attitude("deliberation.impression", "p-root", 900);
        legacy.voice = format!("agent:{}", "local/deliberation");
        legacy.prov.source = "caller:local/alpha;operation:impression;judge:caller:local/alpha;participant:page;model:m".into();
        let mut labelled = s369_attitude("deliberation.impression", "p-root", 100);
        labelled.id = "a-new".into();
        labelled.voice = format!(
            "agent:{}/judge-claim/jev/judge/{}",
            "local/deliberation",
            crate::judge::label_for_caller("local/alpha")
        );
        labelled.prov.source = "relay:outside:x".into();
        let rows = counted_stances(
            &[legacy, labelled],
            &owned_kind("deliberation.stance"),
            &owned_kind("deliberation.impression"),
            &BTreeSet::from(["root".into()]),
            &s369_both(),
            &["caller:local/alpha".to_string()],
            |_| Some("root".into()),
        );
        assert_eq!(rows.len(), 1, "F-CRD-6: one judge, one current impression");
        assert_eq!(rows[0].per_mille, 100, "the labelled impression wins");
    }

    #[test]
    fn s360_1_ac4_impressions_count_only_while_their_judge_runs() {
        let outside = "caller:local/agent;operation:impression;judge:caller:local/agent;\
                       participant:page;model:m";
        let jev = "judge:jev;request:r;participant:page";
        assert_eq!(impression_judge(outside), "caller:local/agent");
        assert_eq!(impression_judge(jev), "jev");
        assert_eq!(impression_judge("recorded"), "jev");
        // A caller cannot pass as Jev by naming it elsewhere in its provenance.
        assert_eq!(
            impression_judge("caller:jev;judge:caller:jev"),
            "caller:jev"
        );
        let both = vec!["jev".to_string(), "caller:local/agent".to_string()];
        let mut outside_attitude = s369_attitude("deliberation.impression", "p-root", 500);
        outside_attitude.prov.source = outside.into();
        let mut jev_attitude = outside_attitude.clone();
        jev_attitude.prov.source = jev.into();
        assert_eq!(
            judge_for_attitude(&outside_attitude, &both),
            Some("caller:local/agent".into())
        );
        assert_eq!(judge_for_attitude(&jev_attitude, &both), Some("jev".into()));
        assert_eq!(judge_for_attitude(&outside_attitude, &["jev".into()]), None);
        assert_eq!(
            judge_for_attitude(&jev_attitude, &["caller:local/agent".into()]),
            None
        );
    }

    #[test]
    fn selection_maps_reader_lens_and_dropped_authors() {
        for (voices, expected) in [
            (Voices::People, attitudes_agg::Selection::People),
            (Voices::Agents, attitudes_agg::Selection::Agents),
            (Voices::Both, attitudes_agg::Selection::Both),
        ] {
            let mapped = selection(&Lens {
                voices,
                basis: Bases::Both,
                dropped: vec!["alice".into(), "bob".into(), "alice".into()],
            });
            assert_eq!(mapped.voices, expected);
            assert_eq!(
                mapped.dropped_authors,
                ["alice".into(), "bob".into()].into()
            );
            assert!(mapped.weights.is_empty());
        }
        for (basis, expected) in [
            (Bases::Opinion, attitudes_agg::Basis::Opinion),
            (Bases::Assessment, attitudes_agg::Basis::Assessment),
            (Bases::Both, attitudes_agg::Basis::Both),
        ] {
            let mapped = selection(&Lens {
                voices: Voices::Both,
                basis,
                dropped: vec![],
            });
            assert_eq!(mapped.basis, expected);
        }
    }
}
