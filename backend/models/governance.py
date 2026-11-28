"""Pydantic models for FedDGCAI — mirrored by hand in frontend/src/lib/types.ts."""

import uuid
from datetime import datetime, timezone
from typing import Literal, Optional

from pydantic import BaseModel, Field


def _id() -> str:
    return str(uuid.uuid4())


def _now() -> datetime:
    return datetime.now(timezone.utc)


GuidanceCategory = Literal["taxonomy", "classification", "handling", "environment"]
RequestStatus = Literal["analyzing", "needs_info", "pending_review", "decided", "analysis_failed"]
RecommendationAction = Literal["approved_environment", "request_more_info", "escalate_classification_review"]
RiskCategory = Literal["capability", "location", "schedule", "identity", "other"]
Severity = Literal["low", "medium", "high", "critical"]
DecisionOutcome = Literal["approve", "override", "request_info", "escalate"]
Role = Literal["engineer", "reviewer", "system"]


# ---------- Guidance ----------
class GuidanceIn(BaseModel):
    code: str = Field(min_length=1, max_length=40)
    title: str = Field(min_length=1, max_length=200)
    category: GuidanceCategory
    body: str = Field(min_length=1)
    updated_by: str = "Reviewer"


class Guidance(GuidanceIn):
    id: str = Field(default_factory=_id)
    version: int = 1
    updated_at: datetime = Field(default_factory=_now)


# ---------- Analysis ----------
class InfoType(BaseModel):
    label: str
    category: str
    description: str = ""
    evidence: str = ""
    source: str = "request"
    confidence: float = 0.5
    guidance_codes: list[str] = []


class RuleCitation(BaseModel):
    guidance_code: str
    guidance_title: str = ""
    clause: str = ""
    requirement: str
    applies_because: str = ""


class Handling(BaseModel):
    storage: list[str] = []
    access: list[str] = []
    sharing: list[str] = []
    prohibited: list[str] = []


class MissingInfo(BaseModel):
    id: str = Field(default_factory=lambda: "q-" + uuid.uuid4().hex[:8])
    question: str
    why_it_matters: str = ""
    could_change: str = ""
    asked_by: str = "AI"


class AggregationRisk(BaseModel):
    id: str = Field(default_factory=lambda: "ar-" + uuid.uuid4().hex[:8])
    category: RiskCategory = "other"
    severity: Severity = "medium"
    title: str
    description: str
    sources: list[str] = []
    mitigation: str = ""


class Recommendation(BaseModel):
    action: RecommendationAction
    environment: Optional[str] = None
    classification: str = ""
    rationale: str
    confidence: float = 0.5


class Analysis(BaseModel):
    summary: str
    classification_level: str
    info_types: list[InfoType] = []
    rules: list[RuleCitation] = []
    handling: Handling = Handling()
    missing_info: list[MissingInfo] = []
    aggregation_risks: list[AggregationRisk] = []
    recommendation: Recommendation
    model: str = ""
    version: int = 1
    generated_at: datetime = Field(default_factory=_now)


# ---------- Requests ----------
class Attachment(BaseModel):
    id: str = Field(default_factory=_id)
    filename: str
    content_type: str = ""
    size: int = 0
    char_count: int = 0
    excerpt: str = ""


class Answer(BaseModel):
    question_id: str
    question: str
    answer: str
    answered_by: str
    answered_at: datetime = Field(default_factory=_now)


class Decision(BaseModel):
    outcome: DecisionOutcome
    final_environment: Optional[str] = None
    final_classification: str = ""
    rationale: str
    reviewer_name: str
    agrees_with_ai: bool = True
    ai_action: Optional[str] = None
    decided_at: datetime = Field(default_factory=_now)


class AuditEvent(BaseModel):
    id: str = Field(default_factory=_id)
    at: datetime = Field(default_factory=_now)
    actor: str
    role: Role
    action: str
    detail: str = ""


class RequestSummary(BaseModel):
    id: str
    ref: str
    title: str
    project_code: str = ""
    submitter_name: str
    intended_environment: str = ""
    status: RequestStatus
    classification_level: Optional[str] = None
    recommendation_action: Optional[str] = None
    aggregation_count: int = 0
    max_severity: Optional[str] = None
    open_questions: int = 0
    attachment_count: int = 0
    created_at: datetime
    updated_at: datetime


class GovRequest(BaseModel):
    id: str = Field(default_factory=_id)
    ref: str
    title: str
    description: str
    project_code: str = ""
    intended_environment: str = ""
    intended_use: str = ""
    submitter_name: str
    related_request_ids: list[str] = []
    attachments: list[Attachment] = []
    status: RequestStatus = "analyzing"
    analysis: Optional[Analysis] = None
    analysis_error: Optional[str] = None
    answers: list[Answer] = []
    decision: Optional[Decision] = None
    audit: list[AuditEvent] = []
    created_at: datetime = Field(default_factory=_now)
    updated_at: datetime = Field(default_factory=_now)


class AnswerItem(BaseModel):
    question_id: str
    answer: str = Field(min_length=1)


class AnswersIn(BaseModel):
    answers: list[AnswerItem] = Field(min_length=1)
    actor: str = Field(min_length=1)


class DecisionIn(BaseModel):
    outcome: DecisionOutcome
    final_environment: Optional[str] = None
    final_classification: str = ""
    rationale: str = Field(min_length=10)
    reviewer_name: str = Field(min_length=1)
    follow_up_question: Optional[str] = None


class ReanalyzeIn(BaseModel):
    actor: str = Field(min_length=1)
    role: Role = "engineer"
