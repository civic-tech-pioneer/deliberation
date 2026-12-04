//! Value of information and crux ranking (TECHNICAL 3).

use std::collections::BTreeMap;

use crate::credence::{Argument, Credence, solve};

#[derive(Clone, Debug, PartialEq)]
pub struct Crux {
    pub node: String,
    pub voi: f64,
    pub sway: f64,
}

/// One node's value of information and the largest-contributing root's value
/// with the node pinned true and false (TECHNICAL 3, F-SHW-D4).
#[derive(Clone, Debug, PartialEq)]
pub struct Ranked {
    pub node: String,
    pub voi: f64,
    pub root: String,
    pub if_true: f64,
    pub if_false: f64,
}

/// Solve with a node fixed exactly at false or true on every Jacobi pass.
fn pinned(
    bases: &BTreeMap<String, f64>,
    arguments: &[Argument],
    node: &str,
    pin: f64,
) -> BTreeMap<String, f64> {
    let mut edges = arguments.to_vec();
    edges.sort_by(|a, b| a.id.cmp(&b.id));
    let bases: BTreeMap<_, _> = bases
        .iter()
        .map(|(id, b)| {
            (
                id.clone(),
                if b.is_finite() {
                    b.clamp(0.01, 0.99)
                } else {
                    0.5
                },
            )
        })
        .collect();
    let mut values = bases.clone();
    values.insert(node.to_owned(), pin);
    for _ in 0..1000 {
        let mut products: BTreeMap<&str, (f64, f64)> =
            bases.keys().map(|id| (id.as_str(), (1.0, 1.0))).collect();
        for edge in &edges {
            let (Some(link), Some(source), Some(product)) = (
                values.get(&edge.id),
                values.get(&edge.source),
                products.get_mut(edge.target.as_str()),
            ) else {
                continue;
            };
            let energy = link * source;
            if edge.supports {
                product.1 *= 1.0 - energy;
            } else {
                product.0 *= 1.0 - energy;
            }
        }
        let next: BTreeMap<_, _> = bases
            .iter()
            .map(|(id, &base)| {
                if id == node {
                    return (id.clone(), pin);
                }
                let (attack, support) = products[id.as_str()];
                let delta = attack - support;
                let value = if delta >= 0.0 {
                    base + (1.0 - base) * delta
                } else {
                    base + base * delta
                };
                (id.clone(), value.clamp(0.0, 1.0))
            })
            .collect();
        let settled = next
            .iter()
            .all(|(id, value)| (value - values[id]).abs() < 1e-9);
        values = next;
        if settled {
            break;
        }
    }
    values
}

/// Rank every node by total root VoI; equal scores use node ID order.
pub fn rank(
    bases: &BTreeMap<String, f64>,
    arguments: &[Argument],
    roots: &[String],
) -> Vec<Ranked> {
    let current: BTreeMap<String, Credence> = solve(bases, arguments);
    let mut ranked = Vec::new();
    for (node, credence) in &current {
        let false_map = pinned(bases, arguments, node, 0.0);
        let true_map = pinned(bases, arguments, node, 1.0);
        let mut voi = 0.0;
        let mut chosen = (f64::NEG_INFINITY, String::new(), 0.0, 0.0);
        for root in roots {
            let (Some(original), Some(&false_value), Some(&true_value)) =
                (current.get(root), false_map.get(root), true_map.get(root))
            else {
                continue;
            };
            let contribution = 2.0
                * (credence.value * (true_value - original.value).abs()
                    + (1.0 - credence.value) * (false_value - original.value).abs());
            voi += contribution;
            if contribution > chosen.0 || (contribution == chosen.0 && root < &chosen.1) {
                chosen = (contribution, root.clone(), true_value, false_value);
            }
        }
        ranked.push(Ranked {
            node: node.clone(),
            voi,
            root: chosen.1,
            if_true: chosen.2,
            if_false: chosen.3,
        });
    }
    ranked.sort_by(|a, b| b.voi.total_cmp(&a.voi).then_with(|| a.node.cmp(&b.node)));
    ranked
}

/// The three highest-VoI nodes of [`rank`], with the sway of each.
pub fn top_three(
    bases: &BTreeMap<String, f64>,
    arguments: &[Argument],
    roots: &[String],
) -> Vec<Crux> {
    rank(bases, arguments, roots)
        .into_iter()
        .take(3)
        .map(|r| Crux {
            node: r.node,
            voi: r.voi,
            sway: r.if_true - r.if_false,
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn f_shw_d4_ac1_rank_gives_every_node_and_top_three_is_its_prefix() {
        let bases = BTreeMap::from([
            ("root".into(), 0.5),
            ("a".into(), 0.5),
            ("a-link".into(), 0.5),
            ("b".into(), 0.5),
            ("b-link".into(), 0.5),
            ("c".into(), 0.5),
        ]);
        let args = vec![
            Argument {
                id: "a-link".into(),
                source: "a".into(),
                target: "root".into(),
                supports: true,
            },
            Argument {
                id: "b-link".into(),
                source: "b".into(),
                target: "root".into(),
                supports: false,
            },
        ];
        let roots = vec!["root".to_string()];
        let all = rank(&bases, &args, &roots);
        assert_eq!(all.len(), 6);
        let a = all.iter().find(|r| r.node == "a").expect("a ranked");
        assert_eq!(a.root, "root");
        assert!(a.if_true > a.if_false);
        let b = all.iter().find(|r| r.node == "b").expect("b ranked");
        assert!(b.if_true < b.if_false);
        let c = all.iter().find(|r| r.node == "c").expect("c ranked");
        assert_eq!(c.voi, 0.0);
        let top = top_three(&bases, &args, &roots);
        for (crux, ranked) in top.iter().zip(&all) {
            assert_eq!(crux.node, ranked.node);
            assert_eq!(crux.voi, ranked.voi);
            assert_eq!(crux.sway, ranked.if_true - ranked.if_false);
        }
        assert_eq!(top.len(), 3);
    }

    #[test]
    fn ac1_cruxes() {
        let bases = BTreeMap::from([
            ("root".into(), 0.5),
            ("a".into(), 0.5),
            ("b".into(), 0.5),
            ("a-link".into(), 0.5),
            ("b-link".into(), 0.5),
        ]);
        let args = vec![
            Argument {
                id: "a-link".into(),
                source: "a".into(),
                target: "root".into(),
                supports: true,
            },
            Argument {
                id: "b-link".into(),
                source: "b".into(),
                target: "root".into(),
                supports: true,
            },
        ];
        let roots = vec!["root".into()];
        let false_map = pinned(&bases, &args, "a", 0.0);
        let true_map = pinned(&bases, &args, "a", 1.0);
        assert!(false_map["root"] < true_map["root"]);
        assert_eq!(false_map["a"], 0.0);
        assert_eq!(true_map["a"], 1.0);
        let ranked = top_three(&bases, &args, &roots);
        assert_eq!(ranked.len(), 3);
        assert_eq!(ranked[0].node, "root");
        assert_eq!(ranked[1].node, "a");
        assert_eq!(ranked[2].node, "a-link");
        assert!(ranked[1].voi > 0.0 && ranked[1].sway > 0.0);
        assert_eq!(
            ranked,
            top_three(&bases, &args.into_iter().rev().collect::<Vec<_>>(), &roots)
        );
    }
}
