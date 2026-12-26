//! Transcript parsing and provenance for import (TECHNICAL 4–5).
use crate::exports::mods::deliberation::api::{
    SpeakerMapping, TranscriptLine, TranscriptNode, TranscriptRecord, TranscriptRejection,
    UtteranceRecord,
};
use crate::mods::agent::sessions;
use crate::watane::host::state;
use crate::{Polarity, WriteMode, open, writes};
use serde_json::{Value, json};

const STORE: &str = "deliberation-transcripts-v1";

fn parse(text: &str) -> Result<Vec<(String, String)>, String> {
    let mut lines = Vec::new();
    for raw in text.lines().filter(|line| !line.trim().is_empty()) {
        let (speaker, body) = if raw.trim_start().starts_with('{') {
            let item: Value = serde_json::from_str(raw).map_err(|_| "invalid_jsonl")?;
            (
                item["speaker"]
                    .as_str()
                    .ok_or("missing_speaker")?
                    .to_string(),
                item["text"].as_str().ok_or("missing_text")?.to_string(),
            )
        } else {
            let (speaker, body) = raw.split_once(':').ok_or("invalid_transcript_line")?;
            (speaker.to_string(), body.to_string())
        };
        if speaker.trim().is_empty() || body.trim().is_empty() {
            return Err("empty_speaker_or_text".into());
        }
        lines.push((speaker.trim().to_string(), body.trim().to_string()));
    }
    if lines.is_empty() {
        return Err("empty_transcript".into());
    }
    Ok(lines)
}

fn short_quote(text: &str) -> String {
    if text.len() <= 280 {
        return text.to_string();
    }
    let at = text
        .char_indices()
        .map(|(i, _)| i)
        .take_while(|i| *i <= 280)
        .last()
        .unwrap_or(0);
    text[..at].to_string()
}

fn load() -> Result<Value, String> {
    match state::get(STORE).map_err(|e| format!("state_get:{e:?}"))? {
        Some(bytes) => {
            serde_json::from_slice(&bytes).map_err(|_| "corrupt_transcript_store".into())
        }
        None => Ok(json!({"spaces": {}})),
    }
}
fn save(data: &Value) -> Result<(), String> {
    state::put(
        STORE,
        &serde_json::to_vec(data).map_err(|_| "encode_transcript_store")?,
    )
    .map_err(|e| format!("state_put:{e:?}"))?;
    Ok(())
}

fn decode(value: &Value) -> Result<TranscriptRecord, String> {
    let id = value["id"]
        .as_str()
        .ok_or("corrupt_transcript_store")?
        .to_string();
    let lines = value["lines"]
        .as_array()
        .ok_or("corrupt_transcript_store")?
        .iter()
        .map(|line| {
            Ok(TranscriptLine {
                turn: line["turn"].as_u64().ok_or("corrupt_transcript_store")? as u32,
                speaker: line["speaker"]
                    .as_str()
                    .ok_or("corrupt_transcript_store")?
                    .to_string(),
                text: line["text"].as_str().map(str::to_string),
                claims: line["claims"]
                    .as_array()
                    .ok_or("corrupt_transcript_store")?
                    .iter()
                    .map(|n| {
                        n.as_str()
                            .ok_or("corrupt_transcript_store")
                            .map(str::to_string)
                    })
                    .collect::<Result<_, _>>()?,
                nodes: line["nodes"]
                    .as_array()
                    .ok_or("corrupt_transcript_store")?
                    .iter()
                    .map(|n| {
                        n.as_str()
                            .ok_or("corrupt_transcript_store")
                            .map(str::to_string)
                    })
                    .collect::<Result<_, _>>()?,
            })
        })
        .collect::<Result<_, String>>()?;
    let rejected = value["rejected"]
        .as_array()
        .ok_or("corrupt_transcript_store")?
        .iter()
        .map(|row| {
            Ok(TranscriptRejection {
                turn: row["turn"].as_u64().ok_or("corrupt_transcript_store")? as u32,
                reason: row["reason"]
                    .as_str()
                    .ok_or("corrupt_transcript_store")?
                    .to_string(),
            })
        })
        .collect::<Result<_, String>>()?;
    Ok(TranscriptRecord {
        id,
        lines,
        rejected,
    })
}

