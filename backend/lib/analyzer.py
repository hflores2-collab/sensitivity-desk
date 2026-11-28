"""Claude-powered review of a governance request against the guidance library."""

import json
import logging
import os
import re
from datetime import datetime, timezone

from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage

from lib.db import db
from models.governance import Analysis, AuditEvent

logger = logging.getLogger(__name__)

MODEL = "claude-sonnet-4-5-20250929"
# Sonnet 4.5's safety classifier can refuse defense-engineering text outright (finish_reason=content_filter);
# Sonnet 4.6 handles the same compliance-review prompts, so it is the automatic fallback.
FALLBACK_MODEL = "claude-sonnet-4-6"


async def _complete(model: str, prompt: str, request_id: str) -> tuple[str, str | None]:
    chat = LlmChat(
        api_key=os.environ["EMERGENT_LLM_KEY"],
        session_id=f"analysis-{request_id}-{model}-{datetime.now(timezone.utc).timestamp()}",
        system_message=SYSTEM,
    ).with_model("anthropic", model).with_params(max_tokens=12000)
    raw, finish = "", None
    async for event in chat.stream_message(UserMessage(text=prompt)):
        if isinstance(event, TextDelta):
            raw += event.content
        elif isinstance(event, StreamDone):
            finish = event.finish_reason
            logger.info("analysis %s model=%s finish=%s usage=%s", request_id, model, finish, event.usage)
            break
    return raw, finish

SYSTEM = """You are FedDGCAI, an AI assistant supporting a Data Governance team. You review data-handling
requests and their attachments against the organization's guidance library (data taxonomy, classification
guidance, handling requirements, approved environments). You answer three questions consistently:
1) What kind of information is this?  2) What rules apply?  3) Where can it be stored, accessed, or shared?

Principles:
- Ground every finding in the provided guidance. Cite guidance by its exact code (e.g. "CLS-002"). Never invent codes.
- Quote short evidence snippets from the request or attachment, and name the source (attachment filename or "request").
- Check AGGREGATION RISK carefully: information that is routine alone may become sensitive when combined across
  attachments, with the request text, or with RELATED REQUESTS (e.g. a capability spec + test results, a site name
  + coordinates, a shipment date + a destination). Flag each connection, naming every source involved.
- Ask for missing details only when the answer could change the classification, environment, or recommendation.
- Recommend exactly one action: "approved_environment" (name one environment from the ENV guidance),
  "request_more_info", or "escalate_classification_review". Be conservative when uncertain.
- You are advisory only. An authorized human reviewer makes the final decision.
Return ONLY a single JSON object, no prose, no markdown fences."""

SCHEMA = """{
  "summary": "2-3 sentence plain-language overview of the request and key concerns",
  "classification_level": "one level name exactly as defined in the classification guidance",
  "info_types": [{"label": "e.g. Controlled Technical Data", "category": "taxonomy category name",
     "description": "why it fits", "evidence": "short quoted snippet", "source": "filename or request",
     "confidence": 0.0-1.0, "guidance_codes": ["TAX-..."]}],
  "rules": [{"guidance_code": "HND-...", "guidance_title": "...", "clause": "section reference if any",
     "requirement": "the specific requirement", "applies_because": "link to the finding"}],
  "handling": {"storage": ["..."], "access": ["..."], "sharing": ["..."], "prohibited": ["..."]},
  "missing_info": [{"question": "...", "why_it_matters": "...", "could_change": "what would change"}],
  "aggregation_risks": [{"category": "capability|location|schedule|identity|other", "severity": "low|medium|high|critical",
     "title": "...", "description": "how combining the sources reveals more", "sources": ["file A", "REQ-1002"],
     "mitigation": "..."}],
  "recommendation": {"action": "approved_environment|request_more_info|escalate_classification_review",
     "environment": "environment name or null", "classification": "level", "rationale": "...", "confidence": 0.0-1.0}
}"""


def _guidance_block(items: list[dict]) -> str:
    return "\n\n".join(f"[{g['code']}] ({g['category']}) {g['title']}\n{g['body']}" for g in items)


