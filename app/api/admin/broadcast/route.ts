import { requireAdmin } from "@/lib/admin";
import { OC } from "@/lib/admin-routes";
import { audit } from "@/lib/audit";
import { errorResponse, okResponse, readJson } from "@/lib/http";
import { mailConfigured, sendMail } from "@/lib/mailer";
import { route } from "@/lib/route";
import { selectRows } from "@/lib/supabase";

type Audience = "verified" | "all" | "beginner" | "advanced";

interface TeamRecipientRow {
  id: string;
  team_name: string;
  team_code: string | null;
  track: string;
  verification_status: string;
  leader_email: string;
  team_members?: Array<{ full_name: string; email_key: string }>;
}

async function collectRecipients(
  audience: Audience,
  leadersOnly: boolean,
): Promise<Array<{ email: string; teamName: string; teamCode: string | null }>> {
  const filter: Record<string, string> = {
    select: "id,team_name,team_code,track,verification_status,leader_email,team_members(full_name,email_key)",
    disqualified: "eq.false",
    limit: "500",
  };
  if (audience === "verified") {
    filter.verification_status = "eq.verified";
  } else if (audience === "beginner") {
    filter.track = "eq.Beginner";
  } else if (audience === "advanced") {
    filter.track = "eq.Advanced";
  }

  const { rows } = await selectRows<TeamRecipientRow>("teams", filter);
  const seen = new Set<string>();
  const list: Array<{ email: string; teamName: string; teamCode: string | null }> = [];

  for (const t of rows) {
    if (t.leader_email) {
      const e = t.leader_email.trim().toLowerCase();
      if (e && !seen.has(e)) {
        seen.add(e);
        list.push({ email: e, teamName: t.team_name, teamCode: t.team_code });
      }
    }
    if (!leadersOnly) {
      for (const m of t.team_members ?? []) {
        const e = (m.email_key || "").trim().toLowerCase();
        if (e && !seen.has(e)) {
          seen.add(e);
          list.push({ email: e, teamName: t.team_name, teamCode: t.team_code });
        }
      }
    }
  }
  return list;
}

/** GET /api/admin/broadcast?audience=verified&leadersOnly=false — Preview recipient count. */
export const GET = route("admin-broadcast-preview", async (request) => {
  const auth = await requireAdmin(request, OC);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const audience = (url.searchParams.get("audience") ?? "verified") as Audience;
  const leadersOnly = url.searchParams.get("leadersOnly") === "true";
  const validAudiences: Audience[] = ["verified", "all", "beginner", "advanced"];
  if (!validAudiences.includes(audience)) {
    return errorResponse(422, "Invalid audience.");
  }

  const recipients = await collectRecipients(audience, leadersOnly);
  return okResponse({
    audience,
    leadersOnly,
    recipientCount: recipients.length,
    mailConfigured: mailConfigured(),
  });
});

/**
 * POST /api/admin/broadcast { audience, leadersOnly, subject, message }
 * Sends an official email announcement to all matching Kosmodrome 2027
 * participants in one click.
 */
export const POST = route("admin-broadcast-send", async (request) => {
  const auth = await requireAdmin(request, OC);
  if (!auth.ok) return auth.response;

  const body = await readJson(request, 24 * 1024);
  if (!body.ok) return body.response;
  const input = (body.body ?? {}) as {
    audience?: Audience;
    leadersOnly?: boolean;
    subject?: string;
    message?: string;
  };

  const audience: Audience = input.audience ?? "verified";
  const leadersOnly = Boolean(input.leadersOnly);
  const subject = typeof input.subject === "string" ? input.subject.trim().slice(0, 160) : "";
  const message = typeof input.message === "string" ? input.message.trim().slice(0, 6000) : "";

  if (!["verified", "all", "beginner", "advanced"].includes(audience)) {
    return errorResponse(422, "Choose a valid audience.");
  }
  if (!subject) return errorResponse(422, "Enter an email subject.");
  if (!message) return errorResponse(422, "Enter the email message body.");

  const recipients = await collectRecipients(audience, leadersOnly);
  if (recipients.length === 0) {
    return errorResponse(422, "No matching participant emails found for this audience.");
  }

  if (!mailConfigured()) {
    return errorResponse(
      503,
      "Email sending is not configured yet (set RESEND_API_KEY and MAIL_FROM in Vercel).",
    );
  }

  let sent = 0;
  let failed = 0;
  const batchSize = 8;

  for (let i = 0; i < recipients.length; i += batchSize) {
    const batch = recipients.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map((r) => {
        const personalized =
          `Hello Team ${r.teamName}${r.teamCode ? ` (${r.teamCode})` : ""},\n\n` +
          `${message}\n\n` +
          `—\nOrganising Committee\nKOSMODROME 2027 | Dhanak 2K27, IIST\nhttps://kosmodrome.dhanakiist.org`;
        return sendMail(r.email, subject, personalized);
      }),
    );
    for (const ok of results) {
      if (ok) sent += 1;
      else failed += 1;
    }
  }

  await audit(auth.actor, "admin_broadcast_email", audience, {
    leadersOnly,
    subject,
    totalRecipients: recipients.length,
    sent,
    failed,
  });

  return okResponse({
    audience,
    leadersOnly,
    totalRecipients: recipients.length,
    sent,
    failed,
  });
});
