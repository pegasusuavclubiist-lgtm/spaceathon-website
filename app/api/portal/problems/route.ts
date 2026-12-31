import { getConfig } from "@/lib/config";
import { errorResponse, okResponse } from "@/lib/http";
import { requireMember } from "@/lib/portal-auth";
import { route } from "@/lib/route";
import { teamSeedHex } from "@/lib/security";
import { getLiveSiteContent } from "@/lib/site-content";
import { selectRows } from "@/lib/supabase";

export const dynamic = "force-dynamic";

interface ProblemFileRow {
  id: string;
  kind: string;
  name: string;
  content_type: string;
  size_bytes: number;
  sha256: string;
  encrypted?: boolean;
  problem_group?: string | null;
  description?: string | null;
}

/**
 * GET /api/portal/problems
 * Statements and datasets stay hidden until the Admin explicitly presses
 * Release (and, when syncWithClock is enabled, until the T0 kickoff clock is
 * reached). Teams only see files matching their randomly allotted problem group
 * plus any shared track files.
 */
export const GET = route("portal-problems", async (request) => {
  const auth = await requireMember(request);
  if (!auth.ok) return auth.response;
  const { member } = auth;
  const config = getConfig();
  const content = await getLiveSiteContent();

  const release = content.problemRelease;
  const eventStartISO = content.general.eventStartISO ?? config.eventStart?.toISOString() ?? null;
  const clockReached = eventStartISO ? Date.now() >= new Date(eventStartISO).getTime() : false;

  // OC Master Access can always preview even before release
  if (!member.ocMasterAccess) {
    if (!release.released) {
      return errorResponse(
        403,
        "Problem statements are currently sealed & encrypted. They will unlock here as soon as the Organising Committee releases them at kickoff.",
      );
    }
    if (release.syncWithClock && !clockReached) {
      return errorResponse(
        403,
        `Problem statements are armed and synced to the kickoff clock (${eventStartISO ?? "T0"}). They will unlock automatically when the countdown hits zero.`,
      );
    }
    if (!member.pledgeSignedAt) {
      return errorResponse(403, "Sign the Integrity Declaration in the Overview tab to unlock your problem statement.");
    }
  }

  let rows: ProblemFileRow[] = [];
  try {
    const res = await selectRows<ProblemFileRow>("problem_files", {
      select: "id,kind,name,content_type,size_bytes,sha256,encrypted,problem_group,description",
      track: `eq.${member.team.track}`,
      active: "eq.true",
      order: "kind.asc,name.asc",
    });
    rows = res.rows;
  } catch {
    const res = await selectRows<ProblemFileRow>("problem_files", {
      select: "id,kind,name,content_type,size_bytes,sha256",
      track: `eq.${member.team.track}`,
      active: "eq.true",
      order: "kind.asc,name.asc",
    });
    rows = res.rows;
  }

  const allotted = member.team.allottedProblemGroup ?? null;
  const visible = rows.filter((f) => {
    if (!f.problem_group) return true; // shared across all teams in the track
    if (!allotted) return true; // fallback if allotment hasn't run yet
    return f.problem_group === allotted;
  });

  return okResponse({
    track: member.team.track,
    seed: teamSeedHex(member.team.id, config.teamSeedSecret).slice(0, 8),
    allottedProblemGroup: allotted,
    releasedAt: release.releasedAt,
    releaseNote: release.releaseNote || null,
    eventStartISO,
    files: visible.map((f) => ({
      id: f.id,
      kind: f.kind,
      name: f.name,
      contentType: f.content_type,
      size: f.size_bytes,
      sha256: f.sha256,
      encrypted: Boolean(f.encrypted),
      problemGroup: f.problem_group ?? null,
      description: f.description ?? null,
    })),
  });
});
