"use client";

import { useCallback, useEffect, useState } from "react";
import type { AnnouncementItem } from "@/app/content/site-content-types";
import { adminRequest } from "@/app/services/api";
import { useToast } from "../effects/ToastProvider";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Button3D } from "../ui/Button3D";

export function CommsAnnouncementsPanel({ token, actor }: { token: string; actor: string }) {
  const { toast } = useToast();

  // Broadcast email state
  const [audience, setAudience] = useState<"verified" | "all" | "beginner" | "advanced">("verified");
  const [leadersOnly, setLeadersOnly] = useState(false);
  const [recipientCount, setRecipientCount] = useState<number | null>(null);
  const [mailReady, setMailReady] = useState<boolean>(true);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [excludeText, setExcludeText] = useState("");
  const [lastResult, setLastResult] = useState<{
    sent: number;
    failed: number;
    totalRecipients: number;
    skippedCount?: number;
    errorHint?: string | null;
  } | null>(null);
  const [sending, setSending] = useState(false);

  // Home page announcements state
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [savingAnn, setSavingAnn] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");
  const [newCategory, setNewCategory] = useState<AnnouncementItem["category"]>("update");
  const [newPinned, setNewPinned] = useState(false);
  const [newLinkLabel, setNewLinkLabel] = useState("");
  const [newLinkHref, setNewLinkHref] = useState("");

  const loadPreview = useCallback(async () => {
    const res = await adminRequest<{ recipientCount: number; mailConfigured: boolean }>(
      token,
      actor,
      "GET",
      `/api/admin/broadcast?audience=${audience}&leadersOnly=${String(leadersOnly)}`,
    );
    if (res.ok) {
      setRecipientCount(res.data.recipientCount);
      setMailReady(res.data.mailConfigured);
    }
  }, [token, actor, audience, leadersOnly]);

  const loadAnnouncements = useCallback(async () => {
    const res = await adminRequest<{ content?: { announcements?: AnnouncementItem[] } }>(
      token,
      actor,
      "GET",
      "/api/admin/site-content",
    );
    if (res.ok && Array.isArray(res.data.content?.announcements)) {
      setAnnouncements(res.data.content.announcements);
    }
  }, [token, actor]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  useEffect(() => {
    void loadAnnouncements();
  }, [loadAnnouncements]);

  async function handleSendBroadcast(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      toast({ title: "Enter both subject and message", tone: "warning" });
      return;
    }
    const excludeEmails = excludeText
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes("@"));

    if (
      !window.confirm(
        `Send this email to ${recipientCount ?? "all matching"} participant(s) (${audience}${leadersOnly ? ", leaders only" : ""}${excludeEmails.length ? `, excluding ${excludeEmails.length} email(s)` : ""})?`,
      )
    ) {
      return;
    }

    setSending(true);
    setLastResult(null);
    const res = await adminRequest<{
      totalRecipients: number;
      sent: number;
      failed: number;
      skippedCount?: number;
      errorHint?: string | null;
    }>(token, actor, "POST", "/api/admin/broadcast", {
      audience,
      leadersOnly,
      subject: subject.trim(),
      message: message.trim(),
      excludeEmails,
    });
    setSending(false);
    if (!res.ok) {
      toast({ title: "Broadcast failed", description: res.message, tone: "warning" });
      return;
    }
    setLastResult(res.data);
    toast({
      title: res.data.failed ? "Broadcast finished with warnings" : "Broadcast email sent!",
      description: `Delivered to ${res.data.sent}/${res.data.totalRecipients} recipient(s)${res.data.failed ? ` (${res.data.failed} failed${res.data.errorHint ? `: ${res.data.errorHint}` : ""})` : ""}.`,
      tone: res.data.failed ? "warning" : "success",
    });
    if (res.data.failed === 0) {
      setSubject("");
      setMessage("");
      setExcludeText("");
    }
  }

  async function persistAnnouncements(next: AnnouncementItem[]) {
    setSavingAnn(true);
    const res = await adminRequest(token, actor, "PUT", "/api/admin/site-content", {
      section: "announcements",
      data: next,
    });
    setSavingAnn(false);
    if (!res.ok) {
      toast({ title: "Failed to save announcements", description: res.message, tone: "warning" });
      return;
    }
    setAnnouncements(next);
    toast({ title: "Home Page Announcement Board updated!", tone: "success" });
  }

  async function addAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newBody.trim()) {
      toast({ title: "Enter title and body for the announcement", tone: "warning" });
      return;
    }
    const today = new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const item: AnnouncementItem = {
      id: `ann-${Date.now()}`,
      title: newTitle.trim(),
      body: newBody.trim(),
      date: today,
      category: newCategory,
      pinned: newPinned,
      linkLabel: newLinkLabel.trim() || null,
      linkHref: newLinkHref.trim() || null,
    };
    await persistAnnouncements([item, ...announcements]);
    setNewTitle("");
    setNewBody("");
    setNewLinkLabel("");
    setNewLinkHref("");
    setNewPinned(false);
  }

  return (
    <div className="space-y-6">
      {/* Broadcast Email to All Participants */}
      <form onSubmit={handleSendBroadcast} className="rounded-xl border border-border bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge tone="primary">Mass Participant Email</Badge>
            <h2 className="mt-2 text-xl font-semibold text-foreground">
              Broadcast Email to All Participants
            </h2>
            <p className="mt-1 text-sm text-muted">
              Send an official announcement email to every registered or verified participant in one click (uses Resend Batch API).
            </p>
          </div>
          <Badge tone={mailReady ? "success" : "warning"}>
            {recipientCount !== null ? `${recipientCount} Recipients Matched` : "Counting…"}
          </Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-foreground">Audience</label>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as "verified" | "all" | "beginner" | "advanced")}
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            >
              <option value="verified">All Verified Teams</option>
              <option value="all">All Registered Teams (including pending)</option>
              <option value="beginner">Beginner Track Teams</option>
              <option value="advanced">Advanced Track Teams</option>
            </select>
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={leadersOnly}
                onChange={(e) => setLeadersOnly(e.target.checked)}
              />
              <span>Send to Team Leaders only (unchecked = all team members)</span>
            </label>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground">Email Subject</label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="[Kosmodrome 2027] Important Update…"
            className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground">Message Body</label>
          <textarea
            rows={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write your announcement to all participants here (greeting & Kosmodrome signature are added automatically)…"
            className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground">
            Exclude Emails (optional — comma or newline separated, e.g. already-sent addresses)
          </label>
          <textarea
            rows={2}
            value={excludeText}
            onChange={(e) => setExcludeText(e.target.value)}
            placeholder="Leave blank to send to everyone, or paste emails to skip…"
            className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-xs font-mono text-foreground"
          />
        </div>

        {lastResult ? (
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs ${
              lastResult.failed
                ? "border-amber-500/40 bg-amber-500/10 text-foreground"
                : "border-emerald-500/40 bg-emerald-500/10 text-foreground"
            }`}
          >
            <p className="font-medium">
              Sent: {lastResult.sent} / {lastResult.totalRecipients}
              {lastResult.failed ? ` · Failed: ${lastResult.failed}` : ""}
              {lastResult.skippedCount ? ` · Skipped: ${lastResult.skippedCount}` : ""}
            </p>
            {lastResult.errorHint ? (
              <p className="mt-1 font-mono text-[0.7rem] text-muted">Provider detail: {lastResult.errorHint}</p>
            ) : null}
          </div>
        ) : null}

        <Button3D type="submit" size="sm" disabled={sending || !mailReady}>
          {sending ? "Sending Broadcast…" : `Send Email to ${recipientCount ?? 0} Participant(s)`}
        </Button3D>
      </form>

      {/* Home Page Announcement Board Manager */}
      <div className="rounded-xl border border-border bg-surface p-5 sm:p-6 space-y-5">
        <div>
          <Badge tone="accent">Live Home Page Widget</Badge>
          <h3 className="mt-2 text-lg font-semibold text-foreground">
            Home Page Announcement Board ({announcements.length})
          </h3>
          <p className="mt-1 text-xs text-muted">
            Add, pin, or delete live bulletins displayed on the Home Page Announcement Board without redeploying.
          </p>
        </div>

        <form onSubmit={addAnnouncement} className="space-y-3 rounded-lg border border-border bg-background/50 p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-foreground">Bulletin Title</label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Mandatory Briefing Link Live"
                className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground">Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as AnnouncementItem["category"])}
                className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                <option value="update">Update</option>
                <option value="mission">Mission Partner</option>
                <option value="deadline">Deadline</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground">Details</label>
            <textarea
              rows={2}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder="Short, clear announcement text shown on the Home Page…"
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={newLinkLabel}
              onChange={(e) => setNewLinkLabel(e.target.value)}
              placeholder="Optional Link Label (e.g. Open Portal)"
              className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
            <input
              type="text"
              value={newLinkHref}
              onChange={(e) => setNewLinkHref(e.target.value)}
              placeholder="Optional URL (e.g. /portal)"
              className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
            <label className="inline-flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={newPinned}
                onChange={(e) => setNewPinned(e.target.checked)}
              />
              <span>Pin to top of board</span>
            </label>
          </div>

          <Button type="submit" size="sm" variant="primary" disabled={savingAnn}>
            {savingAnn ? "Publishing…" : "+ Publish to Home Page Board"}
          </Button>
        </form>

        <ul className="divide-y divide-border rounded-lg border border-border">
          {announcements.map((a) => (
            <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground">{a.title}</span>
                  <Badge tone="primary">{a.category}</Badge>
                  {a.pinned ? <Badge tone="warning">Pinned</Badge> : null}
                  <span className="font-mono text-[0.65rem] text-muted">{a.date}</span>
                </div>
                <p className="mt-1 text-xs text-muted">{a.body}</p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={savingAnn}
                  onClick={() =>
                    void persistAnnouncements(
                      announcements.map((x) => (x.id === a.id ? { ...x, pinned: !x.pinned } : x)),
                    )
                  }
                >
                  {a.pinned ? "Unpin" : "Pin"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={savingAnn}
                  onClick={() => void persistAnnouncements(announcements.filter((x) => x.id !== a.id))}
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
