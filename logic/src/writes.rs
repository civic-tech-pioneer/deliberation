//! C4 map writes through C1 in the capability caller voice (TECHNICAL 1, 5).
use crate::mods::attitudes::api::{self, SourceProvenance};
use crate::watane::host::caller;
use crate::{BasisKind, Polarity, WriteMode, open, read};

const RAISE: &str = "deliberation.raise";
const STANCE: &str = "deliberation.stance";
/// What "outside my knowledge" counts as (F-JDG-3).
const OUTSIDE_KNOWLEDGE: u16 = 500;
const MODEL_MAX_BYTES: usize = 200;

fn voice() -> Result<String, String> {
    Ok(format!("agent:{}", crate::installed_identity()?))
}

fn page_self(caller: &str, mode: WriteMode) -> bool {
    caller == "page" && matches!(mode, WriteMode::Own)
}

#[derive(Debug, PartialEq, Eq)]
enum StoreRoute {
    SelfState,
    AgentState,
    Draft,
}

fn store_route(
    space: &str,
    kind: &str,
    mode: WriteMode,
    direct_page: bool,
    caller: &str,
) -> StoreRoute {
    match mode {
        WriteMode::Draft => StoreRoute::Draft,
        WriteMode::Own
            if direct_page
                && page_self(caller, mode)
                && space.starts_with("shared:")
                && kind == STANCE =>
        {
            StoreRoute::Draft
        }
        WriteMode::Own
            if direct_page && page_self(caller, mode) && !space.starts_with("shared:") =>
        {
            StoreRoute::SelfState
        }
        WriteMode::Own => StoreRoute::AgentState,
    }
}

#[cfg(test)]
fn dispatch<T>(mode: WriteMode, own: impl FnOnce() -> T, draft: impl FnOnce() -> T) -> T {
    match mode {
        WriteMode::Own => own(),
        WriteMode::Draft => draft(),
    }
}

fn provenance_source(
    source: &str,
    caller: &str,
    role_result: Option<&str>,
    identity: &str,
) -> String {
    let caller = if caller == "host" { identity } else { caller };
    let mut provenance = format!("caller:{caller};operation:{source}");
    if let Some(result) = role_result {
        provenance.push_str(&format!(";role-result:{}", escape(result)));
    }
    provenance
}

fn raise_source(source: &str, kind: &str, question: Option<&str>) -> String {
    let mut source = source.to_owned();
    if kind == RAISE
        && let Some(question) = question
    {
        source.push_str(&format!(";question:{}", escape(question)));
    }
    source
}

