"use client";

import { useCallback, useEffect, useState } from "react";
import { programmeOptions } from "@/app/content/event-data";
import { adminRequest } from "@/app/services/api";
import { useToast } from "../effects/ToastProvider";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Button3D } from "../ui/Button3D";
import { Callout } from "../ui/Callout";

interface MemberRow {
  position: number;
  full_name: string;
  email: string;
  college: string;
  programme: string;
  id_object_path?: string | null;
  id_uploaded_at: string | null;
}

interface RegistrationRow {
  id: string;
  team_name: string;
  team_code: string | null;
  track: string;
  leader_email: string;
  verification_status: "pending" | "verified" | "rejected";
  rejection_reason: string | null;
  participant_category: "iist" | "outsider" | null;
  fee_amount: number | null;
  payment_status: "pending" | "confirmed" | "rejected" | null;
  payment_utr: string | null;
  payment_proof_path?: string | null;
  payment_proof_uploaded_at: string | null;
  payment_confirmed_at: string | null;
  payment_confirmed_by: string | null;
  payment_rejection_reason: string | null;
  confirmation_email_sent_at: string | null;
  created_at: string;
  team_members: MemberRow[];
}

interface ManualMemberDraft {
  fullName: string;
  email: string;
  college: string;
  programme: string;
}

const emptyMember = (): ManualMemberDraft => ({
  fullName: "",
  email: "",
  college: "",
  programme: "UG year 2",
});

const inputCls =
  "mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted";

