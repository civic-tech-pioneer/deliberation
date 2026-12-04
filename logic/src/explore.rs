//! Pure exploration planner: queue, next node and stop reason (TECHNICAL 4, exploration plan).

use std::collections::BTreeMap;

/// A node's priority falls below this and it is no longer worth a round (F-EXP-6).
pub const VOI_EPS: f64 = 0.01;
/// Each round already started on a node halves its priority (F-EXP-6).
const DECAY: f64 = 0.5;

/// The creator's steer of one node (F-DEL-3).
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Steer {
    Auto,
    Expand,
    Stop,
}

impl Steer {
    pub fn parse(name: &str) -> Self {
        match name {
            "expand" => Self::Expand,
            "stop" => Self::Stop,
            _ => Self::Auto,
        }
    }
}

/// Why exploration stopped (F-EXP-7).
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Stopped {
    Creator,
    Budget,
    Threshold,
}

impl Stopped {
    pub fn name(self) -> &'static str {
        match self {
            Self::Creator => "creator",
            Self::Budget => "budget",
            Self::Threshold => "threshold",
        }
    }
}

pub struct Input<'a> {
    pub voi: &'a BTreeMap<String, f64>,
    pub rounds: &'a BTreeMap<String, u32>,
    pub steers: &'a BTreeMap<String, Steer>,
    pub budget_claims: u32,
    pub budget_rounds: u32,
    pub claims_used: u32,
    pub rounds_used: u32,
    pub state: &'a str,
    pub pending: Option<&'a str>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Item {
    pub node: String,
    pub voi: f64,
    pub rounds: u32,
    pub priority: f64,
    pub steer: Steer,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Plan {
    pub queue: Vec<Item>,
    pub next: Option<String>,
    pub stopped: Option<Stopped>,
}

fn qualifies(item: &Item) -> bool {
    match item.steer {
        Steer::Expand => true,
        Steer::Stop => false,
        Steer::Auto => item.priority >= VOI_EPS,
    }
}

