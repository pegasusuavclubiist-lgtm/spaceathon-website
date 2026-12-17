"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { MyraQaItem, SiteContentBundle } from "@/app/content/site-content-types";
import { adminRequest } from "@/app/services/api";
import { useToast } from "../effects/ToastProvider";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { cn } from "../ui/cn";

interface ReplyHistoryEntry {
  reply: string;
  subject: string;
  sentBy: string;
  sentAt: string;
  emailSent: boolean;
}

interface ContactQuery {
  id: string;
  name: string;
  email: string;
  topic: string;
  message: string;
  status: "new" | "in_progress" | "resolved";
  created_at: string;
  admin_reply?: string | null;
  reply_subject?: string | null;
  replied_by?: string | null;
  replied_at?: string | null;
  reply_email_sent?: boolean | null;
  reply_history?: ReplyHistoryEntry[] | null;
}

const REPLY_TEMPLATES: Array<{ label: string; body: string }> = [
  {
    label: "Payment Verified",
    body: "Thank you for reaching out! We have verified your UPI payment in our records and your team's registration for Kosmodrome 2027 (16–17 January 2027) is confirmed. Please check your inbox (and spam folder) for your confirmation email.",
  },
  {
    label: "Payment Pending / UTR Check",
    body: "Thanks for contacting us. Could you please reply with your Team Name, registered leader email, and the 12-digit UPI UTR / Transaction ID (plus a payment screenshot if handy) so we can verify your payment right away?",
  },
  {
    label: "Track & Eligibility",
    body: "Great question! Teams of 2–4 members are eligible (cross-college teams are welcome). Beginner Track is for Diploma & 1st/2nd-year UG students, while Advanced Track is for 3rd-year UG+, PG, PhD, and graduates within 6 months. Your most senior member determines the track.",
  },
  {
    label: "Portal Key & Timeline",
    body: "Once your payment and college IDs are verified by the Organising Committee, each member will receive their personal portal key (starting with kmp_) via email to log in at /portal. Kickoff (T0) is on 16 January 2027 at 10:00 IST.",
  },
];