async fn write(
    space: &str,
    node: &str,
    kind: &str,
    value: Vec<u8>,
    basis: &str,
    mode: WriteMode,
    provenance_details: (Details<'_>, Option<&str>),
) -> Result<String, String> {
    let (details, question) = provenance_details;
    let source = provenance_source(
        details.operation,
        &caller::identity().map_err(|e| format!("caller:{e:?}"))?,
        details.role_result,
        &crate::installed_identity()?,
    );
    store(
        space,
        node,
        kind,
        value,
        basis,
        mode,
        WriteSource {
            value: raise_source(&source, kind, question),
            direct_page: details.direct_page,
        },
    )
    .await
}

struct WriteSource {
    value: String,
    direct_page: bool,
}

async fn store(
    space: &str,
    node: &str,
    kind: &str,
    value: Vec<u8>,
    basis: &str,
    mode: WriteMode,
    source: WriteSource,
) -> Result<String, String> {
    open::declare().await?;
    let physical = open::physical(space, node)?;
    let provenance = SourceProvenance {
        source: source.value,
    };
    let voice = voice()?;
    let caller = caller::identity().map_err(|e| format!("caller:{e:?}"))?;
    let route = store_route(space, kind, mode, source.direct_page, &caller);
    let kind = format!("{}#{kind}", crate::installed_identity()?);
    match route {
        StoreRoute::Draft => {
            api::draft(
                space.to_owned(),
                physical,
                kind,
                value,
                basis.to_owned(),
                provenance,
                voice,
            )
            .await
        }
        StoreRoute::SelfState => {
            api::state_as(
                space.to_owned(),
                physical,
                kind,
                value,
                basis.to_owned(),
                provenance,
                "self".into(),
                None,
            )
            .await
        }
        StoreRoute::AgentState => {
            api::state(
                space.to_owned(),
                physical,
                kind,
                value,
                basis.to_owned(),
                provenance,
                voice,
            )
            .await
        }
    }
}

async fn checked_node(space: &str, node: &str) -> Result<(), String> {
    open::declare().await?;
    let record = api::get(open::physical(space, node)?.to_owned())
        .await?
        .ok_or("node_missing")?;
    if record.space != space
        || record.origin.capability != crate::installed_identity()?
        || !matches!(
            record.kind.rsplit_once('#').map(|(_, kind)| kind),
            Some("deliberation.claim" | "deliberation.edge")
        )
    {
        return Err("node_wrong_space_or_kind".into());
    }
    Ok(())
}

fn is_question_root(
    snapshot: &open::Snapshot,
    question: &str,
    target: &str,
) -> Result<bool, String> {
    let roots = &snapshot
        .questions
        .iter()
        .find(|entry| entry.question_id == question)
        .ok_or("question_missing")?
        .root_ids;
    Ok(roots.iter().any(|root| root == target))
}

async fn checked_confirmed_target(space: &str, question: &str, target: &str) -> Result<(), String> {
    checked_node(space, target).await?;
    if is_question_root(&open::snapshot(space)?, question, target)? {
        return Ok(());
    }
    if read::raised_in_map(space, question, target).await? {
        Ok(())
    } else {
        Err("node_missing".into())
    }
}

async fn checked_question(space: &str, question: &str) -> Result<(), String> {
    open::declare().await?;
    let record = api::get(open::physical(space, question)?.to_owned())
        .await?
        .ok_or("question_missing")?;
    if record.space != space
        || record.origin.capability != crate::installed_identity()?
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

#[derive(Clone, Copy)]
pub(crate) struct Details<'a> {
    operation: &'a str,
    role_result: Option<&'a str>,
    direct_page: bool,
}

impl<'a> Details<'a> {
    pub(crate) fn internal(operation: &'a str, role_result: Option<&'a str>) -> Self {
        Self {
            operation,
            role_result,
            direct_page: false,
        }
    }

    fn page(operation: &'a str) -> Self {
        Self {
            operation,
            role_result: None,
            direct_page: true,
        }
    }
}

pub(crate) async fn raise_claim(
    space: &str,
    question: &str,
    text: &str,
    target: Option<&str>,
    polarity: Option<Polarity>,
    mode: WriteMode,
) -> Result<String, String> {
    raise_claim_with(
        space,
        question,
        text,
        target,
        polarity,
        mode,
        Details::page("raise-claim"),
        Details::page("raise-edge"),
    )
    .await
}

pub(crate) async fn raise_claim_with_role_result(
    space: &str,
    question: &str,
    text: &str,
    target: Option<&str>,
    polarity: Option<Polarity>,
    mode: WriteMode,
    role_result: Option<&str>,
) -> Result<String, String> {
    raise_claim_with(
        space,
        question,
        text,
        target,
        polarity,
        mode,
        Details::internal("raise-claim", role_result),
        Details::internal("raise-edge", role_result),
    )
    .await
}

/// A confirmation step is keyed by its draft and destination. C1's append-only history is the
/// receipt: a retry after the host quits must not append a second raise for either subject.
pub(crate) async fn raise_confirmed_claim(
    space: &str,
    question: &str,
    text: &str,
    target: &str,
    polarity: Polarity,
    draft: &str,
    result: &str,
) -> Result<String, String> {
    raise_confirmed_claim_with(
        &mut RealConfirmedClaimPath,
        &ConfirmedClaimInput {
            space,
            question,
            text,
            target,
            polarity,
            draft,
            result,
        },
    )
    .await
}

struct ConfirmedClaimInput<'a> {
    space: &'a str,
    question: &'a str,
    text: &'a str,
    target: &'a str,
    polarity: Polarity,
    draft: &'a str,
    result: &'a str,
}

/// The confirmed path owns validation, allocation and publication in that order.
trait ConfirmedClaimPath {
    async fn check_question(&mut self, space: &str, question: &str) -> Result<(), String>;
    async fn check_target(
        &mut self,
        space: &str,
        question: &str,
        target: &str,
    ) -> Result<(), String>;
    async fn claim(&mut self, space: &str, text: &str) -> Result<String, String>;
    async fn finish(&mut self, input: &ConfirmedClaimInput<'_>, claim: &str) -> Result<(), String>;
}

async fn raise_confirmed_claim_with(
    path: &mut impl ConfirmedClaimPath,
    input: &ConfirmedClaimInput<'_>,
) -> Result<String, String> {
    path.check_question(input.space, input.question).await?;
    // Validate the target before allocating a C1 claim subject; a missing target leaves no orphan.
    path.check_target(input.space, input.question, input.target)
        .await?;
    let claim = path.claim(input.space, input.text).await?;
    path.finish(input, &claim).await?;
    Ok(claim)
}

struct RealConfirmedClaimPath;

impl ConfirmedClaimPath for RealConfirmedClaimPath {
    async fn check_question(&mut self, space: &str, question: &str) -> Result<(), String> {
        checked_question(space, question).await
    }

    async fn check_target(
        &mut self,
        space: &str,
        question: &str,
        target: &str,
    ) -> Result<(), String> {
        // A C1 subject survives retraction; a non-root target needs a live raise.
        checked_confirmed_target(space, question, target).await
    }

    async fn claim(&mut self, space: &str, text: &str) -> Result<String, String> {
        open::claim(space, text).await.map(|(id, _)| id)
    }

