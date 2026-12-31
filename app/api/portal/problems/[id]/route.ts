import { getConfig } from "@/lib/config";
import { decryptBuffer, isPdf, watermarkPdf } from "@/lib/crypto-files";
import { clientIpHash, errorResponse, okResponse } from "@/lib/http";
import { requireMember } from "@/lib/portal-auth";
import { route } from "@/lib/route";
import { teamSeedHex } from "@/lib/security";
import { getLiveSiteContent } from "@/lib/site-content";
import {
  downloadObject,
  insertRow,
  PROBLEMS_BUCKET,
  selectRows,
  signedDownloadUrl,
} from "@/lib/supabase";
import { injectCanary, isCsv, isWatermarkableText, watermarkText } from "@/lib/watermark";

const MAX_INLINE_BYTES = 25 * 1024 * 1024;

interface ProblemFileRow {
  id: string;
  name: string;
  content_type: string;
  object_path: string;
  size_bytes: number;
  encrypted?: boolean;
  enc_iv?: string | null;
  enc_tag?: string | null;
  problem_group?: string | null;
}

/**
 * GET /api/portal/problems/{id}
 * Enforces admin release + clock sync + team allotment, decrypts AES-256-GCM
 * files in memory, injects the team's unique watermark (text, CSV canary, or
 * PDF watermark), logs every download, and streams with Cache-Control: no-store.
 */
export const GET = route<{ id: string }>("portal-problem-file", async (request, context) => {
  const auth = await requireMember(request);
  if (!auth.ok) return auth.response;
  const { member } = auth;
  const config = getConfig();
  const content = await getLiveSiteContent();

  const release = content.problemRelease;
  const eventStartISO = content.general.eventStartISO ?? config.eventStart?.toISOString() ?? null;
  const clockReached = eventStartISO ? Date.now() >= new Date(eventStartISO).getTime() : false;

  if (!member.ocMasterAccess) {
    if (!release.released) {
      return errorResponse(403, "Problem statements have not been released by the Organising Committee yet.");
    }
    if (release.syncWithClock && !clockReached) {
      return errorResponse(403, "Problem statements unlock at kickoff (T0).");
    }
    if (!member.pledgeSignedAt) {
      return errorResponse(403, "Sign the Integrity Declaration first.");
    }
  }

  const { id } = await context.params;
  if (!/^prob_[0-9a-f]{20}$/.test(id)) return errorResponse(404, "File not found.");

  let file: ProblemFileRow | undefined;
  try {
    const { rows } = await selectRows<ProblemFileRow>("problem_files", {
      select: "id,name,content_type,object_path,size_bytes,encrypted,enc_iv,enc_tag,problem_group",
      id: `eq.${id}`,
      track: `eq.${member.team.track}`,
      active: "eq.true",
    });
    file = rows[0];
  } catch {
    const { rows } = await selectRows<ProblemFileRow>("problem_files", {
      select: "id,name,content_type,object_path,size_bytes",
      id: `eq.${id}`,
      track: `eq.${member.team.track}`,
      active: "eq.true",
    });
    file = rows[0];
  }
  if (!file) return errorResponse(404, "File not found.");

  // Enforce per-team random allotment
  if (
    !member.ocMasterAccess &&
    file.problem_group &&
    member.team.allottedProblemGroup &&
    file.problem_group !== member.team.allottedProblemGroup
  ) {
    return errorResponse(403, "This problem statement is not allotted to your team.");
  }

  const inline = file.size_bytes <= MAX_INLINE_BYTES;
  const text = inline && isWatermarkableText(file.content_type, file.name);
  const csv = inline && isCsv(file.content_type, file.name);
  const pdf = inline && isPdf(file.content_type, file.name);
  const isEncrypted = Boolean(file.encrypted && file.enc_iv && file.enc_tag);
  const watermarked = text || csv || pdf;

  await insertRow(
    "download_log",
    {
      team_id: member.team.id,
      member_pos: member.position,
      file_id: file.id,
      ip_hash: clientIpHash(request),
      watermarked,
    },
    "id",
  );

  // Decrypt + watermark inline whenever encrypted OR watermarkable
  if (isEncrypted || text || csv || pdf) {
    const rawBytes = await downloadObject(PROBLEMS_BUCKET, file.object_path);
    const plainBytes: Uint8Array = isEncrypted
      ? decryptBuffer(rawBytes, file.enc_iv!, file.enc_tag!)
      : rawBytes;

    const safeFileName = file.name.replace(/[^\w.-]/g, "_");
    const teamSeed = teamSeedHex(member.team.id, config.teamSeedSecret);

    if (text || csv) {
      const original = new TextDecoder().decode(plainBytes);
      const outText = text
        ? watermarkText(original, member.team.code, file.name)
        : injectCanary(original, teamSeed).content;
      return new Response(outText, {
        headers: {
          "Content-Type": `${file.content_type.split(";")[0] || "text/plain"}; charset=utf-8`,
          "Content-Disposition": `attachment; filename="${safeFileName}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const finalBytes = pdf
      ? watermarkPdf(plainBytes, member.team.code, teamSeed)
      : Buffer.from(plainBytes);

    return new Response(new Uint8Array(finalBytes), {
      headers: {
        "Content-Type": file.content_type || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeFileName}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const url = await signedDownloadUrl(file.object_path, 60, file.name, PROBLEMS_BUCKET);
  return okResponse({ url, expiresIn: 60, watermarked: false });
});