def _request_block(req: dict, texts: dict[str, str], full: bool) -> str:
    lines = [
        f"REF: {req['ref']}",
        f"TITLE: {req['title']}",
        f"PROJECT: {req.get('project_code') or '-'}",
        f"SUBMITTER: {req['submitter_name']}",
        f"REQUESTED ENVIRONMENT: {req.get('intended_environment') or '-'}",
        f"INTENDED USE: {req.get('intended_use') or '-'}",
        f"DESCRIPTION:\n{req['description']}",
    ]
    limit = 25_000 if full else 3_000
    for att in req.get("attachments", []):
        body = texts.get(att["id"], att.get("excerpt", ""))[:limit]
        lines.append(f"--- ATTACHMENT: {att['filename']} ---\n{body or '(no extractable text)'}")
    if req.get("answers"):
        lines.append("ANSWERS TO PREVIOUS QUESTIONS:")
        for a in req["answers"]:
            lines.append(f"Q: {a['question']}\nA ({a['answered_by']}): {a['answer']}")
    if not full and req.get("analysis"):
        lines.append(f"PRIOR AI SUMMARY: {req['analysis']['summary']}")
    return "\n".join(lines)


def _parse(raw: str) -> dict:
    cleaned = re.sub(r"^```(?:json)?|```$", "", raw.strip(), flags=re.MULTILINE).strip()
    start, end = cleaned.find("{"), cleaned.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("Model did not return JSON")
    return json.loads(cleaned[start : end + 1])


async def _texts_for(request_ids: list[str]) -> dict[str, str]:
    docs = await db.attachment_texts.find({"request_id": {"$in": request_ids}}).to_list(500)
    return {d["attachment_id"]: d["text"] for d in docs}


async def run_analysis(request_id: str) -> None:
    """Analyze a request in the background and persist the result + audit event."""
    req = await db.requests.find_one({"id": request_id})
    if not req:
        return
    try:
        guidance = await db.guidance.find({}, {"_id": 0}).sort("code", 1).to_list(500)
        related = await db.requests.find({"id": {"$in": req.get("related_request_ids", [])}}).to_list(20)
        texts = await _texts_for([request_id] + [r["id"] for r in related])

        prompt = "\n\n".join(
            [
                "=== GUIDANCE LIBRARY ===\n" + _guidance_block(guidance),
                "=== REQUEST UNDER REVIEW ===\n" + _request_block(req, texts, full=True),
                "=== RELATED REQUESTS (check for aggregation) ===\n"
                + ("\n\n".join(_request_block(r, texts, full=False) for r in related) or "None linked."),
                "Respond with JSON matching this shape exactly:\n" + SCHEMA,
            ]
        )

        data, used_model = None, MODEL
        for used_model in (MODEL, FALLBACK_MODEL):
            raw, finish = await _complete(used_model, prompt, request_id)
            if finish == "content_filter" or not raw.strip():
                logger.warning("analysis %s: %s returned %s, trying fallback", request_id, used_model, finish)
                continue
            try:
                data = _parse(raw)
                break
            except Exception:
                logger.error("unparseable model output (%d chars): %r", len(raw), raw[:500])
                continue
        if data is None:
            raise ValueError("The AI model could not produce a valid analysis for this content")
        version = ((req.get("analysis") or {}).get("version") or 0) + 1
        # Keep reviewer-added questions that have not been answered yet.
        answered = {a["question_id"] for a in req.get("answers", [])}
        carry = [
            q for q in (req.get("analysis") or {}).get("missing_info", [])
            if q.get("asked_by") != "AI" and q["id"] not in answered
        ]
        data.pop("model", None)
        data.pop("version", None)
        analysis = Analysis(**data, model=used_model, version=version)
        doc = analysis.model_dump()
        doc["missing_info"] = doc["missing_info"] + carry

        needs_info = analysis.recommendation.action == "request_more_info" or bool(carry)
        status = "needs_info" if needs_info else "pending_review"
        event = AuditEvent(
            actor="FedDGCAI",
            role="system",
            action=f"AI analysis v{version} completed",
            detail=f"Recommendation: {analysis.recommendation.action.replace('_', ' ')}"
            + (f" → {analysis.recommendation.environment}" if analysis.recommendation.environment else "")
            + f" · {len(analysis.aggregation_risks)} aggregation risk(s) · {len(doc['missing_info'])} open question(s)",
        )
        await db.requests.update_one(
            {"id": request_id},
            {
                "$set": {"analysis": doc, "status": status, "analysis_error": None,
                         "updated_at": datetime.now(timezone.utc)},
                "$push": {"audit": event.model_dump()},
            },
        )
    except Exception as exc:  # surface failures in the UI instead of hanging in "analyzing"
        logger.exception("analysis failed for %s", request_id)
        event = AuditEvent(actor="FedDGCAI", role="system", action="AI analysis failed", detail=str(exc)[:300])
        await db.requests.update_one(
            {"id": request_id},
            {
                "$set": {"status": "analysis_failed", "analysis_error": str(exc)[:500],
                         "updated_at": datetime.now(timezone.utc)},
                "$push": {"audit": event.model_dump()},
            },
        )
