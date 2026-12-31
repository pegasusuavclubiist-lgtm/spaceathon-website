/**
 * OC Master Key access: allows an authenticated Organising Committee admin to
 * mint short-lived HMAC-signed master tokens (`ocm_…`) to inspect ANY team's
 * Participant Portal (`/portal`) or ANY judge's Judging Portal (`/judge`).
 */

import { createHmac } from "node:crypto";
import { safeEqual } from "./security";

export interface OcMasterPayload {
  type: "team" | "judge";
  targetId: string;
  actor: string;
  exp: number; // unix seconds
}

function masterSecret(): string {
  return (
    process.env.OC_MASTER_KEY?.trim() ||
    process.env.ADMIN_API_TOKEN?.trim() ||
    process.env.TEAM_SEED_SECRET?.trim() ||
    "kosmodrome-oc-master-fallback"
  );
}

function sign(encodedPayload: string): string {
  return createHmac("sha256", masterSecret())
    .update(`ocm-v1:${encodedPayload}`)
    .digest("base64url");
}

export function mintOcMasterToken(
  type: "team" | "judge",
  targetId: string,
  actor: string,
  ttlSeconds = 60 * 60 * 4, // 4 hours
): string {
  const payload: OcMasterPayload = {
    type,
    targetId,
    actor: actor.slice(0, 60),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = sign(encoded);
  return `ocm_${encoded}.${sig}`;
}

export function verifyOcMasterToken(
  token: string,
  expectedType: "team" | "judge",
): OcMasterPayload | null {
  if (!token.startsWith("ocm_")) return null;
  const rest = token.slice(4);
  const dot = rest.indexOf(".");
  if (dot <= 0) return null;
  const encoded = rest.slice(0, dot);
  const sig = rest.slice(dot + 1);
  if (!encoded || !sig) return null;

  const expectedSig = sign(encoded);
  if (!safeEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as OcMasterPayload;
    if (parsed.type !== expectedType) return null;
    if (!parsed.targetId || typeof parsed.exp !== "number") return null;
    if (Math.floor(Date.now() / 1000) > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
