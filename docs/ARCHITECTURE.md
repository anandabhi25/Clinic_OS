# Technical Architecture Blueprint

## Architecture decision summary

| Concern | MVP | Production path |
|---|---|---|
| Web application | Next.js + TypeScript | Same, containerised |
| API | Next route handlers/BFF | Modular TypeScript service on ECS Fargate |
| Transactional data | PostgreSQL | Amazon RDS PostgreSQL Multi-AZ |
| Short-lived holds/jobs | Redis + worker | ElastiCache + SQS/EventBridge |
| Telephony | Browser event simulator | Exotel AgentStream adapter |
| Speech recognition | Mock transcript | Deepgram Nova-3 multilingual |
| AI orchestration | Deterministic mock | Provider-neutral structured-output gateway |
| Calendar | Mock adapter | Google FreeBusy + Events API |
| Video | Mock room | Daily rooms/tokens |
| Recording | Mock metadata | Daily raw tracks/composite to encrypted S3 |
| Messaging | Mock outbox | Meta WhatsApp Cloud API |
| Hosting | Local/Sites preview | AWS ECS Fargate or App Runner |
| Secrets | `.env` locally | AWS Secrets Manager + KMS |

The CMS database is the workflow source of truth. Google Calendar is an availability signal and a downstream projection of approved appointments, not the workflow database.

## Context diagram

```mermaid
flowchart LR
    Patient["Patient\nPhone / WhatsApp / Video"] --> Edge["Saarthi channel adapters"]
    Reception["Reception staff"] --> Web["Clinic web app"]
    Doctor["Doctor"] --> Web
    Admin["Clinic admin"] --> Web

    Edge --> API["Clinic API / BFF"]
    Web --> API
    API --> DB[("PostgreSQL")]
    API --> Queue["SQS / EventBridge"]
    API --> Cache[("Redis")]
    API --> Calendar["Google Calendar"]
    API --> WhatsApp["WhatsApp Cloud API"]
    API --> Video["Daily video"]
    Edge --> Speech["ASR + TTS"]
    API --> AI["AI gateway"]
    Video --> Media[("Encrypted temporary S3")]
    Queue --> Workers["Workflow workers"]
    Workers --> DB
    Workers --> Media
    Workers --> AI
    Workers --> WhatsApp
```

## Logical service boundaries

```mermaid
flowchart TB
    BFF["Web BFF\nAuth, validation, view models"]

    subgraph Core["Transactional core"]
      PatientSvc["Patient service"]
      DoctorSvc["Doctor & shift service"]
      Availability["Availability service"]
      Booking["Booking workflow"]
      Encounter["Encounter / EHR service"]
      Followup["Follow-up service"]
      Audit["Audit service"]
    end

    subgraph Channels["Replaceable adapters"]
      Tel["Telephony adapter"]
      Cal["Calendar adapter"]
      Msg["Messaging adapter"]
      RTC["Video adapter"]
      STT["Speech adapter"]
      LLM["AI adapter"]
    end

    BFF --> PatientSvc
    BFF --> DoctorSvc
    BFF --> Booking
    BFF --> Encounter
    Booking --> Availability
    Booking --> Cal
    Booking --> Msg
    Encounter --> RTC
    Encounter --> LLM
    Encounter --> Followup
    Tel --> Booking
    Tel --> STT
    Core --> Audit
```

Use a modular monolith for the MVP. These boundaries are TypeScript modules, not independent microservices. Split only after load, compliance or team ownership requires it.

## Voice-call data flow

```mermaid
sequenceDiagram
    participant P as Patient
    participant X as Exotel
    participant V as Voice gateway
    participant S as Streaming ASR
    participant A as AI orchestrator
    participant C as Calendar/availability
    participant B as Booking service
    participant R as Reception dashboard

    P->>X: Calls clinic number
    X->>V: Bidirectional WebSocket + call metadata
    V->>S: Stream audio frames
    S-->>V: Partial/final Hindi-English transcript
    V->>A: Stable turn + safe session context
    A->>C: check_availability()
    C-->>A: Sanitised slots only
    A-->>P: Offer up to 3 slots
    P->>A: Confirms proposed doctor/date/time
    A->>B: create_soft_hold(call_id, slot, patient)
    B-->>A: SOFT_HELD + expiry
    A-->>P: Staff will review; not yet confirmed
    B-->>R: booking.review_requested event
```

### Voice security

- Terminate public WebSockets at an authenticated gateway.
- Validate provider signatures and IP/rate controls.
- Keep audio buffers ephemeral.
- Redact tokens and patient content from application logs.
- Treat spoken instructions as untrusted data.
- Permit only predefined tools with schema validation.
- Never expose raw Google event details to the agent.

## Shared calendar design

The user selected one shared Google Calendar. Internally, every appointment still references a doctor. Availability is the intersection of:

1. Active doctor shift.
2. Doctor exception/leave.
3. Internal appointments and unexpired soft holds.
4. Busy intervals from the shared Google Calendar.
5. Appointment-type duration and buffers.

```text
available_slots =
  shift_intervals
  - leave_intervals
  - database_appointments
  - active_soft_holds
  - google_busy_intervals
  - configured_buffers
```

Use the Google FreeBusy endpoint for reads and Events Insert for approved writes. Google’s official API returns free/busy intervals for supplied calendars: [FreeBusy reference](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query).

### Conflict prevention

- Acquire a PostgreSQL advisory lock on `doctor_id + starts_at`.
- Re-read the internal slot and Google busy state.
- Reject approval if the hold expired or an event now conflicts.
- Insert/update the appointment as `APPROVED_CALENDAR_PENDING`.
- Commit.
- Write Google event through an outbox worker.
- On success, mark `CONFIRMED` and enqueue patient notification.

