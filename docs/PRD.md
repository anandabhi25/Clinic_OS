# Product Requirements Document

## Product

**Name:** Saarthi ClinicOS  
**Positioning:** The bilingual operating system for busy independent clinics.  
**Initial market:** Five-to-six-doctor dermatology and orthopaedics clinics in Tier 2/3 India.  
**Primary users:** Receptionist, clinic administrator, doctor, follow-up coordinator.  
**Patient languages:** English and Hindi, including Hinglish code-switching.

## Problem statement

Clinic operations are fragmented across phone calls, paper registers, WhatsApp, individual doctor calendars and handwritten clinical notes. The result is missed enquiries, calendar conflicts, unpredictable waiting, incomplete documentation and untracked follow-ups.

The product must provide a single operational workflow without asking clinicians to become software operators. AI may draft, interpret and prioritise, but people retain control over bookings and clinical records.

## Jobs to be done

### Reception staff

- Capture every call even during a busy desk period.
- See availability for all doctors in one place.
- Approve or reject AI-created holds quickly.
- Notify patients without retyping details.
- Know who is waiting, delayed or likely to walk out.

### Doctors

- Start a consultation with a concise longitudinal history.
- Review a structured note rather than create it from scratch.
- Approve prescriptions and follow-up plans.
- Trust that nothing clinical becomes final without their signature.

### Clinic owner

- Measure call conversion, chair utilisation, waiting time and follow-up recovery.
- Add or modify doctors and shifts without vendor intervention.
- Retain control and portability of clinic data.

### Patients

- Communicate naturally in Hindi, English or Hinglish.
- Receive a clear confirmation only after staff approval.
- Know when the doctor is delayed.
- Receive relevant, consent-aware care reminders without installing an app.

## MVP scope

### P0: required for the first pilot

1. Browser-based bilingual voice-call demo.
2. Structured patient intent capture.
3. Doctor, specialty, shift and shared-calendar management.
4. AI soft-booking with expiry.
5. Reception approval/rejection workflow.
6. Google Calendar availability read and final event write.
7. WhatsApp message adapter operating in mock mode until a business account exists.
8. Daily-based video-room adapter.
9. Recording-consent capture and encrypted temporary media policy.
10. Diarised transcript and structured summary job.
11. Doctor edit, approve and EHR-lock workflow.
12. Follow-up task generation from approved summaries.
13. Audit log for every sensitive transition.

### P1: immediately after pilot validation

- Live Exotel number with bidirectional AgentStream.
- Real Hindi/English ASR and voice synthesis.
- Patient search and longitudinal history.
- Wait-list recovery.
- Delay notifications and dynamic queue ETA.
- Analytics by doctor, channel and appointment type.

### Out of scope for the MVP

- Autonomous diagnosis, prescription or emergency triage.
- Insurance claims.
- Pharmacy inventory and billing.
- ABDM production exchange.
- Native patient mobile application.
- Marketing campaigns.

## Booking rules

- The AI can query availability and create only an internal `SOFT_HELD` booking.
- A soft hold blocks the internal slot for five minutes but is not written to Google Calendar.
- Staff approval rechecks availability inside a transaction.
- On success, the service writes the Google event using the booking ID as an idempotency key.
- Patient notification occurs only after the calendar write succeeds.
- Clinical/red-flag statements always trigger human handoff; the agent never gives medical advice.

## Clinical-note rules

- Recording requires explicit consent captured with time, actor and policy version.
- A transcript and summary are drafts with provenance.
- The doctor must edit or approve before EHR locking.
- Locking creates an immutable version and audit event.
- Follow-up tasks originate only from an approved note or explicit staff entry.
- Temporary recording objects are deleted after note approval or after the retention deadline.

## Pilot success metrics

| Outcome | Baseline period | MVP target |
|---|---:|---:|
| Unresolved inbound enquiries | 2 weeks | Reduce by 25% |
| Accidental double-bookings | 2 weeks | Reduce by 90% |
| Median booking handling time | 2 weeks | Reduce by 30% |
| AI booking drafts accepted without correction | Pilot | ≥75% |
| Doctor summary preparation time | 20 observed visits | Reduce by 30% |
| Due follow-ups completed within window | 30 days | Improve by 15 percentage points |
| Clinically significant AI draft errors | Continuous | 0 released without doctor correction |
| Service availability in clinic hours | Continuous | ≥99.5% |

These are pilot targets, not claims about current Indian clinic averages.

## Non-functional requirements

- P95 voice turn latency below 1.2 seconds after end-of-turn detection.
- Calendar approval response below 2 seconds excluding Google API latency.
- WCAG 2.2 AA contrast and keyboard support.
- India timezone throughout.
- Graceful operation when AI, messaging or internet access fails.
- No secrets in source, browser bundles or logs.
- Encryption in transit and at rest.
- Exportable clinic records and audit logs.

## Release gates

1. Booking state-machine invariants pass automated tests.
2. No final clinical note can be created without a doctor actor.
3. No patient notification can be sent for an unapproved booking.
4. Recording endpoints refuse requests without valid consent.
5. Retry handlers are idempotent.
6. Production credentials are stored in AWS Secrets Manager.
