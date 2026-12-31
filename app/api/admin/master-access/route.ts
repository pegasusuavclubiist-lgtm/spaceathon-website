import { requireAdmin } from "@/lib/admin";
import { OC } from "@/lib/admin-routes";
import { audit } from "@/lib/audit";
import { errorResponse, okResponse, readJson } from "@/lib/http";
import { mintOcMasterToken } from "@/lib/oc-master";
import { route } from "@/lib/route";

/**
 * POST /api/admin/master-access { targetType: "team" | "judge", targetId: string }
 * Mints a 4-hour OC Master Key (`ocm_…`) allowing an authenticated OC admin to
 * directly open ANY team's `/portal` or ANY judge's `/judge` workspace.
 */
export const POST = route("admin-master-access", async (request) => {
  const auth = await requireAdmin(request, OC);
  if (!auth.ok) return auth.response;

  const body = await readJson(request, 2048);
  if (!body.ok) return body.response;
  const input = (body.body ?? {}) as { targetType?: string; targetId?: string };

  const targetType = input.targetType === "team" || input.targetType === "judge" ? input.targetType : null;
  const targetId = typeof input.targetId === "string" ? input.targetId.trim() : "";

  if (!targetType || !targetId) {
    return errorResponse(422, "Provide targetType ('team' or 'judge') and targetId.");
  }

  const token = mintOcMasterToken(targetType, targetId, auth.actor);
  const path = targetType === "team" ? `/portal#key=${encodeURIComponent(token)}` : `/judge#key=${encodeURIComponent(token)}`;

  await audit(auth.actor, "oc_master_access_minted", targetId, { targetType });

  return okResponse({
    targetType,
    targetId,
    token,
    url: path,
    expiresInSeconds: 60 * 60 * 4,
  });
});
