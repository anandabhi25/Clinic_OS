# Saarthi Clinic OS

> Role-aware Policy & Compliance RAG assistant for clinic staff: cited handbook answers, guardrails, and human escalation.

**Status legend:** ✅ Implemented (observed in live demo) · ❓ Inferred from UI, verify against `index.html` · 🟡 Planned

## Product Summary
- Answers administrative clinic-policy questions and shows the handbook sections behind every answer.
- Retrieval is filtered by staff role (All Roles, Nurse, Front Desk, Medical Assistant).
- Edge cases are escalated to a human and recorded in an exportable guardrail log.
- Ships with synthetic policies for onboarding practice. No PHI is stored or accepted.
- Part of the broader Saarthi ClinicOS platform vision (EMR, billing, WhatsApp automation), which is 🟡 Planned.

## Live Demo
**https://clinic-os-amber.vercel.app** (Hosted Demo Mode: instant, $0, offline policy text)

## Core Modules
| Module | Status | Description |
|---|---|---|
| Policy Q&A | ✅ | Chat over clinic handbook with preset questions, source-section citations, Clear Chat |
| Role-aware retrieval | ✅ | Role selector scopes retrieval and practice cards |
| Guardrails & escalation | ✅ | Human-escalation counter, guardrail/escalation log, CSV download |
| Flashcards | ❓ | Policy practice cards for onboarding |
| Evaluation Dashboard | ❓ | Answer-quality review view |
| Dual runtime | ✅ | Offline (local policy text) or Live (OpenAI key, optional streaming) |
| EMR, scheduling, billing | 🟡 | See [Architecture Plan](./ClinicOS%20-%20Architecture%20Plan.md) |
| WhatsApp / n8n workflows | 🟡 | See [Integration & API Guide](./Integration%20%26%20API%20Guide.md) |

## Tech Stack
| Layer | Current | Planned |
|---|---|---|
| Frontend | Standalone static `index.html` (HTML/CSS/JS) | Modular `/src`, component split |
| Retrieval | Local synthetic policy text (offline) | Vector store (pgvector) |
| LLM | OpenAI API, user-supplied key, optional streaming | Server-side proxy, key never in browser |
| Backend / DB | None | Supabase (Postgres, Auth, RLS) |
| Automation | None | n8n, WhatsApp Business API |
| Hosting / CI | Vercel (Git-integrated, preview + production) | Same |

## Local Setup
```bash
git clone https://github.com/anandabhi25/Clinic_OS.git
cd Clinic_OS
python3 -m http.server 8080   # or: npx serve .
# open http://localhost:8080
```
- No build step or dependencies. Opening `index.html` directly also works.
- Live mode: paste an OpenAI API key in the sidebar and enable "Use live streaming". Do not commit keys.

## Repository Layout
```
Clinic_OS/
├── README.md
├── ClinicOS - Architecture Plan.md
├── ClinicOS - Enterprise Dashboard.md
├── Integration & API Guide.md
├── ClientRequirements.md
├── todo.md
├── index.html                                   # production entry (Vercel)
├── index-69af40515d8c4d048b9259ad67185bd0.html  # upload duplicate; archive (see todo.md)
└── Saarthi-ClinicOS-Update.zip                  # update bundle; unpack and audit (see todo.md)
```

## Documentation Index
| Doc | Purpose |
|---|---|
| [Architecture Plan](./ClinicOS%20-%20Architecture%20Plan.md) | System design, state flow, data schema, Vercel pipeline |
| [Enterprise Dashboard](./ClinicOS%20-%20Enterprise%20Dashboard.md) | UI layout, roles, workflows, KPI widgets |
| [Integration & API Guide](./Integration%20%26%20API%20Guide.md) | LLM, WhatsApp, n8n, API contracts, webhooks |
| [ClientRequirements](./ClientRequirements.md) | Functional and non-functional requirements |
| [todo](./todo.md) | Prioritized backlog |

## Safety
- Synthetic policies only. Never enter patient information in chat.
- The assistant answers administrative policy questions, not clinical advice.
