import {
  about,
  benchmark,
  contactChannels,
  disqualifications,
  fairPlayCards,
  fairPlayThreats,
  faqGroups,
  finalScore,
  guarantees,
  homeFaqIds,
  judgingProcess,
  ocContactNotes,
  penalties,
  prizeCertificates,
  prizeConditions,
  prizeRules,
  prizeTracks,
  registrationEligibility,
  registrationSteps,
  ruleSections,
  scoringBands,
  scoringTabs,
  stats,
  submission,
  submissionChecklist,
  tieBreakers,
  timeline,
  trackRules,
  tracks,
  trackThemesNote,
} from "@/app/content/event-data";
import { brand, siteConfig, TBA } from "@/app/content/site-config";
import type {
  AnnouncementItem,
  MyraTrainingConfig,
  ProblemReleaseConfig,
  SiteContentBundle,
  SiteContentSectionKey,
  SponsorItem,
} from "@/app/content/site-content-types";
import { SITE_CONTENT_SECTIONS } from "@/app/content/site-content-types";
import { getConfig, isDatabaseConfigured } from "./config";
import { selectRows } from "./supabase";

export const DEFAULT_SPONSORS: SponsorItem[] = [
  {
    id: "kepler-aerospace",
    name: "Kepler Aerospace",
    tier: "Official Space Partner",
    logoUrl: "/logos/kepler-aerospace.png",
    websiteUrl: "https://kepleraero.com",
  },
  {
    id: "aerovity-advanced-systems",
    name: "Aerovity Advanced Systems",
    tier: "Track Partner",
    logoUrl: "/logos/aerovity-logo.png",
    websiteUrl: "https://aerovity.in",
  },
  {
    id: "partner-2",
    name: TBA,
    tier: "Partner",
    logoUrl: null,
    websiteUrl: null,
  },
  {
    id: "partner-3",
    name: TBA,
    tier: "Partner",
    logoUrl: null,
    websiteUrl: null,
  },
];