    async fn finish(&mut self, input: &ConfirmedClaimInput<'_>, claim: &str) -> Result<(), String> {
        let edge = open::edge(
            input.space,
            polarity_name(input.polarity),
            claim,
            input.target,
        )
        .await?
        .0;
        // C1 subject IDs are allocated, not derived from our public IDs. Persist both mappings
        // before appending an attitude, or a quit could allocate a second physical subject (#156).
        crate::commit::committed(|| Ok(()))?;
        confirmed_raises_with(
            &mut RealConfirmationC1,
            input.space,
            &open::physical(input.space, claim)?,
            &open::physical(input.space, &edge)?,
            &caller::identity().map_err(|e| format!("caller:{e:?}"))?,
            input.draft,
            input.result,
        )
        .await
    }
}

fn confirmation_source(
    operation: &str,
    caller: &str,
    draft: &str,
    result: &str,
) -> Result<String, String> {
    Ok(provenance_source(
        operation,
        caller,
        Some(&format!("draft:{draft};result:{result}")),
        &crate::installed_identity()?,
    ))
}

/// Only C1 primitives cross this seam. The decision to skip a repeated append stays here.
trait ConfirmationC1 {
    async fn history(
        &mut self,
        space: &str,
        subject: &str,
        kind: &str,
    ) -> Result<Vec<(String, String)>, String>;
    async fn state(
        &mut self,
        space: &str,
        subject: &str,
        kind: &str,
        source: String,
    ) -> Result<(), String>;
    async fn current(
        &mut self,
        space: &str,
        subject: &str,
        kind: &str,
    ) -> Result<Vec<String>, String>;
    async fn retract(&mut self, space: &str, subject: &str, kind: &str) -> Result<(), String>;
}

struct RealConfirmationC1;

impl ConfirmationC1 for RealConfirmationC1 {
    async fn history(
        &mut self,
        space: &str,
        subject: &str,
        kind: &str,
    ) -> Result<Vec<(String, String)>, String> {
        Ok(
            api::history(space.into(), vec![kind.into()], Some(vec![subject.into()]))
                .await?
                .into_iter()
                .map(|entry| (entry.attitude.prov.source, entry.attitude.state))
                .collect(),
        )
    }

    async fn state(
        &mut self,
        space: &str,
        subject: &str,
        kind: &str,
        source: String,
    ) -> Result<(), String> {
        api::state(
            space.into(),
            subject.into(),
            kind.into(),
            vec![],
            "opinion".into(),
            SourceProvenance { source },
            voice()?,
        )
        .await
        .map(|_| ())
    }

    async fn current(
        &mut self,
        space: &str,
        subject: &str,
        kind: &str,
    ) -> Result<Vec<String>, String> {
        Ok(
            api::current(space.into(), vec![kind.into()], Some(vec![subject.into()]))
                .await?
                .into_iter()
                .map(|entry| entry.voice)
                .collect(),
        )
    }

    async fn retract(&mut self, space: &str, subject: &str, kind: &str) -> Result<(), String> {
        api::retract(space.into(), subject.into(), kind.into(), voice()?).await
    }
}

async fn confirmed_raises_with(
    c1: &mut impl ConfirmationC1,
    space: &str,
    claim: &str,
    edge: &str,
    caller: &str,
    draft: &str,
    result: &str,
) -> Result<(), String> {
    let kind = format!("{}#{RAISE}", crate::installed_identity()?);
    write_once_with(
        c1,
        space,
        claim,
        &kind,
        confirmation_source("raise-claim", caller, draft, result)?,
    )
    .await?;
    write_once_with(
        c1,
        space,
        edge,
        &kind,
        confirmation_source("raise-edge", caller, draft, result)?,
    )
    .await
}

async fn write_once_with(
    c1: &mut impl ConfirmationC1,
    space: &str,
    subject: &str,
    kind: &str,
    source: String,
) -> Result<(), String> {
    let history = c1.history(space, subject, kind).await?;
    if has_receipt(
        history
            .iter()
            .map(|(recorded, state)| (recorded.as_str(), state.as_str())),
        &source,
    ) {
        return Ok(());
    }
    c1.state(space, subject, kind, source).await
}

fn has_receipt<'a>(history: impl IntoIterator<Item = (&'a str, &'a str)>, source: &str) -> bool {
    history
        .into_iter()
        .any(|(recorded, state)| recorded == source && state == "stated")
}

/// A retraction already visible in C1 needs no further log entry on recovery.
pub(crate) async fn retract_confirmed(space: &str, node: &str) -> Result<(), String> {
    open::declare().await?;
    checked_node(space, node).await?;
    retract_confirmed_with(
        &mut RealConfirmationC1,
        space,
        &open::physical(space, node)?,
    )
    .await
}

async fn retract_confirmed_with(
    c1: &mut impl ConfirmationC1,
    space: &str,
    subject: &str,
) -> Result<(), String> {
    let kind = format!("{}#{RAISE}", crate::installed_identity()?);
    let current = c1.current(space, subject, &kind).await?;
    let own_voice = voice()?;
    if current.iter().any(|entry| entry == &own_voice) {
        c1.retract(space, subject, &kind).await?;
    }
    Ok(())
}

pub(crate) async fn raise_edge(
    space: &str,
    question: &str,
    polarity: Polarity,
    source: &str,
    target: &str,
    mode: WriteMode,
) -> Result<String, String> {
    raise_edge_with(
        space,
        question,
        polarity,
        source,
        target,
        mode,
        Details::page("raise-edge"),
    )
    .await
}