async fn agent_items(
    data: &mut Value,
    id: &str,
    lines: &[(String, String)],
) -> Result<Vec<Value>, String> {
    let input = json!([{"type":"text","text":json!({"role":"extractor","version":1,"turns":lines.iter().enumerate().map(|(i, (speaker, text))| json!({"turn":i+1,"speaker":speaker,"text":text})).collect::<Vec<_>>(),"format":{"items":[{"turn":1,"claim":"claim text","because":"optional supporting reason","stance":0}]}}).to_string()}]).to_string();
    let session = if let Some(session) = data["sessions"][id].as_str() {
        session.to_string()
    } else {
        let attempt = data["attempts"][id].as_u64().unwrap_or(0);
        let session = sessions::start(
            format!("extractor:{id}:v1:{attempt}").to_owned(),
            ("extractor").to_owned(),
            ("{}").to_owned(),
            input.to_owned(),
        )
        .await
        .map_err(|cause| format!("extractor_unavailable:{cause:?}"))?;
        data["sessions"][id] = json!(session);
        save(data)?;
        session
    };
    let page = sessions::read(session.to_owned(), 0, None, 256)
        .await
        .map_err(|cause| format!("extractor_unavailable:{cause:?}"))?;
    let mut answer = None;
    let mut complete = false;
    let mut failed = None;
    for raw in page.entries {
        let entry: Value = serde_json::from_str(&raw).map_err(|_| "invalid_extractor_response")?;
        if entry["kind"] == "message" && entry["body"]["role"] == "agent" {
            let blocks = entry["body"]["content"]
                .as_array()
                .ok_or("invalid_extractor_response")?;
            if blocks.len() != 1 || blocks[0]["type"] != "text" {
                return Err("invalid_extractor_response".into());
            }
            answer = Some(
                serde_json::from_str::<Value>(
                    blocks[0]["text"]
                        .as_str()
                        .ok_or("invalid_extractor_response")?,
                )
                .map_err(|_| "invalid_extractor_response")?,
            );
        }
        if entry["kind"] == "turn" && entry["body"]["state"] == "idle" {
            if entry["body"]["stop"]["kind"] == "completed" {
                complete = true;
            } else {
                failed = Some(
                    entry["body"]["stop"]["error"]
                        .as_str()
                        .unwrap_or("session_failed")
                        .to_string(),
                );
            }
        }
    }
    if let Some(cause) = failed {
        data["sessions"]
            .as_object_mut()
            .map(|sessions| sessions.remove(id));
        let next = data["attempts"][id].as_u64().unwrap_or(0).saturating_add(1);
        data["attempts"][id] = json!(next);
        save(data)?;
        return Err(format!("extractor_failed:{cause}"));
    }
    if !complete {
        return Err("extractor_pending".into());
    }
    let answer = answer.ok_or("invalid_extractor_response")?;
    let items = answer["items"]
        .as_array()
        .ok_or("invalid_extractor_response")?;
    if items.len() > 200 {
        return Err("too_many_extractor_items".into());
    }
    Ok(items.clone())
}

