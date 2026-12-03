//! Deterministic DF-QuAD credence solving (TECHNICAL 2).

use std::collections::BTreeMap;

/// A raised argument is itself a node; its credence controls its strength.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Argument {
    pub id: String,
    pub source: String,
    pub target: String,
    pub supports: bool,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Credence {
    pub base: f64,
    pub value: f64,
    pub settled: bool,
}

/// Weighted mean of counted per-mille stances; no counted stance is neutral.
pub fn base(stances: &[(u16, u32)]) -> f64 {
    let (sum, weight) = stances
        .iter()
        .fold((0_u128, 0_u128), |(sum, weight), &(value, w)| {
            (
                sum + u128::from(value.min(1000)) * u128::from(w),
                weight + u128::from(w),
            )
        });
    if weight == 0 {
        0.5
    } else {
        ((sum as f64) / (weight as f64) / 1000.0).clamp(0.01, 0.99)
    }
}

/// Solve all nodes together using Jacobi passes from their bases.
/// Missing endpoints make an argument inactive. Inputs are sorted by ID so
/// callers' iteration order cannot change floating point multiplication order.
pub fn solve(bases: &BTreeMap<String, f64>, arguments: &[Argument]) -> BTreeMap<String, Credence> {
    let bases: BTreeMap<_, _> = bases
        .iter()
        .map(|(id, value)| {
            (
                id.clone(),
                if value.is_finite() {
                    value.clamp(0.01, 0.99)
                } else {
                    0.5
                },
            )
        })
        .collect();
    let mut edges = arguments.to_vec();
    edges.sort_by(|a, b| a.id.cmp(&b.id));
    let mut values = bases.clone();
    let mut changes = BTreeMap::new();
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
            .map(|(id, &b)| {
                let (attack_product, support_product) = products[id.as_str()];
                let delta = attack_product - support_product;
                let value = if delta >= 0.0 {
                    b + (1.0 - b) * delta
                } else {
                    b + b * delta
                };
                (id.clone(), value.clamp(0.0, 1.0))
            })
            .collect();
        changes = next
            .iter()
            .map(|(id, value)| (id.clone(), (value - values[id]).abs()))
            .collect();
        values = next;
        if changes.values().all(|change| *change < 1e-9) {
            break;
        }
    }
    bases
        .into_iter()
        .map(|(id, base)| {
            let value = values[&id];
            let settled = changes.get(&id).is_some_and(|change| *change < 1e-9);
            (
                id,
                Credence {
                    base,
                    value,
                    settled,
                },
            )
        })
        .collect()
}

/// Per-mille answer with ties rounded to even.
pub fn per_mille(value: f64) -> u16 {
    let scaled = value.clamp(0.0, 1.0) * 1000.0;
    let lower = scaled.floor() as u16;
    if (scaled.fract() - 0.5).abs() < 1e-10 {
        lower + (lower % 2)
    } else {
        scaled.round() as u16
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn map(ids: &[(&str, f64)]) -> BTreeMap<String, f64> {
        ids.iter()
            .map(|(id, value)| ((*id).into(), *value))
            .collect()
    }
    fn edge(id: &str, source: &str, target: &str, supports: bool) -> Argument {
        Argument {
            id: id.into(),
            source: source.into(),
            target: target.into(),
            supports,
        }
    }
    fn near(actual: f64, expected: f64) {
        assert!((actual - expected).abs() < 1e-8, "{actual} != {expected}");
    }

    #[test]
    fn f_crd_2_ac1_df_quad_golden_support_attack() {
        // F-CRD-2: assertion below pins this behavior.
        let bases = map(&[("root", 0.5), ("source", 0.8), ("link", 0.75)]);
        let support = solve(&bases, &[edge("link", "source", "root", true)]);
        near(support["root"].value, 0.8); // energy .75 × .8 = .6
        let attack = solve(&bases, &[edge("link", "source", "root", false)]);
        near(attack["root"].value, 0.2);
        assert!(support.values().all(|v| v.settled));
    }

    #[test]
    fn ac1_df_quad_golden_edge_on_edge() {
        let bases = map(&[
            ("root", 0.5),
            ("source", 0.8),
            ("link", 0.75),
            ("undercut", 0.5),
            ("rebuttal", 1.0),
        ]);
        let edges = [
            edge("link", "source", "root", false),
            edge("undercut", "rebuttal", "link", false),
        ];
        let result = solve(&bases, &edges);
        // The source base of 1 is clamped to .99, so the undercut energy is .495.
        near(result["link"].value, 0.37875);
        near(result["root"].value, 0.3485);
        let reversed = solve(&bases, &[edges[1].clone(), edges[0].clone()]);
        assert_eq!(result, reversed);
    }

    #[test]
    fn f_crd_4_ac1_df_quad_golden_cycle() {
        // F-CRD-4 (part): assertion below pins this behavior.
        let bases = map(&[("a", 0.5), ("b", 0.5), ("ab", 0.5), ("ba", 0.5)]);
        let result = solve(
            &bases,
            &[edge("ab", "a", "b", true), edge("ba", "b", "a", true)],
        );
        // x = .5 + .25x, since the two link nodes remain at .5.
        near(result["a"].value, 2.0 / 3.0);
        near(result["b"].value, 2.0 / 3.0);
        assert!(result.values().all(|v| v.settled));
    }

    #[test]
    fn f_crd_3_ac1_df_quad_base_and_rounding() {
        // F-CRD-3: assertion below pins this behavior.
        near(base(&[]), 0.5);
        near(base(&[(0, 1)]), 0.01);
        near(base(&[(1000, 1)]), 0.99);
        near(base(&[(200, 1), (800, 3)]), 0.65);
        assert_eq!(per_mille(0.5005), 500);
        assert_eq!(per_mille(0.5015), 502);
    }
}