/// The one claim path: `claim_details` is the claim's provenance pair, `edge_details` the edge's.
#[expect(clippy::too_many_arguments, reason = "the callers' signatures stay")]
pub(crate) async fn raise_claim_with(
    space: &str,
    question: &str,
    text: &str,
    target: Option<&str>,
    polarity: Option<Polarity>,
    mode: WriteMode,
    claim_details: Details<'_>,
    edge_details: Details<'_>,
) -> Result<String, String> {
    checked_question(space, question).await?;
    prepare_claim_target(target, polarity, |_| Ok(()))?;
    if let Some(target) = target {
        checked_node(space, target).await?;
    }
    let (claim, allocated) = open::claim(space, text).await?;
    if let Err(error) = write(
        space,
        &claim,
        RAISE,
        vec![],
        "opinion",
        mode,
        (claim_details, Some(question)),
    )
    .await
    {
        return Err(failed_raise(
            space,
            &claim,
            allocated,
            mode,
            claim_details,
            &caller::identity().unwrap_or_default(),
            error,
            open::forget_new_subject,
        ));
    }
    if let (Some(target), Some(polarity)) = (target, polarity) {
        raise_edge_with(
            space,
            question,
            polarity,
            &claim,
            target,
            mode,
            edge_details,
        )
        .await?;
    }
    Ok(claim)
}

/// The one edge path, with the provenance pair the caller names.
pub(crate) async fn raise_edge_with(
    space: &str,
    question: &str,
    polarity: Polarity,
    source: &str,
    target: &str,
    mode: WriteMode,
    details: Details<'_>,
) -> Result<String, String> {
    checked_question(space, question).await?;
    checked_node(space, source).await?;
    checked_node(space, target).await?;
    let (edge, allocated) = open::edge(space, polarity_name(polarity), source, target).await?;
    if let Err(error) = write(
        space,
        &edge,
        RAISE,
        vec![],
        "opinion",
        mode,
        (details, Some(question)),
    )
    .await
    {
        return Err(failed_raise(
            space,
            &edge,
            allocated,
            mode,
            details,
            &caller::identity().unwrap_or_default(),
            error,
            open::forget_new_subject,
        ));
    }
    Ok(edge)
}

#[expect(
    clippy::too_many_arguments,
    reason = "the cleanup seam takes the write context, original error and injected mapping mutation"
)]
fn failed_raise(
    space: &str,
    node: &str,
    allocated: bool,
    mode: WriteMode,
    details: Details<'_>,
    caller: &str,
    error: String,
    forget: impl FnOnce(&str, &str) -> Result<(), String>,
) -> String {
    if allocated
        && details.direct_page
        && page_self(caller, mode)
        && error == "self_state_not_granted"
    {
        // A cleanup error must not hide the permission refusal the person needs to act on.
        let _ = forget(space, node);
    }
    error
}

pub(crate) async fn stance(
    space: &str,
    node: &str,
    per_mille: u16,
    basis: BasisKind,
    mode: WriteMode,
) -> Result<String, String> {
    let basis = match basis {
        BasisKind::Opinion => "opinion",
        BasisKind::Assessment => "assessment",
    };
    stance_with(space, node, per_mille, basis, mode, Details::page("stance")).await
}

pub(crate) async fn stance_with(
    space: &str,
    node: &str,
    per_mille: u16,
    basis: &str,
    mode: WriteMode,
    details: Details<'_>,
) -> Result<String, String> {
    checked_node(space, node).await?;
    if per_mille > 1000 {
        return Err("stance_out_of_range".into());
    }
    write(
        space,
        node,
        STANCE,
        per_mille.to_le_bytes().to_vec(),
        basis,
        mode,
        (details, None),
    )
    .await
}

fn escape(value: &str) -> String {
    value.replace('%', "%25").replace(';', "%3B")
}

/// The checks of an impression that need no store (F-JDG-1): the caller is an enabled judge of
/// the question, the value is a per-mille and the model is named.
fn check_impression(
    caller: &str,
    judges: &[String],
    per_mille: Option<u16>,
    model: &str,
) -> Result<u16, String> {
    if !judges
        .iter()
        .any(|judge| judge == &format!("caller:{caller}"))
    {
        return Err("judge_not_enabled".into());
    }
    let value = per_mille.unwrap_or(OUTSIDE_KNOWLEDGE);
    if value > 1000 {
        return Err("impression_out_of_range".into());
    }
    if model.trim().is_empty() || model.len() > MODEL_MAX_BYTES {
        return Err("invalid_model".into());
    }
    Ok(value)
}

fn check_impression_in_question(
    caller: &str,
    judges: &[String],
    per_mille: Option<u16>,
    model: &str,
    in_map: impl FnOnce() -> Result<bool, String>,
) -> Result<u16, String> {
    let value = check_impression(caller, judges, per_mille, model)?;
    if !in_map()? {
        return Err("node_not_in_question".into());
    }
    Ok(value)
}