pub(crate) async fn import(
    space: &str,
    question: &str,
    text: &str,
    speakers: &[SpeakerMapping],
    quotes: bool,
    agent: bool,
) -> Result<TranscriptRecord, String> {
    if !open::snapshot(space)?
        .questions
        .iter()
        .any(|row| row.question_id == question)
    {
        return Err("unknown_question".into());
    }
    if text.len() > 100_000 {
        return Err("transcript_too_large".into());
    }
    let lines = parse(text)?;
    if lines.len() > 500 {
        return Err("too_many_turns".into());
    }
    let mut mapping = std::collections::BTreeMap::new();
    for row in speakers {
        if !matches!(row.target.as_str(), "self" | "nobody")
            || mapping
                .insert(row.speaker.as_str(), row.target.as_str())
                .is_some()
        {
            return Err("invalid_speaker_mapping".into());
        }
    }
    if lines
        .iter()
        .any(|(speaker, _)| !mapping.contains_key(speaker.as_str()))
        || mapping.len()
            != lines
                .iter()
                .map(|(s, _)| s)
                .collect::<std::collections::BTreeSet<_>>()
                .len()
    {
        return Err("missing_speaker_mapping".into());
    }
    let canonical = serde_json::to_string(&lines).map_err(|_| "encode_transcript")?;
    let id = crate::identity::digest(canonical.as_bytes());
    let mut data = load()?;
    if !data["spaces"][space][question][&id].is_null() {
        let row = &data["spaces"][space][question][&id];
        if row["quotes"] != quotes {
            if row["quotes"] == true && !quotes {
                let row = &mut data["spaces"][space][question][&id];
                if let Some(lines) = row["lines"].as_array_mut() {
                    for line in lines {
                        line["text"] = Value::Null;
                    }
                }
                row["quotes"] = json!(false);
                save(&data)?;
            }
            return Err("transcript_quote_consent_changed".into());
        }
        if row["mapping"] != json!(mapping) {
            return Err("transcript_mapping_changed".into());
        }
        if row["agent"] != agent {
            return Err("transcript_agent_consent_changed".into());
        }
        return decode(&data["spaces"][space][question][&id]);
    }
    let extracted = if agent {
        agent_items(&mut data, &id, &lines).await?
    } else {
        Vec::new()
    };
    let mut pending_stances: std::collections::BTreeMap<(String, String), (u32, u16, String)> =
        std::collections::BTreeMap::new();
    let mut result = TranscriptRecord {
        id: id.clone(),
        lines: Vec::new(),
        rejected: Vec::new(),
    };
    for (index, (speaker, body)) in lines.iter().enumerate() {
        let turn = (index + 1) as u32;
        let mode = if mapping[speaker.as_str()] == "self" {
            WriteMode::Draft
        } else {
            WriteMode::Own
        };
        let mut nodes = Vec::new();
        let mut claims = Vec::new();
        let source = format!(
            "transcript:{id};turn:{turn};speaker:{}",
            speaker.replace(';', "%3B")
        );
        for sentence in body.split_inclusive(['.', '!', '?']) {
            let trimmed = sentence.trim().trim_end_matches(['.', '!', '?']).trim();
            if trimmed.is_empty() {
                continue;
            }
            let disagreement = trimmed
                .strip_prefix("I disagree that ")
                .or_else(|| trimmed.strip_prefix("I disagree with "));
            let content = disagreement.unwrap_or(trimmed);
            let parts = content.split_once(" because ");
            let claim_text = parts.map_or(content, |(claim, _)| claim).trim();
            if claim_text.is_empty() {
                result.rejected.push(TranscriptRejection {
                    turn,
                    reason: "empty claim".into(),
                });
                continue;
            }
            let claim = writes::raise_claim_with(
                space,
                question,
                claim_text,
                None,
                None,
                mode,
                writes::Details::internal(&source, None),
                writes::Details::internal(&source, None),
            )
            .await?;
            if !nodes.contains(&claim) {
                nodes.push(claim.clone());
            }
            if !claims.iter().any(|text| text == claim_text) {
                claims.push(claim_text.to_string());
            }
            if disagreement.is_some() {
                if mapping[speaker.as_str()] == "self" {
                    pending_stances
                        .insert((speaker.clone(), claim.clone()), (turn, 0, source.clone()));
                } else {
                    result.rejected.push(TranscriptRejection {
                        turn,
                        reason: "unmapped speaker cannot give a stance".into(),
                    });
                }
            }
            if let Some((_, reason)) = parts {
                if reason.trim().is_empty() {
                    result.rejected.push(TranscriptRejection {
                        turn,
                        reason: "empty because reason".into(),
                    });
                } else {
                    let supporting = writes::raise_claim_with(
                        space,
                        question,
                        reason.trim(),
                        None,
                        None,
                        mode,
                        writes::Details::internal(&source, None),
                        writes::Details::internal(&source, None),
                    )
                    .await?;
                    let edge = writes::raise_edge_with(
                        space,
                        question,
                        reason_polarity(disagreement.is_some()),
                        &supporting,
                        &claim,
                        mode,
                        writes::Details::internal(&source, None),
                    )
                    .await?;
                    for node in [supporting, edge] {
                        if !nodes.contains(&node) {
                            nodes.push(node);
                        }
                    }
                    if !claims.iter().any(|text| text == reason.trim()) {
                        claims.push(reason.trim().to_string());
                    }
                }
            }
        }
        if claims.is_empty() {
            result.rejected.push(TranscriptRejection {
                turn,
                reason: "no claim found".into(),
            });
        }
        result.lines.push(TranscriptLine {
            turn,
            speaker: speaker.clone(),
            text: quotes.then(|| short_quote(body)),
            claims,
            nodes,
        });
    }
    for item in extracted {
        let Some(turn) = item["turn"]
            .as_u64()
            .filter(|turn| *turn >= 1 && *turn <= lines.len() as u64)
        else {
            result.rejected.push(TranscriptRejection {
                turn: 0,
                reason: "agent item has invalid turn".into(),
            });
            continue;
        };
        let turn = turn as u32;
        let Some(claim_text) = item["claim"]
            .as_str()
            .filter(|text| !text.trim().is_empty() && text.len() <= 280)
        else {
            result.rejected.push(TranscriptRejection {
                turn,
                reason: "agent item has invalid claim".into(),
            });
            continue;
        };
        let (speaker, _) = &lines[turn as usize - 1];
        let mode = if mapping[speaker.as_str()] == "self" {
            WriteMode::Draft
        } else {
            WriteMode::Own
        };
        let source = format!(
            "transcript:{id};turn:{turn};speaker:{};extractor:agent",
            speaker.replace(';', "%3B")
        );
        let claim = writes::raise_claim_with(
            space,
            question,
            claim_text,
            None,
            None,
            mode,
            writes::Details::internal(&source, None),
            writes::Details::internal(&source, None),
        )
        .await?;
        let row = &mut result.lines[turn as usize - 1];
        if !row.claims.iter().any(|text| text == claim_text) {
            row.claims.push(claim_text.to_string());
        }
        if !row.nodes.contains(&claim) {
            row.nodes.push(claim.clone());
        }
        if let Some(reason) = item["because"].as_str() {
            if reason.trim().is_empty() || reason.len() > 280 {
                result.rejected.push(TranscriptRejection {
                    turn,
                    reason: "agent item has invalid reason".into(),
                });
            } else {
                let reason = reason.trim();
                let supporting = writes::raise_claim_with(
                    space,
                    question,
                    reason,
                    None,
                    None,
                    mode,
                    writes::Details::internal(&source, None),
                    writes::Details::internal(&source, None),
                )
                .await?;
                let edge = writes::raise_edge_with(
                    space,
                    question,
                    Polarity::Support,
                    &supporting,
                    &claim,
                    mode,
                    writes::Details::internal(&source, None),
                )
                .await?;
                for node in [supporting, edge] {
                    if !row.nodes.contains(&node) {
                        row.nodes.push(node);
                    }
                }
                if !row.claims.iter().any(|text| text == reason) {
                    row.claims.push(reason.to_string());
                }
            }
        }
        if !item["stance"].is_null() {
            if mapping[speaker.as_str()] != "self" {
                result.rejected.push(TranscriptRejection {
                    turn,
                    reason: "unmapped speaker cannot give a stance".into(),
                });
            } else if let Some(value) = item["stance"].as_u64().filter(|v| *v <= 1000) {
                let key = (speaker.clone(), claim.clone());
                if pending_stances
                    .get(&key)
                    .is_none_or(|(last, _, _)| *last <= turn)
                {
                    pending_stances.insert(key, (turn, value as u16, source.clone()));
                }
            } else {
                result.rejected.push(TranscriptRejection {
                    turn,
                    reason: "agent item has invalid stance".into(),
                });
            }
        }
    }
    for ((_, claim), (_, value, source)) in pending_stances {
        writes::stance_with(
            space,
            &claim,
            value,
            "opinion",
            WriteMode::Draft,
            writes::Details::internal(&source, None),
        )
        .await?;
    }
    data["spaces"][space][question][&id] = json!({"id": id, "mapping": mapping, "quotes": quotes, "agent": agent, "lines": result.lines.iter().map(|line| json!({"turn":line.turn,"speaker":line.speaker,"text":line.text,"claims":line.claims,"nodes":line.nodes})).collect::<Vec<_>>(), "rejected": result.rejected.iter().map(|row| json!({"turn":row.turn,"reason":row.reason})).collect::<Vec<_>>()});
    save(&data)?;
    Ok(result)
}

