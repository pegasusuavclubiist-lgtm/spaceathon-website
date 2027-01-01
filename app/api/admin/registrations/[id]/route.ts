import { requireAdmin } from "@/lib/admin";
import { activateTeam, reissueAllTeamKeys, type ActivationResult } from "@/lib/activation";
import { audit } from "@/lib/audit";
import { TEAM_ID_PATTERN } from "@/lib/college-id";
import { getConfig, isDatabaseConfigured } from "@/lib/config";
import {
  sendRegistrationConfirmationEmail,
  type ConfirmationEmailResult,
} from "@/lib/confirmation-mail";
import {
  errorResponse,
  notConfigured,
  okResponse,
  readJson,
  serverError,
} from "@/lib/http";
import { cleanMultiline } from "@/lib/validation";
import {
  deleteRows,
  ID_BUCKET,
  insertRow,
  PAYMENT_PROOFS_BUCKET,
  removeObjects,
  selectRows,
  updateRows,
} from "@/lib/supabase";

const TEAM_SELECT =
  "id,team_name,team_code,track,leader_email,verification_status,rejection_reason,verified_at,verified_by," +
  "participant_category,fee_amount,payment_status,payment_utr,payment_proof_path,payment_proof_uploaded_at," +
  "payment_confirmed_at,payment_confirmed_by,payment_rejection_reason,confirmation_email_sent_at," +
  "legal_hold,rulebook_sha256,consented_at,created_at,updated_at," +
  "team_members(position,full_name,email,college,programme,id_object_path,id_content_type,id_size_bytes,id_uploaded_at)";

const VALID_PROGRAMMES = new Set([
  "Diploma",
  "UG year 1",
  "UG year 2",
  "UG year 3",
  "UG year 4+",
  "PG",
  "PhD",
  "Graduate within six months",
]);

interface LoadedTeam {
  id: string;
  team_name: string;
  team_code: string | null;
  track: string;
  leader_email: string;
  legal_hold: boolean;
  verification_status: string;
  payment_status: string | null;
  payment_proof_path: string | null;
  confirmation_email_sent_at: string | null;
  team_members: {
    position: number;
    full_name: string;
    email: string;
    college: string;
    programme: string;
    id_object_path: string | null;
    id_uploaded_at: string | null;
  }[];
}

interface ExistingFullMember {
  position: number;
  full_name: string;
  email: string;
  email_key: string;
  college: string;
  programme: string;
  id_object_path: string | null;
  id_content_type: string | null;
  id_size_bytes: number | null;
  id_uploaded_at: string | null;
  portal_token_hash: string | null;
  pledge_signed_at: string | null;
  pledge_rulebook_sha256: string | null;
  final_declaration_signed_at: string | null;
}

interface EditMemberInput {
  originalPosition?: number;
  fullName?: string;
  email?: string;
  college?: string;
  programme?: string;
}

interface EditTeamInput {
  teamName?: string;
  track?: string;
  leaderEmail?: string;
  participantCategory?: string;
  feeAmount?: number;
  paymentUtr?: string | null;
  members?: EditMemberInput[];
}

async function loadTeam(id: string): Promise<LoadedTeam | null> {
  const { rows } = await selectRows<LoadedTeam>("teams", {
    select: TEAM_SELECT,
    id: `eq.${id}`,
  });
  return rows[0] ?? null;
}

/** GET /api/admin/registrations/{id} */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    if (!isDatabaseConfigured(getConfig())) return notConfigured();
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    if (!TEAM_ID_PATTERN.test(id)) return errorResponse(404, "Registration not found.");

    const team = await loadTeam(id);
    if (!team) return errorResponse(404, "Registration not found.");
    return okResponse(team);
  } catch (error) {
    return serverError("admin-registration", error);
  }
}

