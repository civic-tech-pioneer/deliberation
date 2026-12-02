//! Versioned batch aggregates and their oracle, owned by design/TECHNICAL.md section 4.
// Copied verbatim from attitudes aa6f6a256ffaffc4c151b80a01706a7fee025747:attitudes-agg/src/lib.rs (blob b6bdcd408ea7d53b6387d45fe404c495a5396bbe)
use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;

#[derive(Clone, Debug, PartialEq)]
pub struct Attitude {
    pub id: String,
    pub author: String,
    pub voice: String,
    pub basis: String,
    pub subject: String,
    pub subject_type: String,
    pub kind: String,
    pub value: Vec<u8>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Selection {
    People,
    Agents,
    #[default]
    Both,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Basis {
    Opinion,
    Assessment,
    #[default]
    Both,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Lens {
    pub voices: Selection,
    pub basis: Basis,
    pub weights: BTreeMap<String, u32>,
    pub dropped_authors: BTreeSet<String>,
}

impl Lens {
    pub fn weight(&self, attitude: &Attitude) -> Option<u32> {
        if self.dropped_authors.contains(&attitude.author) {
            return None;
        }
        let agent = attitude.voice.starts_with("agent:");
        if matches!(
            (self.voices, agent),
            (Selection::People, true) | (Selection::Agents, false)
        ) {
            return None;
        }
        if !matches!(
            (self.basis, attitude.basis.as_str()),
            (Basis::Both, _) | (Basis::Opinion, "opinion") | (Basis::Assessment, "assessment")
        ) {
            return None;
        }
        let weight = self
            .weights
            .get(&attitude.voice)
            .or_else(|| self.weights.get(&attitude.author))
            .copied()
            .unwrap_or(1000);
        (weight > 0).then_some(weight)
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct WorkItem {
    pub subject: String,
    pub need: String,
    pub reason: String,
    pub priority: u32,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Output {
    Value(Value),
    Worklist(Vec<WorkItem>),
}

#[derive(Clone, Debug, PartialEq)]
pub struct ResultValue {
    pub version: u32,
    pub output: Output,
    pub attitude_ids: BTreeSet<String>,
    pub lens: Lens,
}

#[derive(Debug)]
pub struct Input<'a> {
    pub attitudes: &'a [Attitude],
    pub lens: &'a Lens,
    pub inputs: &'a BTreeMap<String, ResultValue>,
}

#[derive(Debug)]
pub struct Aggregate {
    pub name: String,
    pub version: u32,
    pub reads: BTreeSet<String>,
    pub subject_types: BTreeSet<String>,
    pub dependencies: Vec<String>,
    pub compute: fn(Input<'_>) -> Output,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Error {
    Duplicate(String),
    Missing(String),
    Cycle(String),
}

impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{self:?}")
    }
}

impl std::error::Error for Error {}

#[derive(Debug)]
pub struct Definition {
    nodes: BTreeMap<String, Aggregate>,
    order: Vec<String>,
}

impl Definition {
    pub fn order(&self) -> &[String] {
        &self.order
    }

    pub fn aggregate(&self, name: &str) -> Option<&Aggregate> {
        self.nodes.get(name)
    }

    pub fn new(aggregates: Vec<Aggregate>) -> Result<Self, Error> {
        let mut nodes = BTreeMap::new();
        for aggregate in aggregates {
            let name = aggregate.name.clone();
            if nodes.insert(name.clone(), aggregate).is_some() {
                return Err(Error::Duplicate(name));
            }
        }
        let mut order = Vec::new();
        let mut visiting = BTreeSet::new();
        let mut visited = BTreeSet::new();
        fn visit(
            name: &str,
            nodes: &BTreeMap<String, Aggregate>,
            visiting: &mut BTreeSet<String>,
            visited: &mut BTreeSet<String>,
            order: &mut Vec<String>,
        ) -> Result<(), Error> {
            if visited.contains(name) {
                return Ok(());
            }
            if !visiting.insert(name.to_owned()) {
                return Err(Error::Cycle(name.to_owned()));
            }
            let node = nodes
                .get(name)
                .ok_or_else(|| Error::Missing(name.to_owned()))?;
            for dependency in &node.dependencies {
                visit(dependency, nodes, visiting, visited, order)?;
            }
            visiting.remove(name);
            visited.insert(name.to_owned());
            order.push(name.to_owned());
            Ok(())
        }
        for name in nodes.keys() {
            visit(name, &nodes, &mut visiting, &mut visited, &mut order)?;
        }
        Ok(Self { nodes, order })
    }
}

pub trait Engine {
    fn evaluate(
        &self,
        definition: &Definition,
        current: &[Attitude],
        lens: &Lens,
    ) -> BTreeMap<String, ResultValue>;
}

#[derive(Debug)]
pub struct Recompute;

impl Engine for Recompute {
    fn evaluate(
        &self,
        definition: &Definition,
        current: &[Attitude],
        lens: &Lens,
    ) -> BTreeMap<String, ResultValue> {
        let mut results: BTreeMap<String, ResultValue> = BTreeMap::new();
        for name in &definition.order {
            let node = &definition.nodes[name];
            let filtered: Vec<_> = current
                .iter()
                .filter(|a| {
                    node.reads.contains(&a.kind)
                        && node.subject_types.contains(&a.subject_type)
                        && lens.weight(a).is_some()
                })
                .cloned()
                .collect();
            let inputs: BTreeMap<_, _> = node
                .dependencies
                .iter()
                .map(|name| (name.clone(), results[name].clone()))
                .collect();
            let mut ids: BTreeSet<_> = filtered.iter().map(|a| a.id.clone()).collect();
            for input in inputs.values() {
                ids.extend(input.attitude_ids.iter().cloned());
            }
            let output = (node.compute)(Input {
                attitudes: &filtered,
                lens,
                inputs: &inputs,
            });
            results.insert(
                name.clone(),
                ResultValue {
                    version: node.version,
                    output,
                    attitude_ids: ids,
                    lens: lens.clone(),
                },
            );
        }
        results
    }
}

#[derive(Clone, Debug)]
pub enum LogEntry {
    State(Attitude),
    Retract {
        author: String,
        voice: String,
        subject: String,
        kind: String,
    },
}

pub fn current(log: &[LogEntry]) -> Vec<Attitude> {
    let mut values = BTreeMap::new();
    for entry in log {
        match entry {
            LogEntry::State(a) => {
                values.insert(
                    (
                        a.author.clone(),
                        a.voice.clone(),
                        a.subject.clone(),
                        a.kind.clone(),
                    ),
                    a.clone(),
                );
            }
            LogEntry::Retract {
                author,
                voice,
                subject,
                kind,
            } => {
                values.remove(&(author.clone(), voice.clone(), subject.clone(), kind.clone()));
            }
        }
    }
    values.into_values().collect()
}

pub fn oracle<E: Engine>(
    candidate: &E,
    definition: &Definition,
    log: &[LogEntry],
    lens: &Lens,
) -> Result<(), usize> {
    for step in 0..=log.len() {
        let current = current(&log[..step]);
        if candidate.evaluate(definition, &current, lens)
            != Recompute.evaluate(definition, &current, lens)
        {
            return Err(step);
        }
    }
    Ok(())
}

pub fn seeded_log(seed: u64, length: usize, kind: &str, subject_type: &str) -> Vec<LogEntry> {
    let mut state = if seed == 0 { 0x9e3779b97f4a7c15 } else { seed };
    let mut log = Vec::with_capacity(length);
    for index in 0..length {
        state ^= state << 13;
        state ^= state >> 7;
        state ^= state << 17;
        let subject = format!("item:{}", state % 7);
        let author = format!("person:{}", state % 3);
        let voice = if state & 1 == 0 {
            "self"
        } else {
            "agent:probe"
        }
        .to_owned();
        if state & 7 == 0 {
            log.push(LogEntry::Retract {
                author,
                voice,
                subject,
                kind: kind.to_owned(),
            });
        } else {
            log.push(LogEntry::State(Attitude {
                id: format!("a:{index}"),
                author,
                voice,
                basis: if state & 2 == 0 {
                    "opinion"
                } else {
                    "assessment"
                }
                .to_owned(),
                subject,
                subject_type: subject_type.into(),
                kind: kind.to_owned(),
                value: vec![state as u8],
            }));
        }
    }
    log
}

#[cfg(test)]
mod tests {
    use super::*;
    fn count(input: Input<'_>) -> Output {
        Output::Value(Value::from(input.attitudes.len()))
    }
    fn todo(input: Input<'_>) -> Output {
        Output::Worklist(if input.attitudes.is_empty() {
            vec![WorkItem {
                subject: "item:1".into(),
                need: "rating".into(),
                reason: "unrated".into(),
                priority: 1000,
            }]
        } else {
            vec![]
        })
    }
    fn node(name: &str, dependencies: Vec<String>, compute: fn(Input<'_>) -> Output) -> Aggregate {
        Aggregate {
            name: name.into(),
            version: 1,
            reads: ["rating.score".into()].into(),
            subject_types: ["rating.item".into()].into(),
            dependencies,
            compute,
        }
    }
    #[test]
    fn ac1_dag_and_cycle() {
        assert_eq!(
            Definition::new(vec![
                node("a", vec!["b".into()], count),
                node("b", vec!["a".into()], count)
            ])
            .err(),
            Some(Error::Cycle("a".into()))
        );
        assert_eq!(
            Definition::new(vec![node("a", vec![], count), node("a", vec![], count)]).err(),
            Some(Error::Duplicate("a".into()))
        );
    }
    #[test]
    fn ac2_lens_and_worklist() {
        let definition = Definition::new(vec![
            node("score", vec![], count),
            node("todo", vec!["score".into()], todo),
        ])
        .expect("valid DAG");
        let log = seeded_log(42, 1, "rating.score", "rating.item");
        let all = Recompute.evaluate(&definition, &current(&log), &Lens::default());
        assert_eq!(all["score"].version, 1);
        assert_eq!(all["score"].attitude_ids.len(), 1);
        assert_eq!(all["todo"].attitude_ids.len(), 1);
        assert_eq!(all["todo"].output, Output::Worklist(vec![]));
        let lens = Lens {
            voices: Selection::People,
            ..Lens::default()
        };
        assert_eq!(
            Recompute.evaluate(&definition, &current(&log), &lens)["score"].lens,
            lens
        );
    }
    struct WrongEngine;
    impl Engine for WrongEngine {
        fn evaluate(
            &self,
            definition: &Definition,
            current: &[Attitude],
            lens: &Lens,
        ) -> BTreeMap<String, ResultValue> {
            let mut values = Recompute.evaluate(definition, current, lens);
            if !current.is_empty() {
                values.get_mut("score").expect("score exists").output =
                    Output::Value(Value::from(999));
            }
            values
        }
    }

    #[test]
    fn ac4_oracle_rejects_divergence() {
        let definition = Definition::new(vec![node("score", vec![], count)]).expect("valid DAG");
        let log = seeded_log(240, 200, "rating.score", "rating.item");
        let first = (1..=log.len())
            .find(|step| !current(&log[..*step]).is_empty())
            .expect("seed includes a state");
        assert_eq!(
            oracle(&WrongEngine, &definition, &log, &Lens::default()),
            Err(first)
        );
    }

    #[test]
    fn ac4_seeded_oracle() {
        let definition = Definition::new(vec![node("score", vec![], count)]).expect("valid DAG");
        assert_eq!(
            oracle(
                &Recompute,
                &definition,
                &seeded_log(240, 200, "rating.score", "rating.item"),
                &Lens::default()
            ),
            Ok(())
        );
    }
    fn attitude(
        id: &str,
        author: &str,
        voice: &str,
        basis: &str,
        kind: &str,
        subject_type: &str,
    ) -> Attitude {
        Attitude {
            id: id.into(),
            author: author.into(),
            voice: voice.into(),
            basis: basis.into(),
            subject: "item:1".into(),
            subject_type: subject_type.into(),
            kind: kind.into(),
            value: vec![1],
        }
    }

    #[test]
    fn ac1_order_version_and_missing_dependency() {
        fn from_dependency(input: Input<'_>) -> Output {
            input.inputs["z_score"].output.clone()
        }
        let mut dependent = node("a_copy", vec!["z_score".into()], from_dependency);
        dependent.version = 9;
        dependent.reads.clear();
        let definition =
            Definition::new(vec![dependent, node("z_score", vec![], count)]).expect("valid DAG");
        assert_eq!(definition.order(), &["z_score", "a_copy"]);
        let row = attitude(
            "a:1",
            "alice",
            "self",
            "opinion",
            "rating.score",
            "rating.item",
        );
        let result = Recompute.evaluate(&definition, &[row], &Lens::default());
        assert_eq!(result["a_copy"].output, Output::Value(Value::from(1)));
        assert_eq!(result["a_copy"].version, 9);
        assert_eq!(
            Definition::new(vec![node("a", vec!["missing".into()], count)]).err(),
            Some(Error::Missing("missing".into()))
        );
    }

    #[test]
    fn ac2_lens_filters_and_integer_weights() {
        let alice = attitude(
            "a:1",
            "alice",
            "self",
            "opinion",
            "rating.score",
            "rating.item",
        );
        let agent = attitude(
            "a:2",
            "alice",
            "agent:rater",
            "assessment",
            "rating.score",
            "rating.item",
        );
        let wrong_kind = attitude(
            "a:3",
            "bob",
            "self",
            "opinion",
            "other.score",
            "rating.item",
        );
        let wrong_type = attitude(
            "a:4",
            "bob",
            "self",
            "opinion",
            "rating.score",
            "other.item",
        );
        let rows = [alice.clone(), agent.clone(), wrong_kind, wrong_type];
        let definition = Definition::new(vec![node("score", vec![], count)]).expect("valid DAG");
        let score = |lens: Lens| {
            Recompute.evaluate(&definition, &rows, &lens)["score"]
                .output
                .clone()
        };
        assert_eq!(score(Lens::default()), Output::Value(Value::from(2)));
        assert_eq!(
            score(Lens {
                voices: Selection::People,
                ..Lens::default()
            }),
            Output::Value(Value::from(1))
        );
        assert_eq!(
            score(Lens {
                voices: Selection::Agents,
                ..Lens::default()
            }),
            Output::Value(Value::from(1))
        );
        assert_eq!(
            score(Lens {
                basis: Basis::Opinion,
                ..Lens::default()
            }),
            Output::Value(Value::from(1))
        );
        assert_eq!(
            score(Lens {
                basis: Basis::Assessment,
                ..Lens::default()
            }),
            Output::Value(Value::from(1))
        );
        assert_eq!(
            score(Lens {
                dropped_authors: ["alice".into()].into(),
                ..Lens::default()
            }),
            Output::Value(Value::from(0))
        );
        let weighted = Lens {
            weights: BTreeMap::from([("alice".into(), 500), ("agent:rater".into(), 1500)]),
            ..Lens::default()
        };
        assert_eq!(weighted.weight(&alice), Some(500));
        assert_eq!(weighted.weight(&agent), Some(1500));
        let zero = Lens {
            weights: BTreeMap::from([("alice".into(), 0)]),
            ..Lens::default()
        };
        assert_eq!(score(zero), Output::Value(Value::from(0)));
    }

    #[test]
    fn ac3_ids_flow_through_dependencies() {
        let mut child = node("child", vec!["parent".into()], count);
        child.reads.clear();
        let definition =
            Definition::new(vec![child, node("parent", vec![], count)]).expect("valid DAG");
        let row = attitude(
            "a:1",
            "alice",
            "self",
            "opinion",
            "rating.score",
            "rating.item",
        );
        let results = Recompute.evaluate(&definition, &[row], &Lens::default());
        assert_eq!(
            results["child"].attitude_ids,
            BTreeSet::from(["a:1".into()])
        );
    }

    #[test]
    fn ac4_current_retraction_and_last_step() {
        let row = attitude(
            "a:1",
            "alice",
            "self",
            "opinion",
            "rating.score",
            "rating.item",
        );
        let log = vec![
            LogEntry::State(row.clone()),
            LogEntry::Retract {
                author: row.author.clone(),
                voice: row.voice.clone(),
                subject: row.subject.clone(),
                kind: row.kind.clone(),
            },
        ];
        assert!(current(&log).is_empty());
        assert_eq!(current(&log[..1]), vec![row.clone()]);
        struct LastStep;
        impl Engine for LastStep {
            fn evaluate(
                &self,
                definition: &Definition,
                current: &[Attitude],
                lens: &Lens,
            ) -> BTreeMap<String, ResultValue> {
                let mut values = Recompute.evaluate(definition, current, lens);
                if current.len() == 2 {
                    values.get_mut("score").expect("score exists").version = 2;
                }
                values
            }
        }
        let definition = Definition::new(vec![node("score", vec![], count)]).expect("valid DAG");
        let second = attitude(
            "a:2",
            "bob",
            "self",
            "opinion",
            "rating.score",
            "rating.item",
        );
        let last = vec![LogEntry::State(row), LogEntry::State(second)];
        assert_eq!(
            oracle(&LastStep, &definition, &last, &Lens::default()),
            Err(last.len())
        );
        assert!(
            seeded_log(0, 10, "rating.score", "rating.item")
                .iter()
                .any(|entry| matches!(entry, LogEntry::State(_)))
        );
    }
    #[test]
    fn regress_neutral_weight_and_empty_prefix() {
        let row = attitude(
            "a:1",
            "alice",
            "self",
            "opinion",
            "rating.score",
            "rating.item",
        );
        assert_eq!(Lens::default().weight(&row), Some(1000));
        struct WrongOnlyWhenEmpty;
        impl Engine for WrongOnlyWhenEmpty {
            fn evaluate(
                &self,
                definition: &Definition,
                current: &[Attitude],
                lens: &Lens,
            ) -> BTreeMap<String, ResultValue> {
                let mut values = Recompute.evaluate(definition, current, lens);
                if current.is_empty() {
                    values.get_mut("score").expect("score exists").version = 2;
                }
                values
            }
        }
        let definition = Definition::new(vec![node("score", vec![], count)]).expect("valid DAG");
        assert_eq!(
            oracle(
                &WrongOnlyWhenEmpty,
                &definition,
                &[LogEntry::State(row)],
                &Lens::default()
            ),
            Err(0)
        );
    }
}
