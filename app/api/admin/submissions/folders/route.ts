import { requireAdmin } from "@/lib/admin";
import { JUDGING } from "@/lib/admin-routes";
import { okResponse } from "@/lib/http";
import { route } from "@/lib/route";
import { selectRows, signedDownloadUrl, SUBMISSIONS_BUCKET } from "@/lib/supabase";

interface TeamRow {
  id: string;
  team_code: string | null;
  team_name: string;
  track: string;
  leader_email: string;
  repo_url: string | null;
  grace_granted: boolean;
  disqualified: boolean;
  allotted_problem_group?: string | null;
  team_members?: Array<{
    position: number;
    full_name: string;
    email_key: string;
    pledge_signed_at: string | null;
    final_declaration_signed_at: string | null;
  }>;
}

interface SubItemRow {
  id: number;
  team_id: string;
  item: string;
  object_path: string;
  content_type: string;
  size_bytes: number;
  sha256: string;
  created_at: string;
}

interface CheckpointRow {
  team_id: string;
  number: number;
  note: string | null;
  status: string;
  submitted_at: string | null;
}

interface AssignmentRow {
  team_id: string;
  judge_id: string;
  stage: number;
  judges: { name: string; role: string } | null;
}

interface ScoreRow {
  team_id: string;
  judge_id: string;
  stage: number;
  total: number;
  submitted_at: string;
}

interface AiRow {
  team_id: string;
  overall_ai_percent: number;
  risk_level: string;
  undeclared_ai_suspected: boolean;
}

interface DownloadRow {
  team_id: string;
}

/**
 * GET /api/admin/submissions/folders?track=
 * Returns every verified team as an individual submission folder containing
 * their allotted problem set, repo link, member declaration statuses +
 * timestamps, checkpoints, uploaded deliverables (with fresh 10-min signed
 * download URLs), AI usage report, assigned judges, and scores.
 */