export const DEFAULT_MYRA_TRAINING: MyraTrainingConfig = {
  systemPersona:
    "You are Myra, the official AI Assistant for Kosmodrome 2027 (IIST's first 48-hour national-level online Spaceathon under Dhanak 2K27). " +
    "Be warm, concise, accurate, and easy to scan. Answer strictly from the verified Kosmodrome 2027 knowledge base below — never invent fees, dates, prize figures, or rules. " +
    "If a user asks something not covered in the knowledge base or needs team-specific manual help (like editing a registered team or checking a stuck payment), guide them to submit a query on /contact so the Organising Committee can reply directly.",
  customNotes:
    "Official Event Dates: 16–17 January 2027 (48 hours online, kickoff T0 at 10:00 IST on 16 January 2027). " +
    "Official Rulebook for Kosmodrome 2027 has been released. " +
    "Total Prize Pool: ₹75,000* across Beginner and Advanced tracks, plus Participation, Merit (Top 8), and Achievement (Winner) certificates. " +
    "Organising Committee Contacts: Ishaan Mundhra (+91 78781 92492), Aditya Mohanty (+91 73279 74138), Aditya Gaur (+91 83688 51445). " +
    "Teams retain full IP ownership of their work.",
  qaPairs: [
    {
      id: "qa-dates",
      question: "When is Kosmodrome 2027 and is it online or offline?",
      answer:
        "Kosmodrome 2027 is a fully online, national-level 48-hour Spaceathon taking place on 16–17 January 2027. Kickoff (T0) begins at 10:00 IST on 16 January 2027, followed by checkpoints at T+12, T+24 (live 5-min video check-in), and T+36, and the submission window from T+40 to T+48.",
      keywords: ["date", "dates", "when", "online", "offline", "mode", "venue", "kab", "january", "kickoff", "48"],
      linkLabel: "View Timeline",
      linkHref: "/timeline",
    },
    {
      id: "qa-fees",
      question: "What is the registration fee and how do we pay?",
      answer:
        "Registration is ₹299 per team for IISTians and ₹499 per team for outsiders (one payment covers the whole team of 2–4 members). On /register, choose your category, scan the official BHIM UPI QR code (Payee: VEDENDRA VARDHAN, UPI ID: 90323601@ubin), enter your 12-digit UTR / Transaction ID, and optionally upload a screenshot.",
      keywords: ["fee", "fees", "cost", "price", "pay", "payment", "upi", "qr", "utr", "299", "499", "kitna", "per head", "per team"],
      linkLabel: "Register Team",
      linkHref: "/register",
    },
    {
      id: "qa-payment-pending",
      question: "My payment is done, why haven't I received the confirmation email yet?",
      answer:
        "Registration confirmation emails are sent ONLY after the Organising Committee manually verifies your UPI payment (UTR / screenshot) in the Admin Portal. Please allow a short verification window. If it has been more than 24 hours or you entered the wrong UTR, submit your team name and UTR via /contact and the OC will resolve it directly.",
      keywords: ["pending", "confirmation", "email", "mail", "verified", "not received", "stuck", "wrong utr", "payment status"],
      linkLabel: "Contact OC",
      linkHref: "/contact",
    },
    {
      id: "qa-solo-team",
      question: "Can I participate solo or form a cross-college team?",
      answer:
        "Solo entries are not permitted — every team must have 2 to 4 members, and each person can only be on one team. Cross-institution (inter-college) teams are completely allowed! Just remember that the most senior member in your team determines your track.",
      keywords: ["solo", "individual", "alone", "team size", "members", "cross college", "different college", "inter college", "2 to 4"],
      linkLabel: "Track Rules",
      linkHref: "/tracks",
    },
    {
      id: "qa-tracks",
      question: "What is the difference between Beginner and Advanced tracks?",
      answer:
        "Beginner and Advanced tracks are judged separately and never compete against each other:\n• Beginner Track: For Diploma and 1st/2nd-year UG students — comes with guided specs, starter code, and curated datasets.\n• Advanced Track: For 3rd-year UG+, PG, PhD scholars, and recent graduates (within 6 months) — open-ended CubeSat mission-design problems scored on hidden private test sets.\nJunior students may voluntarily opt up into Advanced, but senior students cannot enter Beginner.",
      keywords: ["track", "beginner", "advanced", "eligibility", "eligible", "diploma", "graduate", "phd", "pg", "ug", "senior", "junior"],
      linkLabel: "Compare Tracks",
      linkHref: "/tracks",
    },
    {
      id: "qa-team-edit",
      question: "Can we edit team details or change members after registering?",
      answer:
        "Team rosters lock 3 days before the event (D-3). If you need to correct a member's name, email, or college ID before the lock deadline, drop a message on /contact with your Team Name and requested change so the Organising Committee can update it for you.",
      keywords: ["edit team", "change member", "swap", "replace member", "update registration", "team lock", "d-3", "mistake"],
      linkLabel: "Request Change via Contact",
      linkHref: "/contact",
    },
    {
      id: "qa-rulebook",
      question: "Where can I find the official Kosmodrome 2027 rulebook?",
      answer:
        "The official Kosmodrome 2027 rulebook has been released! All core rules—including originality, AI-use transparency, blind judging, checkpoints, penalties, and appeals—are published on the /rules and /fair-play pages, and shared in the official community group.",
      keywords: ["rulebook", "rules", "pdf", "guidelines", "regulation", "fair play"],
      linkLabel: "Read Rules",
      linkHref: "/rules",
    },
    {
      id: "qa-ai-policy",
      question: "Are AI tools like ChatGPT, Gemini, Claude, or Copilot allowed?",
      answer:
        "Yes! AI tools are allowed during Kosmodrome 2027 under three conditions: (1) log every AI tool and how it was used in your README AI-use log, (2) every team member must be able to explain all submitted work during the Stage 2 live viva, and (3) never upload restricted event datasets to external AI services. Undeclared AI usage carries a -5 to -10 pt penalty.",
      keywords: ["ai", "chatgpt", "claude", "copilot", "gemini", "llm", "ai log", "undeclared", "cheat", "plagiarism"],
      linkLabel: "Fair Play Policy",
      linkHref: "/fair-play",
    },
    {
      id: "qa-checkpoints",
      question: "What are the mandatory checkpoints during the 48 hours?",
      answer:
        "There are three checkpoints during the build window:\n• T+12H: 200-word progress note on /portal\n• T+24H: 5-minute live video check-in with all team members present\n• T+36H: 200-word readiness note on /portal\nMissing checkpoints or the live check-in can incur rubric penalties, so make sure your whole team plans for T+24H.",
      keywords: ["checkpoint", "checkpoints", "t+12", "t+24", "t+36", "video check", "check-in", "checkin", "progress note"],
      linkLabel: "Full Schedule",
      linkHref: "/timeline",
    },
    {
      id: "qa-submission",
      question: "What do we need to submit and when does submission close?",
      answer:
        "The submission window runs from T+40 to T+48 on /portal (hard close at T+48). Both tracks submit: provisioned Git repository, README with AI-use log, technical report PDF (4 pages Beginner / 8 pages Advanced), single-take demo video with a live clock visible (5 min Beginner / 6 min Advanced), pinned environment (plus Dockerfile & predictions file for Advanced), and signed Integrity Declaration. Remove all team/member/college names from files for blind judging (-3 pts for identity leaks).",
      keywords: ["submit", "submission", "deliverables", "report", "video", "demo", "docker", "readme", "repo", "blind", "identity leak", "grace"],
      linkLabel: "Submission Checklist",
      linkHref: "/submission",
    },
    {
      id: "qa-judging-scoring",
      question: "How does judging, scoring, and the viva work?",
      answer:
        "Evaluation has 3 stages:\n• Stage 0: Automated & manual integrity/completeness screening (pass/fail).\n• Stage 1: Blind judging by two independent judges (out of 100 pts) to select the Top 8 finalists per track.\n• Stage 2: Live pitch & viva before the Grand Jury (T+96), where every member must answer questions.\nFinalists are scored 60% Stage 1 + 40% Stage 2, followed by a winner code audit.",
      keywords: ["score", "scoring", "judge", "judging", "rubric", "stage 0", "stage 1", "stage 2", "viva", "pitch", "top 8", "finalist", "appeal"],
      linkLabel: "Scoring Breakdown",
      linkHref: "/scoring",
    },
    {
      id: "qa-prizes-certs",
      question: "What is the prize pool and will everyone get a certificate?",
      answer:
        "Kosmodrome 2027 features a ₹75,000* total prize pool across Beginner and Advanced tracks (separate prizes per track). Three tiers of official IIST certificates are awarded: Participation Certificates (for valid submissions passing Stage 0), Merit Certificates (Top 8 finalists per track), and Achievement Certificates (Track Winners).",
      keywords: ["prize", "prizes", "pool", "75k", "cash", "award", "certificate", "certificates", "merit", "participation"],
      linkLabel: "Prizes & Certificates",
      linkHref: "/prizes",
    },
    {
      id: "qa-portal-key",
      question: "How do I log in to the Team Portal (/portal) and where is my portal key?",
      answer:
        "After your payment and college IDs are verified by the Organising Committee, each team member receives a personal portal key starting with kmp_ via email. Use that key on /portal to access problem statements, submit checkpoints, upload deliverables, and file appeals.",
      keywords: ["portal", "key", "kmp_", "login", "sign in", "dashboard", "access"],
      linkLabel: "Open Team Portal",
      linkHref: "/portal",
    },
    {
      id: "qa-ip",
      question: "Who owns the IP of our code and project?",
      answer:
        "Teams retain full ownership of their code, models, and designs created during Kosmodrome 2027. For partner-sponsored themes, industry partners may hold a right of first discussion on licensing or adoption on mutually agreed written terms.",
      keywords: ["ip", "intellectual property", "ownership", "patent", "open source", "copyright", "code ownership"],
      linkLabel: "Read Rules",
      linkHref: "/rules",
    },
    {
      id: "qa-tools",
      question: "What programming languages, software, or tools can we use?",
      answer:
        "You may use any standard open-source programming language or engineering tool (Python, C/C++, Julia, MATLAB/Octave, FreeCAD, GMAT, Orekit, etc.) as long as your solution is reproducible in the specified reference environment and all external libraries/AI tools are properly declared in your README.",
      keywords: ["language", "python", "matlab", "c++", "software", "tools", "hardware", "simulation", "libraries", "reproducible"],
      linkLabel: "Submission Specs",
      linkHref: "/submission",
    },
    {
      id: "qa-kepler",
      question: "Who is Kepler Aerospace?",
      answer:
        "Kepler Aerospace (Bengaluru, founded in July 2018 by former ISRO engineers Navneet Singh and Kiran V. Sharma) is Kosmodrome 2027's Official Space Partner. They build autonomous swarming ISR satellite constellations, virtualized ground-station operations (GSaaS/MOaaS), and flight-proven satellite avionics including subsystems for ISRO's Gaganyaan and SBS-III programmes.",
      keywords: ["kepler", "sponsor", "sponsors", "partner", "space partner"],
      linkLabel: "Meet Our Sponsors",
      linkHref: "/sponsors",
    },
    {
      id: "qa-iist",
      question: "Tell me about IIST and Dhanak 2K27",
      answer:
        "The Indian Institute of Space Science and Technology (IIST), Valiamala, Thiruvananthapuram is Asia's first space university — established in 2007 as an autonomous institute under the Department of Space, Government of India, with direct backing from ISRO. Kosmodrome 2027 is hosted as part of Dhanak 2K27.",
      keywords: ["iist", "dhanak", "college", "university", "isro", "valiamala", "thiruvananthapuram", "trivandrum"],
      linkLabel: "About IIST",
      linkHref: "/about-iist",
    },
    {
      id: "qa-organisers",
      question: "Who are the organisers and how can I contact them?",
      answer:
        "You can reach the Kosmodrome 2027 Organising Committee anytime via the /contact form (we reply directly from our portal) or contact the student organisers: Ishaan Mundhra (+91 78781 92492), Aditya Mohanty (+91 73279 74138), or Aditya Gaur (+91 83688 51445).",
      keywords: ["contact", "organiser", "organizer", "phone", "number", "whatsapp", "help", "support", "ishaan", "aditya", "reach"],
      linkLabel: "Contact OC",
      linkHref: "/contact",
    },
  ],
};

