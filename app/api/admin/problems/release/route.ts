import { randomInt } from "node:crypto";
import type { ProblemReleaseConfig } from "@/app/content/site-content-types";
import { requireAdmin } from "@/lib/admin";
import { OC } from "@/lib/admin-routes";
import { audit } from "@/lib/audit";
import { getConfig } from "@/lib/config";
import { errorResponse, okResponse, readJson } from "@/lib/http";
import { appendLedger } from "@/lib/ledger";
import { mailConfigured, sendMailBatch, type MailMessage } from "@/lib/mailer";
import { route } from "@/lib/route";
import { getLiveSiteContent } from "@/lib/site-content";
import { selectRows, updateRows, upsertRow } from "@/lib/supabase";

interface TeamRow {
  id: string;
  team_code: string | null;
  team_name: string;
  track: string;
  leader_email: string;
  allotted_problem_group?: string | null;
  team_members?: Array<{ full_name: string; email_key: string }>;
}

interface ProblemRow {
  id: string;
  track: string;
  kind: string;
  name: string;
  active: boolean;
  encrypted?: boolean;
  problem_group?: string | null;
  description?: string | null;
  size_bytes: number;
  sha256: string;
  created_at: string;
}

function cryptoShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function fetchProblemFiles(): Promise<ProblemRow[]> {
  try {
    const { rows } = await selectRows<ProblemRow>("problem_files", {
      select: "id,track,kind,name,active,encrypted,problem_group,description,size_bytes,sha256,created_at",
      order: "created_at.desc",
    });
    return rows;
  } catch {
    const { rows } = await selectRows<ProblemRow>("problem_files", {
      select: "id,track,kind,name,active,size_bytes,sha256,created_at",
      order: "created_at.desc",
    });
    return rows;
  }
}

async function fetchVerifiedTeams(): Promise<TeamRow[]> {
  try {
    const { rows } = await selectRows<TeamRow>("teams", {
      select: "id,team_code,team_name,track,leader_email,allotted_problem_group,team_members(full_name,email_key)",
      verification_status: "eq.verified",
      disqualified: "eq.false",
      order: "team_code.asc",
      limit: "500",
    });
    return rows;
  } catch {
    const { rows } = await selectRows<TeamRow>("teams", {
      select: "id,team_code,team_name,track,leader_email,team_members(full_name,email_key)",
      verification_status: "eq.verified",
      disqualified: "eq.false",
      order: "team_code.asc",
      limit: "500",
    });
    return rows;
  }
}

async function allotProblemsRandomly(
  teams: TeamRow[],
  files: ProblemRow[],
  forceReallot = false,
): Promise<{ allottedCount: number; groupsByTrack: Record<string, string[]> }> {
  const groupsByTrack: Record<string, string[]> = { Beginner: [], Advanced: [] };
  for (const f of files) {
    if (!f.active || !f.problem_group) continue;
    const list = groupsByTrack[f.track] ?? [];
    if (!list.includes(f.problem_group)) list.push(f.problem_group);
    groupsByTrack[f.track] = list;
  }

  let allottedCount = 0;
  for (const track of ["Beginner", "Advanced"]) {
    const groups = groupsByTrack[track] ?? [];
    if (groups.length === 0) continue;
    const eligible = teams.filter(
      (t) => t.track === track && (forceReallot || !t.allotted_problem_group),
    );
    const shuffledTeams = cryptoShuffle(eligible);
    const shuffledGroups = cryptoShuffle(groups);
    const nowIso = new Date().toISOString();

    for (let i = 0; i < shuffledTeams.length; i++) {
      const team = shuffledTeams[i];
      const assignedGroup = shuffledGroups[i % shuffledGroups.length];
      await updateRows("teams", { id: `eq.${team.id}` }, {
        allotted_problem_group: assignedGroup,
        allotted_at: nowIso,
      });
      team.allotted_problem_group = assignedGroup;
      allottedCount += 1;
    }
  }
  return { allottedCount, groupsByTrack };
}

/** GET /api/admin/problems/release — Current encrypted vault & clock-synced release status. */
export const GET = route("admin-problems-release-get", async (request) => {
  const auth = await requireAdmin(request, OC);
  if (!auth.ok) return auth.response;

  const [content, files, teams] = await Promise.all([
    getLiveSiteContent(),
    fetchProblemFiles(),
    fetchVerifiedTeams(),
  ]);
  const config = getConfig();
  const eventStartISO = content.general.eventStartISO ?? config.eventStart?.toISOString() ?? null;
  const clockReached = eventStartISO ? Date.now() >= new Date(eventStartISO).getTime() : false;

  return okResponse({
    release: content.problemRelease,
    eventStartISO,
    clockReached,
    mailConfigured: mailConfigured(),
    files,
    stats: {
      verifiedTeams: teams.length,
      allottedTeams: teams.filter((t) => Boolean(t.allotted_problem_group)).length,
      beginnerTeams: teams.filter((t) => t.track === "Beginner").length,
      advancedTeams: teams.filter((t) => t.track === "Advanced").length,
    },
    teams: teams.map((t) => ({
      id: t.id,
      teamCode: t.team_code,
      teamName: t.team_name,
      track: t.track,
      allottedProblemGroup: t.allotted_problem_group ?? null,
    })),
  });
});

/**
 * POST /api/admin/problems/release
 * Actions:
 *  - "allot": randomly allot active problem groups to verified teams per track
 *  - "release": release problem statements (auto-allotting any unassigned teams
 *               and optionally emailing every verified team via Resend Batch API)
 *  - "hide": re-seal/hide problem statements from the Team Portal
 *  - "toggle_clock_sync": toggle whether T0 kickoff clock must also be reached
 */
