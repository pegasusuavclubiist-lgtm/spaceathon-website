"use client";

import { useCallback, useEffect, useState } from "react";
import type { MyraQaItem, MyraTrainingConfig, SiteContentBundle } from "@/app/content/site-content-types";
import { adminRequest } from "@/app/services/api";
import { useToast } from "../effects/ToastProvider";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";

export function MyraTrainingPanel({
  token,
  actor,
}: {
  token: string;
  actor: string;
}) {
  const { toast } = useToast();
  const [training, setTraining] = useState<MyraTrainingConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");

  // New Q&A form
  const [newQ, setNewQ] = useState("");
  const [newA, setNewA] = useState("");
  const [newKeywords, setNewKeywords] = useState("");
  const [newLinkLabel, setNewLinkLabel] = useState("");
  const [newLinkHref, setNewLinkHref] = useState("");

  // Live Test Console
  const [testInput, setTestInput] = useState("");
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState<{
    reply: string;
    mode: string;
    links?: Array<{ label: string; href: string }>;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await adminRequest<{ content: SiteContentBundle }>(
      token,
      actor,
      "GET",
      "/api/admin/site-content",
    );
    setLoading(false);
    if (!res.ok) {
      toast({ title: "Could not load Myra training", description: res.message, tone: "warning" });
      return;
    }
    setTraining(res.data.content.myraTraining);
  }, [token, actor, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveTraining(nextTraining: MyraTrainingConfig) {
    setSaving(true);
    const res = await adminRequest<{ content: SiteContentBundle }>(
      token,
      actor,
      "PUT",
      "/api/admin/site-content",
      {
        section: "myraTraining",
        data: nextTraining,
      },
    );
    setSaving(false);
    if (!res.ok) {
      toast({ title: "Save failed", description: res.message, tone: "warning" });
      return;
    }
    setTraining(res.data.content.myraTraining);
    toast({ title: "Myra training updated live!", tone: "success" });
  }

  async function resetDefaults() {
    if (!window.confirm("Reset Myra's training Q&As and notes back to defaults?")) return;
    setSaving(true);
    const res = await adminRequest<{ content: SiteContentBundle }>(
      token,
      actor,
      "DELETE",
      "/api/admin/site-content?section=myraTraining",
    );
    setSaving(false);
    if (!res.ok) {
      toast({ title: "Reset failed", description: res.message, tone: "warning" });
      return;
    }
    setTraining(res.data.content.myraTraining);
    toast({ title: "Myra training reset to defaults", tone: "success" });
  }

  function addQaPair() {
    if (!training) return;
    const q = newQ.trim();
    const a = newA.trim();
    if (!q || !a) {
      toast({ title: "Enter both a Question and an Answer", tone: "warning" });
      return;
    }
    const keywords = newKeywords
      .split(",")
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);

    const item: MyraQaItem = {
      id: `qa-${Date.now()}`,
      question: q,
      answer: a,
      keywords:
        keywords.length > 0
          ? keywords
          : Array.from(
              new Set(
                q
                  .toLowerCase()
                  .split(/[^a-z0-9]+/)
                  .filter((w) => w.length >= 3),
              ),
            ).slice(0, 8),
      linkLabel: newLinkLabel.trim() || null,
      linkHref: newLinkHref.trim() || null,
    };

    setTraining({
      ...training,
      qaPairs: [item, ...training.qaPairs],
    });
    setNewQ("");
    setNewA("");
    setNewKeywords("");
    setNewLinkLabel("");
    setNewLinkHref("");
    toast({ title: "Added Q&A — click 'Save Training Live' to publish", tone: "primary" });
  }

  function updateQa(id: string, patch: Partial<MyraQaItem>) {
    if (!training) return;
    setTraining({
      ...training,
      qaPairs: training.qaPairs.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  }

  function deleteQa(id: string) {
    if (!training) return;
    setTraining({
      ...training,
      qaPairs: training.qaPairs.filter((item) => item.id !== id),
    });
  }

  async function runTest() {
    const q = testInput.trim();
    if (!q) return;
    setTestLoading(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ message: q, history: [] }),
      });
      const json = (await res.json().catch(() => null)) as {
        data?: { reply: string; mode: string; links?: Array<{ label: string; href: string }> };
        error?: { message?: string };
      } | null;
      if (res.ok && json?.data) {
        setTestResult(json.data);
      } else {
        setTestResult({
          reply: json?.error?.message || "Test query failed.",
          mode: "error",
        });
      }
    } catch {
      setTestResult({ reply: "Network error reaching /api/chat.", mode: "error" });
    } finally {
      setTestLoading(false);
    }
  }

  if (loading || !training) {
    return (
      <div className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">
        Loading Myra AI training data…
      </div>
    );
  }

  const filteredQas = training.qaPairs.filter((qa) => {
    const s = search.trim().toLowerCase();
    if (!s) return true;
    return `${qa.question} ${qa.answer} ${(qa.keywords ?? []).join(" ")}`.toLowerCase().includes(s);
  });

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div>
          <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-primary">
            Myra Knowledge &amp; Prompt Control
          </p>
          <h3 className="mt-1 text-lg font-semibold text-foreground">
            Train Myra AI Assistant ({training.qaPairs.length} Q&amp;As loaded)
          </h3>
          <p className="mt-1 text-xs text-muted">
            Myra automatically reads all Website CMS pages (dates, fees, tracks, rules, sponsors, FAQs) plus the custom notes &amp; Q&amp;As below.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={() => void resetDefaults()}>
            Reset Defaults
          </Button>
          <Button type="button" size="sm" variant="primary" disabled={saving} onClick={() => void saveTraining(training)}>
            {saving ? "Saving…" : "Save Training Live"}
          </Button>
        </div>
      </div>

      {/* Live Test Console */}
      <section className="rounded-xl border border-primary/40 bg-surface p-5 sm:p-6">
        <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-primary">
          Live Test Console
        </p>
        <p className="mt-1 text-xs text-muted">
          Save your changes first, then ask Myra any question to verify her exact response.
        </p>
        <form
          className="mt-3 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void runTest();
          }}
        >
          <input
            type="text"
            value={testInput}
            onChange={(e) => setTestInput(e.target.value)}
            placeholder="e.g. Can I participate solo? / My payment is pending / Where is the rulebook?"
            className="min-w-[16rem] flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
          <Button type="submit" size="sm" variant="secondary" disabled={testLoading || !testInput.trim()}>
            {testLoading ? "Asking Myra…" : "Test Myra"}
          </Button>
        </form>
        {testResult ? (
          <div className="mt-3 rounded-lg border border-border bg-background p-3.5">
            <div className="mb-1.5 flex items-center gap-2">
              <Badge tone={testResult.mode === "gemini" ? "success" : "primary"}>
                engine: {testResult.mode}
              </Badge>
            </div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
              {testResult.reply}
            </p>
          </div>
        ) : null}
      </section>

      {/* Persona & Custom Notes */}
      <section className="grid gap-4 rounded-xl border border-border bg-surface p-5 sm:grid-cols-2 sm:p-6">
        <div>
          <label className="block text-sm font-semibold text-foreground">
            Custom Training Notes &amp; Announcements
          </label>
          <p className="mt-0.5 text-xs text-muted">
            Paste new announcements, sponsor names, rulebook updates, or contact numbers here.
          </p>
          <textarea
            rows={5}
            value={training.customNotes}
            onChange={(e) => setTraining({ ...training, customNotes: e.target.value })}
            className="mt-2 w-full rounded-md border border-border bg-background p-3 text-sm text-foreground focus:border-primary focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold text-foreground">
            Myra System Persona &amp; Tone
          </label>
          <p className="mt-0.5 text-xs text-muted">
            Controls how Myra speaks when answering via Gemini AI.
          </p>
          <textarea
            rows={5}
            value={training.systemPersona}
            onChange={(e) => setTraining({ ...training, systemPersona: e.target.value })}
            className="mt-2 w-full rounded-md border border-border bg-background p-3 text-sm text-foreground focus:border-primary focus:outline-none"
          />
        </div>
      </section>

      {/* Add New Q&A */}
      <section className="space-y-3 rounded-xl border border-border bg-surface p-5 sm:p-6">
        <h4 className="text-base font-semibold text-foreground">Add New Training Q&amp;A</h4>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-muted">Question</label>
            <input
              type="text"
              value={newQ}
              onChange={(e) => setNewQ(e.target.value)}
              placeholder="e.g. Can international students participate?"
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted">
              Trigger Keywords (comma-separated, optional)
            </label>
            <input
              type="text"
              value={newKeywords}
              onChange={(e) => setNewKeywords(e.target.value)}
              placeholder="e.g. international, foreign, abroad, outside india"
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-muted">Verified Answer</label>
          <textarea
            rows={3}
            value={newA}
            onChange={(e) => setNewA(e.target.value)}
            placeholder="Write the exact answer Myra should give…"
            className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={newLinkLabel}
            onChange={(e) => setNewLinkLabel(e.target.value)}
            placeholder="Optional button label (e.g. Read Rules)"
            className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
          />
          <input
            type="text"
            value={newLinkHref}
            onChange={(e) => setNewLinkHref(e.target.value)}
            placeholder="Optional link path (e.g. /rules)"
            className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
          />
          <Button type="button" size="sm" variant="secondary" onClick={addQaPair}>
            + Add Q&amp;A Pair
          </Button>
        </div>
      </section>

      {/* Existing Q&A Pairs */}
      <section className="space-y-3 rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-base font-semibold text-foreground">
            Trained Q&amp;A Knowledge Base ({filteredQas.length})
          </h4>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter Q&As…"
            className="w-60 rounded-md border border-border bg-background px-3 py-1.5 text-xs text-foreground"
          />
        </div>

        <div className="space-y-3">
          {filteredQas.map((qa) => (
            <div key={qa.id} className="space-y-2 rounded-lg border border-border bg-background p-4">
              <div className="flex items-start justify-between gap-2">
                <input
                  type="text"
                  value={qa.question}
                  onChange={(e) => updateQa(qa.id, { question: e.target.value })}
                  className="flex-1 rounded border border-border/70 bg-surface px-2.5 py-1.5 text-sm font-medium text-foreground"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => deleteQa(qa.id)}
                >
                  Delete
                </Button>
              </div>
              <textarea
                rows={3}
                value={qa.answer}
                onChange={(e) => updateQa(qa.id, { answer: e.target.value })}
                className="w-full rounded border border-border/70 bg-surface px-2.5 py-1.5 text-xs leading-relaxed text-foreground"
              />
              <div className="grid gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={(qa.keywords ?? []).join(", ")}
                  onChange={(e) =>
                    updateQa(qa.id, {
                      keywords: e.target.value
                        .split(",")
                        .map((k) => k.trim().toLowerCase())
                        .filter(Boolean),
                    })
                  }
                  placeholder="Keywords (comma-separated)"
                  className="rounded border border-border/70 bg-surface px-2.5 py-1 text-xs text-muted"
                />
                <input
                  type="text"
                  value={qa.linkLabel ?? ""}
                  onChange={(e) => updateQa(qa.id, { linkLabel: e.target.value || null })}
                  placeholder="Button label"
                  className="rounded border border-border/70 bg-surface px-2.5 py-1 text-xs text-muted"
                />
                <input
                  type="text"
                  value={qa.linkHref ?? ""}
                  onChange={(e) => updateQa(qa.id, { linkHref: e.target.value || null })}
                  placeholder="Link path (/register)"
                  className="rounded border border-border/70 bg-surface px-2.5 py-1 text-xs text-muted"
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