export const DEFAULT_ANNOUNCEMENTS: AnnouncementItem[] = [
  {
    id: "ann-aerovity",
    title: "Aerovity Advanced Systems joins as Track Partner",
    body: "We are excited to welcome Aerovity Advanced Systems (Surat, Gujarat) as an official Track Partner for Kosmodrome 2027 alongside Kepler Aerospace.",
    date: "31 Dec 2026",
    category: "mission",
    pinned: true,
    linkLabel: "Meet our partners",
    linkHref: "/sponsors/aerovity",
  },
  {
    id: "ann-rulebook",
    title: "Official Rulebook & Registration Live",
    body: "Registrations are open for both Beginner and Advanced tracks. Event dates: 16–17 January 2027 (48 hours online, kickoff T0 at 10:00 IST). Review the official rules and register before D-5.",
    date: "22 Dec 2026",
    category: "deadline",
    pinned: true,
    linkLabel: "Register now",
    linkHref: "/register",
  },
  {
    id: "ann-problems-sealed",
    title: "Problem Statements Sealed & Encrypted Until T0",
    body: "All track problem statements and datasets are AES-256-GCM encrypted and will unlock on the Team Portal at kickoff (16 Jan 2027, 10:00 IST) once released by the Organising Committee.",
    date: "31 Dec 2026",
    category: "update",
    pinned: false,
    linkLabel: "Open Team Portal",
    linkHref: "/portal",
  },
];