/**
 * PATCH /api/admin/registrations/{id}
 * Supports:
 * - Payment confirmation / rejection + confirmation email resend
 * - College ID verification + portal activation
 * - Full team & member editing at any stage (`editTeam`) while preserving
 *   signed declarations, portal tokens, and uploaded IDs
 * - Reissuing & emailing portal keys to all current team members (`resendAllPortalKeys`)
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    if (!isDatabaseConfigured(getConfig())) return notConfigured();
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    if (!TEAM_ID_PATTERN.test(id)) return errorResponse(404, "Registration not found.");

    const body = await readJson(request, 32 * 1024);
    if (!body.ok) return body.response;
    const input = (body.body ?? {}) as Record<string, unknown>;

    const team = await loadTeam(id);
    if (!team) return errorResponse(404, "Registration not found.");

    const patch: Record<string, unknown> = {};
    const detail: Record<string, unknown> = {};
    let shouldSendConfirmationEmail = false;
    let shouldReissueAllPortalKeys = false;
    let shouldPurgePaymentProof = false;
    let shouldPurgeCollegeIds = false;
    let editedTeamDetails = false;

    const currentPaymentStatus = team.payment_status ?? "pending";
    let nextPaymentStatus = currentPaymentStatus;

    // 1) Optional full team & member edit (works at any point in time)
    if (input.editTeam && typeof input.editTeam === "object") {
      const ed = input.editTeam as EditTeamInput;
      const teamName = typeof ed.teamName === "string" ? ed.teamName.trim().slice(0, 80) : "";
      const track = ed.track === "Beginner" || ed.track === "Advanced" ? ed.track : "";
      const rawMembers = Array.isArray(ed.members) ? ed.members : [];

      if (teamName.length < 2) {
        return errorResponse(422, "Team name must be at least 2 characters.");
      }
      if (!track) {
        return errorResponse(422, "Track must be Beginner or Advanced.");
      }
      if (rawMembers.length < 1 || rawMembers.length > 4) {
        return errorResponse(422, "A team must have between 1 and 4 members.");
      }

      const cleanedMembers: Array<{
        originalPosition: number | null;
        fullName: string;
        email: string;
        emailKey: string;
        college: string;
        programme: string;
      }> = [];
      const seenEmails = new Set<string>();

      for (let i = 0; i < rawMembers.length; i++) {
        const m = rawMembers[i];
        const fullName = typeof m.fullName === "string" ? m.fullName.trim().slice(0, 100) : "";
        const email = typeof m.email === "string" ? m.email.trim().slice(0, 160) : "";
        const emailKey = email.toLowerCase();
        const college = typeof m.college === "string" ? m.college.trim().slice(0, 160) : "";
        const programme = typeof m.programme === "string" ? m.programme.trim() : "";

        if (!fullName) return errorResponse(422, `Member #${i + 1}: full name is required.`);
        if (!email || !email.includes("@")) {
          return errorResponse(422, `Member #${i + 1}: enter a valid email address.`);
        }
        if (seenEmails.has(emailKey)) {
          return errorResponse(422, `Duplicate email "${email}" inside the team.`);
        }
        seenEmails.add(emailKey);
        if (!college) return errorResponse(422, `Member #${i + 1}: institution/college is required.`);
        if (!VALID_PROGRAMMES.has(programme)) {
          return errorResponse(422, `Member #${i + 1}: invalid programme "${programme}".`);
        }

        cleanedMembers.push({
          originalPosition:
            typeof m.originalPosition === "number" && Number.isInteger(m.originalPosition)
              ? m.originalPosition
              : null,
          fullName,
          email,
          emailKey,
          college,
          programme,
        });
      }

      const leaderEmailInput =
        typeof ed.leaderEmail === "string" && ed.leaderEmail.trim().includes("@")
          ? ed.leaderEmail.trim().toLowerCase()
          : cleanedMembers[0].emailKey;

      // Check team name uniqueness against other teams
      if (teamName.toLowerCase() !== team.team_name.toLowerCase()) {
        const { rows: dupTeams } = await selectRows<{ id: string }>("teams", {
          select: "id",
          team_name_key: `eq.${teamName.toLowerCase()}`,
          limit: "2",
        });
        if (dupTeams.some((d) => d.id !== id)) {
          return errorResponse(409, `Another team is already registered as "${teamName}".`);
        }
      }

      // Check member email uniqueness against OTHER teams
      for (const m of cleanedMembers) {
        const { rows: dupEmails } = await selectRows<{ team_id: string }>("team_members", {
          select: "team_id",
          email_key: `eq.${m.emailKey}`,
          limit: "2",
        });
        const conflict = dupEmails.find((d) => d.team_id !== id);
        if (conflict) {
          return errorResponse(
            409,
            `Email "${m.email}" is already registered in another team (${conflict.team_id}).`,
          );
        }
      }

      // Load full existing member rows so we preserve pledges, tokens, and IDs
      const { rows: existingMembers } = await selectRows<ExistingFullMember>("team_members", {
        select:
          "position,full_name,email,email_key,college,programme,id_object_path,id_content_type,id_size_bytes,id_uploaded_at,portal_token_hash,pledge_signed_at,pledge_rulebook_sha256,final_declaration_signed_at",
        team_id: `eq.${id}`,
        order: "position.asc",
      });
      const existingByPos = new Map<number, ExistingFullMember>();
      for (const em of existingMembers) existingByPos.set(em.position, em);

      patch.team_name = teamName;
      patch.track = track;
      patch.leader_email = leaderEmailInput;
      patch.updated_at = new Date().toISOString();

      if (ed.participantCategory === "iist" || ed.participantCategory === "outsider") {
        patch.participant_category = ed.participantCategory;
      }
      if (typeof ed.feeAmount === "number" && Number.isFinite(ed.feeAmount) && ed.feeAmount >= 0) {
        patch.fee_amount = Math.round(ed.feeAmount);
      }
      if (ed.paymentUtr !== undefined) {
        const utr = typeof ed.paymentUtr === "string" ? ed.paymentUtr.trim().slice(0, 120) : "";
        patch.payment_utr = utr || null;
      }

      // Replace team_members cleanly while preserving pledges, tokens, and ID metadata
      await deleteRows("team_members", { team_id: `eq.${id}` });
      for (let pos = 0; pos < cleanedMembers.length; pos++) {
        const m = cleanedMembers[pos];
        const prev = m.originalPosition !== null ? existingByPos.get(m.originalPosition) : undefined;
        await insertRow("team_members", {
          team_id: id,
          position: pos,
          full_name: m.fullName,
          email: m.email,
          email_key: m.emailKey,
          college: m.college,
          programme: m.programme,
          id_object_path: prev?.id_object_path ?? null,
          id_content_type: prev?.id_content_type ?? null,
          id_size_bytes: prev?.id_size_bytes ?? null,
          id_uploaded_at: prev?.id_uploaded_at ?? null,
          portal_token_hash: prev?.portal_token_hash ?? null,
          pledge_signed_at: prev?.pledge_signed_at ?? null,
          pledge_rulebook_sha256: prev?.pledge_rulebook_sha256 ?? null,
          final_declaration_signed_at: prev?.final_declaration_signed_at ?? null,
        });
      }

      editedTeamDetails = true;
      detail.editedTeam = true;
      detail.memberCount = cleanedMembers.length;
    }

    if (input.paymentStatus !== undefined) {
      const pStatus = input.paymentStatus;
      if (pStatus !== "pending" && pStatus !== "confirmed" && pStatus !== "rejected") {
        return errorResponse(422, "Invalid payment status.", {
          paymentStatus: "Use pending, confirmed or rejected.",
        });
      }

      if (pStatus === "confirmed") {
        Object.assign(patch, {
          payment_status: "confirmed",
          payment_confirmed_at: new Date().toISOString(),
          payment_confirmed_by: auth.actor,
          payment_rejection_reason: null,
        });
        if (team.payment_proof_path) {
          shouldPurgePaymentProof = true;
          Object.assign(patch, {
            payment_proof_path: null,
            payment_proof_content_type: null,
            payment_proof_size_bytes: null,
          });
        }
        if (currentPaymentStatus !== "confirmed" || !team.confirmation_email_sent_at) {
          shouldSendConfirmationEmail = true;
        }
      } else if (pStatus === "rejected") {
        const reason = cleanMultiline(input.paymentRejectionReason ?? input.reason).slice(0, 1000);
        if (!reason) {
          return errorResponse(422, "Give a reason for rejecting the payment.", {
            paymentRejectionReason: "A payment rejection reason is required.",
          });
        }
        Object.assign(patch, {
          payment_status: "rejected",
          payment_confirmed_at: null,
          payment_confirmed_by: null,
          payment_rejection_reason: reason,
        });
      } else {
        Object.assign(patch, {
          payment_status: "pending",
          payment_confirmed_at: null,
          payment_confirmed_by: null,
          payment_rejection_reason: null,
        });
      }
      nextPaymentStatus = pStatus;
      detail.paymentStatus = pStatus;
      detail.paymentFrom = currentPaymentStatus;
    }

    if (input.resendConfirmationEmail === true) {
      if (nextPaymentStatus !== "confirmed") {
        return errorResponse(
          409,
          "Confirm the team's payment first before sending the registration confirmation email.",
        );
      }
      shouldSendConfirmationEmail = true;
    }

    if (input.resendAllPortalKeys === true) {
      if (team.verification_status !== "verified" && input.verificationStatus !== "verified") {
        return errorResponse(
          409,
          "Verify the team first before resending portal keys.",
        );
      }
      shouldReissueAllPortalKeys = true;
    }

    if (input.verificationStatus !== undefined) {
      const status = input.verificationStatus;
      if (status !== "pending" && status !== "verified" && status !== "rejected") {
        return errorResponse(422, "Invalid verification status.", {
          verificationStatus: "Use pending, verified or rejected.",
        });
      }

      if (status === "verified") {
        if (nextPaymentStatus !== "confirmed") {
          return errorResponse(
            409,
            "Payment must be confirmed first before verifying the team.",
            {
              paymentStatus: "Confirm payment before team verification.",
            },
          );
        }
        const missing = team.team_members.filter((m) => !m.id_uploaded_at).length;
        if (missing > 0 && input.skipIdCheck !== true) {
          return errorResponse(409, `${missing} member(s) have not uploaded a college ID.`, {
            verificationStatus: "Every member needs an uploaded college ID first.",
          });
        }
        Object.assign(patch, {
          verification_status: "verified",
          rejection_reason: null,
          verified_at: new Date().toISOString(),
          verified_by: auth.actor,
        });
        shouldPurgeCollegeIds = true;
      } else if (status === "rejected") {
        const reason = cleanMultiline(input.reason).slice(0, 1000);
        if (!reason) {
          return errorResponse(422, "Give a reason for the rejection.", {
            reason: "A rejection reason is required.",
          });
        }
        Object.assign(patch, {
          verification_status: "rejected",
          rejection_reason: reason,
          verified_at: null,
          verified_by: null,
        });
      } else {
        Object.assign(patch, {
          verification_status: "pending",
          rejection_reason: null,
          verified_at: null,
          verified_by: null,
        });
      }
      detail.verificationStatus = status;
      detail.from = team.verification_status;
    }

    if (input.legalHold !== undefined) {
      if (typeof input.legalHold !== "boolean") {
        return errorResponse(422, "legalHold must be true or false.");
      }
      patch.legal_hold = input.legalHold;
      detail.legalHold = input.legalHold;
    }

    if (
      Object.keys(patch).length === 0 &&
      !shouldSendConfirmationEmail &&
      !shouldReissueAllPortalKeys &&
      !editedTeamDetails
    ) {
      return errorResponse(422, "Nothing to update.");
    }

    // Automatically free Supabase Storage when payment proof is verified
    let paymentProofCleared = false;
    if (shouldPurgePaymentProof && team.payment_proof_path) {
      await removeObjects([team.payment_proof_path], PAYMENT_PROOFS_BUCKET).catch(() => undefined);
      paymentProofCleared = true;
      detail.paymentProofCleared = true;
    }

    // Automatically free Supabase Storage when college IDs are verified
    let collegeIdsCleared = 0;
    if (shouldPurgeCollegeIds) {
      const idPaths = team.team_members
        .map((m) => m.id_object_path)
        .filter((p): p is string => Boolean(p));
      if (idPaths.length > 0) {
        await removeObjects(idPaths, ID_BUCKET).catch(() => undefined);
        await updateRows(
          "team_members",
          { team_id: `eq.${id}` },
          {
            id_object_path: null,
            id_content_type: null,
            id_size_bytes: null,
          },
        );
        collegeIdsCleared = idPaths.length;
        detail.collegeIdsCleared = collegeIdsCleared;
      }
    }

    if (Object.keys(patch).length > 0) {
      await updateRows("teams", { id: `eq.${id}` }, patch);
      await audit(auth.actor, "registration_updated", id, detail);
    }

    let confirmationEmail: ConfirmationEmailResult | null = null;
    if (shouldSendConfirmationEmail) {
      confirmationEmail = await sendRegistrationConfirmationEmail(id);
      await audit(auth.actor, "registration_confirmation_emailed", id, {
        delivery: confirmationEmail.delivery,
        emailedCount: confirmationEmail.emailedCount,
        failedCount: confirmationEmail.failedRecipients.length,
      });
    }

    let portal: ActivationResult | null = null;
    if (shouldReissueAllPortalKeys) {
      portal = await reissueAllTeamKeys(id);
      if (portal) {
        await audit(auth.actor, "portal_keys_reissued_all", id, {
          teamCode: portal.teamCode,
          delivery: portal.delivery,
          manualCount: portal.manualKeys.length,
        });
      }
    } else if (patch.verification_status === "verified") {
      portal = await activateTeam(id);
      await audit(auth.actor, "portal_activated", id, {
        teamCode: portal.teamCode,
        delivery: portal.delivery,
        alreadyActive: portal.alreadyActive,
      });
    }

    return okResponse({
      ...(await loadTeam(id)),
      storageCleared: {
        paymentProofCleared,
        collegeIdsCleared,
      },
      ...(confirmationEmail ? { confirmationEmail } : {}),
      ...(portal ? { portal } : {}),
    });
  } catch (error) {
    return serverError("admin-registration-update", error);
  }
}

/**
 * DELETE /api/admin/registrations/{id}
 * Permanently deletes a registration (e.g. bogus/test teams), cascades to team_members,
 * and cleans up any uploaded college IDs and payment proof files.
 */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    if (!isDatabaseConfigured(getConfig())) return notConfigured();
    const auth = await requireAdmin(request, ["oc"]);
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    if (!TEAM_ID_PATTERN.test(id)) return errorResponse(404, "Registration not found.");

    const team = await loadTeam(id);
    if (!team) return errorResponse(404, "Registration not found.");

    if (team.legal_hold) {
      return errorResponse(409, "Cannot delete a registration that is under legal hold.");
    }

    const idPaths = team.team_members
      .map((m) => m.id_object_path)
      .filter((p): p is string => Boolean(p));
    if (idPaths.length > 0) {
      await removeObjects(idPaths, ID_BUCKET).catch(() => undefined);
    }
    if (team.payment_proof_path) {
      await removeObjects([team.payment_proof_path], PAYMENT_PROOFS_BUCKET).catch(() => undefined);
    }

    await deleteRows("teams", { id: `eq.${id}` });
    await audit(auth.actor, "registration_deleted", id, {
      teamName: team.team_name,
    });

    return okResponse({ deleted: true, id, teamName: team.team_name });
  } catch (error) {
    return serverError("admin-registration-delete", error);
  }
}
