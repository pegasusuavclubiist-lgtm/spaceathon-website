import type { MyraQaItem, SiteContentBundle } from "@/app/content/site-content-types";
import { clientIpHash, errorResponse, okResponse, readJson, serverError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { getLiveSiteContent } from "@/lib/site-content";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface GroundedMatch {
  reply: string;
  links: Array<{ label: string; href: string }>;
  confidence: number;
}

const STOP_WORDS = new Set([
  "the", "is", "are", "was", "were", "a", "an", "and", "or", "for", "to", "of", "in", "on", "at",
  "by", "with", "about", "from", "can", "could", "would", "should", "will", "do", "does", "did",
  "how", "what", "when", "where", "who", "why", "which", "i", "we", "my", "our", "you", "your",
  "me", "us", "they", "them", "it", "this", "that", "these", "those", "be", "have", "has", "had",
  "please", "tell", "know", "want", "need", "get", "give", "hai", "kya", "mein", "ka", "ki", "ke",
  "ko", "se", "aur", "bhi", "ho", "hota", "kar", "sakte", "hain", "myra", "kosmodrome", "2027",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/₹/g, "rs ")
    .split(/[^a-z0-9_+]+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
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
  const certsText = c.prizeCertificates
    .map((cert) => `${cert.name}: ${cert.description}`)
    .join(" | ");
  const sponsorsText = c.sponsors
    .filter((s) => s.name && s.name !== "To be announced")
    .map((s) => `${s.name} (${s.tier}${s.websiteUrl ? `, ${s.websiteUrl}` : ""})`)
    .join("; ");
  const submissionCompare = c.submission.comparison
    .map((row) => `${row.item}: Beginner=${row.beginner} | Advanced=${row.advanced}`)
    .join("\n");
 const fairPlayText = c.fairPlayCards
    .map((card) => `${card.title}: ${card.points.join(" ")}`)
    .join(" ");
  const regStepsText = c.registrationSteps
    .map((s, i) => `${i + 1}. ${s.title}: ${s.description}` )
    .join(" ");
  const trainedQas = (c.myraTraining?.qaPairs ?? [])
    .map((qa) => `Q: ${qa.question}\nA: ${qa.answer}`)
    .join("\n\n");

  return [
    `EVENT: ${g.name} — ${g.tagline} (${g.subtitle})`,
    `ORGANISER: ${g.organiser} (Valiamala, Thiruvananthapuram, Kerala; established 2007 under ISRO / Dept. of Space; part of Dhanak 2K27).`,
    `DATES: ${g.eventDatesLabel}. Kickoff (T0): ${g.eventStartISO ?? "16 January 2027, 10:00 IST"}. Duration: 48 hours, fully online.`,
    `REGISTRATION: ${g.registrationOpen ? "Currently OPEN at /register" : "Currently closed"}. Steps: ${regStepsText}. Eligibility: ${c.registrationEligibility.join(" ")}`,
    `FEES & PAYMENT: ₹${g.feeIist} per team for IISTians, ₹${g.feeOutsider} per team for outsiders. Paid via BHIM UPI QR code on /register (Payee: ${g.upiPayeeName}, UPI ID: ${g.upiId}). Teams enter their UPI Transaction ID / UTR and optionally upload a payment screenshot. Registration confirmation email is sent ONLY after the Organising Committee verifies the payment in the Admin Portal.`,
    `SPONSORS & PARTNERS: ${sponsorsText || "Kepler Aerospace (Official Space Partner)"}. Details at /sponsors.`,
    `TRACKS:\n${tracksText}\nTrack rules: ${c.trackRules.join(" ")}`,
    `TIMELINE:\n${timelineText}`,
    `SCORING: ${c.finalScore.top8} ${c.finalScore.rest} Benchmark formula: ${c.benchmark.formula}. Judging process: ${c.judgingProcess.join(" ")} Tie-breakers: ${c.tieBreakers.join(" ")} Penalties: ${penaltiesText}. Disqualifications: ${c.disqualifications.join(" ")}`,
    `SUBMISSION: ${c.submission.window} ${c.submission.blindJudging} ${c.submission.missingItem} ${c.submission.grace}\nDeliverables:\n${submissionCompare}`,
    `FAIR PLAY: ${fairPlayText}`,
    `PRIZES:\n${prizesText}\nCertificates: ${certsText}\nPrize rules: ${c.prizeRules.join(" ")}`,
    `RULES:\n${rulesText}`,
    c.myraTraining?.customNotes ? `CUSTOM TRAINING NOTES (HIGHEST PRIORITY):\n${c.myraTraining.customNotes}` : "",
    trainedQas ? `CURATED TRAINING Q&As (HIGHEST PRIORITY):\n${trainedQas}` : "",
    `FAQS:\n${faqs}`,
    `PAGES: /register, /tracks, /timeline, /scoring, /rules, /submission, /fair-play, /prizes, /sponsors, /about, /about-iist, /faq, /portal, /contact`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function scoreQaItem(rawQuery: string, queryTokens: string[], qa: MyraQaItem): number {
  const qLower = rawQuery.toLowerCase();
  const qaQuestionLower = qa.question.toLowerCase();
  const qaAnswerLower = qa.answer.toLowerCase();
  let score = 0;

  // Exact or substring phrase hits on curated keywords (highest signal)
  for (const kw of qa.keywords ?? []) {
    const k = kw.trim().toLowerCase();
    if (!k) continue;
    if (k.includes(" ")) {
      if (qLower.includes(k)) score += 5;
    } else if (new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(qLower)) {
      score += 3.5;
    } else if (qLower.includes(k) && k.length >= 4) {
      score += 2;
    }
  }

  // Token overlap with question and answer
  for (const tok of queryTokens) {
    if (qaQuestionLower.includes(tok)) score += 2;
    else if (qaAnswerLower.includes(tok)) score += 0.6;
  }

  return score;
}

function localGroundedReply(query: string, c: SiteContentBundle): GroundedMatch {
  const q = query.toLowerCase().trim();
  const g = c.general;
  const tokens = tokenize(q);

  // Greeting shortcut
  if (/^(hi|hello|hey|namaste|yo|good\s+(morning|afternoon|evening)|hola)\b[!.? ]*$/.test(q)) {
    return {
      reply: `Hey! I'm Myra, your ${g.name} AI Assistant. Ask me anything about event dates (${g.eventDatesLabel}), registration fees (₹${g.feeIist} IISTians / ₹${g.feeOutsider} outsiders), tracks, checkpoints, AI rules, prizes, or how to contact the OC!`,
      links: [
        { label: "Register Now", href: "/register" },
        { label: "View Timeline", href: "/timeline" },
      ],
      confidence: 10,
    };
  }

  // 1. Score against Admin-editable Myra Training Q&A pairs first
  const qaPairs = c.myraTraining?.qaPairs ?? [];
  let bestQa: { item: MyraQaItem; score: number } | null = null;
  for (const item of qaPairs) {
    const score = scoreQaItem(q, tokens, item);
    if (score > 0 && (!bestQa || score > bestQa.score)) {
      bestQa = { item, score };
    }
  }

  // 2. Score against all FAQ items
  let bestFaq: { question: string; answer: string; score: number } | null = null;
  for (const grp of c.faqGroups) {
    for (const item of grp.items) {
      const qHay = item.question.toLowerCase();
      const aHay = item.answer.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (qHay.includes(tok)) score += 2.2;
        else if (aHay.includes(tok)) score += 0.7;
      }
      if (score > 0 && (!bestFaq || score > bestFaq.score)) {
        bestFaq = { question: item.question, answer: item.answer, score };
      }
    }
  }

  // Pick best between curated training QA and FAQ
  if (bestQa && bestQa.score >= 3 && (!bestFaq || bestQa.score >= bestFaq.score)) {
    const links: Array<{ label: string; href: string }> = [];
    if (bestQa.item.linkHref && bestQa.item.linkLabel) {
      links.push({ label: bestQa.item.linkLabel, href: bestQa.item.linkHref });
    }
    return {
      reply: bestQa.item.answer,
      links,
      confidence: bestQa.score,
    };
  }

  if (bestFaq && bestFaq.score >= 3.2) {
    return {
      reply: bestFaq.answer,
      links: [{ label: "View All FAQs", href: "/faq" }],
      confidence: bestFaq.score,
    };
  }

  // 3. Fallback when nothing matched strongly — direct to /contact (Admin Queries Desk)
  return {
    reply: `I don't have an exact answer for that in my current briefing yet, but I can help with ${g.name} (${g.eventDatesLabel}) fees (₹${g.feeIist} IISTians / ₹${g.feeOutsider} outsiders), tracks, checkpoints, AI rules, submissions, prizes, or IIST. For team-specific or custom queries, drop a message on /contact and our Organising Committee will reply to you directly!`,
    links: [
      { label: "Ask OC on /contact", href: "/contact" },
      { label: "FAQs", href: "/faq" },
      { label: "Register", href: "/register" },
    ],
    confidence: 0,
  };
}

async function askGemini(
  apiKey: string,
  history: ChatMessage[],
  context: string,
  persona: string,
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
                `${persona}\n` +
                "Keep replies under 150 words, clear, and easy to scan (short bullet points where helpful). " +
                "If a user asks in Hinglish or Hindi, you may respond warmly in simple English or light Hinglish while keeping official terms exact.\n\n" +
                context,
            },
          ],
        },
        contents,
        generationConfig: {
          temperature: 0.25,
          maxOutputTokens: 450,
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

/** POST /api/chat — Myra AI query assistant grounded in live Kosmodrome 2027 CMS + Myra Training data. */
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
    const local = localGroundedReply(message, content);

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      const persona =
        content.myraTraining?.systemPersona?.trim() ||
        "You are Myra, the official AI Assistant for Kosmodrome 2027 (IIST National Space Hackathon).";
      const aiText = await askGemini(geminiKey, fullHistory, buildKnowledgeContext(content), persona);
      if (aiText) {
        return okResponse({ reply: aiText, links: local.links, mode: "gemini" });
      }
    }

    return okResponse({ reply: local.reply, links: local.links, mode: "knowledge" });
  } catch (error) {
    return serverError("chat", error);
  }
}
