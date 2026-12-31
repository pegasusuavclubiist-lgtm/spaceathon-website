"use client";

import { useCallback, useEffect, useState } from "react";
import type { ProblemReleaseConfig } from "@/app/content/site-content-types";
import { adminRequest } from "@/app/services/api";
import { useToast } from "../effects/ToastProvider";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Button3D } from "../ui/Button3D";

interface ProblemFileRow {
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

interface ReleasePayload {
  release: ProblemReleaseConfig;
  eventStartISO: string | null;
  clockReached: boolean;
  mailConfigured: boolean;
  files: ProblemFileRow[];
  stats: {
    verifiedTeams: number;
    allottedTeams: number;
    beginnerTeams: number;
    advancedTeams: number;
  };
  teams: Array<{
    id: string;
    teamCode: string | null;
    teamName: string;
    track: string;
    allottedProblemGroup: string | null;
  }>;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function ProblemsVaultPanel({ token, actor }: { token: string; actor: string }) {
  const { toast } = useToast();
  const [data, setData] = useState<ReleasePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Upload form state
  const [track, setTrack] = useState<"Beginner" | "Advanced">("Beginner");
  const [kind, setKind] = useState<"statement" | "dataset" | "starter" | "other">("statement");
  const [problemGroup, setProblemGroup] = useState("Set A");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);

