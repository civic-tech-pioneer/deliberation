//! Acyclic catalog semantics and consensus on DF-QuAD bases (TECHNICAL 2, Catalog).
use std::collections::{BTreeMap, BTreeSet};

use crate::credence::Argument;

pub const LAYERS: [&str; 7] = ["wlo", "jnb", "woe", "glo", "euler", "qe", "mlp"];

#[derive(Clone, Copy)]
enum Layer {
    Wlo,
    Jnb,
    Woe,
    Glo,
    Euler,
    Qe,
    Mlp,
}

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
fn energy(layer: Layer, strength: f64, source: f64) -> f64 {
    let product = (strength * source).clamp(0.0, 1.0);
    match layer {
        Layer::Wlo => product.powf(1.3),
        Layer::Jnb => {
            let s = strength.clamp(0.0, 0.8);
            let lr = ((1.0 + s) / (1.0 - s)).powf(0.7);
            (source * lr + (1.0 - source)).ln()
        }
        Layer::Woe => -(1.0 - product.min(0.7)).ln(),
        Layer::Glo => {
            let u = (2.0 * logistic(5.0 * logit(source)) - 1.0).max(0.0);
            2.0 * (strength * u).min(0.999).atanh()
        }
        Layer::Euler | Layer::Qe | Layer::Mlp => product,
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
    for (layer, kind) in LAYERS.into_iter().zip([
        Layer::Wlo,
        Layer::Jnb,
        Layer::Woe,
        Layer::Glo,
        Layer::Euler,
        Layer::Qe,
        Layer::Mlp,
    ]) {
        let mut values = BTreeMap::new();
        for id in &ordered {
            let mut supports = 0.0;
            let mut attacks = 0.0;
            for edge in &incoming[id] {
                let e = energy(kind, values[edge.id.as_str()], values[edge.source.as_str()]);
                if edge.supports {
                    supports += e * e;
                } else {
                    attacks += e * e;
                }
            }
            let b = if !bases[*id].is_finite() {
                0.5
            } else {
                bases[*id].clamp(0.01, 0.99)
            };
            let value = match kind {
                Layer::Euler | Layer::Qe | Layer::Mlp => {
                    // Catalog.kt:153-181: these three use the sum of s*c,
                    // rather than the 2-norm used by the earlier layers.
                    let net = incoming[id]
                        .iter()
                        .map(|edge| {
                            let contribution = energy(
                                kind,
                                values[edge.id.as_str()],
                                values[edge.source.as_str()],
                            );
                            if edge.supports {
                                contribution
                            } else {
                                -contribution
                            }
                        })
                        .sum::<f64>();
                    match kind {
                        Layer::Euler => {
                            let exp = net.exp();
                            if exp.is_infinite() {
                                1.0
                            } else {
                                1.0 - (1.0 - b * b) / (1.0 + b * exp)
                            }
                        }
                        Layer::Qe => {
                            let h = |x: f64| {
                                let positive = x.max(0.0);
                                let square = positive * positive;
                                square / (1.0 + square)
                            };
                            b - b * h(-net) + (1.0 - b) * h(net)
                        }
                        Layer::Mlp => logistic(logit(b) + net),
                        _ => unreachable!(),
                    }
                }
                _ => {
                    let gain = match kind {
                        Layer::Wlo => 2.4,
                        Layer::Woe => 1.2,
                        _ => 1.0,
                    };
                    logistic(logit(b) + gain * (supports.sqrt() - attacks.sqrt()))
                }
            };
            values.insert(*id, value);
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
                    LAYERS[..3]
                        .iter()
                        .copied()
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
    fn regress_s415_qe_support_term_weighs_one_minus_base() {
        let bases = BTreeMap::from([
            ("root".into(), 0.6),
            ("source".into(), 0.8),
            ("edge".into(), 0.9),
        ]);
        let support = Argument {
            id: "edge".into(),
            source: "source".into(),
            target: "root".into(),
            supports: true,
        };
        let all = solve(&bases, &[support], &BTreeMap::new()).expect("acyclic");
        // qe = b - b·h(-E) + (1 - b)·h(E), E = 0.9·0.8, h(x) = x²/(1 + x²).
        assert!((all["root"].values["qe"] - 0.7365648050579557).abs() < 1e-12);
    }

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
        assert_eq!(reading.values.len(), 7);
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
    fn s392_ac3_non_finite_bases_are_neutral_and_boundary_bases_are_finite() {
        for value in [f64::NAN, f64::INFINITY, f64::NEG_INFINITY] {
            let bases = BTreeMap::from([("root".into(), value)]);
            let reading = solve(&bases, &[], &BTreeMap::new()).expect("acyclic");
            assert!(
                reading["root"]
                    .values
                    .values()
                    .all(|v| (*v - 0.5).abs() < 1e-12)
            );
        }
        for value in [0.0, 1.0] {
            let bases = BTreeMap::from([("root".into(), value)]);
            let reading = solve(&bases, &[], &BTreeMap::new()).expect("acyclic");
            assert!(reading["root"].values.values().all(|v| v.is_finite()));
        }
    }

    #[test]
    fn s415_ac1_f_crd_7_pinned_three_layers_and_attacked_edge() {
        let bases = BTreeMap::from([
            ("root".into(), 0.5),
            ("source".into(), 0.8),
            ("edge".into(), 0.9),
            ("undercut".into(), 0.7),
        ]);
        let support = Argument {
            id: "edge".into(),
            source: "source".into(),
            target: "root".into(),
            supports: true,
        };
        let attack = Argument {
            id: "undercut".into(),
            source: "source".into(),
            target: "edge".into(),
            supports: false,
        };
        let plain = solve(&bases, std::slice::from_ref(&support), &BTreeMap::new()).unwrap();
        let cut = solve(&bases, &[support, attack], &BTreeMap::new()).unwrap();
        for layer in ["euler", "qe", "mlp"] {
            assert!(plain["root"].values.contains_key(layer), "{layer}");
            assert!(
                cut["root"].values[layer] < plain["root"].values[layer],
                "{layer}"
            );
        }
        for (layer, attacked_edge, attacked_root) in [
            ("euler", 0.8745119304557233, 0.6262116889964773),
            ("qe", 0.6851400730816077, 0.6155108545977883),
            ("mlp", 0.8371569313224003, 0.6614417014261572),
        ] {
            assert!(
                (cut["edge"].values[layer] - attacked_edge).abs() < 1e-12,
                "{layer}"
            );
            assert!(
                (cut["root"].values[layer] - attacked_root).abs() < 1e-12,
                "{layer}"
            );
        }
        assert_eq!(plain["root"].values.len(), 7);
        for (layer, expected) in [("euler", 0.6300346011220188), ("qe", 0.6707060063224447)] {
            assert!(
                (plain["root"].values[layer] - expected).abs() < 1e-12,
                "{layer}"
            );
        }
        assert!((plain["root"].values["mlp"] - 0.6726070170677604).abs() < 1e-12);
        let direct_attack = Argument {
            id: "undercut".into(),
            source: "source".into(),
            target: "root".into(),
            supports: false,
        };
        let opposed = solve(&bases, &[direct_attack], &BTreeMap::new()).unwrap();
        for (layer, expected) in [
            ("euler", 0.4166168667145773),
            ("qe", 0.3806333739342265),
            ("mlp", 0.36354745971843366),
        ] {
            assert!(
                (opposed["root"].values[layer] - expected).abs() < 1e-12,
                "{layer}"
            );
        }
    }

    #[test]
    fn s392_ac3_f_crd_7_glo_energy_at_exact_source_0_and_1() {
        assert!((energy(Layer::Glo, 0.9, 1.0) - 2.0 * 0.9_f64.atanh()).abs() < 1e-12);
        assert_eq!(energy(Layer::Glo, 0.9, 0.0), 0.0);
        for layer in [Layer::Wlo, Layer::Jnb, Layer::Woe, Layer::Glo] {
            assert!(energy(layer, 1.0, 1.0).is_finite() && energy(layer, 1.0, 0.0).is_finite());
        }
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

    #[test]
    fn s369_3_ac1_f_crd_7_support_and_attack_pin_layers_consensus_and_spread() {
        let bases = BTreeMap::from([
            ("root".into(), 0.5),
            ("s1".into(), 0.8),
            ("e1".into(), 0.9),
            ("s2".into(), 0.7),
            ("e2".into(), 0.6),
        ]);
        let edge = |id: &str, source: &str, supports| Argument {
            id: id.into(),
            source: source.into(),
            target: "root".into(),
            supports,
        };
        let edges = [edge("e1", "s1", true), edge("e2", "s2", false)];
        let dfquad = BTreeMap::from([("root".into(), 0.6)]);
        let all = solve(&bases, &edges, &dfquad).expect("acyclic");
        assert!(all.values().all(|r| r.values.len() == 7));
        let r = &all["root"];
        for (layer, expected) in [
            ("wlo", 0.6875736882197365),
            ("jnb", 0.6463434015521254),
            ("woe", 0.6880663472874703),
            ("glo", 0.8309571275263761),
        ] {
            assert!((r.values[layer] - expected).abs() < 1e-12, "{layer}");
        }
        assert!((r.consensus - 0.6742856860871851).abs() < 1e-12);
        assert_eq!(r.low, r.values["qe"]);
        assert_eq!(r.high, r.values["glo"]);
    }

    #[test]
    fn s369_3_ac1_f_crd_7_base_is_clamped_to_0_01_and_0_99() {
        let bases = BTreeMap::from([("hi".into(), 1.0), ("lo".into(), 0.0)]);
        let all = solve(&bases, &[], &BTreeMap::new()).expect("acyclic");
        for layer in LAYERS {
            assert!((all["hi"].values[layer] - 0.99).abs() < 1e-12, "{layer}");
            assert!((all["lo"].values[layer] - 0.01).abs() < 1e-12, "{layer}");
        }
    }

    #[test]
    fn s380_4_ac4_f_crd_7_non_finite_base_uses_neutral_and_glo_handles_extreme_source() {
        let bases = BTreeMap::from([
            ("n".into(), f64::NAN),
            ("one".into(), 1.0),
            ("zero".into(), 0.0),
        ]);
        let edge = Argument {
            id: "one".into(),
            source: "zero".into(),
            target: "n".into(),
            supports: true,
        };
        let readings = solve(&bases, &[edge], &BTreeMap::new()).expect("acyclic");
        assert!(readings["n"].values.values().all(|value| value.is_finite())); // F-CRD-7
        assert!((readings["n"].values["glo"] - 0.5).abs() < 1e-12); // zero source gives no force
    }

    #[test]
    fn s369_3_ac2_f_crd_7_cycle_keeps_dfquad() {
        let bases = BTreeMap::from([
            ("a".into(), 0.6),
            ("b".into(), 0.7),
            ("ab".into(), 0.8),
            ("ba".into(), 0.8),
        ]);
        let edges = [
            Argument {
                id: "ab".into(),
                source: "a".into(),
                target: "b".into(),
                supports: true,
            },
            Argument {
                id: "ba".into(),
                source: "b".into(),
                target: "a".into(),
                supports: false,
            },
        ];
        assert!(solve(&bases, &edges, &BTreeMap::new()).is_none());
        let dfquad = crate::credence::solve(&bases, &edges);
        assert_eq!(dfquad.len(), 4);
        assert!(dfquad.values().all(|c| c.value.is_finite()));
    }

    #[test]
    fn s369_3_ac1_f_crd_7_consensus_clamps_each_layer_to_0_001_0_999() {
        // Strong support drives wlo, jnb and woe above 0.999; the clamp caps
        // each before the logit mean, so consensus is exactly 0.999.
        let mut bases = BTreeMap::from([("root".to_string(), 0.99), ("s".to_string(), 0.99)]);
        let mut edges = Vec::new();
        for k in 0..6 {
            bases.insert(format!("e{k}"), 0.99);
            edges.push(Argument {
                id: format!("e{k}"),
                source: "s".into(),
                target: "root".into(),
                supports: true,
            });
        }
        let r = &solve(&bases, &edges, &BTreeMap::new()).expect("acyclic")["root"];
        for layer in ["wlo", "jnb", "woe"] {
            assert!(r.values[layer] > 0.999, "{layer}");
        }
        assert!((r.consensus - 0.999).abs() < 1e-12);
    }
}
