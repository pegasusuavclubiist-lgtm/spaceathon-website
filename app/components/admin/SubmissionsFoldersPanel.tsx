"use client";

import { useCallback, useEffect, useState } from "react";
import { adminRequest } from "@/app/services/api";
import { useToast } from "../effects/ToastProvider";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";

interface TeamFolder {
  id: string;
  teamCode: string;
  teamName: string;
  track: string;
  leaderEmail: string;
  repoUrl: string | null;
  graceGranted: boolean;
  disqualified: boolean;
  allottedProblemGroup: string | null;
  problemDownloads: number;
  members: Array<{
    position: number;
    fullName: string;
    email: string;
    pledged: boolean;
    finalDeclared: boolean;
  }>;
  checkpoints: Array<{
    number: number;
    note: string | null;
    status: string;
    submitted_at: string | null;
  }>;
  files: Array<{
    item: string;
    contentType: string;
    size: number;
    sha256: string;
    uploadedAt: string;
    url: string | null;
  }>;
  assignedJudges: Array<{
    judgeId: string;
    judgeName: string;
    role: string;
    stage: number;
  }>;
  scores: Array<{
    judge_id: string;
    stage: number;
    total: number;
    submitted_at: string;
  }>;
  aiUsage: {
    overallAiPercent: number;
    riskLevel: string;
    undeclaredAiSuspected: boolean;
  } | null;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function SubmissionsFoldersPanel({ token, actor }: { token: string; actor: string }) {
  const { toast } = useToast();
  const [folders, setFolders] = useState<TeamFolder[]>([]);
  const [loading, setLoading] = useState(true);
  const [trackFilter, setTrackFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});
  const [openingMaster, setOpeningMaster] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const qs = trackFilter !== "all" ? `?track=${encodeURIComponent(trackFilter)}` : "";
    const res = await adminRequest<{ folders: TeamFolder[] }>(
      token,
      actor,
      "GET",
      `/api/admin/submissions/folders${qs}`,
    );
    setLoading(false);
    if (res.ok) setFolders(res.data.folders);
    else toast({ title: "Failed to load team folders", description: res.message, tone: "warning" });
  }, [token, actor, trackFilter, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openPortalAsOc(targetType: "team" | "judge", targetId: string, label: string) {
    setOpeningMaster(targetId);
    const res = await adminRequest<{ url: string }>(token, actor, "POST", "/api/admin/master-access", {
      targetType,
      targetId,
    });
    setOpeningMaster(null);
    if (!res.ok) {
      toast({ title: "OC Master Access failed", description: res.message, tone: "warning" });
      return;
    }
    toast({ title: `Opening ${label} with OC Master Key`, tone: "success" });
    window.open(res.data.url, "_blank", "noopener,noreferrer");
  }

  const filtered = folders.filter((f) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      f.teamCode.toLowerCase().includes(q) ||
      f.teamName.toLowerCase().includes(q) ||
      f.leaderEmail.toLowerCase().includes(q) ||
      (f.allottedProblemGroup ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge tone="primary">OC Master Key &amp; Folder Tracker</Badge>
            <h2 className="mt-2 text-xl font-semibold text-foreground">
              Individual Team Submission Folders ({filtered.length})
            </h2>
            <p className="mt-1 text-sm text-muted">
              Inspect every verified team like an individual folder — checkpoints, repository, deliverables,
              AI-usage telemetry, assigned judges, and 1-click OC Master Key entry into any team or judge portal.
            </p>
          </div>
          <Button type="button" size="sm" variant="secondary" onClick={() => void load()} disabled={loading}>
            Refresh Folders
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by team code, name, email, or problem set…"
            className="min-w-[240px] flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
          <select
            value={trackFilter}
            onChange={(e) => setTrackFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          >
            <option value="all">All Tracks</option>
            <option value="Beginner">Beginner Track</option>
            <option value="Advanced">Advanced Track</option>
          </select>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted">Loading team submission folders…</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted">No verified team folders match this filter yet.</p>
      ) : (
        <div className="space-y-3">
          {filtered.map((folder) => {
            const isOpen = Boolean(openIds[folder.id]);
            return (
              <div key={folder.id} className="rounded-xl border border-border bg-surface overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                  <button
                    type="button"
                    onClick={() => setOpenIds((prev) => ({ ...prev, [folder.id]: !prev[folder.id] }))}
                    className="flex flex-wrap items-center gap-2.5 text-left"
                  >
                    <span className="font-mono text-sm font-bold text-primary">
                      {isOpen ? "▾" : "▸"} [{folder.teamCode}]
                    </span>
                    <span className="font-semibold text-foreground">{folder.teamName}</span>
                    <Badge tone="primary">{folder.track}</Badge>
                    {folder.allottedProblemGroup ? (
                      <Badge tone="accent">{folder.allottedProblemGroup}</Badge>
                    ) : null}
                    <Badge tone={folder.files.length > 0 ? "success" : "neutral"}>
                      {folder.files.length} {folder.files.length === 1 ? "File" : "Files"}
                    </Badge>
                    <Badge tone={folder.checkpoints.length > 0 ? "success" : "neutral"}>
                      {folder.checkpoints.length}/3 Checkpoints
                    </Badge>
                    {folder.aiUsage ? (
                      <Badge tone={folder.aiUsage.undeclaredAiSuspected ? "danger" : "warning"}>
                        AI {folder.aiUsage.overallAiPercent}%
                      </Badge>
                    ) : null}
                  </button>

                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={openingMaster === folder.id}
                    onClick={() => void openPortalAsOc("team", folder.id, `Team ${folder.teamCode}`)}
                  >
                    {openingMaster === folder.id ? "Minting Key…" : "Open Team Portal (OC)"}
                  </Button>
                </div>

                {isOpen ? (
                  <div className="border-t border-border bg-background/50 p-4 sm:p-5 space-y-4">
                    <div className="grid gap-3 sm:grid-cols-3 text-xs">
                      <div className="rounded-lg border border-border bg-surface p-3">
                        <p className="font-mono text-[0.65rem] uppercase text-muted">Repository &amp; Problem</p>
                        <p className="mt-1 text-foreground">
                          Repo:{" "}
                          {folder.repoUrl ? (
                            <a
                              href={folder.repoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary underline"
                            >
                              {folder.repoUrl}
                            </a>
                          ) : (
                            <span className="text-muted">Not submitted yet</span>
                          )}
                        </p>
                        <p className="mt-1 text-muted">
                          Problem downloads: <strong className="text-foreground">{folder.problemDownloads}</strong>
                        </p>
                      </div>

                      <div className="rounded-lg border border-border bg-surface p-3">
                        <p className="font-mono text-[0.65rem] uppercase text-muted">Members &amp; Declarations</p>
                        <ul className="mt-1 space-y-1">
                          {folder.members.map((m) => (
                            <li key={m.position} className="text-foreground">
                              {m.fullName} — {m.pledged ? "Pledged ✓" : "No pledge"} ·{" "}
                              {m.finalDeclared ? "Final ✓" : "Final pending"}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-lg border border-border bg-surface p-3">
                        <p className="font-mono text-[0.65rem] uppercase text-muted">Assigned Judges &amp; Scores</p>
                        {folder.assignedJudges.length === 0 ? (
                          <p className="mt-1 text-muted">No judges assigned yet.</p>
                        ) : (
                          <ul className="mt-1 space-y-1.5">
                            {folder.assignedJudges.map((j) => {
                              const sc = folder.scores.find((s) => s.judge_id === j.judgeId && s.stage === j.stage);
                              return (
                                <li key={`${j.judgeId}-${j.stage}`} className="flex items-center justify-between gap-2">
                                  <span className="text-foreground">
                                    {j.judgeName} (S{j.stage}) {sc ? `— ${sc.total} pts` : "— pending"}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void openPortalAsOc("judge", j.judgeId, j.judgeName)}
                                    className="font-mono text-[0.65rem] text-primary hover:underline"
                                  >
                                    Judge View ↗
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    </div>

                    {/* Submitted Deliverables */}
                    <div>
                      <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-muted">
                        Uploaded Deliverables ({folder.files.length})
                      </p>
                      {folder.files.length === 0 ? (
                        <p className="mt-1 text-xs text-muted">No deliverables uploaded yet.</p>
                      ) : (
                        <ul className="mt-2 divide-y divide-border rounded-lg border border-border bg-surface">
                          {folder.files.map((file) => (
                            <li key={file.item} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                              <div>
                                <span className="font-mono font-semibold uppercase text-foreground">{file.item}</span>{" "}
                                <span className="text-muted">
                                  · {formatBytes(file.size)} · SHA-256 {file.sha256.slice(0, 10)}…
                                </span>
                              </div>
                              {file.url ? (
                                <a
                                  href={file.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono text-primary hover:underline"
                                >
                                  Download File ↗
                                </a>
                              ) : (
                                <span className="text-muted">Unavailable</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Checkpoints */}
                    {folder.checkpoints.length > 0 ? (
                      <div>
                        <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-muted">
                          Checkpoints Log
                        </p>
                        <div className="mt-2 grid gap-2 sm:grid-cols-3">
                          {folder.checkpoints.map((cp) => (
                            <div key={cp.number} className="rounded-lg border border-border bg-surface p-2.5 text-xs">
                              <p className="font-mono font-semibold text-primary">
                                CP {cp.number} · {cp.status}
                              </p>
                              <p className="mt-1 text-muted">{cp.note || "No note"}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
