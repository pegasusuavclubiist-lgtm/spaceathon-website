/**
 * Transactional email through a Resend-compatible HTTP API (RESEND_API_KEY and
 * MAIL_FROM). Dependency-free. Returns false (never throws) when mail is not
 * configured or fails, so callers can fall back to a manual hand-over.
 *
 * Includes `sendMailBatch` using Resend's Batch Emails API
 * (`POST /emails/batch`, up to 100 emails per request) so bulk announcements
 * and problem-statement releases stay well within Resend's 10 req/sec limit.
 */

import { getConfig } from "./config";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface BatchMailResult {
  sent: number;
  failed: number;
  errorHint: string | null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(response: Response, fallbackMs = 1200): number {
  const header = response.headers.get("retry-after") || response.headers.get("ratelimit-reset");
  const seconds = header ? Number.parseFloat(header) : Number.NaN;
  if (Number.isFinite(seconds) && seconds > 0 && seconds <= 15) {
    return Math.ceil(seconds * 1000) + 150;
  }
  return fallbackMs;
}

async function readResendError(response: Response): Promise<{ name: string; message: string }> {
  try {
    const data = (await response.json()) as { name?: string; message?: string };
    return {
      name: typeof data?.name === "string" ? data.name : `http_${response.status}`,
      message: typeof data?.message === "string" ? data.message : `HTTP ${response.status}`,
    };
  } catch {
    return { name: `http_${response.status}`, message: `HTTP ${response.status}` };
  }
}

export function mailConfigured(): boolean {
  const { resendApiKey, mailFrom } = getConfig();
  return Boolean(resendApiKey && mailFrom);
}

export async function sendMail(to: string, subject: string, text: string): Promise<boolean> {
  const { resendApiKey, mailFrom } = getConfig();
  if (!resendApiKey || !mailFrom) return false;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendApiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: mailFrom, to: [to], subject, text }),
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) return true;
      if (response.status === 429 && attempt === 0) {
        const err = await readResendError(response);
        if (err.name === "daily_quota_exceeded" || err.name === "monthly_quota_exceeded") {
          return false;
        }
        await sleep(parseRetryAfterMs(response, 1200));
        continue;
      }
      return false;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Sends up to 100 emails per API call via Resend's Batch Emails endpoint.
 * Falls back to paced single sends (5 req/sec) if a chunk fails validation
 * (for example, if a single participant typed a malformed email address).
 */
export async function sendMailBatch(messages: MailMessage[]): Promise<BatchMailResult> {
  const { resendApiKey, mailFrom } = getConfig();
  if (!resendApiKey || !mailFrom) {
    return { sent: 0, failed: messages.length, errorHint: "Mail is not configured." };
  }
  if (messages.length === 0) {
    return { sent: 0, failed: 0, errorHint: null };
  }

  let sent = 0;
  let failed = 0;
  let errorHint: string | null = null;
  const chunkSize = 100;

  for (let i = 0; i < messages.length; i += chunkSize) {
    if (i > 0) await sleep(1100);
    const chunk = messages.slice(i, i + chunkSize);
    const payload = chunk.map((m) => ({
      from: mailFrom,
      to: [m.to],
      subject: m.subject,
      text: m.text,
    }));

    let chunkDone = false;
    let quotaHit = false;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch("https://api.resend.com/emails/batch", {
          method: "POST",
          headers: { Authorization: `Bearer ${resendApiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(15000),
        });

        if (response.ok) {
          sent += chunk.length;
          chunkDone = true;
          break;
        }

        const err = await readResendError(response);
        errorHint = `${err.name}: ${err.message}`;

        if (err.name === "daily_quota_exceeded" || err.name === "monthly_quota_exceeded") {
          quotaHit = true;
          break;
        }

        if (response.status === 429 && attempt === 0) {
          await sleep(parseRetryAfterMs(response, 1500));
          continue;
        }
        break;
      } catch {
        errorHint = "Network timeout while contacting Resend batch API.";
        break;
      }
    }

    if (chunkDone) continue;

    if (quotaHit) {
      failed += messages.length - i;
      break;
    }

    // Fallback: send individually at ~4.5 req/sec so one invalid address does not block valid ones
    for (const m of chunk) {
      const ok = await sendMail(m.to, m.subject, m.text);
      if (ok) sent += 1;
      else failed += 1;
      await sleep(220);
    }
  }

  return { sent, failed, errorHint: failed > 0 ? errorHint : null };
}
