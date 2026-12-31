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
    isLeader?: boolean;
    pledged: boolean;
    pledgeSignedAt?: string | null;
    finalDeclared: boolean;
    finalDeclarationSignedAt?: string | null;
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

function formatSignedTime(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return iso;
  }
}

export function SubmissionsFoldersPanel({ token, actor }: { token: string; actor: string }) {
  const { toast } = useToast();
  const [folders, setFolders] = useState<TeamFolder[]>([]);
  const [loading, setLoading] = useState(true);
  const [trackFilter, setTrackFilter] = useState<string>("all");
  const [declarationFilter, setDeclarationFilter] = useState<string>("all");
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
    const totalMembers = f.members.length;
    const pledgedCount = f.members.filter((m) => m.pledged).length;
    const finalCount = f.members.filter((m) => m.finalDeclared).length;

    if (declarationFilter === "all_pledged" && (totalMembers === 0 || pledgedCount < totalMembers)) {
      return false;
    }
    if (declarationFilter === "pledge_pending" && totalMembers > 0 && pledgedCount === totalMembers) {
      return false;
    }
    if (declarationFilter === "all_final" && (totalMembers === 0 || finalCount < totalMembers)) {
      return false;
    }

    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      f.teamCode.toLowerCase().includes(q) ||
      f.teamName.toLowerCase().includes(q) ||
      f.leaderEmail.toLowerCase().includes(q) ||
      f.members.some((m) => m.fullName.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)) ||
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
              Click any team folder to inspect member-by-member declaration signatures (Pre-T0 Pledge &amp; Final Declaration),
              checkpoints, repository, deliverables, AI telemetry, assigned judges, and 1-click OC Master Key entry.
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
            placeholder="Search by team code, name, member, email, or problem set…"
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
          <select
            value={declarationFilter}
            onChange={(e) => setDeclarationFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          >
            <option value="all">All Declaration Statuses</option>
            <option value="all_pledged">All Members Pledged ✓</option>
            <option value="pledge_pending">Pledge Pending</option>
            <option value="all_final">All Final Declared ✓</option>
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
            const totalMembers = folder.members.length;
            const pledgedCount = folder.members.filter((m) => m.pledged).length;
            const finalCount = folder.members.filter((m) => m.finalDeclared).length;
            const allPledged = totalMembers > 0 && pledgedCount === totalMembers;
            const allFinal = totalMembers > 0 && finalCount === totalMembers;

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
                    <Badge tone={allPledged ? "success" : pledgedCount > 0 ? "warning" : "neutral"}>
                      Pledge {pledgedCount}/{totalMembers}
                    </Badge>
                    {finalCount > 0 ? (
                      <Badge tone={allFinal ? "success" : "warning"}>
                        Final {finalCount}/{totalMembers}
                      </Badge>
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
                    {/* Dedicated Member Declaration Tracker */}
                    <div className="rounded-lg border border-border bg-surface p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-muted">
                          Member Declarations ({pledgedCount}/{totalMembers} Pledged · {finalCount}/{totalMembers} Final Signed)
                        </p>
                        <div className="flex items-center gap-1.5">
                          <Badge tone={allPledged ? "success" : "warning"}>
                            {allPledged ? "All Pledged ✓" : `${totalMembers - pledgedCount} Pledge Pending`}
                          </Badge>
                          <Badge tone={allFinal ? "success" : "neutral"}>
                            {allFinal ? "All Final Signed ✓" : `${totalMembers - finalCount} Final Pending`}
                          </Badge>
                        </div>
                      </div>

                      {folder.members.length === 0 ? (
                        <p className="mt-2 text-xs text-muted">No team members recorded.</p>
                      ) : (
                        <div className="mt-2.5 overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-border text-[0.65rem] font-mono uppercase text-muted">
                                <th className="py-1.5 pr-3">#</th>
                                <th className="py-1.5 pr-3">Member</th>
                                <th className="py-1.5 pr-3">Integrity Pledge (Pre-T0)</th>
                                <th className="py-1.5">Final Declaration</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border/60">
                              {folder.members.map((m) => (
                                <tr key={m.position}>
                                  <td className="py-2 pr-3 font-mono text-muted">{m.position}</td>
                                  <td className="py-2 pr-3">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-medium text-foreground">{m.fullName}</span>
                                      {m.isLeader ? <Badge tone="accent">Leader</Badge> : null}
                                    </div>
                                    <div className="font-mono text-[0.68rem] text-muted">{m.email}</div>
                                  </td>
                                  <td className="py-2 pr-3">
                                    {m.pledged ? (
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <Badge tone="success">Signed ✓</Badge>
                                        {m.pledgeSignedAt ? (
                                          <span className="font-mono text-[0.65rem] text-muted">
                                            {formatSignedTime(m.pledgeSignedAt)}
                                          </span>
                                        ) : null}
                                      </div>
                                    ) : (
                                      <Badge tone="danger">Not Signed</Badge>
                                    )}
                                  </td>
                                  <td className="py-2">
                                    {m.finalDeclared ? (
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <Badge tone="success">Signed ✓</Badge>
                                        {m.finalDeclarationSignedAt ? (
                                          <span className="font-mono text-[0.65rem] text-muted">
                                            {formatSignedTime(m.finalDeclarationSignedAt)}
                                          </span>
                                        ) : null}
                                      </div>
                                    ) : (
                                      <Badge tone="neutral">Pending</Badge>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 text-xs">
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
