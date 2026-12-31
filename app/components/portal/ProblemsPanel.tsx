"use client";

import { useEffect, useState } from "react";
import { portalDownload, portalRequest } from "@/app/services/api";
import type { PortalMe, PortalProblems } from "@/app/types/api";
import { Badge } from "../ui/Badge";
import { Button3D } from "../ui/Button3D";
import { errorText, formatBytes, Notice, Section } from "./shared";

interface ExtendedPortalProblems extends PortalProblems {
  allottedProblemGroup?: string | null;
  releasedAt?: string | null;
  releaseNote?: string | null;
  eventStartISO?: string | null;
  files: Array<
    PortalProblems["files"][number] & {
      encrypted?: boolean;
      problemGroup?: string | null;
      description?: string | null;
    }
  >;
}

const SUBMISSION_SCHEDULE = [
  {
    phase: "T0 · Kickoff (16 Jan, 10:00 IST)",
    what: "Download your watermarked problem statement & datasets from this tab and activate your private Git repository in the Overview tab.",
    where: "Overview + Problems tab",
  },
  {
    phase: "T+12 · Checkpoint 1 (16 Jan, 22:00 IST)",
    what: "Submit your 200-word progress note and push a snapshot commit to your private repository. (Missed: −3 pts)",
    where: "Checkpoints tab",
  },
  {
    phase: "T+24 · Checkpoint 2 (17 Jan, 10:00 IST)",
    what: "Attend the mandatory 5-minute live video check-in with all team members present. (Missed: −3 pts)",
    where: "Live check-in link (announced by OC)",
  },
  {
    phase: "T+36 · Checkpoint 3 (17 Jan, 22:00 IST)",
    what: "Submit your 200-word readiness note and freeze core scope before packaging final deliverables. (Missed: −3 pts)",
    where: "Checkpoints tab",
  },
  {
    phase: "T+40 to T+48 · Final Submission Window",
    what: "Upload all required deliverables (dry-run uploads allowed from T+40; hard close at T+48). Lock your final repository commit and sign the Final Declaration.",
    where: "Submission tab",
  },
];

function formatCountdown(targetIso: string | null | undefined, nowMs: number): string | null {
  if (!targetIso) return null;
  const diff = new Date(targetIso).getTime() - nowMs;
  if (Number.isNaN(diff)) return null;
  if (diff <= 0) return "T0 Kickoff Clock Reached";
  const d = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff % 86_400_000) / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1000);
  return `${d}d ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s to T0`;
}