/// An outside judge's impression on a node of `question`, as an assessment in deliberation's
/// capability voice with the caller in provenance (S360 voice ruling).
pub(crate) async fn impression(
    space: &str,
    question: &str,
    node: &str,
    per_mille: Option<u16>,
    model: &str,
) -> Result<String, String> {
    checked_question(space, question).await?;
    checked_node(space, node).await?;
    let caller = caller::identity().map_err(|e| format!("caller:{e:?}"))?;
    let governance = crate::jobs::view(space, question)?;
    check_impression(&caller, &governance.judges, per_mille, model)?;
    let known = crate::read::in_map(space, question, node).await?;
    let value =
        check_impression_in_question(&caller, &governance.judges, per_mille, model, || Ok(known))?;
    // C1's label comes from the authenticated immediate caller, never the model
    // or a value supplied by the outside agent.
    let label = crate::judge::label_for_caller(&caller);
    let request = format!(
        "outside:{}",
        crate::identity::digest(
            format!("{caller}\0{space}\0{question}\0{node}\0{model}\0{value}").as_bytes()
        )
    );
    let request = if per_mille.is_none() {
        format!("{request}:outside-knowledge")
    } else {
        request
    };
    let physical = open::physical(space, node)?;
    crate::judge::relay(space, &physical, value, &request, &label).await
}

pub(crate) async fn retract(
    space: &str,
    node: &str,
    kind: &str,
    mode: WriteMode,
) -> Result<(), String> {
    open::declare().await?;
    checked_node(space, node).await?;
    if !matches!(kind, RAISE | STANCE) {
        return Err("invalid_retract_kind".into());
    }
    if matches!(mode, WriteMode::Draft) {
        return Err("draft_retraction_unsupported".into());
    }
    let is_raise = kind == RAISE;
    let kind = format!("{}#{kind}", crate::installed_identity()?);
    if page_self(
        &caller::identity().map_err(|e| format!("caller:{e:?}"))?,
        mode,
    ) {
        let physical = open::physical(space, node)?;
        let current = api::current(
            space.to_owned(),
            vec![kind.clone()],
            Some(vec![physical.clone()]),
        )
        .await?;
        if is_raise {
            let agent_voice = voice()?;
            let selected = ["self", agent_voice.as_str()]
                .into_iter()
                .find(|voice| {
                    current.iter().any(|entry| {
                        entry.subject == physical
                            && entry.kind == kind
                            && entry.voice == *voice
                            && (*voice == "self" || direct_page_raise_source(&entry.prov.source))
                    })
                })
                .ok_or("page_raise_not_found")?;
            if selected == "self" {
                api::retract_as(space.to_owned(), physical, kind, "self".into(), None).await
            } else {
                api::retract(space.to_owned(), physical, kind, voice()?).await
            }
        } else {
            if !current.iter().any(|entry| {
                entry.subject == physical && entry.kind == kind && entry.voice == "self"
            }) {
                return Err("page_stance_not_found".into());
            }
            api::retract_as(space.to_owned(), physical, kind, "self".into(), None).await
        }
    } else {
        api::retract(
            space.to_owned(),
            open::physical(space, node)?,
            kind,
            voice()?,
        )
        .await
    }
}

