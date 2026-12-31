import type { MyraQaItem, SiteContentBundle } from "@/app/content/site-content-types";
import { clientIpHash, errorResponse, okResponse, readJson, serverError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { getLiveSiteContent } from "@/lib/site-content";

export const dynamic = "force-dynamic";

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

function stem(word: string): string {
  if (word.length <= 4) return word;
  return word
    .replace(/(ations|ation|ments|ment|ings|ing|ies|ied|ers|est|ness|ity)$/i, "")
    .replace(/(es|ed|s)$/i, "");
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/₹/g, "rs ")
    .split(/[^a-z0-9_+]+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function uniqueStems(tokens: string[]): string[] {
  const out = new Set<string>();
  for (const t of tokens) {
    out.add(t);
    const s = stem(t);
    if (s.length >= 3) out.add(s);
  }
  return Array.from(out);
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
    .map((s, i) => `${i + 1}. ${s.title}: ${s.description}`)
    .join(" ");
  const trainedQas = (c.myraTraining?.qaPairs ?? [])
    .map((qa) => `Q: ${qa.question}\nA: ${qa.answer}`)
    .join("\n\n");

  return [
    c.myraTraining?.customNotes
      ? `CUSTOM TRAINING NOTES (HIGHEST PRIORITY — ALWAYS FOLLOW FIRST):\n${c.myraTraining.customNotes}`
      : "",
    trainedQas
      ? `CURATED TRAINING Q&As (HIGHEST PRIORITY — ALWAYS PREFER THESE ANSWERS):\n${trainedQas}`
      : "",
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
    `FAQS:\n${faqs}`,
    `PAGES: /register, /tracks, /timeline, /scoring, /rules, /submission, /fair-play, /prizes, /sponsors, /about, /about-iist, /faq, /portal, /contact`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function scoreQaItem(rawQuery: string, queryTokens: string[], qa: MyraQaItem): number {
  const qLower = rawQuery.toLowerCase().trim();
  const qaQuestionLower = qa.question.toLowerCase();
  const qaAnswerLower = qa.answer.toLowerCase();
  const qStems = uniqueStems(tokenize(qaQuestionLower));
  const aStems = uniqueStems(tokenize(qaAnswerLower));
  let score = 0;

  // Direct substring match on trained question
  if (qLower.length >= 6 && (qaQuestionLower.includes(qLower) || qLower.includes(qaQuestionLower))) {
    score += 8;
  }

  // Curated keywords (highest signal)
  for (const kw of qa.keywords ?? []) {
    const k = kw.trim().toLowerCase();
    if (!k) continue;
    const kStem = stem(k);
    if (k.includes(" ")) {
      if (qLower.includes(k)) score += 6;
    } else if (new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(qLower)) {
      score += 4.5;
    } else if (kStem.length >= 3 && qLower.includes(kStem)) {
      score += 3;
    }
  }

  // Token + stem overlap with question and answer
  let questionHits = 0;
  for (const tok of queryTokens) {
    const tStem = stem(tok);
    if (qaQuestionLower.includes(tok) || (tStem.length >= 3 && qStems.includes(tStem))) {
      score += 3.0;
      questionHits += 1;
    } else if (qaAnswerLower.includes(tok) || (tStem.length >= 3 && aStems.includes(tStem))) {
      score += 0.9;
    }
  }

  // Bonus when most of the user's words appear in the trained question
  if (queryTokens.length > 0 && questionHits / queryTokens.length >= 0.6) {
    score += 3.5;
  }

  return score;
}

function scoreCustomNotes(queryTokens: string[], customNotes: string): { text: string; score: number } | null {
  if (!customNotes.trim() || queryTokens.length === 0) return null;
  const chunks = customNotes
    .split(/\n{2,}|(?=\n[-•*]\s)/)
    .map((chunk) => chunk.replace(/^[-•*]\s*/, "").trim())
    .filter((chunk) => chunk.length >= 12);

  let best: { text: string; score: number } | null = null;
  for (const chunk of chunks) {
    const cLower = chunk.toLowerCase();
    const cStems = uniqueStems(tokenize(cLower));
    let score = 0;
    for (const tok of queryTokens) {
      const tStem = stem(tok);
      if (cLower.includes(tok) || (tStem.length >= 3 && cStems.includes(tStem))) {
        score += 2.5;
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { text: chunk, score };
    }
  }
  return best;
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

  // 1. Score against Admin-editable Myra Training Q&A pairs first (highest priority)
  const qaPairs = c.myraTraining?.qaPairs ?? [];
  let bestQa: { item: MyraQaItem; score: number } | null = null;
  for (const item of qaPairs) {
    const score = scoreQaItem(q, tokens, item);
    if (score > 0 && (!bestQa || score > bestQa.score)) {
      bestQa = { item, score };
    }
  }

  // 2. Score against Admin Custom Training Notes
  const bestNote = scoreCustomNotes(tokens, c.myraTraining?.customNotes ?? "");

  // 3. Score against static FAQ items (lower weight so Admin training always wins ties/overlaps)
  let bestFaq: { question: string; answer: string; score: number } | null = null;
  for (const grp of c.faqGroups) {
    for (const item of grp.items) {
      const qHay = item.question.toLowerCase();
      const aHay = item.answer.toLowerCase();
      const qStems = uniqueStems(tokenize(qHay));
      let score = 0;
      for (const tok of tokens) {
        const tStem = stem(tok);
        if (qHay.includes(tok) || (tStem.length >= 3 && qStems.includes(tStem))) score += 1.8;
        else if (aHay.includes(tok)) score += 0.6;
      }
      if (score > 0 && (!bestFaq || score > bestFaq.score)) {
        bestFaq = { question: item.question, answer: item.answer, score };
      }
    }
  }

  // Prefer Admin-trained Q&As whenever they have a solid match
  if (bestQa && bestQa.score >= 2.0 && (!bestNote || bestQa.score >= bestNote.score)) {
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

  if (bestNote && bestNote.score >= 2.5) {
    return {
      reply: bestNote.text,
      links: [{ label: "Contact OC", href: "/contact" }],
      confidence: bestNote.score,
    };
  }

  if (bestFaq && bestFaq.score >= 2.4) {
    return {
      reply: bestFaq.answer,
      links: [{ label: "View All FAQs", href: "/faq" }],
      confidence: bestFaq.score,
    };
  }

  // 4. Fallback when nothing matched — direct to /contact (Admin Queries Desk)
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
                "IMPORTANT: Always prioritize CUSTOM TRAINING NOTES and CURATED TRAINING Q&As over any other section if there is an overlap or update. " +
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