  // Release form state
  const [releaseNote, setReleaseNote] = useState("");
  const [notifyTeams, setNotifyTeams] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await adminRequest<ReleasePayload>(token, actor, "GET", "/api/admin/problems/release");
    setLoading(false);
    if (res.ok) {
      setData(res.data);
      setReleaseNote(res.data.release.releaseNote || "");
    } else {
      toast({ title: "Failed to load problem vault", description: res.message, tone: "warning" });
    }
  }, [token, actor, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      toast({ title: "Select a file first", tone: "warning" });
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("track", track);
      form.append("kind", kind);
      form.append("name", name.trim() || file.name);
      form.append("problemGroup", problemGroup.trim());
      form.append("description", description.trim());

      const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
      if (actor.trim()) headers["X-Admin-Actor"] = actor.trim();

      const res = await fetch("/api/admin/problems/upload", {
        method: "POST",
        headers,
        body: form,
      });
      const json = (await res.json().catch(() => null)) as {
        error?: { message?: string };
        data?: { name?: string };
      } | null;

      if (!res.ok) {
        toast({ title: "Encrypted upload failed", description: json?.error?.message || `HTTP ${res.status}`, tone: "warning" });
      } else {
        toast({
          title: "Encrypted & stored in vault",
          description: `${json?.data?.name ?? file.name} is AES-256-GCM encrypted and hidden until Release.`,
          tone: "success",
        });
        setName("");
        setDescription("");
        setFile(null);
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function runAction(
    action: "allot" | "release" | "hide" | "toggle_clock_sync",
    extra: Record<string, unknown> = {},
  ) {
    setBusy(true);
    const res = await adminRequest<Record<string, unknown>>(
      token,
      actor,
      "POST",
      "/api/admin/problems/release",
      { action, ...extra },
    );
    setBusy(false);
    if (!res.ok) {
      toast({ title: "Action failed", description: res.message, tone: "warning" });
      return;
    }
    if (action === "allot") {
      toast({
        title: "Random allotment complete",
        description: `Allotted problem sets to ${String(res.data.allottedCount ?? 0)} verified team(s).`,
        tone: "success",
      });
    } else if (action === "release") {
      toast({
        title: "Problem statements released!",
        description: `Allotted ${String(res.data.allottedCount ?? 0)} team(s) · Emails sent: ${String(res.data.emailsSent ?? 0)}.`,
        tone: "success",
      });
    } else if (action === "hide") {
      toast({ title: "Problem statements re-sealed & hidden", tone: "primary" });
    } else {
      toast({ title: "Clock sync setting updated", tone: "primary" });
    }
    await load();
  }

  async function toggleFileActive(f: ProblemFileRow) {
    const res = await adminRequest(token, actor, "PATCH", `/api/admin/problems/${f.id}`, {
      active: !f.active,
    });
    if (res.ok) {
      toast({ title: f.active ? "File retired" : "File re-activated", tone: "primary" });
      await load();
    } else {
      toast({ title: "Update failed", description: res.message, tone: "warning" });
    }
  }

  if (loading && !data) {
    return <p className="text-sm text-muted">Loading encrypted problem vault…</p>;
  }

  const release = data?.release;

  return (
    <div className="space-y-6">
      {/* Release & Clock Sync Control Card */}
      <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={release?.released ? "success" : "warning"}>
                {release?.released ? "RELEASED TO PORTAL" : "SEALED & HIDDEN"}
              </Badge>
              <Badge tone={release?.syncWithClock ? "primary" : "neutral"}>
                {release?.syncWithClock ? "Synced with T0 Clock" : "Manual Override (Clock Ignored)"}
              </Badge>
              {data?.clockReached ? (
                <Badge tone="success">T0 Clock Reached</Badge>
              ) : (
                <Badge tone="neutral">Before T0 ({data?.eventStartISO ?? "16 Jan 2027, 10:00 IST"})</Badge>
              )}
            </div>
            <h2 className="mt-3 text-xl font-semibold text-foreground">
              Encrypted Problem Vault &amp; Release Control
            </h2>
            <p className="mt-1 text-sm text-muted">
              Uploaded files are <strong>AES-256-GCM encrypted</strong> before storage and stay completely hidden
              from teams until you press <strong>Release Problem Statements</strong>. Downloads are automatically
              watermarked per team.
            </p>
          </div>
          <Button type="button" size="sm" variant="secondary" onClick={() => void load()} disabled={busy}>
            Refresh
          </Button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-border bg-background/70 p-3">
            <p className="font-mono text-[0.65rem] uppercase text-muted">Verified Teams</p>
            <p className="mt-1 text-xl font-semibold text-foreground">{data?.stats.verifiedTeams ?? 0}</p>
          </div>
          <div className="rounded-lg border border-border bg-background/70 p-3">
            <p className="font-mono text-[0.65rem] uppercase text-muted">Randomly Allotted</p>
            <p className="mt-1 text-xl font-semibold text-foreground">{data?.stats.allottedTeams ?? 0}</p>
          </div>
          <div className="rounded-lg border border-border bg-background/70 p-3">
            <p className="font-mono text-[0.65rem] uppercase text-muted">Uploaded Files</p>
            <p className="mt-1 text-xl font-semibold text-foreground">{data?.files.length ?? 0}</p>
          </div>
          <div className="rounded-lg border border-border bg-background/70 p-3">
            <p className="font-mono text-[0.65rem] uppercase text-muted">Email Alerts</p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {data?.mailConfigured ? "Ready (Resend)" : "Manual / Not configured"}
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-3 rounded-lg border border-border bg-background/50 p-4">
          <div>
            <label className="block text-xs font-medium text-foreground">
              Release Note (shown on Team Portal &amp; included in release email)
            </label>
            <input
              type="text"
              value={releaseNote}
              onChange={(e) => setReleaseNote(e.target.value)}
              placeholder="e.g. Kickoff is live! Download your allotted problem statement and attend the 10:00 IST briefing."
              className="mt-1.5 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={notifyTeams}
                onChange={(e) => setNotifyTeams(e.target.checked)}
              />
              <span>Email all verified teams immediately upon release</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(release?.syncWithClock)}
                onChange={() => void runAction("toggle_clock_sync")}
                disabled={busy}
              />
              <span>Require T0 clock to be reached before teams can download</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => void runAction("allot", { forceReallot: false })}
            >
              Randomly Allot Unassigned Teams
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                if (window.confirm("Re-shuffle and randomly re-allot problem sets for ALL verified teams?")) {
                  void runAction("allot", { forceReallot: true });
                }
              }}
            >
              Re-Shuffle All Allotments
            </Button>
            {!release?.released ? (
              <Button3D
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      "Release encrypted problem statements to verified teams now" +
                        (notifyTeams ? " and send email alerts to all verified teams?" : "?"),
                    )
                  ) {
                    void runAction("release", {
                      notifyTeams,
                      releaseNote,
                      syncWithClock: release?.syncWithClock ?? true,
                    });
                  }
                }}
              >
                Release Problem Statements
              </Button3D>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Hide/re-seal problem statements from the Team Portal?")) {
                    void runAction("hide");
                  }
                }}
              >
                Hide / Re-Seal Problems
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Upload Encrypted Problem Statement Form */}
      <form onSubmit={handleUpload} className="rounded-xl border border-border bg-surface p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-foreground">Upload Encrypted Problem Statement / Dataset</h3>
          <p className="text-xs text-muted">
            Assign a <strong>Problem Set / Group</strong> (e.g., <code>Set A</code>, <code>Set B</code>) for random
            allotment across teams, or leave blank for files shared with everyone in the track.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-foreground">Track</label>
            <select
              value={track}
              onChange={(e) => setTrack(e.target.value as "Beginner" | "Advanced")}
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            >
              <option value="Beginner">Beginner</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground">File Kind</label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as "statement" | "dataset" | "starter" | "other")}
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            >
              <option value="statement">Problem Statement</option>
              <option value="dataset">Dataset (CSV/Data)</option>
              <option value="starter">Starter Code</option>
              <option value="other">Other Resource</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground">Problem Set / Group (Random Allotment)</label>
            <input
              type="text"
              value={problemGroup}
              onChange={(e) => setProblemGroup(e.target.value)}
              placeholder="Set A (or blank for shared)"
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground">Display File Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Auto-filled from file"
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-foreground">Short Description (optional)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Orbital debris trajectory estimation — includes training telemetry CSV"
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground">Select File (PDF, MD, TXT, CSV, ZIP — max 20 MB)</label>
            <input
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground"
            />
          </div>
        </div>

        <Button3D type="submit" size="sm" disabled={busy || !file}>
          {busy ? "Encrypting & Uploading…" : "Encrypt (AES-256) & Upload to Vault"}
        </Button3D>
      </form>

      {/* Vault File List */}
      <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <h3 className="text-lg font-semibold text-foreground">Vault Files ({data?.files.length ?? 0})</h3>
        {!data?.files.length ? (
          <p className="mt-2 text-sm text-muted">No problem files uploaded yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
            {data.files.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">{f.name}</span>
                    <Badge tone="primary">{f.track}</Badge>
                    <Badge tone="neutral">{f.kind}</Badge>
                    {f.problem_group ? <Badge tone="accent">{f.problem_group}</Badge> : <Badge tone="neutral">Shared</Badge>}
                    {f.encrypted ? <Badge tone="success">AES-256 Encrypted</Badge> : null}
                    {!f.active ? <Badge tone="danger">Retired</Badge> : null}
                  </div>
                  <p className="mt-1 font-mono text-[0.7rem] text-muted">
                    {formatBytes(f.size_bytes)} · SHA-256 {f.sha256.slice(0, 14)}…
                  </p>
                </div>
                <Button type="button" size="sm" variant="ghost" onClick={() => void toggleFileActive(f)}>
                  {f.active ? "Retire" : "Restore"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Team Allotment Overview */}
      {data?.teams && data.teams.length > 0 ? (
        <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
          <h3 className="text-lg font-semibold text-foreground">
            Team Random Allotment Table ({data.teams.length} Verified Teams)
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border font-mono text-[0.65rem] uppercase text-muted">
                  <th className="py-2 pr-3">Team Code</th>
                  <th className="py-2 pr-3">Team Name</th>
                  <th className="py-2 pr-3">Track</th>
                  <th className="py-2">Allotted Problem Set</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {data.teams.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 pr-3 font-mono font-semibold text-foreground">{t.teamCode ?? "—"}</td>
                    <td className="py-2 pr-3 text-foreground">{t.teamName}</td>
                    <td className="py-2 pr-3 text-muted">{t.track}</td>
                    <td className="py-2">
                      {t.allottedProblemGroup ? (
                        <Badge tone="accent">{t.allottedProblemGroup}</Badge>
                      ) : (
                        <Badge tone="neutral">Not allotted yet</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
