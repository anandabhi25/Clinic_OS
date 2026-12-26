# API and Event Contracts

All APIs are versioned under `/api/v1`. Production endpoints require a clinic-scoped authenticated role. Mutating operations accept an `Idempotency-Key` header.

## Doctor CRUD

### Create doctor

```http
POST /api/v1/doctors
Idempotency-Key: 39b0e...
Content-Type: application/json

{
  "displayName": "Dr Meera Kapoor",
  "specialty": "DERMATOLOGY",
  "timezone": "Asia/Kolkata",
  "defaultAppointmentMinutes": 20
}
```

```json
{
  "id": "doc_01J...",
  "version": 1,
  "status": "ACTIVE"
}
```

### Replace weekly shifts

```http
PUT /api/v1/doctors/{doctorId}/shifts
If-Match: "version-4"

{
  "weekly": [
    { "weekday": 1, "startsAt": "10:00", "endsAt": "14:00" },
    { "weekday": 3, "startsAt": "16:00", "endsAt": "20:00" }
  ],
  "effectiveFrom": "2026-08-01"
}
```

Use optimistic concurrency. Deleting a doctor is a soft archive and is rejected while future confirmed appointments exist unless a reassignment plan is included.

## Availability

```http
GET /api/v1/availability?specialty=DERMATOLOGY&from=2026-07-24T09:00:00%2B05:30&to=2026-07-25T20:00:00%2B05:30
```

```json
{
  "timezone": "Asia/Kolkata",
  "generatedAt": "2026-07-24T10:00:00+05:30",
  "slots": [
    {
      "slotToken": "signed-short-lived-token",
      "doctorId": "doc_01J...",
      "startsAt": "2026-07-24T17:30:00+05:30",
      "endsAt": "2026-07-24T17:50:00+05:30"
    }
  ]
}
```

The signed token binds the doctor, slot, appointment type and expiry. Clients cannot create arbitrary appointment durations.

## Create AI soft hold

```http
POST /api/v1/bookings/soft-holds
Idempotency-Key: call_01J...:hold:1

{
  "source": "VOICE_AI",
  "sourceSessionId": "call_01J...",
  "slotToken": "signed-short-lived-token",
  "patient": {
    "name": "Riya Sharma",
    "phoneE164": "+919800000000",
    "preferredLanguage": "HI"
  },
  "reasonVerbatim": "मेरे हाथों पर तीन दिन से लाल rash और खुजली है",
  "fieldConfidence": {
    "patientName": 0.96,
    "dateTime": 0.98,
    "doctor": 0.99
  }
}
```

```json
{
  "bookingId": "book_01J...",
  "state": "REVIEW_REQUESTED",
  "holdExpiresAt": "2026-07-24T10:05:00+05:30"
}
```

## Approve booking

```http
POST /api/v1/bookings/{bookingId}/approve
Idempotency-Key: approval_01J...

{
  "expectedVersion": 3,
  "staffNote": "Patient identity confirmed by callback."
}
```

```json
{
  "bookingId": "book_01J...",
  "state": "APPROVED_CALENDAR_PENDING",
  "version": 4
}
```

Final confirmation is asynchronous:

```text
booking.approved
  -> Google calendar outbox worker
  -> calendar.event_created
  -> booking.confirmed
  -> patient.notification_requested
```

## Reject booking

```http
POST /api/v1/bookings/{bookingId}/reject

{
  "expectedVersion": 3,
  "reasonCode": "DOCTOR_UNAVAILABLE",
  "staffNote": "Offer Dr Kabir at 6:15 PM."
}
```

## Create consultation room

```http
POST /api/v1/encounters/{encounterId}/video-room

{
  "recordingRequested": true,
  "consentId": "consent_01J..."
}
```

The response contains short-lived, role-scoped meeting tokens. Never expose the provider API key.

## Approve clinical note

```http
POST /api/v1/encounters/{encounterId}/notes/{noteId}/approve
Idempotency-Key: note-signature-01J...

{
  "expectedVersion": 5,
  "content": {
    "chiefComplaint": "...",
    "workingDiagnosis": "...",
    "prescription": [],
    "followUp": {
      "date": "2026-08-07",
      "reason": "Review response to treatment"
    }
  },
  "attestation": "I reviewed and approve this clinical note."
}
```

The server resolves the authenticated doctor; a client cannot supply a signer ID.

## Event envelope

```json
{
  "eventId": "evt_01J...",
  "eventType": "booking.review_requested",
  "eventVersion": 1,
  "occurredAt": "2026-07-24T10:00:00.000Z",
  "clinicId": "clinic_01J...",
  "correlationId": "call_01J...",
  "actor": {
    "type": "AI_AGENT",
    "id": "voice-asha-v1"
  },
  "data": {}
}
```

## Event catalogue

| Event | Producer | Consumers |
|---|---|---|
| `call.received` | Telephony gateway | Audit, analytics |
| `call.intent_captured` | Voice orchestrator | Booking, callback queue |
| `booking.review_requested` | Booking service | Reception UI |
| `booking.approved` | Booking service | Calendar worker |
| `booking.rejected` | Booking service | Voice/callback workflow |
| `booking.confirmed` | Calendar worker | Notification worker |
| `booking.expired` | Expiry worker | Reception UI, analytics |
| `recording.available` | Video webhook | Transcription worker |
| `transcript.completed` | Transcription worker | Summary worker |
| `ehr.draft_ready` | Summary worker | Doctor UI |
| `ehr.note_approved` | EHR service | Follow-up, media deletion |
| `followup.due` | Scheduler | Messaging, staff UI |
| `message.status_changed` | WhatsApp webhook | Timeline, analytics |
| `media.deletion_completed` | Retention worker | Audit |

## Webhook verification

- Verify Exotel/Daily/Meta/Google signatures or channel tokens.
- Store external event ID before processing.
- Acknowledge rapidly, then process asynchronously.
- Ignore exact duplicates.
- Permit out-of-order status events with a monotonic transition table.
- Retain sanitized webhook metadata for troubleshooting.

## Error model

```json
{
  "error": {
    "code": "BOOKING_SLOT_CONFLICT",
    "message": "The proposed slot is no longer available.",
    "correlationId": "req_01J...",
    "retryable": false,
    "suggestedAction": "REFRESH_AVAILABILITY"
  }
}
```
