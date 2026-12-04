//! Acyclic catalog semantics and consensus on DF-QuAD bases (TECHNICAL 2, Catalog).
use std::collections::{BTreeMap, BTreeSet};

use crate::credence::Argument;

pub const LAYERS: [&str; 4] = ["wlo", "jnb", "woe", "glo"];

#[derive(Clone, Debug, PartialEq)]
pub struct Reading {
    pub values: BTreeMap<&'static str, f64>,
    pub consensus: f64,
    pub low: f64,
    pub high: f64,
}

fn logistic(x: f64) -> f64 {
    if x >= 0.0 {
        1.0 / (1.0 + (-x).exp())
    } else {
        let z = x.exp();
        z / (1.0 + z)
    }
}
fn logit(x: f64) -> f64 {
    (x / (1.0 - x)).ln()
}
fn energy(layer: &str, strength: f64, source: f64) -> f64 {
    let product = (strength * source).clamp(0.0, 1.0);
    match layer {
        "wlo" => product.powf(1.3),
        "jnb" => {
            let s = strength.clamp(0.0, 0.8);
            let lr = ((1.0 + s) / (1.0 - s)).powf(0.7);
            (source * lr + (1.0 - source)).ln()
        }
        "woe" => -(1.0 - product.min(0.7)).ln(),
        "glo" => {
            let c = source.clamp(0.001, 0.999);
            let u = (2.0 * logistic(5.0 * logit(c)) - 1.0).max(0.0);
            2.0 * (strength * u).min(0.999).atanh()
        }
        _ => unreachable!("catalog layer"),
    }
}

/// Returns none for a cycle in the active dependency graph. Each edge node
/// depends on its own incoming edges, just like every other claim node.
pub fn solve(
    bases: &BTreeMap<String, f64>,
    arguments: &[Argument],
    dfquad: &BTreeMap<String, f64>,
) -> Option<BTreeMap<String, Reading>> {
    let mut incoming: BTreeMap<&str, Vec<&Argument>> =
        bases.keys().map(|id| (id.as_str(), Vec::new())).collect();
    for edge in arguments {
        if bases.contains_key(&edge.id)
            && bases.contains_key(&edge.source)
            && let Some(target) = incoming.get_mut(edge.target.as_str())
        {
            target.push(edge);
        }
    }
    for edges in incoming.values_mut() {
        edges.sort_by(|a, b| a.id.cmp(&b.id));
    }
    let mut ordered = Vec::new();
    let mut visiting = BTreeSet::new();
    let mut done = BTreeSet::new();
    fn visit<'a>(
        id: &'a str,
        incoming: &BTreeMap<&'a str, Vec<&'a Argument>>,
        visiting: &mut BTreeSet<&'a str>,
        done: &mut BTreeSet<&'a str>,
        ordered: &mut Vec<&'a str>,
    ) -> bool {
        if done.contains(id) {
            return true;
        }
        if !visiting.insert(id) {
            return false;
        }
        if let Some(edges) = incoming.get(id) {
            for edge in edges {
                if !visit(&edge.id, incoming, visiting, done, ordered)
                    || !visit(&edge.source, incoming, visiting, done, ordered)
                {
                    return false;
                }
            }
        }
        visiting.remove(id);
        done.insert(id);
        ordered.push(id);
        true
    }
    for id in bases.keys() {
        if !visit(id, &incoming, &mut visiting, &mut done, &mut ordered) {
            return None;
        }
    }
    let mut by_layer: BTreeMap<&str, BTreeMap<&str, f64>> = BTreeMap::new();
    for layer in LAYERS {
        let mut values = BTreeMap::new();
        for id in &ordered {
            let mut supports = 0.0;
            let mut attacks = 0.0;
            for edge in &incoming[id] {
                let e = energy(
                    layer,
                    values[edge.id.as_str()],
                    values[edge.source.as_str()],
                );
                if edge.supports {
                    supports += e * e;
                } else {
                    attacks += e * e;
                }
            }
            let b = bases[*id].clamp(0.01, 0.99);
            let gain = if layer == "wlo" {
                2.4
            } else if layer == "woe" {
                1.2
            } else {
                1.0
            };
            values.insert(
                *id,
                logistic(logit(b) + gain * (supports.sqrt() - attacks.sqrt())),
            );
        }
        by_layer.insert(layer, values);
    }
    Some(
        bases
            .keys()
            .map(|id| {
                let values = LAYERS
                    .into_iter()
                    .map(|layer| (layer, by_layer[layer][id.as_str()]))
                    .collect::<BTreeMap<_, _>>();
                let consensus = logistic(
                    ["wlo", "jnb", "woe"]
                        .into_iter()
                        .map(|layer| logit(values[layer].clamp(0.001, 0.999)))
                        .sum::<f64>()
                        / 3.0,
                );
                let all = values.values().copied().chain(dfquad.get(id).copied());
                let (low, high) = all
                    .fold((f64::INFINITY, f64::NEG_INFINITY), |(lo, hi), value| {
                        (lo.min(value), hi.max(value))
                    });
                (
                    id.clone(),
                    Reading {
                        values,
                        consensus,
                        low,
                        high,
                    },
                )
            })
            .collect(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn f_crd_7_ac1_catalog_consensus_and_spread_include_dfquad() {
        let bases = BTreeMap::from([
            ("root".into(), 0.5),
            ("source".into(), 0.8),
            ("edge".into(), 0.9),
        ]);
        let edges = [Argument {
            id: "edge".into(),
            source: "source".into(),
            target: "root".into(),
            supports: true,
        }];
        let dfquad = BTreeMap::from([("root".into(), 0.95)]);
        let reading = &solve(&bases, &edges, &dfquad).expect("acyclic")["root"];
        assert_eq!(reading.values.len(), 4);
        // Independent reference values for the pinned CRED-04 defaults.
        for (layer, expected) in [
            ("wlo", 0.8271877504925104),
            ("jnb", 0.7969307866227099),
            ("woe", 0.8091918198317981),
            ("glo", 0.9491219512195123),
        ] {
            assert!((reading.values[layer] - expected).abs() < 1e-12, "{layer}");
        }
        assert!((reading.consensus - 0.8114212159653728).abs() < 1e-12); // F-CRD-7
        assert_eq!(reading.high, 0.95);
        assert!(reading.low <= reading.values["wlo"]);
    }

    #[test]
    fn f_crd_7_ac2_edge_on_edge_and_cycle_unavailable() {
        let bases = BTreeMap::from([
            ("root".into(), 0.5),
            ("source".into(), 0.8),
            ("edge".into(), 0.8),
            ("undercut".into(), 0.9),
        ]);
        let mut edges = vec![Argument {
            id: "edge".into(),
            source: "source".into(),
            target: "root".into(),
            supports: true,
        }];
        let plain = solve(&bases, &edges, &BTreeMap::new()).expect("acyclic")["root"].values["wlo"];
        edges.push(Argument {
            id: "undercut".into(),
            source: "source".into(),
            target: "edge".into(),
            supports: false,
        });
        let cut = solve(&bases, &edges, &BTreeMap::new()).expect("acyclic")["root"].values["wlo"];
        assert!(cut < plain);
        edges.push(Argument {
            id: "root".into(),
            source: "root".into(),
            target: "source".into(),
            supports: true,
        });
        assert!(solve(&bases, &edges, &BTreeMap::new()).is_none());
    }
}
