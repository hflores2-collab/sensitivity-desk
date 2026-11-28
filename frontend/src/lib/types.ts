// Hand-written mirrors of backend/models/governance.py — keep in sync.
export type GuidanceCategory = "taxonomy" | "classification" | "handling" | "environment";
export type RequestStatus = "analyzing" | "needs_info" | "pending_review" | "decided" | "analysis_failed";
export type RecommendationAction = "approved_environment" | "request_more_info" | "escalate_classification_review";
export type RiskCategory = "capability" | "location" | "schedule" | "identity" | "other";
export type Severity = "low" | "medium" | "high" | "critical";
export type DecisionOutcome = "approve" | "override" | "request_info" | "escalate";
export type Role = "engineer" | "reviewer" | "system";

export interface GuidanceIn {
  code: string;
  title: string;
  category: GuidanceCategory;
  body: string;
  updated_by: string;
}
export interface Guidance extends GuidanceIn {
  id: string;
  version: number;
  updated_at: string;
}

export interface InfoType {
  label: string;
  category: string;
  description: string;
  evidence: string;
  source: string;
  confidence: number;
  guidance_codes: string[];
}
export interface RuleCitation {
  guidance_code: string;
  guidance_title: string;
  clause: string;
  requirement: string;
  applies_because: string;
}
export interface Handling {
  storage: string[];
  access: string[];
  sharing: string[];
  prohibited: string[];
}
export interface MissingInfo {
  id: string;
  question: string;
  why_it_matters: string;
  could_change: string;
  asked_by: string;
}
export interface AggregationRisk {
  id: string;
  category: RiskCategory;
  severity: Severity;
  title: string;
  description: string;
  sources: string[];
  mitigation: string;
}
export interface Recommendation {
  action: RecommendationAction;
  environment: string | null;
  classification: string;
  rationale: string;
  confidence: number;
}
export interface Analysis {
  summary: string;
  classification_level: string;
  info_types: InfoType[];
  rules: RuleCitation[];
  handling: Handling;
  missing_info: MissingInfo[];
  aggregation_risks: AggregationRisk[];
  recommendation: Recommendation;
  model: string;
  version: number;
  generated_at: string;
}

export interface Attachment {
  id: string;
  filename: string;
  content_type: string;
  size: number;
  char_count: number;
  excerpt: string;
}
export interface Answer {
  question_id: string;
  question: string;
  answer: string;
  answered_by: string;
  answered_at: string;
}
export interface Decision {
  outcome: DecisionOutcome;
  final_environment: string | null;
  final_classification: string;
  rationale: string;
  reviewer_name: string;
  agrees_with_ai: boolean;
  ai_action: string | null;
  decided_at: string;
}
export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  role: Role;
  action: string;
  detail: string;
}
export interface RequestSummary {
  id: string;
  ref: string;
  title: string;
  project_code: string;
  submitter_name: string;
  intended_environment: string;
  status: RequestStatus;
  classification_level: string | null;
  recommendation_action: string | null;
  aggregation_count: number;
  max_severity: Severity | null;
  open_questions: number;
  attachment_count: number;
  created_at: string;
  updated_at: string;
}
export interface GovRequest {
  id: string;
  ref: string;
  title: string;
  description: string;
  project_code: string;
  intended_environment: string;
  intended_use: string;
  submitter_name: string;
  related_request_ids: string[];
  attachments: Attachment[];
  status: RequestStatus;
  analysis: Analysis | null;
  analysis_error: string | null;
  answers: Answer[];
  decision: Decision | null;
  audit: AuditEvent[];
  created_at: string;
  updated_at: string;
}

export interface AnswersIn {
  answers: { question_id: string; answer: string }[];
  actor: string;
}
export interface DecisionIn {
  outcome: DecisionOutcome;
  final_environment: string | null;
  final_classification: string;
  rationale: string;
  reviewer_name: string;
  follow_up_question: string | null;
}
export interface ReanalyzeIn {
  actor: string;
  role: Role;
}
