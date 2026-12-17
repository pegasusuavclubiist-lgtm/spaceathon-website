import { requireAdmin } from "@/lib/admin";
import { audit } from "@/lib/audit";
import { getConfig, isDatabaseConfigured } from "@/lib/config";
import { errorResponse, notConfigured, okResponse, readJson, serverError } from "@/lib/http";
import { mailConfigured, sendMail } from "@/lib/mailer";
import { selectRows, updateRows } from "@/lib/supabase";

interface ContactRow {
  id: string;
  name: string;
  email: string;
  topic: string;
  message: string;
  status: "new" | "in_progress" | "resolved";
  reply_history?: Array<{
    reply: string;
    subject: string;
    sentBy: string;
    sentAt: string;
    emailSent: boolean;
  }>;
}

/**
 * POST /api/admin/messages/{id}/reply
 * Body: { reply: string, subject?: string, markResolved?: boolean }
 * Sends an email reply to the participant (via Resend if configured), stores the
 * reply + history on contact_messages, and optionally marks the query resolved.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    if (!isDatabaseConfigured(getConfig())) return notConfigured();
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    if (!/^msg_[0-9a-f]{20}$/.test(id)) return errorResponse(404, "Message not found.");

    const body = await readJson(request, 64 * 1024);
    if (!body.ok) return body.response;
    const input = (body.body ?? {}) as Record<string, unknown>;

    const replyText = typeof input.reply === "string" ? input.reply.trim() : "";
    if (!replyText || replyText.length < 2) {
      return errorResponse(422, "Please write a reply before sending.", {
        reply: "Reply text is required.",
      });
    }
    if (replyText.length > 8000) {
      return errorResponse(422, "Reply is too long (max 8000 characters).");
    }

    const markResolved = input.markResolved !== false;

    let row: ContactRow | undefined;
    let hasReplyColumns = true;

    try {
      const res = await selectRows<ContactRow>("contact_messages", {
        select: "id,name,email,topic,message,status,reply_history",
        id: `eq.${id}`,
        limit: "1",
      });
      row = res.rows[0];
    } catch {
      hasReplyColumns = false;
      const res = await selectRows<ContactRow>("contact_messages", {
        select: "id,name,email,topic,message,status",
        id: `eq.${id}`,
        limit: "1",
      });
      row = res.rows[0];
    }

    if (!row) return errorResponse(404, "Message not found.");

    const subjectInput = typeof input.subject === "string" ? input.subject.trim() : "";
    const subject = subjectInput || `Re: [Kosmodrome 2027] ${row.topic}`;

    const emailBody = [
      `Hi ${row.name},`,
      "",
      replyText,
      "",
      "—",
      "Kosmodrome 2027 Organising Committee",
      "Indian Institute of Space Science and Technology (IIST), Thiruvananthapuram",
      "",
      `Original query (${row.topic}):`,
      `> ${row.message.replace(/\n/g, "\n> ")}`,
    ].join("\n");

    const emailSent = mailConfigured() ? await sendMail(row.email, subject, emailBody) : false;
    const now = new Date().toISOString();
    const nextStatus = markResolved ? "resolved" : "in_progress";

    const newEntry = {
      reply: replyText,
      subject,
      sentBy: auth.actor,
      sentAt: now,
      emailSent,
    };

    if (hasReplyColumns) {
      const existingHistory = Array.isArray(row.reply_history) ? row.reply_history : [];
      await updateRows(
        "contact_messages",
        { id: `eq.${id}` },
        {
          status: nextStatus,
          admin_reply: replyText,
          reply_subject: subject,
          replied_by: auth.actor,
          replied_at: now,
          reply_email_sent: emailSent,
          reply_history: [...existingHistory, newEntry],
        },
      );
    } else {
      // Fallback when migration 0004 has not yet been applied
      await updateRows("contact_messages", { id: `eq.${id}` }, { status: nextStatus });
    }

    await audit(auth.actor, "message_replied", id, {
      to: row.email,
      subject,
      status: nextStatus,
      emailSent,
      replyPreview: replyText.slice(0, 200),
    });

    const mailtoUrl = `mailto:${encodeURIComponent(row.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(emailBody)}`;

    return okResponse({
      id,
      status: nextStatus,
      emailSent,
      repliedBy: auth.actor,
      repliedAt: now,
      replySubject: subject,
      replySavedInDb: hasReplyColumns,
      mailtoUrl,
    });
  } catch (error) {
    return serverError("admin-message-reply", error);
  }
}
