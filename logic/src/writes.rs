//! C4 map writes through C1 in the capability caller voice (TECHNICAL 1, 5).
use crate::mods::attitudes::api::{self, SourceProvenance};
use crate::watane::host::caller;
use crate::{BasisKind, Polarity, WriteMode, open};

const RAISE: &str = "deliberation.raise";
const STANCE: &str = "deliberation.stance";

fn voice() -> String {
    format!("agent:{}", crate::CAPABILITY_IDENTITY)
}

fn dispatch<T>(mode: WriteMode, own: impl FnOnce() -> T, draft: impl FnOnce() -> T) -> T {
    match mode {
        WriteMode::Own => own(),
        WriteMode::Draft => draft(),
    }
}

fn provenance_source(source: &str, caller: &str, role_result: Option<&str>) -> String {
    let caller = if caller == "host" {
        crate::CAPABILITY_IDENTITY
    } else {
        caller
    };
    let mut provenance = format!("caller:{caller};operation:{source}");
    if let Some(result) = role_result {
        provenance.push_str(&format!(
            ";role-result:{}",
            result.replace('%', "%25").replace(';', "%3B")
        ));
    }
    provenance
}

fn write(
    space: &str,
    node: &str,
    kind: &str,
    value: Vec<u8>,
    basis: &str,
    mode: WriteMode,
    provenance_details: (&str, Option<&str>),
) -> Result<String, String> {
    open::declare()?;
    let physical = open::physical(space, node)?;
    let provenance = SourceProvenance {
        source: provenance_source(
            provenance_details.0,
            &caller::identity(),
            provenance_details.1,
        ),
    };
    let voice = voice();
    let kind = format!("{}#{kind}", crate::CAPABILITY_IDENTITY);
    dispatch(
        mode,
        || api::state(space, &physical, &kind, &value, basis, &provenance, &voice),
        || api::draft(space, &physical, &kind, &value, basis, &provenance, &voice),
    )
}

fn checked_node(space: &str, node: &str) -> Result<(), String> {
    open::declare()?;
    let record = api::get(&open::physical(space, node)?)?.ok_or("node_missing")?;
    if record.space != space
        || record.origin.capability != crate::CAPABILITY_IDENTITY
        || !matches!(
            record.kind.rsplit_once('#').map(|(_, kind)| kind),
            Some("deliberation.claim" | "deliberation.edge")
        )
    {
        return Err("node_wrong_space_or_kind".into());
    }
    Ok(())
}

fn checked_question(space: &str, question: &str) -> Result<(), String> {
    open::declare()?;
    let record = api::get(&open::physical(space, question)?)?.ok_or("question_missing")?;
    if record.space != space
        || record.origin.capability != crate::CAPABILITY_IDENTITY
        || !record.kind.ends_with("#deliberation.question")
    {
        return Err("question_wrong_space_or_kind".into());
    }
    Ok(())
}

fn polarity_name(polarity: Polarity) -> &'static str {
    match polarity {
        Polarity::Support => "support",
        Polarity::Attack => "attack",
    }
}

fn prepare_claim_target(
    target: Option<&str>,
    polarity: Option<Polarity>,
    mut check: impl FnMut(&str) -> Result<(), String>,
) -> Result<(), String> {
    if target.is_some() != polarity.is_some() {
        return Err("target_and_polarity_required_together".into());
    }
    if let Some(target) = target {
        check(target)?;
    }
    Ok(())
}

pub(crate) fn raise_claim(
    space: &str,
    question: &str,
    text: &str,
    target: Option<&str>,
    polarity: Option<Polarity>,
    mode: WriteMode,
) -> Result<String, String> {
    raise_claim_with_role_result(space, question, text, target, polarity, mode, None)
}

pub(crate) fn raise_claim_with_source(
    space: &str,
    question: &str,
    text: &str,
    target: Option<&str>,
    polarity: Option<Polarity>,
    mode: WriteMode,
    source: &str,
) -> Result<String, String> {
    checked_question(space, question)?;
    prepare_claim_target(target, polarity, |target| checked_node(space, target))?;
    let claim = open::claim(space, text)?;
    write(
        space,
        &claim,
        RAISE,
        vec![],
        "opinion",
        mode,
        (source, None),
    )?;
    if let (Some(target), Some(polarity)) = (target, polarity) {
        raise_edge_with_source(space, question, polarity, &claim, target, mode, source)?;
    }
    Ok(claim)
}

pub(crate) fn raise_edge_with_source(
    space: &str,
    question: &str,
    polarity: Polarity,
    source: &str,
    target: &str,
    mode: WriteMode,
    provenance: &str,
) -> Result<String, String> {
    checked_question(space, question)?;
    checked_node(space, source)?;
    checked_node(space, target)?;
    let edge = open::edge(space, polarity_name(polarity), source, target)?;
    write(
        space,
        &edge,
        RAISE,
        vec![],
        "opinion",
        mode,
        (provenance, None),
    )?;
    Ok(edge)
}

