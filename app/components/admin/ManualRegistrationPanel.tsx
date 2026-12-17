"use client";

import { useCallback, useEffect, useState } from "react";
import { programmeOptions } from "@/app/content/event-data";
import { adminRequest } from "@/app/services/api";
import { useToast } from "../effects/ToastProvider";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Button3D } from "../ui/Button3D";
import { Callout } from "../ui/Callout";

interface ManualMemberDraft {
  fullName: string;
  email: string;
  college: string;
  programme: string;
}

interface RecentManualTeam {
  id: string;
  team_name: string;
  team_code: string | null;
  track: string;
  leader_email: string;
  participant_category: string | null;
  fee_amount: number | null;
  payment_status: string | null;
  payment_utr: string | null;
  verification_status: string;
  created_at: string;
}

const emptyMember = (): ManualMemberDraft => ({
  fullName: "",
  email: "",
  college: "",
  programme: "UG year 2",
});

const inputCls =
  "mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none";

export function ManualRegistrationPanel({
  token,
  actor,
}: {
  token: string;
  actor: string;
}) {
  const { toast } = useToast();
  const [teamName, setTeamName] = useState("");
  const [track, setTrack] = useState<"Beginner" | "Advanced">("Beginner");
  const [category, setCategory] = useState<"iist" | "outsider">("iist");
  const [fee, setFee] = useState("299");
  const [utr, setUtr] = useState("MANUAL-OC");
  const [leaderEmail, setLeaderEmail] = useState("");
  const [confirmPay, setConfirmPay] = useState(true);
  const [verifyNow, setVerifyNow] = useState(false);
  const [sendMail, setSendMail] = useState(true);
  const [members, setMembers] = useState<ManualMemberDraft[]>([
    emptyMember(),
    emptyMember(),
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [recentManual, setRecentManual] = useState<RecentManualTeam[]>([]);
  const [notice, setNotice] = useState<{
    teamName: string;
    teamCode?: string;
    delivery: string;
    previewText?: string;
    manualKeys?: Array<{ fullName: string; email: string; key: string }>;
  } | null>(null);

  const loadRecent = useCallback(async () => {
    const res = await adminRequest<{ registrations: RecentManualTeam[] }>(
      token,
      actor,
      "GET",
      "/api/admin/registrations?limit=50",
    );
    if (res.ok) {
      const manual = (res.data.registrations ?? []).filter(
        (r) => (r.payment_utr ?? "").toUpperCase().startsWith("MANUAL"),
      );
      setRecentManual(manual);
    }
  }, [token, actor]);

  useEffect(() => {
    void loadRecent();
  }, [loadRecent]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await adminRequest<{
      id: string;
      teamName: string;
      confirmationEmail?: {
        delivery: string;
        emailedCount: number;
        subject: string;
        previewText: string;
      };
      portal?: {
        teamCode: string;
        delivery: string;
        manualKeys: Array<{ fullName: string; email: string; key: string }>;
      };
    }>(token, actor, "POST", "/api/admin/registrations", {
      teamName: teamName.trim(),
      track,
      participantCategory: category,
      feeAmount: Number(fee),
      paymentUtr: utr.trim() || "MANUAL-OC",
      leaderEmail: leaderEmail.trim() || members[0]?.email.trim(),
      confirmPayment: confirmPay,
      verifyImmediately: confirmPay && verifyNow,
      sendConfirmationEmail: confirmPay && sendMail,
      members,
    });
    setSubmitting(false);

    if (!res.ok) {
      toast({
        title: "Manual registration failed",
        description: res.message,
        tone: "warning",
      });
      return;
    }

    if (res.data.confirmationEmail || res.data.portal) {
      setNotice({
        teamName: res.data.teamName,
        teamCode: res.data.portal?.teamCode,
        delivery: res.data.confirmationEmail?.delivery ?? res.data.portal?.delivery ?? "saved",
        previewText: res.data.confirmationEmail?.previewText,
        manualKeys: res.data.portal?.manualKeys,
      });
    }

    toast({
      title: `Registered "${res.data.teamName}"`,
      description: verifyNow
        ? "Payment confirmed, team verified, and portal keys issued."
        : confirmPay
          ? "Payment marked confirmed."
          : "Added with payment pending.",
      tone: "success",
    });

    setTeamName("");
    setLeaderEmail("");
    setUtr("MANUAL-OC");
    setMembers([emptyMember(), emptyMember()]);
    await loadRecent();
  }

  return (
    <div className="space-y-6">
      {notice ? (
        <Callout
          title={`Manual Registration Saved: ${notice.teamName}${notice.teamCode ? ` (${notice.teamCode})` : ""}`}
          tone={notice.delivery === "emailed" ? "success" : "warning"}
        >
          <p className="text-xs">
            Email delivery status: <strong>{notice.delivery.toUpperCase()}</strong>
          </p>
          {notice.manualKeys && notice.manualKeys.length > 0 ? (
            <div className="mt-2 space-y-1">
              <p className="font-mono text-xs font-semibold text-foreground">
                One-time Portal Keys (copy now — not shown again):
              </p>
              {notice.manualKeys.map((mk) => (
                <p key={mk.email} className="font-mono text-xs text-foreground">
                  {mk.fullName} ({mk.email}): <span className="text-primary">{mk.key}</span>
                </p>
              ))}
            </div>
          ) : null}
          {notice.previewText ? (
            <pre className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap rounded border border-border bg-background p-2 font-mono text-[0.7rem] text-foreground">
              {notice.previewText}
            </pre>
          ) : null}
          <Button type="button" size="sm" variant="ghost" className="mt-2" onClick={() => setNotice(null)}>
            Dismiss
          </Button>
        </Callout>
      ) : null}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-5 rounded-xl border border-primary/40 bg-surface p-5 shadow-[var(--elev-1)] sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-primary">
              Direct OC Desk
            </p>
            <h3 className="mt-0.5 text-lg font-semibold text-foreground">
              Manual Team Registration
            </h3>
            <p className="mt-1 text-xs text-muted">
              Directly register offline, cash, sponsored, or VIP teams into Supabase without needing the public form or file uploads.
            </p>
          </div>
          <Badge tone="primary">Bypasses public form gates</Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs text-muted">Team Name *</label>
            <input
              required
              className={inputCls}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="e.g. Vikram Orbiters"
            />
          </div>
          <div>
            <label className="block text-xs text-muted">Track *</label>
            <select
              className={inputCls}
              value={track}
              onChange={(e) => setTrack(e.target.value as "Beginner" | "Advanced")}
            >
              <option value="Beginner">Beginner</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-muted">Category *</label>
            <select
              className={inputCls}
              value={category}
              onChange={(e) => {
                const c = e.target.value as "iist" | "outsider";
                setCategory(c);
                setFee(c === "iist" ? "299" : "499");
              }}
            >
              <option value="iist">IISTian (₹299)</option>
              <option value="outsider">Outsider (₹499)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-muted">Fee Paid (₹)</label>
            <input
              type="number"
              min={0}
              className={inputCls}
              value={fee}
              onChange={(e) => setFee(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs text-muted">UTR / Reference Note</label>
            <input
              className={inputCls}
              value={utr}
              onChange={(e) => setUtr(e.target.value)}
              placeholder="MANUAL-OC / Cash / Waiver"
            />
          </div>
          <div>
            <label className="block text-xs text-muted">Leader Email (defaults to Member 1)</label>
            <input
              type="email"
              className={inputCls}
              value={leaderEmail}
              onChange={(e) => setLeaderEmail(e.target.value)}
              placeholder="leader@college.edu"
            />
          </div>
        </div>

        {/* Members */}
        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-foreground">
              Team Members ({members.length} / 4)
            </h4>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={members.length >= 4}
              onClick={() => setMembers((prev) => [...prev, emptyMember()])}
            >
              + Add Member
            </Button>
          </div>

          {members.map((m, idx) => (
            <div
              key={idx}
              className="grid gap-2 rounded-lg border border-border bg-background p-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.4fr_1.3fr_1fr_auto]"
            >
              <input
                required
                placeholder={`Member ${idx + 1} Full Name *`}
                value={m.fullName}
                onChange={(e) =>
                  setMembers((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, fullName: e.target.value } : item)),
                  )
                }
                className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-foreground"
              />
              <input
                required
                type="email"
                placeholder="Email *"
                value={m.email}
                onChange={(e) =>
                  setMembers((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, email: e.target.value } : item)),
                  )
                }
                className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-foreground"
              />
              <input
                required
                placeholder="College / Institution *"
                value={m.college}
                onChange={(e) =>
                  setMembers((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, college: e.target.value } : item)),
                  )
                }
                className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-foreground"
              />
              <select
                value={m.programme}
                onChange={(e) =>
                  setMembers((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, programme: e.target.value } : item)),
                  )
                }
                className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-foreground"
              >
                {programmeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={members.length <= 2}
                onClick={() => setMembers((prev) => prev.filter((_, i) => i !== idx))}
              >
                ×
              </Button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
          <div className="flex flex-wrap gap-4 text-xs text-foreground">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={confirmPay}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setConfirmPay(checked);
                  if (!checked) setVerifyNow(false);
                }}
                className="accent-primary"
              />
              Confirm payment immediately
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={sendMail}
                disabled={!confirmPay}
                onChange={(e) => setSendMail(e.target.checked)}
                className="accent-primary"
              />
              Send confirmation email
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={verifyNow}
                disabled={!confirmPay}
                onChange={(e) => setVerifyNow(e.target.checked)}
                className="accent-primary"
              />
              Verify &amp; issue portal keys immediately
            </label>
          </div>

          <Button3D type="submit" size="sm" disabled={submitting}>
            {submitting ? "Registering…" : "Register Team Manually"}
          </Button3D>
        </div>
      </form>

      {/* Recently added manual entries */}
      <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-base font-semibold text-foreground">
            Recent Manual Registrations ({recentManual.length})
          </h4>
          <Button type="button" size="sm" variant="ghost" onClick={() => void loadRecent()}>
            Refresh
          </Button>
        </div>
        {recentManual.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No manual registrations added yet.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {recentManual.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-foreground">{t.team_name}</span>
                  {t.team_code ? <Badge tone="primary">{t.team_code}</Badge> : null}
                  <Badge tone="neutral">{t.track}</Badge>
                  <Badge tone={t.payment_status === "confirmed" ? "success" : "warning"}>
                    Pay: {t.payment_status ?? "pending"} (₹{t.fee_amount ?? 0})
                  </Badge>
                  <Badge tone={t.verification_status === "verified" ? "success" : "neutral"}>
                    {t.verification_status}
                  </Badge>
                </div>
                <span className="font-mono text-xs text-muted">
                  {t.leader_email} · {t.payment_utr}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
