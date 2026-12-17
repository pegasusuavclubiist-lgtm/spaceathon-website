import { requireAdmin } from "@/lib/admin";
import { audit } from "@/lib/audit";
import { TEAM_ID_PATTERN } from "@/lib/college-id";
import { getConfig, isDatabaseConfigured } from "@/lib/config";
import { errorResponse, notConfigured, okResponse, readJson, serverError } from "@/lib/http";
import {
  deleteRows,
  ID_BUCKET,
  PAYMENT_PROOFS_BUCKET,
  removeObjects,
  selectRows,
} from "@/lib/supabase";

interface PurgeTeamRow {
  id: string;
  team_name: string;
  legal_hold: boolean;
  payment_status: string | null;
  verification_status: string;
  payment_proof_path: string | null;
  team_members: Array<{ id_object_path: string | null }>;
}

/**
 * POST /api/admin/registrations/purge-bogus
 * Body:
 *   - { ids: string[] } — permanently delete selected bogus/test registrations
 *   - { mode: "rejected" } — permanently delete all payment-rejected or verification-rejected registrations
 * Skips any team under legal_hold and removes all associated Storage files.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    if (!isDatabaseConfigured(getConfig())) return notConfigured();
    const auth = await requireAdmin(request, ["oc"]);
    if (!auth.ok) return auth.response;

    const body = await readJson(request, 64 * 1024);
    if (!body.ok) return body.response;
    const input = (body.body ?? {}) as { ids?: unknown; mode?: unknown };

    let targets: PurgeTeamRow[] = [];

    if (Array.isArray(input.ids) && input.ids.length > 0) {
      const validIds = input.ids
        .filter((v): v is string => typeof v === "string" && TEAM_ID_PATTERN.test(v))
        .slice(0, 100);
      if (validIds.length === 0) {
        return errorResponse(422, "No valid registration IDs provided.");
      }
      const { rows } = await selectRows<PurgeTeamRow>("teams", {
        select: "id,team_name,legal_hold,payment_status,verification_status,payment_proof_path,team_members(id_object_path)",
        id: `in.(${validIds.join(",")})`,
      });
      targets = rows;
    } else if (input.mode === "rejected") {
      const { rows } = await selectRows<PurgeTeamRow>("teams", {
        select: "id,team_name,legal_hold,payment_status,verification_status,payment_proof_path,team_members(id_object_path)",
        limit: "500",
      });
      targets = rows.filter(
        (t) => t.payment_status === "rejected" || t.verification_status === "rejected",
      );
    } else {
      return errorResponse(422, 'Provide { ids: [...] } or { mode: "rejected" }.');
    }

    const deletable = targets.filter((t) => !t.legal_hold);
    const skippedLegalHold = targets.length - deletable.length;

    const proofPaths: string[] = [];
    const idPaths: string[] = [];
    for (const t of deletable) {
      if (t.payment_proof_path) proofPaths.push(t.payment_proof_path);
      for (const m of t.team_members ?? []) {
        if (m.id_object_path) idPaths.push(m.id_object_path);
      }
    }

    if (proofPaths.length > 0) {
      await removeObjects(proofPaths, PAYMENT_PROOFS_BUCKET).catch(() => undefined);
    }
    if (idPaths.length > 0) {
      await removeObjects(idPaths, ID_BUCKET).catch(() => undefined);
    }

    for (const t of deletable) {
      await deleteRows("teams", { id: `eq.${t.id}` });
    }

    await audit(auth.actor, "registrations_purged_bogus", null, {
      deletedCount: deletable.length,
      skippedLegalHold,
      teamNames: deletable.map((t) => t.team_name).slice(0, 30),
    });

    return okResponse({
      deletedCount: deletable.length,
      skippedLegalHold,
      filesRemoved: proofPaths.length + idPaths.length,
    });
  } catch (error) {
    return serverError("admin-purge-bogus", error);
  }
}
