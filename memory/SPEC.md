# FedDGCAI — Spec

AI-assisted Data Governance review tool. Engineers submit data-handling requests with attachments, and Claude Sonnet 4.5 (`claude-sonnet-4-5-20250929`, Emergent LLM key) answers three questions: what kind of information this is, what rules apply, and where it can be stored, accessed, or shared. It also cites guidance codes, flags aggregation risk (across attachments and linked related requests), asks for missing info, and recommends one action: approved_environment, request_more_info, or escalate_classification_review. An authorized reviewer makes the final decision, and every step is written to an audit trail.

## Auth / roles
No login. A role picker (Engineer / Reviewer + name) is stored in localStorage (`feddgcai.identity`) and the name is recorded in the audit trail. The Reviewer can decide and edit guidance. The Engineer can submit and answer questions. Both roles can re-run analysis.

## Data model (Mongo)
- `guidance`: id, code (unique, e.g. TAX-001/CLS-002/HND-003/ENV-003), title, category (taxonomy|classification|handling|environment), body, version, updated_at, updated_by. The titles of ENV-* items are the selectable environments.
- `requests`: id, ref (REQ-1001…), title, description, project_code, intended_environment, intended_use, submitter_name, related_request_ids, attachments[] (meta + excerpt), status (analyzing|needs_info|pending_review|decided|analysis_failed), analysis, answers[], decision, audit[].
- `attachment_texts`: request_id, attachment_id, text (full extracted text, up to 40k chars).
- `counters`: request_ref seq.

## API (/api)
GET/POST /guidance, PUT/DELETE /guidance/{id} · GET /requests · GET /requests/{id} · POST /requests (multipart: title, description, submitter_name, project_code, intended_environment, intended_use, related_request_ids CSV, files[] pdf/docx/txt/csv/md) · POST /requests/{id}/answers {answers[{question_id,answer}], actor} · POST /requests/{id}/analyze {actor, role} · POST /requests/{id}/decision {outcome approve|override|request_info|escalate, final_environment, final_classification, rationale>=10, reviewer_name, follow_up_question}.
Analysis runs as a background asyncio task (20–60s), and the frontend polls while the status is `analyzing`. After analysis, the status is needs_info if the action is request_more_info or reviewer questions are open; otherwise pending_review.
A reviewer `request_info` decision appends a question (asked_by = reviewer) and sets the status to needs_info.

## Seed (python seed.py, idempotent)
14 guidance docs. 4 requests:
- REQ-1001 decided/approved (ENV-002), KESTREL calibration
- REQ-1002 pending_review, linked to REQ-1001, 3 aggregation risks (critical schedule), recommends escalate, 1 open question q-vendor-nda
- REQ-1003 needs_info, PII, questions q-deid and q-free-text
- REQ-1004 pending_review, Public, approve ENV-001
