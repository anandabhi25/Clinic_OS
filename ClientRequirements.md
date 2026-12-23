# ClientRequirements

**Legend:** ✅ Delivered · 🟡 Planned · Priority: M = Must, S = Should, C = Could

## 1. Functional Requirements
| ID | Requirement | Priority | Status |
|---|---|---|---|
| FR-01 | Answer clinic-policy questions with citations to source handbook sections | M | ✅ |
| FR-02 | Scope retrieval by staff role (All, Nurse, Front Desk, Medical Assistant) | M | ✅ |
| FR-03 | Escalate out-of-scope or low-confidence questions to a human | M | ✅ |
| FR-04 | Log guardrail/escalation events; export as CSV | M | ✅ |
| FR-05 | Offline mode using bundled policy text, no key required | M | ✅ |
| FR-06 | Live mode with user key and optional streaming | S | ✅ |
| FR-07 | Preset questions and Clear Chat | S | ✅ |
| FR-08 | Flashcards for role-based onboarding practice | S | ✅ |
| FR-09 | Evaluation dashboard for answer quality | S | ✅ |
| FR-10 | Warn users not to enter patient information | M | ✅ |
| FR-11 | Staff login and role assignment | M | 🟡 |
| FR-12 | Upload and version clinic policy documents | M | 🟡 |
| FR-13 | Patient records and appointments | M | 🟡 |
| FR-14 | Consultation notes (EMR) per specialty | M | 🟡 |
| FR-15 | Billing: invoices, payments, receipts | M | 🟡 |
| FR-16 | WhatsApp reminders, bookings, follow-ups with staff approval | M | 🟡 |
| FR-17 | Bilingual (English + Hindi) UI and messages | S | 🟡 |
| FR-18 | Admin dashboard with KPI widgets | S | 🟡 |
| FR-19 | Research synthesis (RAG over medical literature) for doctors | C | 🟡 |
| FR-20 | Immutable audit log | M | 🟡 |

## 2. Non-Functional Requirements
| Category | Requirement |
|---|---|
| Performance | Offline answer < 300ms; live first token < 2s; page load < 2s on mid-tier Android |
| Availability | 99.9% (static hosting); graceful offline fallback if LLM unavailable |
| Security | No PHI in demo; keys never persisted or logged; TLS only; CSP and security headers; RLS and encryption at rest in platform phase |
| Privacy | DPDP Act 2023 aligned: explicit consent, purpose limitation, deletion within 30 days |
| Accessibility | WCAG 2.1 AA; keyboard navigation; screen-reader labels; 44px touch targets |
| Reliability | Deterministic offline answers; no data loss on tab refresh for logged escalations (target) |
| Observability | Client error reporting; structured server logs; deployment health checks |
| Maintainability | Modular source, linted, documented; docs updated with every feature PR |
| Localization | English now; Hindi next; copy externalized |
| Compatibility | Latest 2 versions of Chrome, Safari, Edge, Firefox; responsive from 360px |

## 3. Constraints and Assumptions
- Demo uses synthetic policies; real clinic handbooks require ingestion and review.
- Vercel static hosting today; backend introduced in Phase 2.
- AI actions require human approval for any patient-facing or financial effect.
- Target segment: Indian clinics (dermatology, orthopaedics first).

## 4. Out of Scope (Current Phase)
- Diagnosis or clinical decision support.
- Storing real patient data.
- Insurance claims and ABDM integration.

## 5. Acceptance Criteria (Core)
- Given a role and a policy question, when the user sends it, then the answer shows at least one cited section or an escalation notice.
- Given an out-of-scope question, when asked, then the escalation counter and log increment and the entry appears in the CSV.
- Given no API key, when the app loads, then offline mode answers all preset questions.