fn direct_page_raise_source(source: &str) -> bool {
    (source == "caller:page;operation:raise-claim"
        || source.starts_with("caller:page;operation:raise-claim;")
        || source == "caller:page;operation:raise-edge"
        || source.starts_with("caller:page;operation:raise-edge;"))
        && !source.contains(";role-result:")
        && !source.contains(";operation:transcript:")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn s630_1_ac1_ac3_f_pag_5_f_use_2_only_authenticated_page_own_is_self() {
        assert!(page_self("page", WriteMode::Own));
        assert!(!page_self("page", WriteMode::Draft));
        assert!(!page_self("local/triage", WriteMode::Own));
        assert!(!page_self("agent:local/deliberation", WriteMode::Own));
        assert!(!page_self("local/deliberation", WriteMode::Own));
        assert!(Details::page("stance").direct_page);
        assert!(!Details::internal("stance", None).direct_page);
        assert!(!Details::internal("raise-claim", Some("result")).direct_page);
    }

    #[test]
    fn s630_r1_f1_2_only_direct_page_raises_are_eligible_for_take_back() {
        assert!(direct_page_raise_source(
            "caller:page;operation:raise-claim;question:q"
        ));
        assert!(direct_page_raise_source(
            "caller:page;operation:raise-claim"
        ));
        assert!(direct_page_raise_source(
            "caller:page;operation:raise-edge;question:q"
        ));
        assert!(!direct_page_raise_source(
            "caller:page;operation:raise-claim;role-result:r;question:q"
        ));
        assert!(!direct_page_raise_source(
            "caller:page;operation:transcript:t;turn:1"
        ));
        assert!(!direct_page_raise_source(
            "caller:local/triage;operation:raise-claim;question:q"
        ));
    }

    #[test]
    fn s630_r1_r1_1_shared_page_stance_drafts_and_raise_keeps_main_refusal_path() {
        assert_eq!(
            store_route("shared:x", STANCE, WriteMode::Own, true, "page"),
            StoreRoute::Draft
        );
        assert_eq!(
            store_route("shared:x", RAISE, WriteMode::Own, true, "page"),
            StoreRoute::AgentState
        );
        assert_eq!(
            store_route("shared:x", STANCE, WriteMode::Own, true, "local/triage"),
            StoreRoute::AgentState
        );
        assert_eq!(
            store_route("local", STANCE, WriteMode::Own, true, "page"),
            StoreRoute::SelfState
        );
    }

    #[test]
    fn s630_r2_p2_5_local_store_route_requires_direct_page_for_self_state() {
        assert_eq!(
            store_route("local", RAISE, WriteMode::Own, false, "page"),
            StoreRoute::AgentState
        );
        assert_eq!(
            store_route("local", RAISE, WriteMode::Own, true, "page"),
            StoreRoute::SelfState
        );
        assert_eq!(
            store_route("local", STANCE, WriteMode::Draft, true, "page"),
            StoreRoute::Draft
        );
    }

    #[test]
    fn s630_r1_f1_3_cleanup_only_new_page_self_permission_refusal_and_preserves_error() {
        for (allocated, mode, details, caller, error, forget_expected) in [
            (
                true,
                WriteMode::Own,
                Details::page("raise-claim"),
                "page",
                "self_state_not_granted",
                true,
            ),
            (
                false,
                WriteMode::Own,
                Details::page("raise-claim"),
                "page",
                "self_state_not_granted",
                false,
            ),
            (
                true,
                WriteMode::Draft,
                Details::page("raise-claim"),
                "page",
                "self_state_not_granted",
                false,
            ),
            (
                true,
                WriteMode::Own,
                Details::internal("raise-claim", None),
                "page",
                "self_state_not_granted",
                false,
            ),
            (
                true,
                WriteMode::Own,
                Details::page("raise-claim"),
                "local/triage",
                "self_state_not_granted",
                false,
            ),
            (
                true,
                WriteMode::Own,
                Details::page("raise-claim"),
                "page",
                "conflict",
                false,
            ),
        ] {
            let mut forgot = false;
            let original = failed_raise(
                "s",
                "node",
                allocated,
                mode,
                details,
                caller,
                error.into(),
                |_, _| {
                    forgot = true;
                    Err("cleanup_failed".into())
                },
            );
            assert_eq!(original, error);
            assert_eq!(forgot, forget_expected);
        }
    }

    #[test]
    fn s365_r2_existing_space_node_outside_question_is_refused() {
        // Both nodes exist in this space; only root reaches this question's map.
        let question_map = ["root"]
            .into_iter()
            .collect::<std::collections::BTreeSet<_>>();
        let judges = ["caller:page".into()];
        assert_eq!(
            check_impression_in_question("page", &judges, Some(900), "m", || Ok(
                question_map.contains("other")
            )),
            Err("node_not_in_question".into())
        ); // F-USE-4
        assert_eq!(
            check_impression_in_question("page", &judges, Some(900), "m", || Ok(
                question_map.contains("root")
            )),
            Ok(900)
        );
    }

    #[test]
    fn s369_2_ac2_f_map_1_f_jdg_1_node_outside_question_map_is_refused_in_map_passes() {
        let judges = ["caller:page".to_string()];
        let in_map = |present: bool| move || Ok(present);
        assert_eq!(
            check_impression_in_question("page", &judges, Some(1), "m", in_map(false)),
            Err("node_not_in_question".into())
        );
        assert_eq!(
            check_impression_in_question("page", &judges, None, "m", in_map(true)),
            Ok(500)
        );
        // A failing map read is an error, not a pass.
        assert_eq!(
            check_impression_in_question("page", &judges, Some(1), "m", || Err("read".into())),
            Err("read".into())
        );
    }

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
            provenance_source("raise-claim", "local/other", None, "local/deliberation"),
            "caller:local/other;operation:raise-claim"
        );
        assert_eq!(
            provenance_source(
                "raise-edge",
                "local/deliberation",
                Some("a:27"),
                "local/deliberation"
            ),
            "caller:local/deliberation;operation:raise-edge;role-result:a:27"
        );
        assert_eq!(
            provenance_source(
                "raise-claim",
                "host",
                Some("a:27;session:mock"),
                "local/deliberation"
            ),
            "caller:local/deliberation;operation:raise-claim;role-result:a:27%3Bsession:mock"
        );
        assert_ne!(
            provenance_source("raise-claim", "host", Some("a;b"), "local/deliberation"),
            provenance_source("raise-claim", "host", Some("a%3Bb"), "local/deliberation")
        );
    }

    #[test]
    fn s651_ac1_background_source_uses_installed_owner_and_keeps_caller_separate() {
        // F-USE-3: host work is attributed to the installed capability; a real caller is unchanged.
        assert_eq!(
            provenance_source("raise-claim", "host", None, "publisher-key/deliberation"),
            "caller:publisher-key/deliberation;operation:raise-claim"
        );
        assert_eq!(
            provenance_source(
                "raise-claim",
                "local/agent",
                None,
                "publisher-key/deliberation"
            ),
            "caller:local/agent;operation:raise-claim"
        );
    }

    #[test]
    fn regress_s586_raise_source_names_escaped_question_only_for_raises() {
        let source = "caller:page;operation:raise-claim";
        assert_eq!(
            raise_source(source, RAISE, Some("q;%")),
            "caller:page;operation:raise-claim;question:q%3B%25"
        );
        assert_eq!(raise_source(source, RAISE, None), source);
        assert_eq!(raise_source(source, STANCE, Some("q;%")), source);
    }

    #[test]
    fn s360_1_ac1_impression_provenance_names_judge_participant_and_model() {
        let judges = vec!["caller:local/agent".to_string()];
        assert_eq!(check_impression("local/agent", &judges, None, "m"), Ok(500));
        assert_eq!(
            check_impression("local/agent", &judges, Some(720), "m"),
            Ok(720)
        );
    }

    #[test]
    fn s360_1_ac2_impression_refuses_disabled_judges_and_bad_values() {
        // F-JDG-1: only a judge the creator enabled gives impressions.
        let judges = vec!["jev".to_string(), "caller:local/agent".to_string()];
        assert_eq!(
            check_impression("local/other", &judges, Some(1), "m"),
            Err("judge_not_enabled".into())
        );
        assert_eq!(
            check_impression("jev", &judges, Some(1), "m"),
            Err("judge_not_enabled".into())
        );
        assert_eq!(
            check_impression("local/agent", &judges, Some(1001), "m"),
            Err("impression_out_of_range".into())
        );
        assert_eq!(
            check_impression("local/agent", &judges, Some(1), " "),
            Err("invalid_model".into())
        );
        assert_eq!(
            check_impression("local/agent", &judges, Some(1), &"m".repeat(201)),
            Err("invalid_model".into())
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

    #[derive(Default)]
    struct RecordingConfirmedClaim {
        calls: Vec<&'static str>,
        target_missing: bool,
    }

    impl ConfirmedClaimPath for RecordingConfirmedClaim {
        async fn check_question(&mut self, _: &str, _: &str) -> Result<(), String> {
            Ok(())
        }

        async fn check_target(&mut self, _: &str, _: &str, _: &str) -> Result<(), String> {
            self.calls.push("check");
            if self.target_missing {
                Err("node_missing".into())
            } else {
                Ok(())
            }
        }

        async fn claim(&mut self, _: &str, _: &str) -> Result<String, String> {
            self.calls.push("claim");
            Ok("claim".into())
        }

        async fn finish(&mut self, _: &ConfirmedClaimInput<'_>, _: &str) -> Result<(), String> {
            self.calls.push("finish");
            Ok(())
        }
    }

    #[test]
    fn s548_r1_f1_2_f_map_2_f_rol_3_confirmed_path_checks_before_claim_allocation() {
        let input = ConfirmedClaimInput {
            space: "s",
            question: "q",
            text: "claim",
            target: "missing",
            polarity: Polarity::Support,
            draft: "d",
            result: "r",
        };
        let mut missing = RecordingConfirmedClaim {
            target_missing: true,
            ..Default::default()
        };
        let refused = futures::executor::block_on(raise_confirmed_claim_with(&mut missing, &input));
        assert_eq!(refused, Err("node_missing".into()));
        assert_eq!(missing.calls, ["check"]);

        let mut present = RecordingConfirmedClaim::default();
        let raised = futures::executor::block_on(raise_confirmed_claim_with(&mut present, &input));
        assert_eq!(raised, Ok("claim".into()));
        assert_eq!(present.calls, ["check", "claim", "finish"]);
    }

    #[test]
    fn s555_1_ac1_ac2_f_map_3_question_roots_are_scoped() {
        let snapshot = open::Snapshot {
            subjects: vec![],
            questions: vec![
                open::QuestionEntry {
                    question_id: "q1".into(),
                    subject_id: "subject".into(),
                    title: "Question?".into(),
                    root_ids: vec!["r1".into()],
                },
                open::QuestionEntry {
                    question_id: "q2".into(),
                    subject_id: "subject2".into(),
                    title: "Other?".into(),
                    root_ids: vec!["r2".into()],
                },
            ],
        };
        assert_eq!(is_question_root(&snapshot, "q1", "r1"), Ok(true)); // F-MAP-2
        assert_eq!(is_question_root(&snapshot, "q1", "r2"), Ok(false)); // F-MAP-3
        assert_eq!(is_question_root(&snapshot, "q1", "non-root"), Ok(false));
        assert_eq!(
            is_question_root(&snapshot, "missing", "r1"),
            Err("question_missing".into())
        );
    }

    #[test]
    fn raise_and_stance_writes_have_distinct_kinds() {
        assert_ne!(RAISE, STANCE);
        assert_eq!(polarity_name(Polarity::Attack), "attack");
    }

    #[test]
    fn s527_ac1_f_rol_3_killed_after_c1_raise_retries_without_another_append() {
        // Model the durable boundary: the C1 append landed, then the app quit before the
        // runner marker. On reopen only the receipt survives; it suppresses that one write.
        let source = provenance_source(
            "raise-edge",
            "host",
            Some("draft:d1;result:r1"),
            "local/deliberation",
        );
        let mut history = vec![];
        assert!(!has_receipt(
            history.iter().map(|(s, state)| (*s, *state)),
            &source
        ));
        history.push((source.as_str(), "stated")); // C1 committed; runner has not.
        assert!(has_receipt(
            history.iter().map(|(s, state)| (*s, *state)),
            &source
        ));
        let other_draft = provenance_source(
            "raise-edge",
            "host",
            Some("draft:d2;result:r1"),
            "local/deliberation",
        );
        assert!(!has_receipt(
            history.iter().map(|(s, state)| (*s, *state)),
            &other_draft
        ));
    }

    #[test]
    fn s531_ac3_f_rol_3_receipt_counts_only_stated_history() {
        let source = confirmation_source("raise-claim", "page", "d1", "r1").unwrap();
        assert!(!has_receipt([(source.as_str(), "retracted")], &source));
        assert!(has_receipt([(source.as_str(), "stated")], &source));
    }

    #[derive(Clone)]
    struct C1Event {
        subject: String,
        kind: String,
        source: String,
        state: String,
    }

    #[derive(Default)]
    struct AppendOnlyC1 {
        events: Vec<C1Event>,
        interrupt_state: bool,
        interrupt_retract: bool,
    }

    impl ConfirmationC1 for AppendOnlyC1 {
        async fn history(
            &mut self,
            _: &str,
            subject: &str,
            kind: &str,
        ) -> Result<Vec<(String, String)>, String> {
            Ok(self
                .events
                .iter()
                .filter(|e| e.subject == subject && e.kind == kind)
                .map(|e| (e.source.clone(), e.state.clone()))
                .collect())
        }

        async fn state(
            &mut self,
            _: &str,
            subject: &str,
            kind: &str,
            source: String,
        ) -> Result<(), String> {
            self.events.push(C1Event {
                subject: subject.into(),
                kind: kind.into(),
                source,
                state: "stated".into(),
            });
            if self.interrupt_state {
                self.interrupt_state = false;
                return Err("interrupted".into());
            }
            Ok(())
        }

        async fn current(
            &mut self,
            _: &str,
            subject: &str,
            kind: &str,
        ) -> Result<Vec<String>, String> {
            let latest = self
                .events
                .iter()
                .rev()
                .find(|e| e.subject == subject && e.kind == kind);
            Ok(if latest.is_some_and(|e| e.state == "stated") {
                vec![voice().unwrap()]
            } else {
                vec![]
            })
        }

        async fn retract(&mut self, _: &str, subject: &str, kind: &str) -> Result<(), String> {
            self.events.push(C1Event {
                subject: subject.into(),
                kind: kind.into(),
                source: "retraction".into(),
                state: "retracted".into(),
            });
            if self.interrupt_retract {
                self.interrupt_retract = false;
                return Err("interrupted".into());
            }
            Ok(())
        }
    }

    #[test]
    fn s527_f1_1_f_rol_3_retry_after_first_c1_state_has_one_receipt_per_subject() {
        let mut c1 = AppendOnlyC1 {
            interrupt_state: true,
            ..Default::default()
        };
        let first = futures::executor::block_on(confirmed_raises_with(
            &mut c1, "s", "claim", "edge", "page", "d1", "r1",
        ));
        assert_eq!(first, Err("interrupted".into()));
        assert_eq!(c1.events.len(), 1);
        let expected = confirmation_source("raise-claim", "page", "d1", "r1").unwrap();
        assert_eq!(c1.events[0].source, expected);
        futures::executor::block_on(confirmed_raises_with(
            &mut c1, "s", "claim", "edge", "page", "d1", "r1",
        ))
        .unwrap();
        assert_eq!(c1.events.len(), 2);
        assert_eq!(
            c1.events
                .iter()
                .filter(|e| e.subject == "claim" && e.state == "stated")
                .count(),
            1
        );
        assert_eq!(
            c1.events
                .iter()
                .filter(|e| e.subject == "edge" && e.state == "stated")
                .count(),
            1
        );
    }

    #[test]
    fn s527_f1_1_f_rol_3_retry_after_first_c1_retraction_appends_each_once() {
        let mut c1 = AppendOnlyC1::default();
        for node in ["edge-old", "old"] {
            futures::executor::block_on(c1.state(
                "s",
                node,
                "local/deliberation#deliberation.raise",
                "prior".into(),
            ))
            .unwrap();
        }
        c1.interrupt_retract = true;
        let first = futures::executor::block_on(retract_confirmed_with(&mut c1, "s", "edge-old"));
        assert_eq!(first, Err("interrupted".into()));
        futures::executor::block_on(retract_confirmed_with(&mut c1, "s", "edge-old")).unwrap();
        futures::executor::block_on(retract_confirmed_with(&mut c1, "s", "old")).unwrap();
        assert_eq!(
            c1.events
                .iter()
                .filter(|e| e.subject == "edge-old" && e.state == "retracted")
                .count(),
            1
        );
        assert_eq!(
            c1.events
                .iter()
                .filter(|e| e.subject == "old" && e.state == "retracted")
                .count(),
            1
        );
    }
}