export function ProblemsPanel({ apiKey, me }: { apiKey: string; me: PortalMe }) {
  const [data, setData] = useState<ExtendedPortalProblems | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    void portalRequest<ExtendedPortalProblems>(apiKey, "GET", "/api/portal/problems").then((result) => {
      if (!active) return;
      if (result.ok) setData(result.data);
      else setError(errorText(result));
    });
    return () => {
      active = false;
    };
  }, [apiKey]);

  const isAdvanced = me.team.track === "Advanced";
  const countdown = formatCountdown(data?.eventStartISO ?? "2027-01-16T10:00:00+05:30", nowMs);

  const deliverables = isAdvanced
    ? [
        "Private Git repository URL + final commit snapshot (code + reproducible instructions)",
        "Technical Report (PDF) detailing methodology, architecture, assumptions & validation",
        "Predictions / Output CSV uploaded to the Leaderboard & selected before T+48",
        "Demo Video (3–5 min) walking through your working solution & results",
        "Declared AI-Use Log (mandatory even if zero AI tools were used)",
        "Signed Final Declaration by all team members before hard close",
      ]
    : [
        "Private Git repository URL + final commit snapshot (clean, runnable notebook or code)",
        "Solution Report / Presentation (PDF) explaining your approach and findings",
        "Predictions / Output CSV (if applicable to your problem set)",
        "Short Demo Video (2–4 min) demonstrating your build",
        "Declared AI-Use Log (mandatory even if zero AI tools were used)",
        "Signed Final Declaration by all team members before hard close",
      ];

  return (
    <div className="space-y-6">
      {/* Live Mission Clock Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary-soft/40 px-4 py-3">
        <div>
          <p className="font-mono text-[0.65rem] uppercase tracking-[0.16em] text-primary">
            Mission Clock · Synced with T0
          </p>
          <p className="mt-0.5 text-sm font-semibold text-foreground">
            {countdown ?? "Kosmodrome 2027 · 16–17 January 2027"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="primary">{me.team.track} Track</Badge>
          {data?.allottedProblemGroup ? (
            <Badge tone="accent">Allotted Set: {data.allottedProblemGroup}</Badge>
          ) : null}
        </div>
      </div>

      {/* Problem Statements Section */}
      {error ? (
        <Section title="Encrypted Problem Statement Vault">
          <Notice tone="info">{error}</Notice>
          <p className="text-sm text-muted">
            Problem statements are AES-256 encrypted at rest and stay hidden until the Organising
            Committee clicks <strong>Release</strong> (synced with the kickoff clock). Once released,
            you will receive an email alert and your team&apos;s uniquely watermarked files will appear
            right here.
          </p>
        </Section>
      ) : !data ? (
        <p className="text-sm text-muted" role="status">
          Loading problem vault…
        </p>
      ) : (
        <Section title={`${me.team.track} Track — Your Allotted Problem Set`}>
          {data.releaseNote ? (
            <div className="rounded-lg border border-primary/30 bg-primary-soft/30 px-4 py-3 text-sm text-foreground">
              <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-primary">
                Organising Committee Release Note
              </p>
              <p className="mt-1">{data.releaseNote}</p>
            </div>
          ) : null}

          <p>
            Every download is decrypted on the fly, uniquely <strong>watermarked to Team {me.team.code}</strong>,
            and logged against your team and name. Keep your problem statements and repository strictly
            private until official results are published.
          </p>

          <p>
            Your team variant seed:{" "}
            <code className="rounded bg-surface-raised px-1.5 py-0.5 font-mono text-xs text-foreground">
              {data.seed}
            </code>
            . Where the problem statement specifies a seed, use this exact value.
          </p>

          {data.files.length === 0 ? (
            <Notice tone="info">No files have been published for your track/set yet.</Notice>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {data.files.map((file) => (
                <li key={file.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-foreground">{file.name}</p>
                      {file.problemGroup ? <Badge tone="accent">{file.problemGroup}</Badge> : null}
                      {file.encrypted ? <Badge tone="success">Encrypted &amp; Watermarked</Badge> : null}
                    </div>
                    {file.description ? (
                      <p className="mt-0.5 text-xs text-muted">{file.description}</p>
                    ) : null}
                    <p className="mt-0.5 font-mono text-[0.7rem] text-muted">
                      {file.kind} · {formatBytes(file.size)} · SHA-256 {file.sha256.slice(0, 12)}…
                    </p>
                  </div>
                  <Button3D
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      setDownloadError(null);
                      const result = await portalDownload(apiKey, file.id, file.name);
                      if (!result.ok) setDownloadError(errorText(result));
                    }}
                  >
                    Download Watermarked
                  </Button3D>
                </li>
              ))}
            </ul>
          )}
          {downloadError ? <Notice tone="error">{downloadError}</Notice> : null}
        </Section>
      )}

      {/* Full Step-by-Step Submission Instructions (Always visible to help teams prepare) */}
      <Section title="Complete Submission Instructions — What, How & When to Submit">
        <p>
          Follow this exact sequence during the 48-hour competition window. All checkpoints and
          final deliverables are tracked inside your team&apos;s submission folder by the Organising
          Committee and assigned judges.
        </p>

        <div className="space-y-2.5">
          {SUBMISSION_SCHEDULE.map((step) => (
            <div
              key={step.phase}
              className="rounded-lg border border-border bg-background/70 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.1em] text-primary">
                  {step.phase}
                </p>
                <Badge tone="neutral">{step.where}</Badge>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-foreground sm:text-sm">
                {step.what}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-border bg-surface-raised/50 p-4">
          <p className="font-mono text-[0.7rem] uppercase tracking-[0.14em] text-primary">
            Required Deliverables Checklist ({me.team.track} Track)
          </p>
          <ul className="mt-2.5 space-y-1.5 text-xs text-foreground sm:text-sm">
            {deliverables.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-0.5 font-mono text-primary">✓</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            <strong>Tip:</strong> Start uploading dry-run files as soon as the Submission tab opens
            at <strong>T+40</strong> so you never run into last-minute network issues before the{" "}
            <strong>T+48</strong> hard close.
          </p>
        </div>
      </Section>
    </div>
  );
}