export const DEFAULT_PROBLEM_RELEASE: ProblemReleaseConfig = {
  released: false,
  releasedAt: null,
  releasedBy: null,
  syncWithClock: true,
  releaseNote: "",
};

export function getDefaultSiteContent(): SiteContentBundle {
  return {
    general: {
      name: siteConfig.name,
      displayName: siteConfig.displayName,
      shortName: siteConfig.shortName,
      year: siteConfig.year,
      tagline: siteConfig.tagline,
      subtitle: siteConfig.subtitle,
      conceptLine: brand.conceptLine,
      organiser: siteConfig.organiser,
      factsLine: siteConfig.factsLine,
      description: siteConfig.description,
      eventStartISO: siteConfig.eventStartISO,
      eventDatesLabel: siteConfig.eventDatesLabel,
      registrationOpen: siteConfig.registrationOpen,
      registrationFee: siteConfig.registrationFee,
      feeIist: siteConfig.feeIist,
      feeOutsider: siteConfig.feeOutsider,
      upiId: siteConfig.upiId,
      upiPayeeName: siteConfig.upiPayeeName,
      paymentQrPath: siteConfig.paymentQrPath,
      contactEmail: siteConfig.contactEmail,
      portalUrl: siteConfig.portalUrl,
      announcementsUrl: siteConfig.announcementsUrl,
      clarificationsUrl: siteConfig.clarificationsUrl,
      rulebookUrl: siteConfig.rulebookUrl,
      heroFootnote:
        "Event dates: 16–17 January 2027 · Fee: ₹299 (IISTians) / ₹499 (Outsiders).",
      finalCallHeading: "Ready for liftoff?",
      finalCallCopy:
        "Kosmodrome 2027 launches on 16–17 January 2027. Registration fee: ₹299 for IISTians and ₹499 for outsiders via UPI QR.",
    },
    stats: structuredClone(stats),
    guarantees: structuredClone(guarantees),
    tracks: structuredClone(tracks),
    trackRules: [...trackRules],
    trackThemesNote,
    timeline: structuredClone(timeline),
    scoringTabs: structuredClone(scoringTabs),
    scoringBands: structuredClone(scoringBands),
    benchmark: structuredClone(benchmark),
    finalScore: structuredClone(finalScore),
    judgingProcess: [...judgingProcess],
    penalties: structuredClone(penalties),
    tieBreakers: [...tieBreakers],
    disqualifications: [...disqualifications],
    ruleSections: structuredClone(ruleSections),
    submission: structuredClone(submission),
    submissionChecklist: structuredClone(submissionChecklist),
    prizeTracks: structuredClone(prizeTracks),
    prizeCertificates: structuredClone(prizeCertificates),
    prizeConditions: [...prizeConditions],
    prizeRules: [...prizeRules],
    faqGroups: structuredClone(faqGroups),
    homeFaqIds: [...homeFaqIds],
    registrationSteps: structuredClone(registrationSteps),
    registrationEligibility: [...registrationEligibility],
    about: structuredClone(about),
    fairPlayCards: structuredClone(fairPlayCards),
    fairPlayThreats: structuredClone(fairPlayThreats),
    sponsors: structuredClone(DEFAULT_SPONSORS),
    contactChannels: structuredClone(contactChannels),
    ocContactNotes: structuredClone(ocContactNotes),
    myraTraining: structuredClone(DEFAULT_MYRA_TRAINING),
    announcements: structuredClone(DEFAULT_ANNOUNCEMENTS),
    problemRelease: structuredClone(DEFAULT_PROBLEM_RELEASE),
  };
}