export function RegistrationsPanel({
  token,
  actor,
}: {
  token: string;
  actor: string;
}) {
  const { toast } = useToast();
  const [rows, setRows] = useState<RegistrationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [paymentFilter, setPaymentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [trackFilter, setTrackFilter] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [purgingBogus, setPurgingBogus] = useState(false);
  const [cleaningStorage, setCleaningStorage] = useState(false);
  const [lastEmailNotice, setLastEmailNotice] = useState<{
    teamName: string;
    delivery: string;
    subject: string;
    previewText: string;
    manualKeys?: Array<{ fullName: string; email: string; key: string }>;
  } | null>(null);

  // Manual Registration Modal/Drawer state
  const [showAddForm, setShowAddForm] = useState(false);
  const [mTeamName, setMTeamName] = useState("");
  const [mTrack, setMTrack] = useState<"Beginner" | "Advanced">("Beginner");
  const [mCategory, setMCategory] = useState<"iist" | "outsider">("iist");
  const [mFee, setMFee] = useState("299");
  const [mUtr, setMUtr] = useState("MANUAL-OC");
  const [mLeaderEmail, setMLeaderEmail] = useState("");
  const [mConfirmPay, setMConfirmPay] = useState(true);
  const [mSendMail, setMSendMail] = useState(true);
  const [mMembers, setMMembers] = useState<ManualMemberDraft[]>([
    emptyMember(),
    emptyMember(),
  ]);
  const [addingManual, setAddingManual] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ limit: "200" });
    if (paymentFilter) params.set("paymentStatus", paymentFilter);
    if (statusFilter) params.set("status", statusFilter);
    if (trackFilter) params.set("track", trackFilter);

    const res = await adminRequest<{ registrations: RegistrationRow[] }>(
      token,
      actor,
      "GET",
      `/api/admin/registrations?${params.toString()}`,
    );
    setLoading(false);
    if (!res.ok) {
      toast({
        title: "Could not load registrations",
        description: res.message,
        tone: "warning",
      });
      return;
    }
    setRows(res.data.registrations);
    setSelectedIds([]);
  }, [token, actor, paymentFilter, statusFilter, trackFilter, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitManualRegistration(e: React.FormEvent) {
    e.preventDefault();
    setAddingManual(true);
    const res = await adminRequest<{
      id: string;
      teamName: string;
      confirmationEmail?: {
        delivery: string;
        emailedCount: number;
        subject: string;
        previewText: string;
      };
    }>(token, actor, "POST", "/api/admin/registrations", {
      teamName: mTeamName.trim(),
      track: mTrack,
      participantCategory: mCategory,
      feeAmount: Number(mFee),
      paymentUtr: mUtr.trim() || "MANUAL-OC",
      leaderEmail: mLeaderEmail.trim() || mMembers[0]?.email.trim(),
      confirmPayment: mConfirmPay,
      sendConfirmationEmail: mSendMail,
      members: mMembers,
    });
    setAddingManual(false);

    if (!res.ok) {
      toast({
        title: "Could not add registration",
        description: res.message,
        tone: "warning",
      });
      return;
    }

    if (res.data.confirmationEmail) {
      setLastEmailNotice({
        teamName: res.data.teamName,
        delivery: res.data.confirmationEmail.delivery,
        subject: res.data.confirmationEmail.subject,
        previewText: res.data.confirmationEmail.previewText,
      });
    }

    toast({
      title: `Added team "${res.data.teamName}"`,
      description: mConfirmPay
        ? "Payment marked confirmed."
        : "Added with payment pending.",
      tone: "success",
    });

    setMTeamName("");
    setMLeaderEmail("");
    setMUtr("MANUAL-OC");
    setMMembers([emptyMember(), emptyMember()]);
    setShowAddForm(false);
    await load();
  }

  async function deleteTeam(row: RegistrationRow) {
    const confirmed = window.confirm(
      `Permanently delete team "${row.team_name}" (${row.id}) and all its members? This cannot be undone.`,
    );
    if (!confirmed) return;

    setBusyId(row.id);
    const res = await adminRequest<{ deleted: boolean }>(
      token,
      actor,
      "DELETE",
      `/api/admin/registrations/${row.id}`,
    );
    setBusyId(null);

    if (!res.ok) {
      toast({
        title: "Delete failed",
        description: res.message,
        tone: "warning",
      });
      return;
    }
    toast({
      title: `Deleted "${row.team_name}"`,
      tone: "success",
    });
    await load();
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function purgeSelectedBogus() {
    if (selectedIds.length === 0) return;
    const ok = window.confirm(
      `Permanently remove ${selectedIds.length} selected bogus registration(s) and all their uploaded files? This cannot be undone.`,
    );
    if (!ok) return;
    setPurgingBogus(true);
    const res = await adminRequest<{
      deletedCount: number;
      skippedLegalHold: number;
      filesRemoved: number;
    }>(token, actor, "POST", "/api/admin/registrations/purge-bogus", {
      ids: selectedIds,
    });
    setPurgingBogus(false);
    if (!res.ok) {
      toast({ title: "Bulk remove failed", description: res.message, tone: "warning" });
      return;
    }
    toast({
      title: `Removed ${res.data.deletedCount} bogus registration(s)`,
      description: `${res.data.filesRemoved} uploaded file(s) freed from storage.`,
      tone: "success",
    });
    await load();
  }

  async function purgeAllRejected() {
    const rejectedCount = rows.filter(
      (r) => r.payment_status === "rejected" || r.verification_status === "rejected",
    ).length;
    if (rejectedCount === 0) return;
    const ok = window.confirm(
      `Permanently remove all ${rejectedCount} rejected registration(s) and their uploaded files? This cannot be undone.`,
    );
    if (!ok) return;
    setPurgingBogus(true);
    const res = await adminRequest<{
      deletedCount: number;
      skippedLegalHold: number;
      filesRemoved: number;
    }>(token, actor, "POST", "/api/admin/registrations/purge-bogus", {
      mode: "rejected",
    });
    setPurgingBogus(false);
    if (!res.ok) {
      toast({ title: "Cleanup failed", description: res.message, tone: "warning" });
      return;
    }
    toast({
      title: `Removed ${res.data.deletedCount} rejected registration(s)`,
      description: `${res.data.filesRemoved} uploaded file(s) freed from storage.`,
      tone: "success",
    });
    await load();
  }

  async function cleanupVerifiedStorage() {
    setCleaningStorage(true);
    const res = await adminRequest<{
      paymentProofsCleared: number;
      collegeIdsCleared: number;
    }>(token, actor, "POST", "/api/admin/registrations/cleanup-storage", {});
    setCleaningStorage(false);
    if (!res.ok) {
      toast({ title: "Storage cleanup failed", description: res.message, tone: "warning" });
      return;
    }
    const total = res.data.paymentProofsCleared + res.data.collegeIdsCleared;
    toast({
      title: total > 0 ? `Freed ${total} verified file(s) from storage` : "Storage already clean",
      description: `Payment proofs cleared: ${res.data.paymentProofsCleared} · College IDs cleared: ${res.data.collegeIdsCleared}`,
      tone: "success",
    });
    await load();
  }

  async function patchTeam(
    row: RegistrationRow,
    payload: Record<string, unknown>,
    successTitle: string,
  ) {
    setBusyId(row.id);
    const res = await adminRequest<{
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
    }>(token, actor, "PATCH", `/api/admin/registrations/${row.id}`, payload);
    setBusyId(null);

    if (!res.ok) {
      toast({ title: "Action blocked", description: res.message, tone: "warning" });
      return;
    }

    if (
      res.data.confirmationEmail ||
      (res.data.portal && res.data.portal.manualKeys.length > 0)
    ) {
      setLastEmailNotice({
        teamName: row.team_name,
        delivery:
          res.data.confirmationEmail?.delivery ??
          res.data.portal?.delivery ??
          "emailed",
        subject:
          res.data.confirmationEmail?.subject ??
          `Portal keys for ${row.team_name}`,
        previewText: res.data.confirmationEmail?.previewText ?? "",
        manualKeys: res.data.portal?.manualKeys,
      });
    }

    toast({
      title: successTitle,
      description: res.data.confirmationEmail
        ? `Confirmation email delivery: ${res.data.confirmationEmail.delivery} (${res.data.confirmationEmail.emailedCount} sent).`
        : undefined,
      tone: "success",
    });
    await load();
  }

  async function openPaymentProof(teamId: string) {
    const res = await adminRequest<{ url: string }>(
      token,
      actor,
      "GET",
      `/api/admin/registrations/${teamId}/payment-proof`,
    );
    if (!res.ok) {
      toast({
        title: "Payment proof unavailable",
        description: res.message,
        tone: "warning",
      });
      return;
    }
    window.open(res.data.url, "_blank", "noopener,noreferrer");
  }

  async function openCollegeId(teamId: string, pos: number) {
    const res = await adminRequest<{ url: string }>(
      token,
      actor,
      "GET",
      `/api/admin/registrations/${teamId}/members/${pos}/college-id`,
    );
    if (!res.ok) {
      toast({
        title: "College ID unavailable",
        description: res.message,
        tone: "warning",
      });
      return;
    }
    window.open(res.data.url, "_blank", "noopener,noreferrer");
  }

  const confirmedCount = rows.filter((r) => r.payment_status === "confirmed").length;
  const pendingPayCount = rows.filter(
    (r) => (r.payment_status ?? "pending") === "pending",
  ).length;
  const verifiedCount = rows.filter(
    (r) => r.verification_status === "verified",
  ).length;
  const revenue = rows
    .filter((r) => r.payment_status === "confirmed")
    .reduce(
      (sum, r) =>
        sum + (r.fee_amount ?? (r.participant_category === "iist" ? 299 : 499)),
      0,
    );
  const rejectedCount = rows.filter(
    (r) => r.payment_status === "rejected" || r.verification_status === "rejected",
  ).length;
  const clearableFilesCount = rows.reduce((acc, r) => {
    let n = acc;
    if (r.payment_status === "confirmed" && r.payment_proof_path) n += 1;
    if (r.verification_status === "verified") {
      n += (r.team_members ?? []).filter((m) => Boolean(m.id_object_path)).length;
    }
    return n;
  }, 0);

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-muted">
            Total Teams
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-foreground">
            {rows.length}
          </p>
        </div>
        <div className="rounded-xl border border-warning/40 bg-surface p-4">
          <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-warning">
            Payments Pending
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-foreground">
            {pendingPayCount}
          </p>
        </div>
        <div className="rounded-xl border border-success/40 bg-surface p-4">
          <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-success">
            Payments Confirmed
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-foreground">
            {confirmedCount}{" "}
            <span className="text-sm font-normal text-muted">
              (₹{revenue.toLocaleString("en-IN")})
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-primary/40 bg-surface p-4">
          <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-primary">
            Verified &amp; Portal Active
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-foreground">
            {verifiedCount}
          </p>
        </div>
      </div>

      {/* Email / Manual Key Delivery Notice */}
      {lastEmailNotice ? (
        <Callout
          title={`Confirmation Mail Status for ${lastEmailNotice.teamName}: ${lastEmailNotice.delivery.toUpperCase()}`}
          tone={lastEmailNotice.delivery === "emailed" ? "success" : "warning"}
        >
          <p className="text-xs">
            {lastEmailNotice.delivery === "emailed"
              ? "Registration confirmation email was delivered automatically via Resend."
              : "Automatic email was not sent (check Resend domain verification / MAIL_FROM). Copy the message below to send manually:"}
          </p>
          {lastEmailNotice.previewText ? (
            <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-background p-2 font-mono text-[0.7rem] text-foreground">
              {lastEmailNotice.previewText}
            </pre>
          ) : null}
          {lastEmailNotice.manualKeys && lastEmailNotice.manualKeys.length > 0 ? (
            <div className="mt-3 space-y-1">
              <p className="font-mono text-xs font-semibold text-foreground">
                One-time Portal Keys (copy now — not shown again):
              </p>
              {lastEmailNotice.manualKeys.map((mk) => (
                <p key={mk.email} className="font-mono text-xs text-foreground">
                  {mk.fullName} ({mk.email}):{" "}
                  <span className="text-primary">{mk.key}</span>
                </p>
              ))}
            </div>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="mt-2"
            onClick={() => setLastEmailNotice(null)}
          >
            Dismiss
          </Button>
        </Callout>
      ) : null}

      {/* Filters + Add Manually button */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground"
          >
            <option value="">All payments</option>
            <option value="pending">Payment pending</option>
            <option value="confirmed">Payment confirmed</option>
            <option value="rejected">Payment rejected</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground"
          >
            <option value="">All verification</option>
            <option value="pending">Verification pending</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
          </select>
          <select
            value={trackFilter}
            onChange={(e) => setTrackFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground"
          >
            <option value="">All tracks</option>
            <option value="Beginner">Beginner</option>
            <option value="Advanced">Advanced</option>
          </select>
          <Button type="button" size="sm" variant="secondary" onClick={() => void load()}>
            Refresh
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.length > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-danger hover:bg-danger-soft"
              disabled={purgingBogus}
              onClick={() => void purgeSelectedBogus()}
            >
              {purgingBogus ? "Removing…" : `Remove Selected Bogus (${selectedIds.length})`}
            </Button>
          ) : null}
          {rejectedCount > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-danger hover:bg-danger-soft"
              disabled={purgingBogus}
              onClick={() => void purgeAllRejected()}
            >
              Remove Rejected ({rejectedCount})
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={cleaningStorage}
            title="Delete already-verified payment proofs & college IDs from Supabase Storage"
            onClick={() => void cleanupVerifiedStorage()}
          >
            {cleaningStorage
              ? "Freeing…"
              : clearableFilesCount > 0
                ? `Free Storage (${clearableFilesCount} verified)`
                : "Free Verified Storage"}
          </Button>
          <Button3D
            type="button"
            size="sm"
            onClick={() => setShowAddForm((v) => !v)}
          >
            {showAddForm ? "Close Manual Form" : "+ Add Registration Manually"}
          </Button3D>
        </div>
      </div>

      {/* Manual Registration Form */}
      {showAddForm ? (
        <form
          onSubmit={(e) => void submitManualRegistration(e)}
          className="space-y-5 rounded-xl border border-primary/50 bg-surface p-5 shadow-[var(--elev-2)] sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[0.65rem] uppercase tracking-[0.14em] text-primary">
                Direct OC Entry
              </p>
              <h3 className="mt-0.5 text-lg font-semibold text-foreground">
                Add Team Registration Manually
              </h3>
            </div>
            <Badge tone="primary">Bypasses public form gates</Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs text-muted">Team Name *</label>
              <input
                required
                className={inputCls}
                value={mTeamName}
                onChange={(e) => setMTeamName(e.target.value)}
                placeholder="e.g. Vikram Orbiters"
              />
            </div>
            <div>
              <label className="block text-xs text-muted">Track *</label>
              <select
                className={inputCls}
                value={mTrack}
                onChange={(e) => setMTrack(e.target.value as "Beginner" | "Advanced")}
              >
                <option value="Beginner">Beginner</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-muted">Category *</label>
              <select
                className={inputCls}
                value={mCategory}
                onChange={(e) => {
                  const cat = e.target.value as "iist" | "outsider";
                  setMCategory(cat);
                  setMFee(cat === "iist" ? "299" : "499");
                }}
              >
                <option value="iist">IISTian (₹299)</option>
                <option value="outsider">Outsider (₹499)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-muted">Fee Amount (₹)</label>
              <input
                type="number"
                min={0}
                className={inputCls}
                value={mFee}
                onChange={(e) => setMFee(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs text-muted">UPI UTR / Receipt Note</label>
              <input
                className={inputCls}
                value={mUtr}
                onChange={(e) => setMUtr(e.target.value)}
                placeholder="MANUAL-OC or UTR number"
              />
            </div>
            <div>
              <label className="block text-xs text-muted">Leader Email (defaults to Member 1)</label>
              <input
                type="email"
                className={inputCls}
                value={mLeaderEmail}
                onChange={(e) => setMLeaderEmail(e.target.value)}
                placeholder="leader@college.edu"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-mono text-xs uppercase tracking-[0.12em] text-primary">
                Members ({mMembers.length} / 4)
              </p>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={mMembers.length >= 4}
                onClick={() => setMMembers((prev) => [...prev, emptyMember()])}
              >
                + Add Member
              </Button>
            </div>

            {mMembers.map((mem, idx) => (
              <div
                key={idx}
                className="grid gap-2 rounded-lg border border-border bg-background p-3 sm:grid-cols-[1.2fr_1.3fr_1.2fr_1fr_auto]"
              >
                <input
                  required
                  className={inputCls}
                  value={mem.fullName}
                  placeholder={`Member ${idx + 1} Full Name *`}
                  onChange={(e) => {
                    const next = [...mMembers];
                    next[idx] = { ...mem, fullName: e.target.value };
                    setMMembers(next);
                  }}
                />
                <input
                  required
                  type="email"
                  className={inputCls}
                  value={mem.email}
                  placeholder="Email *"
                  onChange={(e) => {
                    const next = [...mMembers];
                    next[idx] = { ...mem, email: e.target.value };
                    setMMembers(next);
                  }}
                />
                <input
                  required
                  className={inputCls}
                  value={mem.college}
                  placeholder="College / Institution *"
                  onChange={(e) => {
                    const next = [...mMembers];
                    next[idx] = { ...mem, college: e.target.value };
                    setMMembers(next);
                  }}
                />
                <select
                  className={inputCls}
                  value={mem.programme}
                  onChange={(e) => {
                    const next = [...mMembers];
                    next[idx] = { ...mem, programme: e.target.value };
                    setMMembers(next);
                  }}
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
                  disabled={mMembers.length <= 2}
                  onClick={() =>
                    setMMembers((prev) => prev.filter((_, i) => i !== idx))
                  }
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
                  checked={mConfirmPay}
                  onChange={(e) => setMConfirmPay(e.target.checked)}
                  className="accent-primary"
                />
                Mark payment confirmed immediately
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={mSendMail}
                  disabled={!mConfirmPay}
                  onChange={(e) => setMSendMail(e.target.checked)}
                  className="accent-primary"
                />
                Send confirmation email immediately
              </label>
            </div>
            <Button3D type="submit" size="sm" disabled={addingManual}>
              {addingManual ? "Saving…" : "Save Manual Registration"}
            </Button3D>
          </div>
        </form>
      ) : null}

      {loading ? (
        <p className="text-sm text-muted">Loading registrations…</p>
      ) : rows.length === 0 ? (
        <Callout title="No registrations found" tone="primary">
          <p>No teams match the current filters.</p>
        </Callout>
      ) : (
        <div className="space-y-4">
          {rows.map((row) => {
            const pStatus = row.payment_status ?? "pending";
            const fee =
              row.fee_amount ?? (row.participant_category === "iist" ? 299 : 499);
            const cat = row.participant_category === "iist" ? "IISTian" : "Outsider";
            const busy = busyId === row.id;

            return (
              <div
                key={row.id}
                className="rounded-xl border border-border bg-surface p-5 shadow-[var(--elev-1)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(row.id)}
                        onChange={() => toggleSelect(row.id)}
                        aria-label={`Select ${row.team_name} as bogus`}
                        title="Select to bulk-remove bogus registrations"
                        className="size-4 cursor-pointer accent-danger"
                      />
                      <h3 className="text-lg font-semibold text-foreground">
                        {row.team_name}
                      </h3>
                      {row.team_code ? (
                        <Badge tone="primary">{row.team_code}</Badge>
                      ) : null}
                      <Badge
                        tone={row.track === "Beginner" ? "primary" : "accent"}
                      >
                        {row.track}
                      </Badge>
                      <Badge
                        tone={
                          pStatus === "confirmed"
                            ? "success"
                            : pStatus === "rejected"
                              ? "danger"
                              : "warning"
                        }
                      >
                        Payment: {pStatus} (₹{fee} · {cat})
                      </Badge>
                      <Badge
                        tone={
                          row.verification_status === "verified"
                            ? "success"
                            : row.verification_status === "rejected"
                              ? "danger"
                              : "neutral"
                        }
                      >
                        IDs: {row.verification_status}
                      </Badge>
                    </div>
                    <p className="mt-1 font-mono text-xs text-muted">
                      ID: {row.id} · Leader: {row.leader_email} · UTR:{" "}
                      <span className="text-foreground">
                        {row.payment_utr ?? "Not provided"}
                      </span>
                      {row.confirmation_email_sent_at
                        ? ` · Confirmation mail sent ${new Date(row.confirmation_email_sent_at).toLocaleString("en-IN")}`
                        : " · Confirmation mail NOT sent yet"}
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap gap-2">
                    {row.payment_proof_path ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => void openPaymentProof(row.id)}
                      >
                        View Payment Proof
                      </Button>
                    ) : row.payment_proof_uploaded_at ? (
                      <Badge tone="success">Proof cleared</Badge>
                    ) : null}

                    {pStatus !== "confirmed" ? (
                      <Button3D
                        type="button"
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          void patchTeam(
                            row,
                            { paymentStatus: "confirmed" },
                            `Payment confirmed & confirmation mail triggered for ${row.team_name}`,
                          )
                        }
                      >
                        Confirm Payment &amp; Send Mail
                      </Button3D>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() =>
                          void patchTeam(
                            row,
                            { resendConfirmationEmail: true },
                            `Resent confirmation email to ${row.team_name}`,
                          )
                        }
                      >
                        Resend Confirmation Mail
                      </Button>
                    )}

                    {pStatus !== "rejected" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => {
                          const reason = window.prompt(
                            "Reason for rejecting payment (e.g. UTR not found / wrong amount):",
                          );
                          if (reason) {
                            void patchTeam(
                              row,
                              {
                                paymentStatus: "rejected",
                                paymentRejectionReason: reason,
                              },
                              `Payment rejected for ${row.team_name}`,
                            );
                          }
                        }}
                      >
                        Reject Payment
                      </Button>
                    ) : null}

                    {row.verification_status !== "verified" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={busy || pStatus !== "confirmed"}
                        title={
                          pStatus !== "confirmed"
                            ? "Confirm payment first before verifying team"
                            : "Verify IDs & activate participant portal keys"
                        }
                        onClick={() =>
                          void patchTeam(
                            row,
                            {
                              verificationStatus: "verified",
                              skipIdCheck: row.team_members.some((m) => !m.id_uploaded_at),
                            },
                            `Team ${row.team_name} verified & portal keys issued`,
                          )
                        }
                      >
                        Verify &amp; Activate Portal
                      </Button>
                    ) : null}

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      className="text-danger hover:bg-danger-soft"
                      onClick={() => void deleteTeam(row)}
                    >
                      Remove Bogus
                    </Button>
                  </div>
                </div>

                {/* Members */}
                <div className="mt-4 overflow-x-auto rounded-lg border border-border bg-background">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border font-mono uppercase tracking-[0.12em] text-muted">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2">Email</th>
                        <th className="px-3 py-2">Institution</th>
                        <th className="px-3 py-2">Programme</th>
                        <th className="px-3 py-2">College ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {[...row.team_members]
                        .sort((a, b) => a.position - b.position)
                        .map((m) => (
                          <tr key={m.position}>
                            <td className="px-3 py-2 font-mono text-muted">
                              {m.position + 1}
                            </td>
                            <td className="px-3 py-2 font-medium text-foreground">
                              {m.full_name}
                            </td>
                            <td className="px-3 py-2 font-mono text-muted">
                              {m.email}
                            </td>
                            <td className="px-3 py-2 text-muted">{m.college}</td>
                            <td className="px-3 py-2 text-muted">
                              {m.programme}
                            </td>
                            <td className="px-3 py-2">
                              {m.id_object_path ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void openCollegeId(row.id, m.position)
                                  }
                                  className="text-primary underline underline-offset-4"
                                >
                                  View ID
                                </button>
                              ) : m.id_uploaded_at ? (
                                <span className="text-success">Verified &amp; cleared</span>
                              ) : (
                                <span className="text-muted">Not uploaded</span>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
