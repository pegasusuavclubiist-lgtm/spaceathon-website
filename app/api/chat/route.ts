import type { SiteContentBundle } from "@/app/content/site-content-types";
import { clientIpHash, errorResponse, okResponse, readJson, serverError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { getLiveSiteContent } from "@/lib/site-content";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

function buildKnowledgeContext(c: SiteContentBundle): string {
  const g = c.general;
  const faqs = c.faqGroups
    .flatMap((grp) => grp.items.map((i) => `Q: ${i.question}\nA: ${i.answer}`))
    .join("\n\n");
  const tracksText = c.tracks
    .map(
      (t) =>
        `${t.name} Track: ${t.summary} Audience: ${t.audience}. Team size: ${t.teamSize}. Pack: ${t.submissionPack.join(", ")}. Themes: ${t.themes.join("; ")}.`,
    )
    .join("\n");
  const timelineText = c.timeline
    .map((t) => `${t.when}${t.clock ? ` (${t.clock})` : ""}: ${t.event}${t.note ? ` [${t.note}]` : ""}`)
    .join("\n");
  const rulesText = c.ruleSections
    .map((r) => `${r.title}: ${r.bullets.join(" ")}`)
    .join("\n");
  const penaltiesText = c.penalties
    .map((p) => `${p.item}: ${p.deduction}`)
    .join("; ");
  const prizesText = c.prizeTracks
    .map(
      (pt) =>
        `${pt.name}: ${pt.awards.map((a) => `${a.name} (${a.amount})`).join(", ")}`,
    )
    .join("\n");

  return [
    `EVENT: ${g.name} — ${g.tagline} (${g.subtitle})`,
    `ORGANISER: ${g.organiser} (Valiamala, Thiruvananthapuram, Kerala; established 2007 under ISRO / Dept. of Space; part of Dhanak 2K27).`,
    `DATES: ${g.eventDatesLabel}. Kickoff (T0): ${g.eventStartISO ?? "17 January 2027, 10:00 IST"}. Duration: 48 hours.`,
    `REGISTRATION: ${g.registrationOpen ? "Currently OPEN at /register" : "Currently closed"}.`,
    `FEES & PAYMENT: ₹${g.feeIist} per team for IISTians, ₹${g.feeOutsider} per team for outsiders. Paid via BHIM UPI QR code on /register (Payee: ${g.upiPayeeName}, UPI ID: ${g.upiId}). Teams enter their UPI Transaction ID / UTR and optionally upload a payment screenshot. Registration confirmation email is sent ONLY after the Organising Committee confirms the payment in the Admin Portal.`,
    `OFFICIAL SPACE PARTNER: Kepler Aerospace (Bengaluru, founded July 2018 by Navneet Singh & Kiran V. Sharma; builds autonomous swarming ISR satellite constellations, GSaaS/MOaaS, and flight-proven satellite avionics including Gaganyaan and SBS-III subsystems; details at /sponsors).`,
    `TRACKS:\n${tracksText}\nTrack rules: ${c.trackRules.join(" ")}`,
    `TIMELINE:\n${timelineText}`,
    `SCORING: ${c.finalScore.top8} ${c.finalScore.rest} Benchmark formula: ${c.benchmark.formula}. Penalties: ${penaltiesText}.`,
    `SUBMISSION: ${c.submission.window} ${c.submission.blindJudging} ${c.submission.missingItem} ${c.submission.grace}`,
    `PRIZES:\n${prizesText}`,
    `RULES:\n${rulesText}`,
    `FAQS:\n${faqs}`,
    `PAGES: /register, /tracks, /timeline, /scoring, /rules, /submission, /fair-play, /prizes, /sponsors, /about, /about-iist, /faq, /portal, /contact`,
  ].join("\n\n");
}

function localGroundedReply(query: string, c: SiteContentBundle): { reply: string; links: Array<{ label: string; href: string }> } {
  const q = query.toLowerCase();
  const g = c.general;

  if (/\b(fee|fees|cost|price|pay|payment|upi|qr|utr|299|499|refund|money)\b/.test(q)) {
    return {
      reply: `Registration fees for ${g.name} are ₹${g.feeIist} per team for IISTians and ₹${g.feeOutsider} per team for outsiders. On the /register page, select your category, scan the official BHIM UPI QR code (UPI ID: ${g.upiId}, Payee: ${g.upiPayeeName}), and enter your 12-digit UTR number (plus optional payment screenshot). Your official confirmation email is sent right after the Organising Committee verifies your payment.`,
      links: [{ label: "Go to Registration", href: "/register" }],
    };
  }

  if (/\b(date|dates|when|time|kickoff|schedule|clock|timeline|january|2027|duration|48)\b/.test(q)) {
    return {
      reply: `${g.name} takes place on ${g.eventDatesLabel}, starting with kickoff (T0) at 10:00 IST on 17 January 2027 for a continuous 48-hour build window. Checkpoints happen at T+12, T+24 (live video check-in), and T+36, with the submission window open from T+40 to T+48.`,
      links: [
        { label: "Full Timeline", href: "/timeline" },
        { label: "Register Now", href: "/register" },
      ],
    };
  }

  if (/\b(track|beginner|advanced|eligib|graduate|senior|team size|solo|members)\b/.test(q)) {
    return {
      reply: `Teams must have 2 to 4 members (no solo entries; cross-institution teams are allowed). There are two separate tracks that never compete against each other:\n• Beginner: Diploma & 1st/2nd-year UG students (guided specs, starter code, curated dataset).\n• Advanced: 3rd-year UG+, PG, PhD, graduates within 6 months, or anyone opting up (open-ended mission problems with a hidden private test set).\nYour most senior member sets the track.`,
      links: [
        { label: "Compare Tracks", href: "/tracks" },
        { label: "Register Team", href: "/register" },
      ],
    };
  }

  if (/\b(ai|chatgpt|claude|copilot|gemini|llm|plagiar|fair play|cheat|integrity)\b/.test(q)) {
    return {
      reply: `AI tools are allowed during ${g.name}, provided that: (1) every AI tool and usage is logged in your README AI-use log, (2) every team member can explain any component during the viva, and (3) Restricted datasets are never uploaded to external services. Undeclared AI usage that materially affects the work carries a -5 to -10 point penalty, and judges can view AI-usage telemetry during evaluation.`,
      links: [
        { label: "Fair Play Framework", href: "/fair-play" },
        { label: "Rules", href: "/rules" },
      ],
    };
  }

  if (/\b(kepler|sponsor|partner)\b/.test(q)) {
    return {
      reply: `Kepler Aerospace (Bengaluru, founded in 2018 by former ISRO engineers Navneet Singh and Kiran V. Sharma) is our Official Space Partner. They build autonomous swarming ISR satellite constellations, virtualized ground-station operations (GSaaS/MOaaS), and flight-proven satellite avionics including subsystems for ISRO's Gaganyaan and SBS-III programmes.`,
      links: [{ label: "Meet Our Sponsors", href: "/sponsors" }],
    };
  }

  if (/\b(iist|college|university|campus|dhanak|organis|valiamala|isro)\b/.test(q)) {
    return {
      reply: `${g.name} is organised by the Indian Institute of Space Science and Technology (IIST), Valiamala, Thiruvananthapuram — India's premier space incubator established in 2007 under the Department of Space with complete backing from ISRO, and hosted as part of Dhanak 2K27.`,
      links: [
        { label: "About IIST", href: "/about-iist" },
        { label: "About Kosmodrome", href: "/about" },
      ],
    };
  }

  if (/\b(submit|submission|report|demo|video|docker|readme|repo|checkpoint|grace)\b/.test(q)) {
    return {
      reply: `The submission window runs from T+40 to T+48 on the Team Portal (/portal). Both tracks submit a provisioned repository, README (with AI-use log), technical report PDF (4 pages Beginner / 8 pages Advanced), single-take demo video with a live clock visible (5 min Beginner / 6 min Advanced), pinned environment (plus Dockerfile & predictions file for Advanced), and signed Integrity Declaration. Keep all team/member/college names out of submitted files for blind judging (-3 pts for identity leaks).`,
      links: [
        { label: "Submission Requirements", href: "/submission" },
        { label: "Team Portal", href: "/portal" },
      ],
    };
  }

  if (/\b(score|scoring|judge|judging|rubric|finalist|top 8|penalty|penalties|appeal|prize|award|certificate)\b/.test(q)) {
    return {
      reply: `Stage 0 screens for integrity and completeness (pass/fail). Stage 1 is blind judging by two independent judges (out of 100 pts) to select the Top 8 finalists per track. Stage 2 is a live pitch + viva before the Grand Jury, with final scores weighted 60% Stage 1 + 40% Stage 2. Participation, Merit (Top 8), and Achievement (Winners) certificates are awarded alongside track prizes.`,
      links: [
        { label: "Scoring Breakdown", href: "/scoring" },
        { label: "Prizes & Certificates", href: "/prizes" },
      ],
    };
  }

  if (/\b(portal|key|login|sign in|confirm|email|mail)\b/.test(q)) {
    return {
      reply: `After you register and pay via UPI QR on /register, the Organising Committee verifies your payment first and sends your official registration confirmation email. Once your college IDs are verified, each member receives a personal portal key (starting with kmp_) to sign in at /portal for problem statements, checkpoints, and submissions.`,
      links: [
        { label: "Team Portal", href: "/portal" },
        { label: "Contact OC", href: "/contact" },
      ],
    };
  }

  // Fuzzy keyword match against live FAQs
  const tokens = q.split(/[^a-z0-9]+/).filter((t) => t.length > 2);
  let bestFaq: { question: string; answer: string; score: number } | null = null;
  for (const grp of c.faqGroups) {
    for (const item of grp.items) {
      const hay = `${item.question} ${item.answer}`.toLowerCase();
      const score = tokens.reduce((acc, tok) => acc + (hay.includes(tok) ? 1 : 0), 0);
      if (score > 0 && (!bestFaq || score > bestFaq.score)) {
        bestFaq = { question: item.question, answer: item.answer, score };
      }
    }
  }

  if (bestFaq && bestFaq.score >= 2) {
    return {
      reply: `${bestFaq.answer}`,
      links: [{ label: "View All FAQs", href: "/faq" }],
    };
  }

  return {
    reply: `I can help with anything about ${g.name} (${g.eventDatesLabel}) — including registration & UPI QR fees (₹${g.feeIist} IISTians / ₹${g.feeOutsider} outsiders), Beginner vs Advanced tracks, schedule & checkpoints, AI-tool rules, scoring, prizes, Kepler Aerospace, or IIST. What would you like to know?`,
    links: [
      { label: "Register", href: "/register" },
      { label: "FAQs", href: "/faq" },
      { label: "Contact OC", href: "/contact" },
    ],
  };
}

async function askGemini(
  apiKey: string,
  history: ChatMessage[],
  context: string,
): Promise<string | null> {
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = history.slice(-8).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text:
                "You are Myra, the official AI Assistant for Kosmodrome 2027 (IIST National Space Hackathon). " +
                "Answer concisely, warmly, and accurately using ONLY the verified hackathon knowledge below. " +
                "Never invent fees, dates, or rules not in the context; if something is not listed, suggest contacting the OC at /contact. " +
                "Keep replies under 120 words and easy to scan.\n\n" +
                context,
            },
          ],
        },
        contents,
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 320,
        },
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!response.ok) return null;
    const json = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? "")
      .join("")
      .trim();
    return text || null;
  } catch {
    return null;
  }
}

