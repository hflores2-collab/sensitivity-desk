"""Idempotent seed: guidance library + sample governance requests. Run: cd /app/backend && python seed.py"""

import asyncio
from datetime import datetime, timedelta, timezone

from lib.db import db, ensure_indexes
from models.governance import (
    AggregationRisk, Analysis, Answer, Attachment, AuditEvent, Decision, GovRequest, Guidance, Handling,
    InfoType, MissingInfo, Recommendation, RuleCitation,
)

NOW = datetime.now(timezone.utc)

GUIDANCE = [
    ("TAX-001", "taxonomy", "Data Taxonomy — Information Categories", """Every data element is assigned one primary category:
1. Public Information — approved for public release (press releases, published papers).
2. Business Operational — internal processes, org charts, non-sensitive project metadata.
3. Personally Identifiable Information (PII) — see TAX-002.
4. Controlled Technical Data — see TAX-003.
5. Infrastructure & Facility Information — site names, addresses, coordinates, floor plans, sensor placements, network diagrams.
6. Operational Schedule & Logistics — test dates, shipment windows, deployment timelines, transport routes.
7. Third-Party Proprietary — vendor data received under NDA or license.
8. Security & Vulnerability Information — vulnerabilities, penetration test results, security configurations."""),
    ("TAX-002", "taxonomy", "Personally Identifiable Information (PII)", """PII is information that can identify an individual alone or combined with other data.
§2.1 Direct identifiers: name, email, phone, SSN, employee ID, customer account number, precise address.
§2.2 Quasi-identifiers: ZIP code, date of birth, job title, small-population demographics. Three or more quasi-identifiers in one dataset must be treated as direct identifiers.
§2.3 Sensitive PII: SSN, financial account, health, biometric — always Restricted.
§2.4 De-identified data qualifies as Internal only when direct identifiers are removed AND quasi-identifiers are generalized (e.g. ZIP3, birth year)."""),
    ("TAX-003", "taxonomy", "Controlled Technical Data", """Technical data that describes the design, performance, or production of controlled systems.
§3.1 Includes performance envelopes, calibration constants tied to system capability, test results showing limits, CAD models, source code for controlled functions.
§3.2 Generic or published engineering data (textbook methods, open standards, open-source code) is NOT controlled.
§3.3 Export-controlled data may only be accessed by authorized U.S. persons unless a license is on file.
§3.4 If export jurisdiction is unknown, treat as Restricted until a determination is made."""),
    ("CLS-001", "classification", "Classification Levels", """Assign the highest applicable level:
• Public — cleared for release; no harm if disclosed.
• Internal — routine business data; limited harm if disclosed.
• Confidential — sensitive business, de-identified personal data, or proprietary vendor data; meaningful harm if disclosed.
• Restricted (CUI) — PII with direct identifiers, controlled technical data, facility security details, operational schedules for sensitive activities.
• Pending Classification Review — material that may exceed Restricted when combined, or whose sensitivity cannot be determined by the Data Governance team. Must be escalated (CLS-003)."""),
    ("CLS-002", "classification", "Aggregation & Compilation Guidance", """Individually routine items can become sensitive when combined.
§2.1 Capability aggregation: performance data + configuration or test conditions that together reveal a system's operational limits.
§2.2 Location aggregation: generic site references + coordinates, shipping addresses, or sensor placements that together pinpoint a sensitive facility or activity.
§2.3 Schedule aggregation: dates + locations + asset identifiers that together reveal when and where a sensitive activity will occur.
§2.4 Identity aggregation: quasi-identifiers that combine to re-identify individuals.
§2.5 Reviewers must evaluate the request together with its attachments AND related requests. The aggregate is classified at the level of its most sensitive emergent property."""),
    ("CLS-003", "classification", "Escalation Triggers for Formal Classification Review", """Escalate to the Classification Review Board when:
§3.1 An aggregation risk of High or Critical severity is identified involving capability, location, or schedule.
§3.2 Export jurisdiction of technical data is unknown and the data is requested for an external or shared environment.
§3.3 The requester asks to share Restricted data with a party outside the organization without an existing agreement.
§3.4 Guidance is silent or contradictory for the information at hand."""),
    ("HND-001", "handling", "Storage Requirements by Classification", """§1.1 Public / Internal: any approved environment, including ENV-001.
§1.2 Confidential: ENV-002 or higher. Encryption at rest required.
§1.3 Restricted (CUI): ENV-003 only. FIPS 140-validated encryption, U.S.-based data residency.
§1.4 Pending Classification Review: ENV-004 (isolated) only, until the Board issues a determination.
§1.5 Never store Confidential or above on personal devices, removable media, or unapproved SaaS tools."""),
    ("HND-002", "handling", "Access Control Requirements", """§2.1 Internal: all employees and authorized contractors.
§2.2 Confidential: need-to-know, role-based access, quarterly access review.
§2.3 Restricted: named individuals only, MFA, U.S. persons for controlled technical data (TAX-003 §3.3), access logging retained 1 year.
§2.4 PII: access limited to roles with a documented business purpose; analytics users receive de-identified views."""),
    ("HND-003", "handling", "Sharing & Transfer Requirements", """§3.1 Public: unrestricted.
§3.2 Internal: may be shared with contractors under NDA.
§3.3 Confidential: external sharing requires an NDA plus Data Governance approval; transfer via approved secure file transfer only.
§3.4 Restricted: no external sharing without a signed data-sharing agreement and export determination; never via email attachment.
§3.5 Vendors receiving logistics data receive only the minimum fields needed (no mission or program names)."""),
    ("HND-004", "handling", "Location & Schedule Information Handling", """§4.1 Facility coordinates, test range identifiers, and sensor placements are Restricted when tied to a test or operational activity.
§4.2 Test and deployment schedules are Internal in isolation but Restricted when combined with location or asset identifiers.
§4.3 Strip program names and asset identifiers from schedules shared with logistics vendors."""),
    ("ENV-001", "environment", "Corporate Collaboration (M365 Commercial)", """Approved for: Public and Internal data.
Access: all employees. Sharing: internal plus guest access under NDA.
Not approved for: PII with direct identifiers, controlled technical data, Restricted data."""),
    ("ENV-002", "environment", "Secure Engineering Cloud (FedRAMP Moderate)", """Approved for: up to Confidential data, including de-identified datasets and proprietary vendor data.
Access: role-based, MFA. Encryption at rest and in transit.
Not approved for: Restricted / CUI or export-controlled technical data."""),
    ("ENV-003", "environment", "GovCloud CUI Enclave (FedRAMP High)", """Approved for: Restricted (CUI) data, including PII, controlled technical data, and facility information.
Access: named U.S. persons, MFA, full access logging. U.S. data residency, FIPS 140-validated encryption.
External sharing only via an approved data-sharing agreement."""),
    ("ENV-004", "environment", "Isolated Research Enclave (Air-Gapped)", """Approved for: material pending formal classification review, and aggregated datasets flagged High/Critical.
Access: Board-approved individuals only. No network egress. Data stays here until a classification determination is issued."""),
]


