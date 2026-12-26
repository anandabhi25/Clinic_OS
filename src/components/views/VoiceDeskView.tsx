"use client";

import { useState } from "react";
import { findNextAvailableSlots } from "@/src/lib/domain/bookings";
import { getIstDateKey } from "@/src/lib/domain/ist-time";
import { T } from "@/src/lib/i18n";
import { useClinicStore } from "@/src/lib/store/ClinicStoreProvider";
import { StatusPill, useToast } from "@/src/components/ui/Primitives";

export function VoiceDeskView({
  onDraftCreated,
}: {
  onDraftCreated: () => void;
}) {
  const { doctors, patients, bookings, createBooking } = useClinicStore();
  const { pushToast } = useToast();
  const [phase, setPhase] = useState<"idle" | "calling" | "complete">("idle");
  const [language, setLanguage] = useState<"Hindi" | "English">("Hindi");
  const [creating, setCreating] = useState(false);

  const transcript =
    language === "Hindi"
      ? [
          ["AI", "नमस्ते, सारथी क्लिनिक। मैं आपकी कैसे मदद कर सकती हूँ?"],
          ["Patient", "मेरे हाथों पर तीन दिन से लाल rash और खुजली है।"],
          [
            "AI",
            "समझ गई। त्वचा विशेषज्ञ के लिए आज का अगला उपलब्ध स्लॉट रोक देती हूँ — स्टाफ़ पुष्टि के बाद कन्फ़र्मेशन मिलेगा।",
          ],
          ["Patient", "हाँ, कृपया अस्थायी बुकिंग कर दीजिए।"],
        ]
      : [
          ["AI", "Welcome to Saarthi Clinic. How may I help you today?"],
          [
            "Patient",
            "I hurt my knee playing football and need an orthopaedic consultation.",
          ],
          [
            "AI",
            "Our orthopaedic specialist has an open slot today. May I place a temporary hold for staff approval?",
          ],
          ["Patient", "Yes, please reserve it."],
        ];

  function startDemo() {
    setPhase("calling");
    window.setTimeout(() => setPhase("complete"), 900);
  }

  async function handleCreateHold() {
    const desiredSpecialty =
      language === "Hindi" ? "DERMATOLOGY" : "ORTHOPAEDICS";
    const targetDoctor =
      doctors.find(
        (d) => d.specialty === desiredSpecialty && d.status !== "ON_LEAVE",
      ) ??
      doctors.find((d) => d.status !== "ON_LEAVE") ??
      doctors[0];

    if (!targetDoctor) {
      pushToast("Add at least one active doctor before creating a voice hold.", "error");
      return;
    }

    const freeSlots = findNextAvailableSlots({
      doctor: targetDoctor,
      dateKey: getIstDateKey(),
      fromTime: "16:00",
      durationMinutes: 20,
      existingBookings: bookings,
      count: 1,
    });
    if (freeSlots.length === 0) {
      pushToast(
        `No conflict-free afternoon slots left today for ${targetDoctor.displayName}.`,
        "error",
      );
      return;
    }

    const matchingPatient =
      patients.find((p) => p.primarySpecialty === desiredSpecialty) ??
      patients[0] ??
      null;

    setCreating(true);
    const res = await createBooking({
      patientId: matchingPatient?.id ?? null,
      doctorId: targetDoctor.id,
      patientName: matchingPatient?.fullName ?? "Voice Desk Caller",
      patientPhone: matchingPatient?.phoneE164 ?? "+919820104312",
      doctorName: targetDoctor.displayName,
      specialty: targetDoctor.specialty,
      startsAt: freeSlots[0].startsAt,
      endsAt: freeSlots[0].endsAt,
      state: "REVIEW_REQUESTED",
      source: "VOICE_AI",
      visitType: "AI draft",
      language,
      intent:
        language === "Hindi"
          ? "Itchy erythematous rash on forearms for three days (Voice simulator)"
          : "Right knee pain after weekend football match (Voice simulator)",
      confidence: language === "Hindi" ? 96 : 92,
    });
    setCreating(false);

    if (!res.ok) {
      pushToast(res.error, "error");
      return;
    }

    pushToast(
      `Created real approval hold for ${res.data.patientName} with ${targetDoctor.displayName} at ${freeSlots[0].label}.`,
      "success",
    );
    setPhase("idle");
    onDraftCreated();
  }

  return (
    <>
      <section className="voice-layout">
        <article className="panel voice-console">
          <div className="call-hero">
            <div className={`voice-orb ${phase}`}>
              {Array.from({ length: 9 }).map((_, index) => (
                <i key={index} />
              ))}
            </div>
            <p className="eyebrow">
              {phase === "idle"
                ? "SCRIPTED SIMULATOR (TELEPHONY STAGED)"
                : phase === "calling"
                  ? "SIMULATING LIVE CALL"
                  : "INTENT CAPTURED"}
            </p>
            <h2>
              {phase === "idle"
                ? "Voice receptionist simulator"
                : phase === "calling"
                  ? "Listening in Hindi + English"
                  : "Soft booking ready for review"}
            </h2>
            <p>
              <T>
                A safe scripted demo of the same events the Exotel voice adapter
                will emit.
              </T>
            </p>
            <div className="segmented" role="group" aria-label="Demo language">
              <button
                type="button"
                className={language === "Hindi" ? "selected" : ""}
                onClick={() => {
                  setLanguage("Hindi");
                  setPhase("idle");
                }}
              >
                हिन्दी
              </button>
              <button
                type="button"
                className={language === "English" ? "selected" : ""}
                onClick={() => {
                  setLanguage("English");
                  setPhase("idle");
                }}
              >
                <T>English</T>
              </button>
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
              <button
                type="button"
                className="primary-button large"
                disabled={phase === "calling" || creating}
                onClick={phase === "complete" ? handleCreateHold : startDemo}
              >
                {creating
                  ? "Creating booking hold…"
                  : phase === "idle"
                    ? "Start browser call demo"
                    : phase === "calling"
                      ? "Analysing conversation…"
                      : "Create real booking hold →"}
              </button>
              {phase === "complete" && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={startDemo}
                >
                  Replay demo
                </button>
              )}
            </div>
            <small className="privacy-note">
              <T>No microphone or recording is used in this scripted MVP demo.</T>
            </small>
          </div>
        </article>

        <article className="panel transcript-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow"><T>LIVE TRANSCRIPT</T></p>
              <h2><T>Code-switch aware</T></h2>
            </div>
            <StatusPill tone={phase === "complete" ? "active" : "neutral"}>
              {phase === "complete" ? "96% confidence" : "Waiting"}
            </StatusPill>
          </div>
          <div className="transcript">
            {phase === "idle" ? (
              <div className="transcript-empty">
                <span>◖</span>
                <p>
                  <T>
                    Start the demo to see bilingual intent capture and calendar
                    tool calls.
                  </T>
                </p>
              </div>
            ) : (
              transcript.map(([speaker, line], index) => (
                <div
                  className={`utterance ${speaker === "AI" ? "ai" : ""}`}
                  key={line}
                  style={{ animationDelay: `${index * 150}ms` }}
                >
                  <span>{speaker === "AI" ? "AS" : "PT"}</span>
                  <div>
                    <strong>{speaker}</strong>
                    <p>{line}</p>
                  </div>
                </div>
              ))
            )}
          </div>
          {phase === "complete" && (
            <div className="tool-call">
              <span>✓</span>
              <div>
                <strong><T>check_shared_calendar</T></strong>
                <small>
                  {language === "Hindi" ? "Dermatology" : "Orthopaedics"} · today ·
                  conflict-checked slot
                </small>
              </div>
              <code>200 OK</code>
            </div>
          )}
        </article>
      </section>

      <section className="provider-strip">
        <div>
          <strong><T>MVP</T></strong>
          <span><T>Browser event simulator</T></span>
        </div>
        <b>→</b>
        <div>
          <strong><T>India voice</T></strong>
          <span><T>Exotel bidirectional stream</T></span>
        </div>
        <b>→</b>
        <div>
          <strong><T>Speech</T></strong>
          <span><T>Deepgram Hindi + English</T></span>
        </div>
        <b>→</b>
        <div>
          <strong><T>Reasoning</T></strong>
          <span><T>Tool-restricted AI orchestrator</T></span>
        </div>
      </section>
    </>
  );
}