export const POST = route("admin-problems-release-post", async (request) => {
  const auth = await requireAdmin(request, OC);
  if (!auth.ok) return auth.response;

  const body = await readJson(request, 8192);
  if (!body.ok) return body.response;
  const input = (body.body ?? {}) as {
    action?: string;
    forceReallot?: boolean;
    notifyTeams?: boolean;
    syncWithClock?: boolean;
    releaseNote?: string;
  };

  const content = await getLiveSiteContent();
  const current = content.problemRelease;
  const [files, teams] = await Promise.all([fetchProblemFiles(), fetchVerifiedTeams()]);

  if (input.action === "allot") {
    const result = await allotProblemsRandomly(teams, files, Boolean(input.forceReallot));
    await audit(auth.actor, "problems_randomly_allotted", "all", result);
    return okResponse({
      action: "allot",
      allottedCount: result.allottedCount,
      groupsByTrack: result.groupsByTrack,
    });
  }

  if (input.action === "hide") {
    const next: ProblemReleaseConfig = {
      ...current,
      released: false,
      releasedAt: null,
      releasedBy: null,
    };
    await upsertRow(
      "site_content",
      { section: "problemRelease", data: next, updated_by: auth.actor, updated_at: new Date().toISOString() },
      "section",
      "section",
    );
    await audit(auth.actor, "problems_hidden", "problemRelease", {});
    return okResponse({ action: "hide", release: next });
  }

  if (input.action === "toggle_clock_sync") {
    const next: ProblemReleaseConfig = {
      ...current,
      syncWithClock: typeof input.syncWithClock === "boolean" ? input.syncWithClock : !current.syncWithClock,
    };
    await upsertRow(
      "site_content",
      { section: "problemRelease", data: next, updated_by: auth.actor, updated_at: new Date().toISOString() },
      "section",
      "section",
    );
    await audit(auth.actor, "problems_clock_sync_toggled", "problemRelease", { syncWithClock: next.syncWithClock });
    return okResponse({ action: "toggle_clock_sync", release: next });
  }

  if (input.action === "release") {
    const allotResult = await allotProblemsRandomly(teams, files, false);
    const next: ProblemReleaseConfig = {
      released: true,
      releasedAt: new Date().toISOString(),
      releasedBy: auth.actor,
      syncWithClock: typeof input.syncWithClock === "boolean" ? input.syncWithClock : current.syncWithClock,
      releaseNote: typeof input.releaseNote === "string" ? input.releaseNote.trim().slice(0, 500) : current.releaseNote,
    };

    await upsertRow(
      "site_content",
      { section: "problemRelease", data: next, updated_by: auth.actor, updated_at: new Date().toISOString() },
      "section",
      "section",
    );
    await audit(auth.actor, "problems_released", "problemRelease", {
      syncWithClock: next.syncWithClock,
      allottedCount: allotResult.allottedCount,
    });
    await appendLedger("problems_released", "all", {
      releasedBy: auth.actor,
      releasedAt: next.releasedAt,
      syncWithClock: next.syncWithClock,
    });

    let emailsSent = 0;
    let emailsFailed = 0;
    const shouldNotify = input.notifyTeams !== false;

    if (shouldNotify && mailConfigured()) {
      const siteUrl = getConfig().siteUrl || "https://kosmodrome.dhanakiist.org";
      const sentSet = new Set<string>();
      const batchMessages: MailMessage[] = [];

      for (const team of teams) {
        const recipients = new Set<string>();
        if (team.leader_email) recipients.add(team.leader_email.trim().toLowerCase());
        for (const m of team.team_members ?? []) {
          if (m.email_key) recipients.add(m.email_key.trim().toLowerCase());
        }
        const groupLabel = team.allotted_problem_group
          ? `Assigned Problem Set: ${team.allotted_problem_group}\n`
          : "";
        const subject = `[Kosmodrome 2027] Problem Statements Released — Team ${team.team_code ?? team.team_name}`;
        const bodyText =
          `Hello Team ${team.team_name} (${team.team_code ?? "Verified"}),\n\n` +
          `Your official encrypted problem statement for the ${team.track} Track is now LIVE on the Kosmodrome 2027 Participant Portal!\n` +
          groupLabel +
          (next.releaseNote ? `\nOrganising Committee Note:\n${next.releaseNote}\n` : "") +
          `\nHow to access your problem statement:\n` +
          `1. Open ${siteUrl}/portal and sign in with your personal portal key (kmp_…).\n` +
          `2. Ensure you have signed the Integrity Pledge in the Overview tab.\n` +
          `3. Go to the Problems tab to download your uniquely watermarked problem statement & datasets.\n` +
          `4. Follow the step-by-step checkpoint (T+12, T+24, T+36) and submission (T+40 to T+48) schedule right inside the portal.\n\n` +
          `Reminder: Every download is watermarked and logged to your team. Do not share problem statements outside your team.\n\n` +
          `Best of luck for the next 48 hours!\n` +
          `Organising Committee — Kosmodrome 2027 | Dhanak 2K27, IIST`;

        for (const email of recipients) {
          if (!email || sentSet.has(email)) continue;
          sentSet.add(email);
          batchMessages.push({ to: email, subject, text: bodyText });
        }
      }

      const batchRes = await sendMailBatch(batchMessages);
      emailsSent = batchRes.sent;
      emailsFailed = batchRes.failed;
    }

    return okResponse({
      action: "release",
      release: next,
      allottedCount: allotResult.allottedCount,
      emailsSent,
      emailsFailed,
      mailConfigured: mailConfigured(),
    });
  }

  return errorResponse(422, "Unknown action. Use allot, release, hide, or toggle_clock_sync.");
});
