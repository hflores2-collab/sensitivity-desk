import asyncio
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pymongo import ReturnDocument

from lib.analyzer import run_analysis
from lib.db import db
from lib.extract import ALLOWED, extract_text
from models.governance import (
    Answer,
    AnswersIn,
    Attachment,
    AuditEvent,
    Decision,
    DecisionIn,
    GovRequest,
    MissingInfo,
    ReanalyzeIn,
    RequestSummary,
)

router = APIRouter()
_tasks: set[asyncio.Task] = set()
SEVERITY_ORDER = ["low", "medium", "high", "critical"]


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _start_analysis(request_id: str) -> None:
    task = asyncio.create_task(run_analysis(request_id))
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)


async def _next_ref() -> str:
    counter = await db.counters.find_one_and_update(
        {"_id": "request_ref"}, {"$inc": {"seq": 1}}, upsert=True, return_document=ReturnDocument.AFTER
    )
    return f"REQ-{1000 + counter['seq']}"


async def _get(id: str) -> dict:
    doc = await db.requests.find_one({"id": id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Request not found")
    return doc


def _summary(d: dict) -> RequestSummary:
    a = d.get("analysis") or {}
    risks = a.get("aggregation_risks", [])
    answered = {x["question_id"] for x in d.get("answers", [])}
    open_q = [q for q in a.get("missing_info", []) if q["id"] not in answered]
    sev = max((SEVERITY_ORDER.index(r["severity"]) for r in risks), default=None)
    return RequestSummary(
        id=d["id"], ref=d["ref"], title=d["title"], project_code=d.get("project_code", ""),
        submitter_name=d["submitter_name"], intended_environment=d.get("intended_environment", ""),
        status=d["status"], classification_level=a.get("classification_level"),
        recommendation_action=(a.get("recommendation") or {}).get("action"),
        aggregation_count=len(risks), max_severity=SEVERITY_ORDER[sev] if sev is not None else None,
        open_questions=len(open_q) if d["status"] != "decided" else 0,
        attachment_count=len(d.get("attachments", [])), created_at=d["created_at"], updated_at=d["updated_at"],
    )


@router.get("/requests", response_model=list[RequestSummary])
async def list_requests():
    docs = await db.requests.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return [_summary(d) for d in docs]


@router.get("/requests/{id}", response_model=GovRequest)
async def get_request(id: str):
    return GovRequest(**await _get(id))


@router.post("/requests", response_model=GovRequest)
async def create_request(
    title: str = Form(..., min_length=3),
    description: str = Form(..., min_length=10),
    submitter_name: str = Form(..., min_length=1),
    project_code: str = Form(""),
    intended_environment: str = Form(""),
    intended_use: str = Form(""),
    related_request_ids: str = Form(""),
    files: Optional[list[UploadFile]] = File(None),
):
    related = [r for r in related_request_ids.split(",") if r.strip()]
    if related:
        found = await db.requests.count_documents({"id": {"$in": related}})
        if found != len(related):
            raise HTTPException(status_code=400, detail="One or more related requests do not exist")

    attachments: list[Attachment] = []
    texts: list[tuple[str, str]] = []
    for f in files or []:
        if not f.filename:
            continue
        if not f.filename.lower().endswith(ALLOWED):
            raise HTTPException(status_code=400, detail=f"Unsupported file type: {f.filename} (PDF, DOCX, TXT, CSV)")
        data = await f.read()
        if len(data) > 15 * 1024 * 1024:
            raise HTTPException(status_code=400, detail=f"{f.filename} exceeds 15 MB")
        try:
            text = extract_text(f.filename, data)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Could not read {f.filename}: {exc}")
        att = Attachment(filename=f.filename, content_type=f.content_type or "", size=len(data),
                         char_count=len(text), excerpt=text[:600])
        attachments.append(att)
        texts.append((att.id, text))

    req = GovRequest(
        ref=await _next_ref(), title=title.strip(), description=description.strip(),
        submitter_name=submitter_name.strip(), project_code=project_code.strip(),
        intended_environment=intended_environment.strip(), intended_use=intended_use.strip(),
        related_request_ids=related, attachments=attachments,
        audit=[AuditEvent(actor=submitter_name.strip(), role="engineer", action="Request submitted",
                          detail=f"{len(attachments)} attachment(s), {len(related)} related request(s)")],
    )
    await db.requests.insert_one(req.model_dump())
    if texts:
        await db.attachment_texts.insert_many(
            [{"request_id": req.id, "attachment_id": aid, "text": t} for aid, t in texts]
        )
    _start_analysis(req.id)
    return req


@router.post("/requests/{id}/answers", response_model=GovRequest)
async def answer_questions(id: str, body: AnswersIn):
    doc = await _get(id)
    if doc["status"] in ("decided", "analyzing"):
        raise HTTPException(status_code=409, detail=f"Cannot answer while request is {doc['status']}")
    questions = {q["id"]: q for q in (doc.get("analysis") or {}).get("missing_info", [])}
    new = []
    for item in body.answers:
        q = questions.get(item.question_id)
        if not q:
            raise HTTPException(status_code=400, detail=f"Unknown question {item.question_id}")
        new.append(Answer(question_id=q["id"], question=q["question"], answer=item.answer.strip(),
                          answered_by=body.actor).model_dump())
    event = AuditEvent(actor=body.actor, role="engineer", action="Answered open questions",
                       detail=f"{len(new)} answer(s) provided · AI re-analysis started")
    await db.requests.update_one(
        {"id": id},
        {"$push": {"answers": {"$each": new}, "audit": event.model_dump()},
         "$set": {"status": "analyzing", "updated_at": _now()}},
    )
    _start_analysis(id)
    return GovRequest(**await _get(id))


@router.post("/requests/{id}/analyze", response_model=GovRequest)
async def reanalyze(id: str, body: ReanalyzeIn):
    doc = await _get(id)
    if doc["status"] in ("decided", "analyzing"):
        raise HTTPException(status_code=409, detail=f"Cannot re-run analysis while request is {doc['status']}")
    event = AuditEvent(actor=body.actor, role=body.role, action="Re-ran AI analysis")
    await db.requests.update_one(
        {"id": id}, {"$push": {"audit": event.model_dump()}, "$set": {"status": "analyzing", "updated_at": _now()}}
    )
    _start_analysis(id)
    return GovRequest(**await _get(id))


@router.post("/requests/{id}/decision", response_model=GovRequest)
async def decide(id: str, body: DecisionIn):
    doc = await _get(id)
    if doc["status"] in ("decided", "analyzing"):
        raise HTTPException(status_code=409, detail=f"Cannot decide while request is {doc['status']}")
    rec = (doc.get("analysis") or {}).get("recommendation") or {}
    ai_action = rec.get("action")

    if body.outcome == "request_info":
        if not body.follow_up_question or len(body.follow_up_question.strip()) < 5:
            raise HTTPException(status_code=400, detail="A follow-up question is required")
        q = MissingInfo(question=body.follow_up_question.strip(), why_it_matters=body.rationale,
                        asked_by=body.reviewer_name)
        event = AuditEvent(actor=body.reviewer_name, role="reviewer", action="Requested more information",
                           detail=f"“{q.question}” — {body.rationale}")
        await db.requests.update_one(
            {"id": id},
            {"$push": {"analysis.missing_info": q.model_dump(), "audit": event.model_dump()},
             "$set": {"status": "needs_info", "updated_at": _now()}},
        )
        return GovRequest(**await _get(id))

    if body.outcome == "approve":
        env = body.final_environment or rec.get("environment")
        if not env:
            raise HTTPException(status_code=400, detail="An approved environment is required")
        agrees = ai_action == "approved_environment" and env == rec.get("environment")
    elif body.outcome == "escalate":
        env = None
        agrees = ai_action == "escalate_classification_review"
    else:  # override
        env = body.final_environment
        agrees = False

    decision = Decision(
        outcome=body.outcome, final_environment=env,
        final_classification=body.final_classification or rec.get("classification", ""),
        rationale=body.rationale, reviewer_name=body.reviewer_name, agrees_with_ai=agrees, ai_action=ai_action,
    )
    label = {"approve": "Approved", "escalate": "Escalated for classification review", "override": "Overrode AI recommendation"}
    event = AuditEvent(
        actor=body.reviewer_name, role="reviewer", action=f"Final decision: {label[body.outcome]}",
        detail=(f"Environment: {env} · " if env else "")
        + f"{'Agrees with' if agrees else 'Differs from'} AI recommendation · Rationale: {body.rationale}",
    )
    await db.requests.update_one(
        {"id": id},
        {"$set": {"decision": decision.model_dump(), "status": "decided", "updated_at": _now()},
         "$push": {"audit": event.model_dump()}},
    )
    return GovRequest(**await _get(id))
