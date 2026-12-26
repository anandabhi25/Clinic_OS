"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";

export type Lang = "en" | "hi";

const STORAGE_KEY = "saarthi.lang";

// Curated EN -> HI dictionary for clinic staff UI chrome (navigation, panel
// headings, buttons, table headers, status labels). Strings without an entry
// fall back to English automatically, so partial coverage never breaks the
// app -- it just leaves that string untranslated until someone adds it here.
const dictionary: Record<string, string> = {
  // Navigation
  "Command centre": "कमांड सेंटर",
  "Voice desk": "वॉइस डेस्क",
  "Approvals": "स्वीकृतियाँ",
  "Clinic calendar": "क्लिनिक कैलेंडर",
  "Consultations": "परामर्श",
  "Patients": "मरीज़",
  "Follow-ups": "फ़ॉलो-अप",
  "Doctors": "डॉक्टर",
  "WORKSPACE": "वर्कस्पेस",
  "Need help?": "मदद चाहिए?",
  "Open implementation guide": "गाइड खोलें",
  "Systems healthy": "सिस्टम ठीक हैं",
  "Calendar connected": "कैलेंडर जुड़ा है",
  "Messaging in sandbox": "मैसेजिंग सैंडबॉक्स में",
  "Indore · Main branch": "इंदौर · मुख्य शाखा",
  "Saarthi Clinic": "सारथी क्लिनिक",

  // Command centre
  "Today’s patient flow": "आज का मरीज़ प्रवाह",
  "Open calendar →": "कैलेंडर खोलें →",
  "AI booking drafts": "एआई बुकिंग ड्राफ़्ट",
  "HUMAN CHECKPOINT": "मानव जाँच बिंदु",
  "LIVE OPERATIONS": "लाइव संचालन",
  "All booking drafts are reviewed.": "सभी बुकिंग ड्राफ़्ट समीक्षित हैं।",
  "CARE TEAM": "देखभाल टीम",
  "Doctor status": "डॉक्टर की स्थिति",
  "Manage team →": "टीम प्रबंधित करें →",
  "Appointments today": "आज की अपॉइंटमेंट",
  "Calls resolved by AI": "एआई द्वारा हल की गई कॉल",
  "Average wait": "औसत प्रतीक्षा",
  "Follow-ups recovered": "फ़ॉलो-अप वसूली",

  // Approvals / bookings
  "ACTION QUEUE": "कार्रवाई सूची",
  "Needs review": "समीक्षा आवश्यक",
  "Approved": "स्वीकृत",
  "Rejected": "अस्वीकृत",
  "Approve & notify": "स्वीकृत करें और सूचित करें",
  "Reject": "अस्वीकार करें",
  "No bookings in this state.": "इस स्थिति में कोई बुकिंग नहीं।",
  "AI content is a draft. Diagnosis and medication remain the doctor’s responsibility.":
    "एआई सामग्री एक ड्राफ़्ट है। निदान और दवा डॉक्टर की ज़िम्मेदारी है।",

  // Doctors
  "Doctor management": "डॉक्टर प्रबंधन",
  "+ Add doctor": "+ डॉक्टर जोड़ें",
  "Doctor name": "डॉक्टर का नाम",
  "Specialty": "विशेषज्ञता",
  "Shift": "शिफ़्ट",
  "Cancel": "रद्द करें",
  "Save doctor": "डॉक्टर सहेजें",
  "Today’s shift": "आज की शिफ़्ट",
  "Appointments": "अपॉइंटमेंट",
  "Remove": "हटाएँ",
  "On time": "समय पर",
  "Running late": "देर से",
  "On leave": "छुट्टी पर",
  "ON LEAVE": "छुट्टी पर",
  "Dermatology": "त्वचा रोग",
  "Orthopaedics": "अस्थि रोग",
  "Shared clinic calendar · Asia/Kolkata": "साझा क्लिनिक कैलेंडर · एशिया/कोलकाता",

  // Patients
  "Register patient": "मरीज़ पंजीकृत करें",
  "Full name": "पूरा नाम",
  "Age": "उम्र",
  "Age / sex": "उम्र / लिंग",
  "Sex": "लिंग",
  "Male": "पुरुष",
  "Female": "महिला",
  "Other": "अन्य",
  "Prefer not to say": "बताना नहीं चाहते",
  "Mobile number": "मोबाइल नंबर",
  "Preferred language": "पसंदीदा भाषा",
  "Primary specialty": "मुख्य विशेषज्ञता",
  "Known allergies": "ज्ञात एलर्जी",
  "Allergies": "एलर्जी",
  "Save patient record": "मरीज़ रिकॉर्ड सहेजें",
  "Last visit": "अंतिम मुलाक़ात",
  "Open longitudinal record": "पूरा रिकॉर्ड खोलें",
  "No matching patient records.": "कोई मिलान मरीज़ रिकॉर्ड नहीं।",
  "Language": "भाषा",
  "Hindi": "हिंदी",
  "English": "अंग्रेज़ी",

  // Consultations
  "NEW CLINICAL RECORD": "नया क्लिनिकल रिकॉर्ड",
  "Chief complaint & history": "मुख्य शिकायत और इतिहास",
  "Working diagnosis": "कार्यरत निदान",
  "Prescription draft": "प्रिस्क्रिप्शन ड्राफ़्ट",
  "Visit summary": "मुलाक़ात सारांश",
  "Save draft": "ड्राफ़्ट सहेजें",
  "Return to review": "समीक्षा पर लौटें",
  "AI CLINICAL DRAFT": "एआई क्लिनिकल ड्राफ़्ट",
  "Reasoning": "तर्क",
  "LIVE TRANSCRIPT": "लाइव ट्रांसक्रिप्ट",
  "Recording processed securely": "रिकॉर्डिंग सुरक्षित रूप से संसाधित",
  "Temporary encrypted media · scheduled for deletion after note approval":
    "अस्थायी एन्क्रिप्टेड मीडिया · नोट स्वीकृति के बाद हटाई जाएगी",

  // Follow-ups
  "Patient follow-ups": "मरीज़ फ़ॉलो-अप",
  "Care task": "देखभाल कार्य",
  "Due today": "आज देय",
  "Overdue": "अतिदेय",
  "Recovered this month": "इस महीने वसूल",
  "Channel": "चैनल",
  "Status": "स्थिति",
  "Follow-up": "फ़ॉलो-अप",
  "Follow-up pulse": "फ़ॉलो-अप पल्स",
  "CARE CONTINUITY": "देखभाल निरंतरता",
  "View queue →": "सूची देखें →",

  // Voice desk
  "Browser event simulator": "ब्राउज़र इवेंट सिम्युलेटर",
  "Start the demo to see bilingual intent capture and calendar tool calls.":
    "द्विभाषी इरादा-कैप्चर और कैलेंडर टूल कॉल देखने के लिए डेमो शुरू करें।",
  "A safe scripted demo of the same events the Exotel voice adapter will emit.":
    "उन्हीं इवेंट का एक सुरक्षित स्क्रिप्टेड डेमो जो Exotel वॉइस एडैप्टर भेजेगा।",
  "No microphone or recording is used in this scripted MVP demo.":
    "इस स्क्रिप्टेड MVP डेमो में कोई माइक्रोफ़ोन या रिकॉर्डिंग उपयोग नहीं होती।",
  "Code-switch aware": "कोड-स्विच सक्षम",
  "India voice": "भारतीय आवाज़",
  "Clinical safety checkpoint": "क्लिनिकल सुरक्षा जाँच बिंदु",
  "Automation rules": "स्वचालन नियम",
  "PROPOSED SLOT": "प्रस्तावित स्लॉट",
  "Speech": "वाणी",
  "Exotel bidirectional stream": "Exotel द्विदिश स्ट्रीम",
  "Deepgram Hindi + English": "Deepgram हिंदी + अंग्रेज़ी",
  "Tool-restricted AI orchestrator": "टूल-प्रतिबंधित एआई ऑर्केस्ट्रेटर",

  // Page titles & subtitles (Header props, translated inside <Header>)
  "A live view of calls, appointments and clinical follow-ups.":
    "कॉल, अपॉइंटमेंट और क्लिनिकल फ़ॉलो-अप का लाइव दृश्य।",
  "Test the bilingual receptionist before connecting a real Indian phone line.":
    "असली भारतीय फ़ोन लाइन जोड़ने से पहले द्विभाषी रिसेप्शनिस्ट को परखें।",
  "Booking approvals": "बुकिंग स्वीकृतियाँ",
  "Every AI-created hold requires a staff decision before reaching the shared calendar.":
    "हर एआई-निर्मित होल्ड को साझा कैलेंडर तक पहुँचने से पहले स्टाफ़ के निर्णय की ज़रूरत है।",
  "Shared clinic calendar": "साझा क्लिनिक कैलेंडर",
  "One operating calendar, with doctor-specific lanes and conflict protection.":
    "एक संचालन कैलेंडर, डॉक्टर-विशिष्ट लेन और टकराव सुरक्षा के साथ।",
  "Consultation review": "परामर्श समीक्षा",
  "Doctor-controlled summary approval with visible AI provenance.":
    "दृश्यमान एआई स्रोत के साथ डॉक्टर-नियंत्रित सारांश स्वीकृति।",
  "Patient records": "मरीज़ रिकॉर्ड",
  "Clinic-owned patient information, available only to authenticated staff.":
    "क्लिनिक-स्वामित्व वाली मरीज़ जानकारी, केवल प्रमाणित स्टाफ़ के लिए उपलब्ध।",
  "Follow-up engine": "फ़ॉलो-अप इंजन",
  "Turn approved care plans into trackable, consent-aware patient outreach.":
    "स्वीकृत देखभाल योजनाओं को ट्रैक करने योग्य, सहमति-सजग मरीज़ संपर्क में बदलें।",
  "Add, modify or remove doctors and shifts without changing the booking workflow.":
    "बुकिंग वर्कफ़्लो बदले बिना डॉक्टर और शिफ़्ट जोड़ें, बदलें या हटाएँ।",

  // Staff invitations (Doctors view)
  "Team & invitations": "टीम और आमंत्रण",
  "Invite staff by email; they get the role you set once they sign up.":
    "स्टाफ़ को ईमेल से आमंत्रित करें; साइन अप करते ही उन्हें आपकी तय भूमिका मिल जाएगी।",
  "Email address": "ईमेल पता",
  "Role": "भूमिका",
  "Send invite": "आमंत्रण भेजें",
  "Sending…": "भेजा जा रहा है…",
  "Pending invitations": "लंबित आमंत्रण",
  "No pending invitations.": "कोई लंबित आमंत्रण नहीं।",
  "Revoke": "रद्द करें",
  "Administrator": "प्रशासक",
  "Receptionist": "रिसेप्शनिस्ट",
  "Doctor": "डॉक्टर",
  "Follow-up staff": "फ़ॉलो-अप स्टाफ़",

  // Added v2 headings, subtitles & controls
  "A live view of appointments, approvals, doctors, and clinical follow-ups.":
    "अपॉइंटमेंट, स्वीकृतियों, डॉक्टरों और क्लिनिकल फ़ॉलो-अप का लाइव दृश्य।",
  "Every hold requires staff approval and clash protection before confirming.":
    "पुष्टि से पहले हर होल्ड के लिए स्टाफ़ स्वीकृति और टकराव जाँच आवश्यक है।",
  "One operating calendar with doctor lanes, Today/Tomorrow/Week views, and clash checks.":
    "डॉक्टर लेन, आज/कल/सप्ताह दृश्य और टकराव जाँच के साथ एक संचालन कैलेंडर।",
  "Editable visit summaries, dynamic prescriptions, doctor sign-off, and auto follow-ups.":
    "संपादन योग्य सारांश, प्रिस्क्रिप्शन, डॉक्टर हस्ताक्षर और स्वतः फ़ॉलो-अप।",
  "Clinic-owned directory with longitudinal visits, signed notes, and follow-ups.":
    "विज़िट इतिहास, हस्ताक्षरित नोट्स और फ़ॉलो-अप के साथ क्लिनिक मरीज़ निर्देशिका।",
  "Trackable care tasks, outreach logging, and clinic automation rules.":
    "ट्रैक करने योग्य देखभाल कार्य, संपर्क लॉग और स्वचालन नियम।",
  "Manage doctors, shifts, leave status, and administrator-only staff invitations.":
    "डॉक्टर, शिफ़्ट, अवकाश स्थिति और प्रशासक-केवल स्टाफ़ आमंत्रण प्रबंधित करें।",
  "Scripted bilingual receptionist simulator wired into the live booking approval queue.":
    "लाइव बुकिंग स्वीकृति सूची से जुड़ा द्विभाषी रिसेप्शनिस्ट सिम्युलेटर।",
  "Pending approvals": "लंबित स्वीकृतियाँ",
  "Active doctors": "सक्रिय डॉक्टर",
  "Follow-ups due": "देय फ़ॉलो-अप",
  "Policy assistant": "नीति सहायक",
};