def att(filename: str, text: str, ctype: str = "text/plain") -> tuple[Attachment, str]:
    return Attachment(filename=filename, content_type=ctype, size=len(text.encode()), char_count=len(text),
                      excerpt=text[:600]), text


R1_ATT = [
    att("sensor_calibration_v3.csv", """sensor_id,channel,offset_mv,gain,temp_coeff,bench_temp_c
ACC-101,X,0.42,1.0021,0.0003,22.1
ACC-101,Y,-0.18,0.9987,0.0002,22.1
ACC-102,X,0.11,1.0004,0.0004,22.3
PRS-201,static,1.05,0.9991,0.0011,22.0
Notes: bench calibration only, laboratory conditions, generic MEMS accelerometers (COTS part ADXL-355).""", "text/csv"),
    att("calibration_procedure.txt", """Bench calibration procedure for COTS accelerometers and pressure transducers.
Follows IEEE 1293 methods. Six-position tumble test at room temperature.
No flight data, vehicle configuration, or performance results are included."""),
]

R2_ATT = [
    att("vendor_shipping_plan_Q3.docx", """Shipping plan – Q3 test campaign support
Carrier: NorthStar Freight. Pickup: Building 7 dock, 14 Aug 0600.
Delivery: Range Site Delta, gate 3 (34.6215 N, -117.8302 W). Delivery window: 15 Aug 0800–1000.
Contents: 3 crates instrumentation (sensor kits ACC-101/102, PRS-201), 1 crate telemetry transmitter.
Program reference: Project KESTREL flight series 2.""", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    att("test_window_schedule.txt", """KESTREL Flight Series 2 – draft test windows
FT-04: 18 Aug, T-0 0930 local
FT-05: 21 Aug, T-0 1100 local
FT-06: 25 Aug, T-0 0900 local (backup 26 Aug)
Range: Delta. Chase aircraft required for FT-05."""),
]

R3_ATT = [
    att("support_tickets_sample.csv", """ticket_id,customer_name,email,zip,dob,product,issue_summary
T-88121,Jane Ortiz,j.ortiz@example.com,94107,1984-03-12,Gateway Pro,Firmware update fails at 62%
T-88122,Ravi Patel,ravi.p@example.com,10001,1991-11-02,Gateway Lite,Cannot pair sensor
T-88123,Mei Wong,mwong@example.com,60614,1979-07-28,Gateway Pro,Billing question about renewal""", "text/csv"),
]

R4_ATT = [
    att("README_telemetry_lib.md", """# open-telemetry-parser
MIT-licensed library for parsing CCSDS telemetry frames. Published on GitHub since 2021.
Contains no project data, keys, or configuration. Docs to be added to the team wiki."""),
]


def build_requests() -> list[tuple[GovRequest, list[tuple[str, str]]]]:
    out = []

    # REQ-1001 — decided, approved
    a1 = [a for a, _ in R1_ATT]
    r1 = GovRequest(
        ref="REQ-1001", title="Bench calibration dataset for COTS flight sensors",
        description="Upload bench calibration constants for commercial accelerometers and pressure sensors to the shared engineering workspace so the data reduction team can apply them.",
        project_code="KESTREL", intended_environment="Secure Engineering Cloud (FedRAMP Moderate)",
        intended_use="Internal data reduction pipeline", submitter_name="Sarah Chen", attachments=a1,
        status="decided", created_at=NOW - timedelta(days=6), updated_at=NOW - timedelta(days=5),
        analysis=Analysis(
            summary="Bench calibration constants for commercial off-the-shelf sensors measured under laboratory conditions. No vehicle performance or flight data is included, so the data is generic engineering data, not controlled technical data.",
            classification_level="Internal",
            info_types=[
                InfoType(label="Generic Engineering Data", category="Business Operational", description="COTS calibration offsets/gains from a standard IEEE 1293 bench procedure.", evidence="bench calibration only, laboratory conditions, generic MEMS accelerometers (COTS part ADXL-355)", source="sensor_calibration_v3.csv", confidence=0.88, guidance_codes=["TAX-001", "TAX-003"]),
                InfoType(label="Project Metadata", category="Business Operational", description="Project code KESTREL appears in the request metadata.", evidence="Project: KESTREL", source="request", confidence=0.7, guidance_codes=["TAX-001"]),
            ],
            rules=[
                RuleCitation(guidance_code="TAX-003", guidance_title="Controlled Technical Data", clause="§3.2", requirement="Generic or published engineering data is not controlled.", applies_because="Calibration follows a public IEEE method using COTS parts and reveals no system capability."),
                RuleCitation(guidance_code="HND-001", guidance_title="Storage Requirements by Classification", clause="§1.1", requirement="Internal data may be stored in any approved environment.", applies_because="Classified Internal."),
            ],
            handling=Handling(storage=["ENV-002 Secure Engineering Cloud (requested) or ENV-001"], access=["Engineering and data reduction team members"], sharing=["Internal sharing permitted; contractors under NDA"], prohibited=["Combining with flight test results without a new review"]),
            missing_info=[],
            aggregation_risks=[AggregationRisk(category="capability", severity="low", title="Future pairing with flight data", description="On its own the dataset is generic. If it is later joined with in-flight measurements it could support capability inference.", sources=["sensor_calibration_v3.csv"], mitigation="Require a new review before combining with flight test results.")],
            recommendation=Recommendation(action="approved_environment", environment="Secure Engineering Cloud (FedRAMP Moderate)", classification="Internal", rationale="Generic COTS calibration data classified Internal. The requested environment exceeds the minimum requirement.", confidence=0.86),
            model="claude-sonnet-4-5-20250929", generated_at=NOW - timedelta(days=6),
        ),
        decision=Decision(outcome="approve", final_environment="Secure Engineering Cloud (FedRAMP Moderate)", final_classification="Internal", rationale="Agree with AI. COTS bench data with no flight results. Approved for ENV-002, with a note to re-review if it is joined with flight data.", reviewer_name="Marcus Vance", agrees_with_ai=True, ai_action="approved_environment", decided_at=NOW - timedelta(days=5)),
        audit=[
            AuditEvent(at=NOW - timedelta(days=6), actor="Sarah Chen", role="engineer", action="Request submitted", detail="2 attachment(s), 0 related request(s)"),
            AuditEvent(at=NOW - timedelta(days=6, minutes=-1), actor="FedDGCAI", role="system", action="AI analysis v1 completed", detail="Recommendation: approved environment → Secure Engineering Cloud (FedRAMP Moderate) · 1 aggregation risk(s) · 0 open question(s)"),
            AuditEvent(at=NOW - timedelta(days=5), actor="Marcus Vance", role="reviewer", action="Final decision: Approved", detail="Environment: Secure Engineering Cloud (FedRAMP Moderate) · Agrees with AI recommendation"),
        ],
    )
    out.append((r1, [(a.id, t) for a, t in R1_ATT]))

    # REQ-1002 — pending review, aggregation risk with REQ-1001
    a2 = [a for a, _ in R2_ATT]
    r2 = GovRequest(
        ref="REQ-1002", title="Share Q3 shipping plan & test windows with logistics vendor",
        description="Need to send the shipping plan and the draft test window schedule to NorthStar Freight so they can plan crate deliveries to the range. Proposing to share through the corporate collaboration site with guest access.",
        project_code="KESTREL", intended_environment="Corporate Collaboration (M365 Commercial)",
        intended_use="External sharing with logistics vendor", submitter_name="Sarah Chen", attachments=a2,
        related_request_ids=[r1.id], status="pending_review",
        created_at=NOW - timedelta(days=1), updated_at=NOW - timedelta(hours=20),
        analysis=Analysis(
            summary="Each attachment looks like routine logistics, but together they give precise range coordinates, a delivery window, named sensor kits, and flight test T-0 times for Project KESTREL. Combined with REQ-1001, which ties the same sensor IDs to the program, this creates schedule and location aggregation risk. The proposed external sharing through ENV-001 is not appropriate.",
            classification_level="Pending Classification Review",
            info_types=[
                InfoType(label="Facility Coordinates", category="Infrastructure & Facility Information", description="Precise lat/long of a test range gate.", evidence="Range Site Delta, gate 3 (34.6215 N, -117.8302 W)", source="vendor_shipping_plan_Q3.docx", confidence=0.95, guidance_codes=["TAX-001", "HND-004"]),
                InfoType(label="Operational Test Schedule", category="Operational Schedule & Logistics", description="Flight test dates with T-0 times.", evidence="FT-04: 18 Aug, T-0 0930 local", source="test_window_schedule.txt", confidence=0.93, guidance_codes=["TAX-001", "HND-004"]),
                InfoType(label="Program & Asset Identifiers", category="Operational Schedule & Logistics", description="Program name and sensor kit IDs tied to shipments.", evidence="Program reference: Project KESTREL flight series 2", source="vendor_shipping_plan_Q3.docx", confidence=0.9, guidance_codes=["HND-003"]),
            ],
            rules=[
                RuleCitation(guidance_code="CLS-002", guidance_title="Aggregation & Compilation Guidance", clause="§2.2, §2.3", requirement="Dates + locations + asset identifiers that reveal when and where a sensitive activity will occur are classified at the emergent level.", applies_because="The shipping plan and test windows combine coordinates, dates, and asset IDs."),
                RuleCitation(guidance_code="HND-004", guidance_title="Location & Schedule Information Handling", clause="§4.1, §4.2", requirement="Coordinates tied to a test activity are Restricted. Schedules become Restricted when combined with location.", applies_because="Range coordinates and T-0 times appear together."),
                RuleCitation(guidance_code="CLS-003", guidance_title="Escalation Triggers", clause="§3.1", requirement="Escalate High/Critical aggregation risk involving location or schedule.", applies_because="Critical schedule/location aggregation was identified."),
                RuleCitation(guidance_code="HND-003", guidance_title="Sharing & Transfer Requirements", clause="§3.5", requirement="Vendors receive only minimum fields, with no program names.", applies_because="The vendor needs pickup and delivery windows only."),
            ],
            handling=Handling(storage=["ENV-004 Isolated Research Enclave until determination"], access=["Board-approved individuals; KESTREL test director"], sharing=["Vendor may receive a minimized manifest: pickup time, delivery gate, crate count — no coordinates, program names, or test times"], prohibited=["Guest sharing via ENV-001", "Email attachments", "Sharing test T-0 times externally"]),
            missing_info=[MissingInfo(id="q-vendor-nda", question="Is there an executed NDA or data-sharing agreement with NorthStar Freight?", why_it_matters="Determines whether even a minimized manifest can be shared (HND-003 §3.3).", could_change="Without an agreement, no external sharing is permitted.")],
            aggregation_risks=[
                AggregationRisk(id="ar-sched", category="schedule", severity="critical", title="Flight test timeline disclosed", description="The delivery window (15 Aug) and test windows (FT-04 to FT-06 with T-0 times) together reveal exactly when KESTREL flight tests occur.", sources=["vendor_shipping_plan_Q3.docx", "test_window_schedule.txt"], mitigation="Share only the delivery window with the vendor. Remove test schedule."),
                AggregationRisk(id="ar-loc", category="location", severity="high", title="Test range pinpointed", description="Gate coordinates plus the range name plus the program reference identify the test site for the program.", sources=["vendor_shipping_plan_Q3.docx", "test_window_schedule.txt"], mitigation="Replace coordinates with a gate number that the carrier confirms by phone."),
                AggregationRisk(id="ar-cap", category="capability", severity="medium", title="Instrumentation linked to program", description="Sensor IDs ACC-101/102 and PRS-201 in the crates match the calibration dataset approved in REQ-1001, which links calibration constants to the flight series.", sources=["vendor_shipping_plan_Q3.docx", "REQ-1001"], mitigation="Use generic crate labels. Do not list sensor IDs on vendor documents."),
            ],
            recommendation=Recommendation(action="escalate_classification_review", environment="Isolated Research Enclave (Air-Gapped)", classification="Pending Classification Review", rationale="Critical schedule and High location aggregation trigger CLS-003 §3.1. Hold the combined material in ENV-004 and escalate. Meanwhile, a minimized vendor manifest could be prepared for separate review.", confidence=0.91),
            model="claude-sonnet-4-5-20250929", generated_at=NOW - timedelta(hours=20),
        ),
        audit=[
            AuditEvent(at=NOW - timedelta(days=1), actor="Sarah Chen", role="engineer", action="Request submitted", detail="2 attachment(s), 1 related request(s)"),
            AuditEvent(at=NOW - timedelta(hours=20), actor="FedDGCAI", role="system", action="AI analysis v1 completed", detail="Recommendation: escalate classification review → Isolated Research Enclave (Air-Gapped) · 3 aggregation risk(s) · 1 open question(s)"),
        ],
    )
    out.append((r2, [(a.id, t) for a, t in R2_ATT]))

    # REQ-1003 — needs info (PII)
    a3 = [a for a, _ in R3_ATT]
    r3 = GovRequest(
        ref="REQ-1003", title="Customer support ticket export for product analytics",
        description="Export last 12 months of support tickets to the analytics workspace to find the top failure modes for Gateway devices.",
        project_code="GW-ANALYTICS", intended_environment="Secure Engineering Cloud (FedRAMP Moderate)",
        intended_use="Product quality analytics", submitter_name="Devon Ruiz", attachments=a3,
        status="needs_info", created_at=NOW - timedelta(hours=5), updated_at=NOW - timedelta(hours=5),
        analysis=Analysis(
            summary="The sample export contains direct identifiers (names, emails) and quasi-identifiers (ZIP, date of birth). The analytics goal only needs product and issue fields. The classification depends on whether identifiers are removed before export.",
            classification_level="Restricted (CUI)",
            info_types=[
                InfoType(label="Direct Identifiers", category="Personally Identifiable Information (PII)", description="Customer names and email addresses.", evidence="Jane Ortiz,j.ortiz@example.com", source="support_tickets_sample.csv", confidence=0.97, guidance_codes=["TAX-002"]),
                InfoType(label="Quasi-Identifiers", category="Personally Identifiable Information (PII)", description="Full ZIP and full date of birth. Three or more quasi-identifiers count as direct identifiers.", evidence="94107,1984-03-12", source="support_tickets_sample.csv", confidence=0.9, guidance_codes=["TAX-002"]),
            ],
            rules=[
                RuleCitation(guidance_code="TAX-002", guidance_title="PII", clause="§2.1, §2.2", requirement="Names/emails are direct identifiers. ZIP + DOB + product are quasi-identifiers.", applies_because="The export includes all of these columns."),
                RuleCitation(guidance_code="TAX-002", guidance_title="PII", clause="§2.4", requirement="De-identified data qualifies as Internal only when identifiers are removed and quasi-identifiers generalized.", applies_because="Could permit a lower level if the export is minimized."),
                RuleCitation(guidance_code="HND-002", guidance_title="Access Control", clause="§2.4", requirement="Analytics users receive de-identified views.", applies_because="The intended use is analytics."),
            ],
            handling=Handling(storage=["As submitted: ENV-003 GovCloud CUI Enclave", "If de-identified: ENV-002"], access=["Support operations (identified)", "Analytics team (de-identified only)"], sharing=["No external sharing"], prohibited=["Storing identified export in ENV-002 or ENV-001"]),
            missing_info=[
                MissingInfo(id="q-deid", question="Will names, emails, and full date of birth be removed, and ZIP generalized to 3 digits, before export?", why_it_matters="De-identification per TAX-002 §2.4 would lower the classification.", could_change="Classification could drop from Restricted to Confidential/Internal, and ENV-002 would be approved."),
                MissingInfo(id="q-free-text", question="Does the issue_summary free-text field ever contain customer contact details or account numbers?", why_it_matters="Free text can reintroduce identifiers after column removal.", could_change="May require a scrubbing step before approval."),
            ],
            aggregation_risks=[AggregationRisk(id="ar-id", category="identity", severity="medium", title="Re-identification via quasi-identifiers", description="Full ZIP + DOB + product model can uniquely identify most customers even without names.", sources=["support_tickets_sample.csv"], mitigation="Generalize ZIP to ZIP3 and DOB to birth year, or drop them.")],
            recommendation=Recommendation(action="request_more_info", environment=None, classification="Restricted (CUI)", rationale="As submitted, the data includes direct PII and cannot go to ENV-002. If it is de-identified, ENV-002 is likely appropriate. We need confirmation of the minimization steps.", confidence=0.78),
            model="claude-sonnet-4-5-20250929", generated_at=NOW - timedelta(hours=5),
        ),
        audit=[
            AuditEvent(at=NOW - timedelta(hours=5, minutes=2), actor="Devon Ruiz", role="engineer", action="Request submitted", detail="1 attachment(s), 0 related request(s)"),
            AuditEvent(at=NOW - timedelta(hours=5), actor="FedDGCAI", role="system", action="AI analysis v1 completed", detail="Recommendation: request more info · 1 aggregation risk(s) · 2 open question(s)"),
        ],
    )
    out.append((r3, [(a.id, t) for a, t in R3_ATT]))

    # REQ-1004 — pending review, low risk
    a4 = [a for a, _ in R4_ATT]
    r4 = GovRequest(
        ref="REQ-1004", title="Publish open-source telemetry parser docs to team wiki",
        description="Add documentation for the MIT-licensed telemetry parsing library we already use to the internal team wiki.",
        project_code="TOOLS", intended_environment="Corporate Collaboration (M365 Commercial)",
        intended_use="Internal documentation", submitter_name="Priya Nair", attachments=a4,
        status="pending_review", created_at=NOW - timedelta(hours=2), updated_at=NOW - timedelta(hours=2),
        analysis=Analysis(
            summary="Documentation for a publicly available MIT-licensed library. It contains no project data, credentials, or configuration.",
            classification_level="Public",
            info_types=[InfoType(label="Public Information", category="Public Information", description="Already published open-source documentation.", evidence="MIT-licensed library ... Published on GitHub since 2021", source="README_telemetry_lib.md", confidence=0.94, guidance_codes=["TAX-001", "TAX-003"])],
            rules=[
                RuleCitation(guidance_code="TAX-003", guidance_title="Controlled Technical Data", clause="§3.2", requirement="Open-source code is not controlled.", applies_because="The library is public on GitHub."),
                RuleCitation(guidance_code="HND-001", guidance_title="Storage Requirements", clause="§1.1", requirement="Public data may be stored in any approved environment.", applies_because="Classified Public."),
            ],
            handling=Handling(storage=["ENV-001 Corporate Collaboration"], access=["All employees"], sharing=["Unrestricted"], prohibited=["Adding project-specific configuration or keys to the same page"]),
            recommendation=Recommendation(action="approved_environment", environment="Corporate Collaboration (M365 Commercial)", classification="Public", rationale="Public open-source documentation. ENV-001 is appropriate.", confidence=0.95),
            model="claude-sonnet-4-5-20250929", generated_at=NOW - timedelta(hours=2),
        ),
        audit=[
            AuditEvent(at=NOW - timedelta(hours=2, minutes=1), actor="Priya Nair", role="engineer", action="Request submitted", detail="1 attachment(s), 0 related request(s)"),
            AuditEvent(at=NOW - timedelta(hours=2), actor="FedDGCAI", role="system", action="AI analysis v1 completed", detail="Recommendation: approved environment → Corporate Collaboration (M365 Commercial) · 0 aggregation risk(s) · 0 open question(s)"),
        ],
    )
    out.append((r4, [(a.id, t) for a, t in R4_ATT]))
    return out


async def main() -> None:
    await ensure_indexes()
    for code, cat, title, body in GUIDANCE:
        if not await db.guidance.find_one({"code": code}):
            await db.guidance.insert_one(Guidance(code=code, category=cat, title=title, body=body, updated_by="Seed").model_dump())
    for req, texts in build_requests():
        if await db.requests.find_one({"ref": req.ref}):
            continue
        await db.requests.insert_one(req.model_dump())
        await db.attachment_texts.insert_many([{"request_id": req.id, "attachment_id": aid, "text": t} for aid, t in texts])
    counter = await db.counters.find_one({"_id": "request_ref"})
    if not counter or counter.get("seq", 0) < 4:
        await db.counters.update_one({"_id": "request_ref"}, {"$set": {"seq": 4}}, upsert=True)
    print("seeded:", await db.guidance.count_documents({}), "guidance,", await db.requests.count_documents({}), "requests")


if __name__ == "__main__":
    asyncio.run(main())
