"use client";

import { useState, type FormEvent } from "react";
import styles from "@/app/landing.module.css";
import { CONTACT_TIMES, parseWaitlistEntry, type WaitlistField } from "@/src/lib/domain/waitlist";

const FIELDS: { name: WaitlistField; label: string; type: string; autoComplete: string; hint: string }[] = [
  { name: "name", label: "Name", type: "text", autoComplete: "name", hint: "" },
  { name: "phone", label: "Phone number", type: "tel", autoComplete: "tel", hint: "98765 43210" },
  { name: "email", label: "Email", type: "email", autoComplete: "email", hint: "" },
  { name: "region", label: "City or region", type: "text", autoComplete: "address-level2", hint: "Pune, Maharashtra" },
  { name: "pinCode", label: "PIN code", type: "text", autoComplete: "postal-code", hint: "411001" },
];

type Problem = { field?: WaitlistField; error: string };

export function WaitlistForm({ open }: { open: boolean }) {
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [problem, setProblem] = useState<Problem | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const show = (found: Problem) => {
      setProblem(found);
      setStatus("idle");
      if (found.field) form.querySelector<HTMLInputElement>(`[name=${found.field}]`)?.focus();
    };

    const entry = parseWaitlistEntry(values);
    if (!entry.ok) return show(entry);
    setProblem(null);
    setStatus("sending");
    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (response.ok) return setStatus("done");
      show(await response.json());
    } catch {
      show({ error: "We could not reach the server. Check your connection and try again." });
    }
  }

  if (status === "done") {
    return (
      <div className={styles.form} role="status">
        <h3>You are on the list</h3>
        <p>We have saved your details and will contact you at the time you chose.</p>
      </div>
    );
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      {!open && (
        <p className={styles.notice}>The waiting list opens soon. Details can&apos;t be saved yet, so please check back.</p>
      )}
      <fieldset disabled={!open || status === "sending"}>
        {FIELDS.map((field) => (
          <label key={field.name}>
            {field.label}
            <input
              name={field.name}
              type={field.type}
              autoComplete={field.autoComplete}
              placeholder={field.hint}
              inputMode={field.name === "pinCode" ? "numeric" : undefined}
              aria-invalid={problem?.field === field.name}
              aria-describedby={problem?.field === field.name ? "waitlist-problem" : undefined}
            />
          </label>
        ))}
        <div className={styles.times} role="radiogroup" aria-labelledby="contact-time">
          <span id="contact-time">Best time to contact you</span>
          {CONTACT_TIMES.map((option) => (
            <label key={option.value}>
              <input type="radio" name="contactTime" value={option.value} defaultChecked={option.value === "WORKING_HOURS"} />
              {option.label}
            </label>
          ))}
        </div>
        {problem && <p id="waitlist-problem" className={styles.problem} role="alert">{problem.error}</p>}
        <button type="submit">{status === "sending" ? "Saving…" : "Join the waiting list"}</button>
      </fieldset>
      <small>We use these details only to contact you about Saarthi.</small>
    </form>
  );
}
