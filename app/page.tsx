import Link from "next/link";
import { WaitlistForm } from "@/src/components/WaitlistForm";
import { isSupabaseConfigured } from "@/src/lib/supabase";
import styles from "./landing.module.css";

const LANES = [
  { doctor: "Dr John", visits: [["10:00", "Skin review", "Confirmed"], ["10:20", "New patient", "Needs approval"], ["11:00", "Follow-up", "Confirmed"]] },
  { doctor: "Dr Michael", visits: [["10:00", "Knee pain", "Confirmed"], ["10:40", "X-ray review", "Confirmed"], ["11:00", "New patient", "Needs approval"]] },
];

const STEPS = [
  ["Staff approve every booking", "Requests wait for a yes from your front desk. Two patients can't be given the same doctor at the same time."],
  ["Doctors sign every note", "Visit notes stay editable until the doctor signs. After that they are locked."],
  ["Follow-ups don't get lost", "Set the next visit while signing the note, and it joins a list your team works through."],
];

export default function LandingPage() {
  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <div className="auth-brand">
          <span className="auth-brand-mark"><i /></span>
          <span><strong>Saarthi</strong><small>CLINIC OS</small></span>
        </div>
        <nav>
          <a href="#waitlist">Waiting list</a>
          <Link href="/app">Log in</Link>
        </nav>
      </header>

      <main>
        <section className={styles.hero}>
          <div>
            <h1>Run your clinic&apos;s day from one calendar</h1>
            <p>
              Bookings, consultation notes and follow-ups for dermatology and
              orthopaedics clinics in India. Your team approves every step.
            </p>
            <div className={styles.actions}>
              <a className={styles.primary} href="#waitlist">Join the waiting list</a>
              <Link className={styles.ghost} href="/app">Log in on the web</Link>
            </div>
          </div>
          <figure className={styles.board}>
            <div className={styles.lanes}>
              {LANES.map((lane) => (
                <div key={lane.doctor}>
                  <strong>{lane.doctor}</strong>
                  {lane.visits.map(([time, reason, state]) => (
                    <p key={time} data-waiting={state === "Needs approval" || undefined}>
                      <b>{time}</b>{reason}<span>{state}</span>
                    </p>
                  ))}
                </div>
              ))}
            </div>
            <figcaption>Example day, not real patients</figcaption>
          </figure>
        </section>

        <section className={styles.steps}>
          {STEPS.map(([title, text]) => (
            <div key={title}><h2>{title}</h2><p>{text}</p></div>
          ))}
        </section>

        <section className={styles.get}>
          <h2>Where you can use it</h2>
          <ul>
            <li><h3>Website</h3><p>Works in any browser, on a computer or phone.</p><Link className={styles.primary} href="/app">Log in</Link></li>
            <li><h3>Android</h3><p>The Android app isn&apos;t built yet.</p><span>Coming soon</span></li>
            <li><h3>iPhone</h3><p>The iPhone app isn&apos;t built yet.</p><span>Coming soon</span></li>
          </ul>
        </section>

        <section className={styles.waitlist} id="waitlist">
          <div>
            <h2>Join the waiting list</h2>
            <p>Tell us where your clinic is and when to reach you. We will contact you about getting started.</p>
          </div>
          <WaitlistForm open={isSupabaseConfigured} />
        </section>
      </main>

      <footer className={styles.foot}>
        <span>Saarthi Clinic OS</span>
        <a href="/policy-assistant.html">Policy assistant</a>
      </footer>
    </div>
  );
}