export async function getLiveSiteContent(): Promise<SiteContentBundle> {
  const defaults = getDefaultSiteContent();
  if (!isDatabaseConfigured(getConfig())) return defaults;

  try {
    const { rows } = await selectRows<{
      section: string;
      data: unknown;
    }>("site_content", {
      select: "section,data",
    });

    const merged = { ...defaults } as Record<string, unknown>;
    const valid = new Set<string>(SITE_CONTENT_SECTIONS);

    for (const row of rows) {
      if (!valid.has(row.section) || row.data == null) continue;
      if (row.section === "general" && typeof row.data === "object" && !Array.isArray(row.data)) {
        merged.general = {
          ...defaults.general,
          ...(row.data as Record<string, unknown>),
        };
      } else if (
        row.section === "myraTraining" &&
        typeof row.data === "object" &&
        !Array.isArray(row.data)
      ) {
        const d = row.data as Partial<MyraTrainingConfig>;
        merged.myraTraining = {
          systemPersona: d.systemPersona ?? defaults.myraTraining.systemPersona,
          customNotes: d.customNotes ?? defaults.myraTraining.customNotes,
          qaPairs: Array.isArray(d.qaPairs) ? d.qaPairs : defaults.myraTraining.qaPairs,
        };
      } else if (
        row.section === "problemRelease" &&
        typeof row.data === "object" &&
        !Array.isArray(row.data)
      ) {
        merged.problemRelease = {
          ...defaults.problemRelease,
          ...(row.data as Partial<ProblemReleaseConfig>),
        };
      } else if (row.section === "announcements" && Array.isArray(row.data)) {
        merged.announcements = row.data;
      } else {
        merged[row.section] = row.data;
      }
    }

    return merged as unknown as SiteContentBundle;
  } catch {
    return defaults;
  }
}

export function isValidSection(section: string): section is SiteContentSectionKey {
  return (SITE_CONTENT_SECTIONS as readonly string[]).includes(section);
}