function formatDateTime(iso?: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function QueriesPanel({
  token,
  actor,
}: {
  token: string;
  actor: string;
}) {
  const { toast } = useToast();
  const [messages, setMessages] = useState<ContactQuery[]>([]);
  const [mailReady, setMailReady] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<"all" | "new" | "in_progress" | "resolved">("all");
  const [topicFilter, setTopicFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const [activeId, setActiveId] = useState<string | null>(null);
  const [replySubject, setReplySubject] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [markResolved, setMarkResolved] = useState(true);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [clearingResolved, setClearingResolved] = useState(false);
  const [teachingId, setTeachingId] = useState<string | null>(null);
  const [lastMailto, setLastMailto] = useState<{ id: string; url: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await adminRequest<{
      messages: ContactQuery[];
      mailConfigured?: boolean;
    }>(token, actor, "GET", "/api/admin/messages?limit=200");
    setLoading(false);
    if (!res.ok) {
      toast({ title: "Could not load queries", description: res.message, tone: "warning" });
      return;
    }
    setMessages(res.data.messages ?? []);
    setMailReady(Boolean(res.data.mailConfigured));
  }, [token, actor, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const c = { all: messages.length, new: 0, in_progress: 0, resolved: 0 };
    for (const m of messages) {
      if (m.status === "new") c.new += 1;
      else if (m.status === "in_progress") c.in_progress += 1;
      else if (m.status === "resolved") c.resolved += 1;
    }
    return c;
  }, [messages]);

  const topics = useMemo(() => {
    const set = new Set<string>();
    for (const m of messages) set.add(m.topic);
    return Array.from(set).sort();
  }, [messages]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return messages.filter((m) => {
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (topicFilter !== "all" && m.topic !== topicFilter) return false;
      if (q) {
        const hay = `${m.name} ${m.email} ${m.topic} ${m.message} ${m.admin_reply ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [messages, statusFilter, topicFilter, search]);

  function openReplyComposer(m: ContactQuery) {
    if (activeId === m.id) {
      setActiveId(null);
      return;
    }
    setActiveId(m.id);
    setReplySubject(m.reply_subject || `Re: [Kosmodrome 2027] ${m.topic}`);
    setReplyBody("");
    setMarkResolved(true);
    setLastMailto(null);
  }

  async function updateStatus(id: string, status: "new" | "in_progress" | "resolved") {
    const res = await adminRequest(token, actor, "PATCH", `/api/admin/messages/${id}`, { status });
    if (!res.ok) {
      toast({ title: "Status update failed", description: res.message, tone: "warning" });
      return;
    }
    toast({ title: `Query marked ${status.replace("_", " ")}`, tone: "success" });
    await load();
  }

  async function deleteQuery(m: ContactQuery) {
    if (!window.confirm(`Permanently delete query from "${m.name}" (${m.email})?`)) return;
    setDeletingId(m.id);
    const res = await adminRequest(token, actor, "DELETE", `/api/admin/messages/${m.id}`);
    setDeletingId(null);
    if (!res.ok) {
      toast({ title: "Delete failed", description: res.message, tone: "warning" });
      return;
    }
    toast({ title: "Query removed", tone: "success" });
    if (activeId === m.id) setActiveId(null);
    await load();
  }

  async function clearAllResolved() {
    if (counts.resolved === 0) return;
    if (
      !window.confirm(
        `Permanently remove all ${counts.resolved} resolved queries from the database? This cannot be undone.`,
      )
    ) {
      return;
    }
    setClearingResolved(true);
    const res = await adminRequest<{ deletedCount: number }>(
      token,
      actor,
      "DELETE",
      "/api/admin/messages?status=resolved",
    );
    setClearingResolved(false);
    if (!res.ok) {
      toast({ title: "Could not clear resolved queries", description: res.message, tone: "warning" });
      return;
    }
    toast({
      title: `Removed ${res.data.deletedCount} resolved ${res.data.deletedCount === 1 ? "query" : "queries"}`,
      tone: "success",
    });
    await load();
  }

  async function sendReply(m: ContactQuery) {
    const trimmed = replyBody.trim();
    if (!trimmed) {
      toast({ title: "Write a reply first", tone: "warning" });
      return;
    }
    setSending(true);
    const res = await adminRequest<{
      id: string;
      status: string;
      emailSent: boolean;
      mailtoUrl: string;
    }>(token, actor, "POST", `/api/admin/messages/${m.id}/reply`, {
      reply: trimmed,
      subject: replySubject.trim() || undefined,
      markResolved,
    });
    setSending(false);

    if (!res.ok) {
      toast({ title: "Reply failed", description: res.message, tone: "warning" });
      return;
    }

    if (res.data.emailSent) {
      toast({
        title: "Reply emailed & saved",
        description: `Sent to ${m.email} and marked ${res.data.status}.`,
        tone: "success",
      });
      setActiveId(null);
      setReplyBody("");
    } else {
      toast({
        title: "Reply saved in portal (email not configured)",
        description: "Use the 'Open in Email App' button below to send via your mail client.",
        tone: "warning",
      });
      setLastMailto({ id: m.id, url: res.data.mailtoUrl });
    }
    await load();
  }

  async function teachMyraFromQuery(m: ContactQuery) {
    const answerText = (m.admin_reply || replyBody).trim();
    if (!answerText) {
      toast({
        title: "No reply text yet",
        description: "Reply to the query first so Myra has an answer to learn.",
        tone: "warning",
      });
      return;
    }

    setTeachingId(m.id);
    const currentRes = await adminRequest<{ content: SiteContentBundle }>(
      token,
      actor,
      "GET",
      "/api/admin/site-content",
    );
    if (!currentRes.ok) {
      setTeachingId(null);
      toast({ title: "Could not load Myra training", description: currentRes.message, tone: "warning" });
      return;
    }

    const training = currentRes.data.content.myraTraining;
    const rawKeywords = `${m.topic} ${m.message}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4);
    const uniqueKeywords = Array.from(new Set(rawKeywords)).slice(0, 8);

    const newQa: MyraQaItem = {
      id: `qa-${Date.now()}`,
      question: m.message.slice(0, 180),
      answer: answerText,
      keywords: uniqueKeywords,
      linkLabel: "Contact OC",
      linkHref: "/contact",
    };

    const saveRes = await adminRequest(token, actor, "PUT", "/api/admin/site-content", {
      section: "myraTraining",
      data: {
        ...training,
        qaPairs: [newQa, ...(training.qaPairs ?? [])],
      },
    });
    setTeachingId(null);

    if (!saveRes.ok) {
      toast({ title: "Failed to teach Myra", description: saveRes.message, tone: "warning" });
      return;
    }
    toast({
      title: "Myra learned this Q&A!",
      description: "You can refine keywords anytime in the Myra AI Training tab.",
      tone: "success",
    });
  }

  return (
    <div className="space-y-6">
      {/* Header & KPI Strip */}
      <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-primary">
              Participant Support Desk
            </p>
            <h3 className="mt-1 text-lg font-semibold text-foreground">
              Resolve &amp; Reply to Participant Queries
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={mailReady ? "success" : "warning"}>
              {mailReady ? "Email Delivery Active (Resend)" : "Email Not Configured (mailto fallback)"}
            </Badge>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-danger hover:bg-danger-soft"
              disabled={clearingResolved || counts.resolved === 0}
              onClick={() => void clearAllResolved()}
            >
              {clearingResolved ? "Clearing…" : `Remove Resolved (${counts.resolved})`}
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => void load()}>
              Refresh
            </Button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "New / Open", value: counts.new, key: "new" as const, accent: "text-primary" },
            { label: "In Progress", value: counts.in_progress, key: "in_progress" as const, accent: "text-amber-400" },
            { label: "Resolved", value: counts.resolved, key: "resolved" as const, accent: "text-emerald-400" },
            { label: "Total Queries", value: counts.all, key: "all" as const, accent: "text-foreground" },
          ].map((stat) => (
            <button
              key={stat.key}
              type="button"
              onClick={() => setStatusFilter(stat.key)}
              className={cn(
                "rounded-lg border p-3 text-left transition-colors",
                statusFilter === stat.key
                  ? "border-primary bg-primary-soft/40"
                  : "border-border bg-background hover:border-border-strong",
              )}
            >
              <p className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-muted">
                {stat.label}
              </p>
              <p className={cn("mt-1 text-2xl font-semibold", stat.accent)}>{stat.value}</p>
            </button>
          ))}
        </div>

        {/* Search & Filters */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, topic, or message…"
            className="min-w-[14rem] flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
          />
          <select
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            aria-label="Filter by topic"
            className="rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          >
            <option value="all">All topics</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Query Cards */}
      <div className="space-y-3">
        {loading ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
            Loading participant queries…
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
            No queries match your current filter.
          </div>
        ) : (
          filtered.map((m) => {
            const isOpen = activeId === m.id;
            const history: ReplyHistoryEntry[] =
              Array.isArray(m.reply_history) && m.reply_history.length > 0
                ? m.reply_history
                : m.admin_reply
                  ? [
                      {
                        reply: m.admin_reply,
                        subject: m.reply_subject || `Re: [Kosmodrome 2027] ${m.topic}`,
                        sentBy: m.replied_by || "Organising Committee",
                        sentAt: m.replied_at || m.created_at,
                        emailSent: Boolean(m.reply_email_sent),
                      },
                    ]
                  : [];

            return (
              <article
                key={m.id}
                className={cn(
                  "rounded-xl border bg-surface p-4 sm:p-5 transition-colors",
                  isOpen ? "border-primary/60" : "border-border",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{m.name}</span>
                      <a
                        href={`mailto:${m.email}`}
                        className="font-mono text-xs text-primary hover:underline"
                      >
                        {m.email}
                      </a>
                      <Badge tone="primary">{m.topic}</Badge>
                      <Badge
                        tone={
                          m.status === "resolved"
                            ? "success"
                            : m.status === "in_progress"
                              ? "warning"
                              : "neutral"
                        }
                      >
                        {m.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="font-mono text-[0.68rem] text-muted">
                      Received {formatDateTime(m.created_at)} · ID: {m.id}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={isOpen ? "secondary" : "primary"}
                      onClick={() => openReplyComposer(m)}
                    >
                      {isOpen ? "Close Reply" : "Reply"}
                    </Button>
                    {m.status !== "in_progress" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void updateStatus(m.id, "in_progress")}
                      >
                        In Progress
                      </Button>
                    ) : null}
                    {m.status !== "resolved" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => void updateStatus(m.id, "resolved")}
                      >
                        Resolve
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void updateStatus(m.id, "new")}
                      >
                        Reopen
                      </Button>
                    )}
                    {history.length > 0 ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={teachingId === m.id}
                        onClick={() => void teachMyraFromQuery(m)}
                      >
                        {teachingId === m.id ? "Saving…" : "Teach Myra"}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={deletingId === m.id}
                      className="text-danger hover:bg-danger-soft"
                      onClick={() => void deleteQuery(m)}
                    >
                      {deletingId === m.id ? "Removing…" : "Delete"}
                    </Button>
                  </div>
                </div>

                {/* Participant Message */}
                <div className="mt-3 rounded-lg border border-border/80 bg-background p-3.5">
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                    {m.message}
                  </p>
                </div>

                {/* Previous Replies */}
                {history.length > 0 ? (
                  <div className="mt-3 space-y-2">
                    <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-muted">
                      OC Reply History ({history.length})
                    </p>
                    {history.map((h, idx) => (
                      <div
                        key={`${m.id}-rep-${idx}`}
                        className="rounded-lg border border-primary/25 bg-primary-soft/20 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-foreground">
                            {h.sentBy} · <span className="text-muted">{formatDateTime(h.sentAt)}</span>
                          </span>
                          <Badge tone={h.emailSent ? "success" : "neutral"}>
                            {h.emailSent ? "Emailed via Resend" : "Saved in Portal"}
                          </Badge>
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap text-sm text-foreground/90">
                          {h.reply}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}

                {/* Inline Reply Composer */}
                {isOpen ? (
                  <div className="mt-4 space-y-3 rounded-xl border border-primary/40 bg-background p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-primary">
                        Reply to {m.name} ({m.email})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {REPLY_TEMPLATES.map((tpl) => (
                          <button
                            key={tpl.label}
                            type="button"
                            onClick={() => setReplyBody(tpl.body)}
                            className="rounded-full border border-border bg-surface px-2.5 py-1 text-[0.7rem] text-muted transition-colors hover:border-primary hover:text-foreground"
                          >
                            + {tpl.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-muted">Email Subject</label>
                      <input
                        type="text"
                        value={replySubject}
                        onChange={(e) => setReplySubject(e.target.value)}
                        className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-muted">Your Reply</label>
                      <textarea
                        rows={5}
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        placeholder={`Write your reply to ${m.name}…`}
                        className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 text-xs text-muted">
                        <input
                          type="checkbox"
                          checked={markResolved}
                          onChange={(e) => setMarkResolved(e.target.checked)}
                          className="rounded border-border"
                        />
                        Mark query as Resolved when sending
                      </label>

                      <div className="flex flex-wrap items-center gap-2">
                        {lastMailto && lastMailto.id === m.id ? (
                          <a
                            href={lastMailto.url}
                            className="inline-flex items-center rounded-md border border-primary bg-primary-soft px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary hover:text-primary-foreground"
                          >
                            Open in Email App →
                          </a>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          disabled={sending || !replyBody.trim()}
                          onClick={() => void sendReply(m)}
                        >
                          {sending ? "Sending…" : mailReady ? "Send Email Reply" : "Save Reply"}
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
