/**
 * Judge / Grand Jury authentication: `Authorization: Bearer kmj_…`, only the
 * hash is stored. Also supports OC Master Key tokens (`ocm_…`) minted from
 * `/admin` so the Organising Committee can inspect any judge's exact portal.
 */

import { clientIpHash, errorResponse, tooManyRequests } from "./http";
import { verifyOcMasterToken } from "./oc-master";
import { rateLimit } from "./rate-limit";
import { sha256Hex } from "./security";
import { selectRows } from "./supabase";

export type JudgeRole = "judge" | "chair" | "moderator" | "grand_jury";

export interface Judge {
  id: string;
  name: string;
  role: JudgeRole;
  tracks: string[];
  ocMasterAccess?: boolean;
}

export type JudgeAuth = { ok: true; judge: Judge } | { ok: false; response: Response };

export async function requireJudge(
  request: Request,
  allowed: readonly JudgeRole[] = ["judge", "chair", "moderator", "grand_jury"],
): Promise<JudgeAuth> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";

  const fail = async (): Promise<JudgeAuth> => {
    const limit = await rateLimit("portalFailure", clientIpHash(request));
    if (!limit.allowed) return { ok: false, response: tooManyRequests(limit.retryAfter) };
    return { ok: false, response: errorResponse(401, "Your judge key is not valid.") };
  };

  // OC Master Key path (`ocm_…`)
  const master = verifyOcMasterToken(token, "judge");
  if (master) {
    const { rows } = await selectRows<{ id: string; name: string; role: JudgeRole; tracks: string[] }>("judges", {
      select: "id,name,role,tracks",
      id: `eq.${master.targetId}`,
    });
    const row = rows[0];
    if (!row) return { ok: false, response: errorResponse(404, "Target judge not found.") };
    if (!allowed.includes(row.role)) return { ok: false, response: errorResponse(403, "That judge role cannot do this.") };
    return {
      ok: true,
      judge: { ...row, name: `${row.name} [OC Master: ${master.actor}]`, ocMasterAccess: true },
    };
  }

  if (!/^kmj_[\w-]{20,80}$/.test(token)) return fail();
  const { rows } = await selectRows<{ id: string; name: string; role: JudgeRole; tracks: string[] }>("judges", {
    select: "id,name,role,tracks",
    token_hash: `eq.${sha256Hex(token)}`,
    active: "eq.true",
  });
  const row = rows[0];
  if (!row) return fail();
  if (!allowed.includes(row.role)) return { ok: false, response: errorResponse(403, "Your role cannot do this.") };
  return { ok: true, judge: row };
}