export const GET = route("admin-submissions-folders", async (request) => {
  const auth = await requireAdmin(request, JUDGING);
  if (!auth.ok) return auth.response;

  const track = new URL(request.url).searchParams.get("track");
  const teamFilter: Record<string, string> = {
    verification_status: "eq.verified",
    order: "team_code.asc",
    limit: "500",
    ...(track === "Beginner" || track === "Advanced" ? { track: `eq.${track}` } : {}),
  };

  let teams: TeamRow[] = [];
  try {
    const res = await selectRows<TeamRow>("teams", {
      ...teamFilter,
      select:
        "id,team_code,team_name,track,leader_email,repo_url,grace_granted,disqualified,allotted_problem_group,team_members(position,full_name,email_key,pledge_signed_at,final_declaration_signed_at)",
    });
    teams = res.rows;
  } catch {
    const res = await selectRows<TeamRow>("teams", {
      ...teamFilter,
      select:
        "id,team_code,team_name,track,leader_email,repo_url,grace_granted,disqualified,team_members(position,full_name,email_key,pledge_signed_at,final_declaration_signed_at)",
    });
    teams = res.rows;
  }

  if (teams.length === 0) {
    return okResponse({ folders: [] });
  }

  const [itemsRes, cpRes, assignRes, scoresRes, downloadsRes] = await Promise.all([
    selectRows<SubItemRow>("submission_items", {
      select: "id,team_id,item,object_path,content_type,size_bytes,sha256,created_at",
      order: "created_at.desc",
      limit: "2000",
    }).catch(() => ({ rows: [] as SubItemRow[] })),
    selectRows<CheckpointRow>("checkpoints", {
      select: "team_id,number,note,status,submitted_at",
      limit: "2000",
    }).catch(() => ({ rows: [] as CheckpointRow[] })),
    selectRows<AssignmentRow>("judge_assignments", {
      select: "team_id,judge_id,stage,judges(name,role)",
      limit: "2000",
    }).catch(() => ({ rows: [] as AssignmentRow[] })),
    selectRows<ScoreRow>("score_sheets", {
      select: "team_id,judge_id,stage,total,submitted_at",
      limit: "2000",
    }).catch(() => ({ rows: [] as ScoreRow[] })),
    selectRows<DownloadRow>("download_log", {
      select: "team_id",
      limit: "5000",
    }).catch(() => ({ rows: [] as DownloadRow[] })),
  ]);

  let aiRows: AiRow[] = [];
  try {
    const res = await selectRows<AiRow>("ai_usage_reports", {
      select: "team_id,overall_ai_percent,risk_level,undeclared_ai_suspected",
      limit: "1000",
    });
    aiRows = res.rows;
  } catch {
    /* optional table */
  }

  // Keep latest upload per (team_id, item)
  const latestItemByTeam = new Map<string, Map<string, SubItemRow>>();
  for (const row of itemsRes.rows) {
    let m = latestItemByTeam.get(row.team_id);
    if (!m) {
      m = new Map();
      latestItemByTeam.set(row.team_id, m);
    }
    if (!m.has(row.item)) m.set(row.item, row);
  }

  const cpByTeam = new Map<string, CheckpointRow[]>();
  for (const c of cpRes.rows) {
    const list = cpByTeam.get(c.team_id) ?? [];
    list.push(c);
    cpByTeam.set(c.team_id, list);
  }

  const assignByTeam = new Map<string, AssignmentRow[]>();
  for (const a of assignRes.rows) {
    const list = assignByTeam.get(a.team_id) ?? [];
    list.push(a);
    assignByTeam.set(a.team_id, list);
  }

  const scoreByTeam = new Map<string, ScoreRow[]>();
  for (const s of scoresRes.rows) {
    const list = scoreByTeam.get(s.team_id) ?? [];
    list.push(s);
    scoreByTeam.set(s.team_id, list);
  }

  const aiByTeam = new Map<string, AiRow>();
  for (const a of aiRows) aiByTeam.set(a.team_id, a);

  const downloadsByTeam = new Map<string, number>();
  for (const d of downloadsRes.rows) {
    downloadsByTeam.set(d.team_id, (downloadsByTeam.get(d.team_id) ?? 0) + 1);
  }

  const folders = await Promise.all(
    teams.map(async (t) => {
      const rawItems = Array.from(latestItemByTeam.get(t.id)?.values() ?? []);
      const files = await Promise.all(
        rawItems.map(async (i) => {
          let url: string | null = null;
          try {
            url = await signedDownloadUrl(i.object_path, 600, `${t.team_code ?? t.id}_${i.item}`, SUBMISSIONS_BUCKET);
          } catch {
            url = null;
          }
          return {
            item: i.item,
            contentType: i.content_type,
            size: i.size_bytes,
            sha256: i.sha256,
            uploadedAt: i.created_at,
            url,
          };
        }),
      );

      const members = (t.team_members ?? []).sort((a, b) => a.position - b.position);
      const ai = aiByTeam.get(t.id);

      return {
        id: t.id,
        teamCode: t.team_code ?? t.id,
        teamName: t.team_name,
        track: t.track,
        leaderEmail: t.leader_email,
        repoUrl: t.repo_url,
        graceGranted: t.grace_granted,
        disqualified: t.disqualified,
        allottedProblemGroup: t.allotted_problem_group ?? null,
        problemDownloads: downloadsByTeam.get(t.id) ?? 0,
        members: members.map((m) => ({
          position: m.position,
          fullName: m.full_name,
          email: m.email_key,
          isLeader: m.position === 1 || m.email_key.trim().toLowerCase() === t.leader_email.trim().toLowerCase(),
          pledged: Boolean(m.pledge_signed_at),
          pledgeSignedAt: m.pledge_signed_at,
          finalDeclared: Boolean(m.final_declaration_signed_at),
          finalDeclarationSignedAt: m.final_declaration_signed_at,
        })),
        checkpoints: (cpByTeam.get(t.id) ?? []).sort((a, b) => a.number - b.number),
        files,
        assignedJudges: (assignByTeam.get(t.id) ?? []).map((a) => ({
          judgeId: a.judge_id,
          judgeName: a.judges?.name ?? a.judge_id,
          role: a.judges?.role ?? "judge",
          stage: a.stage,
        })),
        scores: scoreByTeam.get(t.id) ?? [],
        aiUsage: ai
          ? {
              overallAiPercent: Number(ai.overall_ai_percent),
              riskLevel: ai.risk_level,
              undeclaredAiSuspected: Boolean(ai.undeclared_ai_suspected),
            }
          : null,
      };
    }),
  );

  return okResponse({ folders });
});
