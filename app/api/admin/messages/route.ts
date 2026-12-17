import { requireAdmin } from "@/lib/admin";
import { audit } from "@/lib/audit";
import { getConfig, isDatabaseConfigured } from "@/lib/config";
import { errorResponse, notConfigured, okResponse, serverError } from "@/lib/http";
import { mailConfigured } from "@/lib/mailer";
import { CONTACT_TOPICS } from "@/lib/rules";
import { deleteRows, selectRows } from "@/lib/supabase";

const STATUSES = ["new", "in_progress", "resolved"];

/** GET /api/admin/messages?status=&topic=&limit=&offset= */
export async function GET(request: Request): Promise<Response> {
  try {
    if (!isDatabaseConfigured(getConfig())) return notConfigured();
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;

    const url = new URL(request.url);
    const status = url.searchParams.get("status");
    const topic = url.searchParams.get("topic");
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 50, 1), 200);
    const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0);

    if (status && !STATUSES.includes(status)) return errorResponse(400, "Unknown status.");
    if (topic && !(CONTACT_TOPICS as readonly string[]).includes(topic)) {
      return errorResponse(400, "Unknown topic.");
    }

    const baseParams: Record<string, string> = {
      order: "created_at.desc",
      limit: String(limit),
      offset: String(offset),
    };
    if (status) baseParams.status = `eq.${status}`;
    if (topic) baseParams.topic = `eq.${topic}`;

    let rows: Record<string, unknown>[] = [];
    let total = 0;

    try {
      const res = await selectRows<Record<string, unknown>>(
        "contact_messages",
        {
          ...baseParams,
          select:
            "id,name,email,topic,message,status,legal_hold,created_at,admin_reply,reply_subject,replied_by,replied_at,reply_email_sent,reply_history",
        },
        { count: true },
      );
      rows = res.rows;
      total = res.total ?? 0;
    } catch {
      const res = await selectRows<Record<string, unknown>>(
        "contact_messages",
        {
          ...baseParams,
          select: "id,name,email,topic,message,status,legal_hold,created_at",
        },
        { count: true },
      );
      rows = res.rows;
      total = res.total ?? 0;
    }

    return okResponse({
      total,
      limit,
      offset,
      mailConfigured: mailConfigured(),
      messages: rows,
    });
  } catch (error) {
    return serverError("admin-messages", error);
  }
}

/**
 * DELETE /api/admin/messages?status=resolved
 * Bulk-deletes all resolved queries (skipping any under legal_hold).
 */
export async function DELETE(request: Request): Promise<Response> {
  try {
    if (!isDatabaseConfigured(getConfig())) return notConfigured();
    const auth = await requireAdmin(request, ["oc"]);
    if (!auth.ok) return auth.response;

    const url = new URL(request.url);
    const status = url.searchParams.get("status") ?? "resolved";
    if (status !== "resolved") {
      return errorResponse(422, "Only resolved queries can be bulk-deleted.");
    }

    const { rows } = await selectRows<{ id: string }>("contact_messages", {
      select: "id",
      status: "eq.resolved",
      legal_hold: "eq.false",
      limit: "500",
    });

    if (rows.length > 0) {
      await deleteRows("contact_messages", {
        status: "eq.resolved",
        legal_hold: "eq.false",
      });
    }

    await audit(auth.actor, "messages_cleared_resolved", null, {
      deletedCount: rows.length,
    });

    return okResponse({ deletedCount: rows.length });
  } catch (error) {
    return serverError("admin-messages-clear", error);
  }
}