pub(crate) fn raise_claim_with_role_result(
    space: &str,
    question: &str,
    text: &str,
    target: Option<&str>,
    polarity: Option<Polarity>,
    mode: WriteMode,
    role_result: Option<&str>,
) -> Result<String, String> {
    checked_question(space, question)?;
    prepare_claim_target(target, polarity, |target| checked_node(space, target))?;
    let claim = open::claim(space, text)?;
    write(
        space,
        &claim,
        RAISE,
        vec![],
        "opinion",
        mode,
        ("raise-claim", role_result),
    )?;
    if let (Some(target), Some(polarity)) = (target, polarity) {
        raise_edge_with_role_result(space, question, polarity, &claim, target, mode, role_result)?;
    }
    Ok(claim)
}

pub(crate) fn raise_edge(
    space: &str,
    question: &str,
    polarity: Polarity,
    source: &str,
    target: &str,
    mode: WriteMode,
) -> Result<String, String> {
    raise_edge_with_role_result(space, question, polarity, source, target, mode, None)
}

fn raise_edge_with_role_result(
    space: &str,
    question: &str,
    polarity: Polarity,
    source: &str,
    target: &str,
    mode: WriteMode,
    role_result: Option<&str>,
) -> Result<String, String> {
    checked_question(space, question)?;
    checked_node(space, source)?;
    checked_node(space, target)?;
    let edge = open::edge(space, polarity_name(polarity), source, target)?;
    write(
        space,
        &edge,
        RAISE,
        vec![],
        "opinion",
        mode,
        ("raise-edge", role_result),
    )?;
    Ok(edge)
}

pub(crate) fn stance(
    space: &str,
    node: &str,
    per_mille: u16,
    basis: BasisKind,
    mode: WriteMode,
) -> Result<String, String> {
    checked_node(space, node)?;
    if per_mille > 1000 {
        return Err("stance_out_of_range".into());
    }
    let basis = match basis {
        BasisKind::Opinion => "opinion",
        BasisKind::Assessment => "assessment",
    };
    write(
        space,
        node,
        STANCE,
        per_mille.to_le_bytes().to_vec(),
        basis,
        mode,
        ("stance", None),
    )
}

pub(crate) fn stance_with_source(
    space: &str,
    node: &str,
    per_mille: u16,
    mode: WriteMode,
    source: &str,
) -> Result<String, String> {
    checked_node(space, node)?;
    if per_mille > 1000 {
        return Err("stance_out_of_range".into());
    }
    write(
        space,
        node,
        STANCE,
        per_mille.to_le_bytes().to_vec(),
        "opinion",
        mode,
        (source, None),
    )
}

pub(crate) fn retract(space: &str, node: &str, kind: &str, mode: WriteMode) -> Result<(), String> {
    open::declare()?;
    checked_node(space, node)?;
    if !matches!(kind, RAISE | STANCE) {
        return Err("invalid_retract_kind".into());
    }
    if matches!(mode, WriteMode::Draft) {
        return Err("draft_retraction_unsupported".into());
    }
    let kind = format!("{}#{kind}", crate::CAPABILITY_IDENTITY);
    api::retract(space, &open::physical(space, node)?, &kind, &voice())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ac1_draft_dispatch_never_writes_own_state() {
        // F-ROL-2 (part): the assertions below pin this behavior.
        assert_eq!(dispatch(WriteMode::Draft, || "state", || "draft"), "draft");
        assert_eq!(dispatch(WriteMode::Own, || "state", || "draft"), "state");
    }

    #[test]
    fn f_use_3_regress_s269_own_write_provenance_names_caller_and_role_result() {
        // F-USE-3: assertion below pins this behavior.
        assert_eq!(
            provenance_source("raise-claim", "local/other", None),
            "caller:local/other;operation:raise-claim"
        );
        assert_eq!(
            provenance_source("raise-edge", "local/deliberation", Some("a:27")),
            "caller:local/deliberation;operation:raise-edge;role-result:a:27"
        );
        assert_eq!(
            provenance_source("raise-claim", "host", Some("a:27;session:mock")),
            "caller:local/deliberation;operation:raise-claim;role-result:a:27%3Bsession:mock"
        );
        assert_ne!(
            provenance_source("raise-claim", "host", Some("a;b")),
            provenance_source("raise-claim", "host", Some("a%3Bb"))
        );
    }

    #[test]
    fn regress_s269_invalid_target_is_checked_before_claim_creation() {
        assert_eq!(
            prepare_claim_target(Some("missing"), Some(Polarity::Support), |_| {
                Err("node_missing".into())
            }),
            Err("node_missing".into())
        );
    }

    #[test]
    fn raise_and_stance_writes_have_distinct_kinds() {
        assert_ne!(RAISE, STANCE);
        assert_eq!(polarity_name(Polarity::Attack), "attack");
    }
}
