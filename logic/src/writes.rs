//! C4 map writes through C1 in the capability caller voice (TECHNICAL 1, 5).
use crate::mods::attitudes::api::{self, SourceProvenance};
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

fn write(
    space: &str,
    node: &str,
    kind: &str,
    value: Vec<u8>,
    basis: &str,
    mode: WriteMode,
    source: &str,
) -> Result<String, String> {
    open::declare()?;
    let physical = open::physical(space, node)?;
    let provenance = SourceProvenance {
        source: format!("{}:{source}", crate::CAPABILITY_IDENTITY),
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

pub(crate) fn raise_claim(
    space: &str,
    question: &str,
    text: &str,
    target: Option<&str>,
    polarity: Option<Polarity>,
    mode: WriteMode,
) -> Result<String, String> {
    checked_question(space, question)?;
    if target.is_some() != polarity.is_some() {
        return Err("target_and_polarity_required_together".into());
    }
    let claim = open::claim(space, text)?;
    write(space, &claim, RAISE, vec![], "opinion", mode, "raise-claim")?;
    if let (Some(target), Some(polarity)) = (target, polarity) {
        raise_edge(space, question, polarity, &claim, target, mode)?;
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
    checked_question(space, question)?;
    checked_node(space, source)?;
    checked_node(space, target)?;
    let edge = open::edge(space, polarity_name(polarity), source, target)?;
    write(space, &edge, RAISE, vec![], "opinion", mode, "raise-edge")?;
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
        "stance",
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
        assert_eq!(dispatch(WriteMode::Draft, || "state", || "draft"), "draft");
        assert_eq!(dispatch(WriteMode::Own, || "state", || "draft"), "state");
    }

    #[test]
    fn ac1_writes_have_distinct_raise_and_stance_kinds() {
        assert_ne!(RAISE, STANCE);
        assert_eq!(polarity_name(Polarity::Attack), "attack");
    }
}