export function translate(text: string): string {
  return dictionary[text] ?? text;
}

type LanguageContextValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (text: string) => string;
};

const LanguageContext = createContext<LanguageContextValue>({
  lang: "en",
  setLang: () => {},
  t: (text) => text,
});

export function useLanguage() {
  return useContext(LanguageContext);
}

const listeners = new Set<() => void>();

function subscribeLang(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getLangSnapshot(): Lang {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "hi" || stored === "en") return stored;
  } catch {
    // localStorage unavailable — default to English.
  }
  return "en";
}

function getServerLangSnapshot(): Lang {
  return "en";
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const lang = useSyncExternalStore(
    subscribeLang,
    getLangSnapshot,
    getServerLangSnapshot,
  );

  const setLang = useCallback((next: Lang) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore persistence failure
    }
    listeners.forEach((listener) => listener());
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      setLang,
      t: (text: string) => (lang === "hi" ? translate(text) : text),
    }),
    [lang, setLang],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/** Renders a static UI string, translated when Hindi is active. */
export function T({ children }: { children: string }) {
  const { t } = useLanguage();
  return <>{t(children)}</>;
}

export function LanguageToggle() {
  const { lang, setLang } = useLanguage();
  return (
    <div className="lang-toggle" role="group" aria-label="Language">
      <button
        type="button"
        className={lang === "en" ? "active" : ""}
        onClick={() => setLang("en")}
        aria-pressed={lang === "en"}
      >
        EN
      </button>
      <button
        type="button"
        className={lang === "hi" ? "active" : ""}
        onClick={() => setLang("hi")}
        aria-pressed={lang === "hi"}
      >
        हि
      </button>
    </div>
  );
}
