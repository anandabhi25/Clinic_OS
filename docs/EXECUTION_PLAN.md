# Rapid MVP Execution Plan

## Formula 1 delivery principles

1. **One operating path:** optimise the call-to-confirmed-booking loop before adding breadth.
2. **Replaceable components:** every external provider sits behind a narrow interface.
3. **Human checkpoints:** approval is a product feature, not an exception.
4. **Measured latency:** trace each voice turn, calendar action and workflow transition.
5. **Safe degradation:** if AI fails, staff can still book, consult and follow up.

## Delivery phases

### Phase 0 — Foundation (days 1–3)

- Finalise pilot clinic, doctor profiles, shifts and consent language.
- Provision development AWS account and least-privilege roles.
- Create PostgreSQL, queue and object-storage development resources.
- Register Google OAuth application.
- Implement authentication roles: admin, receptionist, doctor, follow-up staff.
- Seed clinic, doctor and appointment-type data.

**Exit:** authenticated staff can manage doctors and read a shared schedule.

### Phase 1 — Booking control loop (days 4–9)

- Implement availability service and soft-hold transaction.
- Implement booking state machine and audit log.
- Add reception approval queue.
- Connect Google FreeBusy and Events APIs.
- Add mock WhatsApp notifications.
- Add expiry worker for abandoned holds.

**Exit:** a browser call creates a soft hold; approval writes one calendar event and one notification event.

### Phase 2 — Voice MVP (days 10–15)

- Connect Exotel development number and AgentStream WebSocket.
- Stream audio to Hindi/English ASR.
- Implement turn detection, tool calls and interruption.
- Add vocabulary for doctor names, dermatology and orthopaedics terms.
- Add human transfer and disconnected-call recovery.

**Exit:** ten scripted Hindi, English and Hinglish booking calls complete with ≥90% correct required fields.

### Phase 3 — Consultation and summaries (days 16–22)

- Create Daily rooms and scoped meeting tokens.
- Capture recording consent.
- Route recordings or raw tracks to encrypted S3.
- Create transcription and summary jobs.
- Add doctor review, edit, sign and lock.
- Delete temporary media after approval.

**Exit:** a consultation produces a doctor-approved immutable note and deletion evidence.

### Phase 4 — Follow-up engine (days 23–27)

- Extract structured follow-up dates from approved plans.
- Require confirmation for uncertain or missing dates.
- Create due/overdue worklists.
- Connect WhatsApp sandbox/template flow.
- Record delivery, response, booking and opt-out status.

**Exit:** approved notes produce deduplicated care tasks and staff can trace each reminder.

### Phase 5 — Pilot hardening (days 28–35)

- Threat model and access review.
- Backup/restore drill.
- Redact sensitive application logs.
- Load and latency test voice sessions.
- Train staff with role-specific ten-minute workflows.
- Run two weeks in shadow mode before switching bookings.

## Backlog by priority

### Must

- Role-based authentication
- Doctor/shift CRUD
- Shared schedule
- Soft hold and approval
- Google Calendar adapter
- Audit log
- Voice simulator
- Consultation summary approval
- Follow-up task queue

### Should

- Live Exotel stream
- Daily recording
- WhatsApp templates
- Wait-list recovery
- Delay notification
- Longitudinal patient timeline

### Later

- ABDM integration
- Analytics warehouse
- No-show prediction
- Patient self-booking
- Multi-branch support

## Test plan

- State-machine table tests for every allowed and rejected transition.
- Concurrent approval test for two staff approving the same hold.
- Google webhook replay and duplicate-event tests.
- ASR fixtures: clean Hindi, clean English, Hinglish, noisy street, elderly speaker.
- Prompt-injection test corpus delivered through patient speech.
- Consent absent/revoked recording tests.
- Clinical summary golden set reviewed by dermatology and orthopaedics doctors.
- Mobile/tablet/desktop keyboard and contrast checks.

## Pilot operating dashboard

- Calls offered, answered, abandoned and resolved.
- Required-field capture accuracy.
- Soft holds created, expired, approved, rejected and conflicted.
- Google writes and idempotent retries.
- Median approval time.
- Note editing time and correction categories.
- Follow-up delivery, response and completion.
- Provider latency and cost per completed booking.