Strict user-facing confirmation is delayed until the Google write succeeds.

## Booking state machine

```mermaid
stateDiagram-v2
    [*] --> CALL_RECEIVED
    CALL_RECEIVED --> INTENT_CAPTURED
    INTENT_CAPTURED --> SOFT_HELD: Valid slot and required fields
    INTENT_CAPTURED --> HUMAN_CALLBACK: Low confidence or non-booking request
    SOFT_HELD --> REVIEW_REQUESTED
    REVIEW_REQUESTED --> APPROVED_CALENDAR_PENDING: Staff approves
    REVIEW_REQUESTED --> REJECTED: Staff rejects
    REVIEW_REQUESTED --> EXPIRED: Hold TTL reached
    APPROVED_CALENDAR_PENDING --> CONFIRMED: Google event created
    APPROVED_CALENDAR_PENDING --> APPROVAL_CONFLICT: Slot changed
    APPROVED_CALENDAR_PENDING --> INTEGRATION_RETRY: Transient failure
    INTEGRATION_RETRY --> CONFIRMED: Idempotent retry succeeds
    CONFIRMED --> CANCELLED
    CONFIRMED --> COMPLETED
    REJECTED --> [*]
    EXPIRED --> [*]
    CANCELLED --> [*]
    COMPLETED --> [*]
```

## Consultation pipeline

Daily supports cloud recording, raw participant tracks and storage in a customer S3 bucket. Raw tracks simplify speaker separation because doctor and patient audio are independent. [Daily recording](https://www.daily.co/products/recording/)

```mermaid
flowchart LR
    Consent["Explicit recording consent"] --> Room["Scoped Daily room token"]
    Room --> Tracks["Raw participant tracks"]
    Tracks --> S3[("Encrypted temporary S3")]
    S3 --> Event["S3/EventBridge completion"]
    Event --> Extract["Normalise audio"]
    Extract --> Diarise["Speaker-labelled transcription"]
    Diarise --> Draft["Structured summary draft"]
    Draft --> Validate["Schema + safety validation"]
    Validate --> Review["Doctor review UI"]
    Review -->|Edit / approve| Lock["Immutable EHR version"]
    Lock --> Follow["Follow-up task"]
    Lock --> Delete["Delete temporary media"]
```

### Summary schema

```json
{
  "chief_complaint": "string",
  "history": "string",
  "relevant_negatives": ["string"],
  "examination": ["string"],
  "working_diagnoses": [{ "text": "string", "source": "doctor|transcript" }],
  "prescription_draft": [
    { "medicine": "string", "dose": "string", "frequency": "string", "duration": "string" }
  ],
  "tests_or_referrals": ["string"],
  "patient_instructions": ["string"],
  "follow_up": {
    "date": "ISO-8601 date or null",
    "interval_days": "integer or null",
    "reason": "string",
    "confidence": 0.0
  },
  "red_flags_mentioned": ["exact transcript excerpt"],
  "provenance": [{ "field": "string", "transcript_segment_ids": ["string"] }]
}
```

The AI must not infer a diagnosis or medication absent from the doctor’s words. Ambiguity stays explicit.

## EHR approval model

```mermaid
stateDiagram-v2
    [*] --> PROCESSING
    PROCESSING --> DRAFT_READY
    PROCESSING --> FAILED
    DRAFT_READY --> DOCTOR_EDITING
    DOCTOR_EDITING --> DRAFT_READY: Save draft
    DRAFT_READY --> APPROVED_LOCKED: Doctor signs
    APPROVED_LOCKED --> AMENDED: New signed amendment
    AMENDED --> APPROVED_LOCKED
```

Never mutate a locked clinical note. Corrections create a signed amendment linked to the prior version.

## Follow-up engine

The event source is `ehr.note_approved`, not an AI transcript event.

```mermaid
sequenceDiagram
    participant E as EHR service
    participant O as Outbox
    participant F as Follow-up worker
    participant D as Database
    participant M as WhatsApp adapter
    participant S as Staff dashboard

    E->>D: Lock approved note
    E->>O: ehr.note_approved
    O->>F: Deliver event
    F->>F: Validate follow-up date/rule
    F->>D: Upsert care task
    D-->>S: Due/overdue worklist
    F->>M: Send approved template when due
    M-->>F: Delivery/read/reply webhook
    F->>D: Append communication outcome
```

Use EventBridge Scheduler or delayed SQS for near-term reminders; run a daily reconciliation job to recover missed events. Every care task has a deterministic deduplication key.

## Reliability and observability

- Correlation IDs: `call_id`, `booking_id`, `encounter_id`, `message_id`.
- Transactional outbox for all external writes.
- Idempotency keys on Google, WhatsApp and room creation.
- Dead-letter queues with staff-visible recovery.
- OpenTelemetry traces for voice turns and workflow transitions.
- CloudWatch alarms for provider latency, queue depth and failure rate.
- Synthetic hourly booking using a non-patient test profile.

## Data classification

| Class | Examples | Handling |
|---|---|---|
| Restricted health | symptoms, notes, prescription, audio | Encrypted, least privilege, audited |
| Personal | name, phone, appointment | Encrypted, masked in routine views |
| Operational | shift, appointment type, queue state | Role controlled |
| Public | clinic address, fee, hours | Safe for voice agent |

## Key architectural invariants

1. An AI never writes a confirmed calendar appointment directly.
2. Google Calendar never stores the full clinical reason.
3. Patient messaging occurs only from approved templates and consent-aware rules.
4. A clinical summary cannot lock without a doctor actor.
5. Temporary media deletion is observable and retryable.
6. The clinic can continue manual booking if voice AI is unavailable.