pub(crate) fn transcripts(space: &str, question: &str) -> Result<Vec<TranscriptRecord>, String> {
    if !open::snapshot(space)?
        .questions
        .iter()
        .any(|row| row.question_id == question)
    {
        return Err("unknown_question".into());
    }
    load()?["spaces"][space][question]
        .as_object()
        .map(|rows| rows.values().map(decode).collect())
        .unwrap_or(Ok(Vec::new()))
}

pub(crate) fn nodes(space: &str, question: &str) -> Result<Vec<TranscriptNode>, String> {
    let ids = transcripts(space, question)?
        .into_iter()
        .flat_map(|record| record.lines.into_iter().flat_map(|line| line.nodes))
        .collect::<std::collections::BTreeSet<_>>();
    let mut nodes = open::snapshot(space)?
        .subjects
        .into_iter()
        .filter(|row| ids.contains(&row.public_id))
        .map(|row| TranscriptNode {
            id: row.public_id,
            text: row.title,
            kind: row.kind,
        })
        .collect::<Vec<_>>();
    nodes.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(nodes)
}

fn reason_polarity(disagreement: bool) -> Polarity {
    if disagreement {
        Polarity::Attack
    } else {
        Polarity::Support
    }
}

pub(crate) fn contains(space: &str, node: &str) -> Result<bool, String> {
    for question in open::snapshot(space)?.questions {
        if nodes(space, &question.question_id)?
            .iter()
            .any(|row| row.id == node)
        {
            return Ok(true);
        }
    }
    Ok(false)
}
pub(crate) fn utterances(space: &str, node: &str) -> Result<Vec<UtteranceRecord>, String> {
    let mut out = Vec::new();
    for row in open::snapshot(space)?.questions {
        for record in transcripts(space, &row.question_id)? {
            for line in record.lines {
                if line.nodes.iter().any(|id| id == node) {
                    out.push(UtteranceRecord {
                        transcript: record.id.clone(),
                        turn: line.turn,
                        speaker: line.speaker,
                        quote: line.text,
                    });
                }
            }
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ac1_f_trn_2_disagreeing_reason_attacks_ordinary_reason_supports() {
        assert!(matches!(reason_polarity(true), Polarity::Attack)); // F-TRN-2
        assert!(matches!(reason_polarity(false), Polarity::Support)); // F-TRN-2
    }
    #[test]
    fn ac1_f_trn_1_parses_both_formats() {
        assert_eq!(
            parse("Alice: We should ship.\n{\"speaker\":\"Eve\",\"text\":\"I disagree\"}").unwrap(),
            vec![
                ("Alice".into(), "We should ship.".into()),
                ("Eve".into(), "I disagree".into())
            ]
        );
    }
    #[test]
    fn ac3_f_trn_5_quotes_are_bounded_on_utf8() {
        let quote = short_quote(&"é".repeat(200));
        assert_eq!(quote.len(), 280);
        assert_eq!(quote.chars().count(), 140);
    }
    #[test]
    fn ac2_f_trn_2_refuses_malformed_input() {
        assert_eq!(parse("bad line"), Err("invalid_transcript_line".into()));
    }
}