pub fn plan(input: &Input) -> Plan {
    let mut queue = input
        .voi
        .iter()
        .map(|(node, &voi)| {
            let voi = if voi.is_finite() { voi } else { 0.0 };
            let rounds = input.rounds.get(node).copied().unwrap_or(0);
            Item {
                node: node.clone(),
                voi,
                rounds,
                priority: voi * DECAY.powi(i32::try_from(rounds).unwrap_or(i32::MAX)),
                steer: input.steers.get(node).copied().unwrap_or(Steer::Auto),
            }
        })
        .collect::<Vec<_>>();
    let rank = |item: &Item| match item.steer {
        Steer::Expand => 0,
        Steer::Auto => 1,
        Steer::Stop => 2,
    };
    queue.sort_by(|a, b| {
        rank(a)
            .cmp(&rank(b))
            .then_with(|| b.priority.total_cmp(&a.priority))
            .then_with(|| a.node.cmp(&b.node))
    });
    let creator = matches!(input.state, "stopped" | "archived");
    let exhausted =
        input.rounds_used >= input.budget_rounds || input.claims_used >= input.budget_claims;
    let candidate = queue
        .iter()
        .find(|item| qualifies(item))
        .map(|i| i.node.clone());
    let next = if creator || exhausted {
        None
    } else {
        candidate.clone()
    };
    let stopped = if creator {
        Some(Stopped::Creator)
    } else if input.pending.is_some() || input.state == "paused" {
        None
    } else if exhausted {
        Some(Stopped::Budget)
    } else if candidate.is_none() {
        Some(Stopped::Threshold)
    } else {
        None
    };
    Plan {
        queue,
        next,
        stopped,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Fixture {
        voi: BTreeMap<String, f64>,
        rounds: BTreeMap<String, u32>,
        steers: BTreeMap<String, Steer>,
        state: &'static str,
        pending: Option<&'static str>,
        rounds_used: u32,
        claims_used: u32,
        budget: (u32, u32),
    }

    fn fixture() -> Fixture {
        Fixture {
            voi: BTreeMap::from([("a".into(), 0.4), ("b".into(), 0.2), ("c".into(), 0.001)]),
            rounds: BTreeMap::new(),
            steers: BTreeMap::new(),
            state: "exploring",
            pending: None,
            rounds_used: 0,
            claims_used: 0,
            budget: (60, 5),
        }
    }

    fn run(f: &Fixture) -> Plan {
        plan(&Input {
            voi: &f.voi,
            rounds: &f.rounds,
            steers: &f.steers,
            budget_claims: f.budget.0,
            budget_rounds: f.budget.1,
            claims_used: f.claims_used,
            rounds_used: f.rounds_used,
            state: f.state,
            pending: f.pending,
        })
    }

    fn order(plan: &Plan) -> Vec<&str> {
        plan.queue.iter().map(|i| i.node.as_str()).collect()
    }

    #[test]
    fn f_exp_6_ac1_priority_halves_per_round_started() {
        let mut f = fixture();
        f.rounds.insert("a".into(), 2);
        let result = run(&f);
        let a = result.queue.iter().find(|i| i.node == "a").expect("a");
        assert_eq!(a.priority, 0.1);
        assert_eq!(order(&result), ["b", "a", "c"]);
        assert_eq!(result.next.as_deref(), Some("b"));
    }

    #[test]
    fn f_exp_6_ac1_ties_break_by_id() {
        let mut f = fixture();
        f.voi = BTreeMap::from([("z".into(), 0.3), ("m".into(), 0.3), ("k".into(), 0.3)]);
        assert_eq!(order(&run(&f)), ["k", "m", "z"]);
    }

    #[test]
    fn f_exp_6_ac1_expand_goes_first_whatever_its_priority() {
        let mut f = fixture();
        f.steers.insert("c".into(), Steer::Expand);
        let result = run(&f);
        assert_eq!(order(&result), ["c", "a", "b"]);
        assert_eq!(result.next.as_deref(), Some("c"));
    }

    #[test]
    fn f_del_3_ac1_stop_goes_last_and_is_never_next() {
        let mut f = fixture();
        f.steers.insert("a".into(), Steer::Stop);
        let result = run(&f);
        assert_eq!(order(&result), ["b", "c", "a"]);
        assert_eq!(result.next.as_deref(), Some("b"));
    }

    #[test]
    fn f_exp_6_ac1_next_needs_priority_at_threshold() {
        let mut f = fixture();
        f.voi = BTreeMap::from([("c".into(), 0.0099), ("d".into(), 0.01)]);
        assert_eq!(run(&f).next.as_deref(), Some("d"));
        f.voi.remove("d");
        let result = run(&f);
        assert_eq!(result.next, None);
        assert_eq!(result.stopped, Some(Stopped::Threshold));
    }

    #[test]
    fn f_exp_7_ac1_stops_at_budget_rounds() {
        let mut f = fixture();
        f.rounds_used = 5;
        let result = run(&f);
        assert_eq!(result.stopped, Some(Stopped::Budget));
        assert_eq!(result.next, None);
    }

    #[test]
    fn f_exp_7_ac1_stops_at_budget_claims() {
        let mut f = fixture();
        f.claims_used = 60;
        assert_eq!(run(&f).stopped, Some(Stopped::Budget));
    }

    #[test]
    fn f_exp_7_ac1_creator_state_outranks_budget() {
        let mut f = fixture();
        f.rounds_used = 5;
        for state in ["stopped", "archived"] {
            f.state = state;
            let result = run(&f);
            assert_eq!(result.stopped, Some(Stopped::Creator));
            assert_eq!(result.next, None);
        }
    }

    #[test]
    fn f_exp_7_ac1_no_reason_while_pending_or_paused() {
        let mut f = fixture();
        f.rounds_used = 5;
        f.pending = Some("a");
        assert_eq!(run(&f).stopped, None);
        f.pending = None;
        f.state = "paused";
        assert_eq!(run(&f).stopped, None);
    }

    #[test]
    fn f_exp_7_ac1_expand_beats_threshold_but_not_budget() {
        let mut f = fixture();
        f.voi = BTreeMap::from([("c".into(), 0.0)]);
        f.steers.insert("c".into(), Steer::Expand);
        let result = run(&f);
        assert_eq!((result.next.as_deref(), result.stopped), (Some("c"), None));
        f.rounds_used = 5;
        assert_eq!(run(&f).stopped, Some(Stopped::Budget));
    }
}
