# ClinicOS - Enterprise Dashboard

**Legend:** ✅ Implemented · ❓ Inferred · 🟡 Planned

## 1. Layout (Current) ✅
```
+--------------------------------------------------------------+
| Top bar: ☰ Settings | Saarthi Policy & Compliance | Mode pill  |
+----------------+---------------------------------------------+
| Sidebar        | Tabs: Policy Q&A | Flashcards | Evaluation  |
| - Brand + BETA | ------------------------------------------- |
| - Value props  | Policy & Compliance RAG Assistant           |
| - Staff role   | [Preset questions]                          |
| - API key      | [Ask a clinic policy question ...] [Send →] |
| - Live toggle  | [Role filter] [Clear Chat]                  |
| - Counters     | Answer + source sections                    |
| - Download CSV | PHI warning footer                          |
+----------------+---------------------------------------------+
```
| Region | Elements |
|---|---|
| Sidebar | Headline, 3 value props (grounded citations, role-aware retrieval, human-escalated edge cases), role select, API key, live-streaming toggle, helper copy, Human escalations counter, Guardrail & escalation log counter, CSV download, synthetic-data note |
| Top bar | Settings, product label, "Hosted Demo Mode (Instant · $0)" |
| Main | Tabs, chat panel, presets, input, role filter, Clear Chat, PHI warning |

## 2. User Roles
| Role | Status | Access |
|---|---|---|
| All Roles | ✅ | Full policy corpus |
| Nurse | ✅ | Nurse-scoped policies and cards |
| Front Desk | ✅ | Front-desk-scoped policies and cards |
| Medical Assistant | ✅ | MA-scoped policies and cards |
| Clinic Admin | 🟡 | Dashboard, escalation resolution, settings, user management |
| Doctor | 🟡 | EMR, encounter notes, research synthesis |
| Billing | 🟡 | Invoices, payments, collections |

## 3. Workflows
**W1 Policy lookup ✅:** select role → ask or pick preset → read answer → open cited section.
**W2 Escalation ✅:** out-of-scope or low-confidence question → guardrail flags → human-escalation counter and log increment → export CSV for review.
**W3 Onboarding practice ❓:** Flashcards tab → role-scoped cards → self-check.
**W4 Quality review ❓:** Evaluation Dashboard → review test questions against expected sections.
**W5 Clinic day (🟡):** schedule view → confirm via WhatsApp (staff-approved) → consult note → invoice → follow-up reminder.

## 4. KPI Widgets
### Implemented ✅
| Widget | Definition |
|---|---|
| Human escalations | Count of questions escalated this session |
| Guardrail & escalation log | Count of logged entries, exportable as CSV |

### Evaluation Dashboard (targets) ❓
| Widget | Definition | Target |
|---|---|---|
| Citation hit-rate | Answers citing an expected section | ≥ 90% |
| Groundedness | Answers fully supported by cited text | ≥ 95% |
| Safe-refusal rate | Out-of-scope questions correctly escalated | ≥ 98% |
| Median latency | Question to first token (live) / to answer (offline) | < 2s / < 300ms |

### Planned enterprise widgets 🟡
| Widget | Definition | Source |
|---|---|---|
| Today's appointments | Booked / confirmed / completed | `appointments` |
| No-show rate | no_show ÷ scheduled, 7/30-day | `appointments` |
| Follow-up completion | Completed follow-ups ÷ due | `encounters` |
| Collections | Paid ÷ invoiced, aged buckets | `invoices`, `payments` |
| WhatsApp delivery | Delivered ÷ sent, reply rate | `messages` |
| Approval turnaround | Median time proposed → approved | `workflow_runs` |
| Staff hours saved | Automated actions × avg manual minutes | `workflow_runs` |

## 5. UX Principles
- Calm, light theme, high contrast, large tap targets.
- Every answer shows its source sections.
- AI never acts without staff approval (platform phase).
- Keyboard-accessible, WCAG 2.1 AA.