/** POST /api/chat — AI query assistant grounded in live Kosmodrome 2027 CMS data. */
export async function POST(request: Request): Promise<Response> {
  try {
    try {
      const ipHash = clientIpHash(request);
      const limit = await rateLimit("contact", ipHash);
      if (!limit.allowed) {
        return errorResponse(429, "Too many messages. Please wait a moment and try again.");
      }
    } catch {
      /* allow chat even if Supabase rate-limit table is unavailable */
    }

    const body = await readJson(request, 24 * 1024);
    if (!body.ok) return body.response;

    const raw = (body.body ?? {}) as { message?: unknown; history?: unknown };
    const message = typeof raw.message === "string" ? raw.message.trim().slice(0, 1000) : "";
    if (!message) {
      return errorResponse(422, "Enter a question to ask Myra.");
    }

    const history: ChatMessage[] = Array.isArray(raw.history)
      ? raw.history
          .filter(
            (m): m is ChatMessage =>
              Boolean(m) &&
              typeof m === "object" &&
              ((m as ChatMessage).role === "user" || (m as ChatMessage).role === "assistant") &&
              typeof (m as ChatMessage).content === "string",
          )
          .slice(-6)
      : [];

    const fullHistory: ChatMessage[] = [...history, { role: "user", content: message }];
    const content = await getLiveSiteContent();

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      const aiText = await askGemini(geminiKey, fullHistory, buildKnowledgeContext(content));
      if (aiText) {
        const fallbackLinks = localGroundedReply(message, content).links;
        return okResponse({ reply: aiText, links: fallbackLinks, mode: "gemini" });
      }
    }

    const local = localGroundedReply(message, content);
    return okResponse({ reply: local.reply, links: local.links, mode: "knowledge" });
  } catch (error) {
    return serverError("chat", error);
  }
}
