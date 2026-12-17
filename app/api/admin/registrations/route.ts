import { activateTeam, type ActivationResult } from "@/lib/activation";
import { requireAdmin } from "@/lib/admin";
import { audit } from "@/lib/audit";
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
import { PROGRAMMES, TRACKS } from "@/lib/rules";
import { newId, newUploadToken, sha256Hex } from "@/lib/security";
import { rpc, selectRows, SupabaseError, updateRows } from "@/lib/supabase";
import {
  cleanLine,
  FEE_BY_CATEGORY,
  normaliseEmail,
  type ParticipantCategory,
} from "@/lib/validation";

const STATUSES = ["pending", "verified", "rejected"];
const PAYMENT_STATUSES = ["pending", "confirmed", "rejected"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** GET /api/admin/registrations?status=&paymentStatus=&track=&limit=&offset= */
export async function GET(request: Request): Promise<Response> {
  try {
    if (!isDatabaseConfigured(getConfig())) return notConfigured();
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;

    const url = new URL(request.url);
    const status = url.searchParams.get("status");
    const paymentStatus = url.searchParams.get("paymentStatus");
    const track = url.searchParams.get("track");
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 50, 1), 200);
    const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0);

    if (status && !STATUSES.includes(status)) return errorResponse(400, "Unknown status.");
    if (paymentStatus && !PAYMENT_STATUSES.includes(paymentStatus)) {
      return errorResponse(400, "Unknown payment status.");
    }
    if (track && !(TRACKS as readonly string[]).includes(track)) {
      return errorResponse(400, "Unknown track.");
    }

    const params: Record<string, string> = {
      select:
        "id,team_name,team_code,track,leader_email,verification_status,rejection_reason,legal_hold,created_at," +
        "participant_category,fee_amount,payment_status,payment_utr,payment_proof_path,payment_proof_uploaded_at," +
        "payment_confirmed_at,payment_confirmed_by,payment_rejection_reason,confirmation_email_sent_at," +
        "team_members(position,full_name,email,college,programme,id_object_path,id_uploaded_at)",
      order: "created_at.desc",
      limit: String(limit),
      offset: String(offset),
    };
    if (status) params.verification_status = `eq.${status}`;
    if (paymentStatus) params.payment_status = `eq.${paymentStatus}`;
    if (track) params.track = `eq.${track}`;

    const { rows, total } = await selectRows("teams", params, { count: true });
    return okResponse({ total, limit, offset, registrations: rows });
  } catch (error) {
    return serverError("admin-registrations", error);
  }
}

/**
 * POST /api/admin/registrations
 * Manually add a team registration from the Admin Portal (OC only).
 * Supports optional immediate payment confirmation, confirmation email dispatch,
 * and immediate verification + portal key activation.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const config = getConfig();
    if (!isDatabaseConfigured(config)) return notConfigured();
    const auth = await requireAdmin(request, ["oc"]);
    if (!auth.ok) return auth.response;

    const body = await readJson(request, 32 * 1024);
    if (!body.ok) return body.response;
    const input = (body.body ?? {}) as Record<string, unknown>;

    const teamName = cleanLine(input.teamName).slice(0, 80);
    const track = cleanLine(input.track);
    const rawCategory = cleanLine(input.participantCategory).toLowerCase();
    const participantCategory: ParticipantCategory =
      rawCategory === "iist" ? "iist" : "outsider";
    const feeAmount =
      input.feeAmount !== undefined &&
      input.feeAmount !== "" &&
      Number.isFinite(Number(input.feeAmount)) &&
      Number(input.feeAmount) >= 0
        ? Math.round(Number(input.feeAmount))
        : FEE_BY_CATEGORY[participantCategory];
    const paymentUtr = cleanLine(input.paymentUtr).slice(0, 64) || "MANUAL-OC";
    const confirmPayment = input.confirmPayment === true;
    const verifyImmediately = confirmPayment && input.verifyImmediately === true;
    const sendEmail = confirmPayment && input.sendConfirmationEmail !== false;

    const rawMembers = Array.isArray(input.members) ? input.members : [];
    const fieldErrors: Record<string, string> = {};

    if (teamName.length < 2) fieldErrors.teamName = "Enter a team name (min 2 chars).";
    if (!(TRACKS as readonly string[]).includes(track)) {
      fieldErrors.track = "Choose Beginner or Advanced.";
    }
    if (rawMembers.length < 2 || rawMembers.length > 4) {
      fieldErrors.members = "Add 2 to 4 members.";
    }

    const members: Array<{
      position: number;
      full_name: string;
      email: string;
      college: string;
      programme: string;
    }> = [];
    const seenEmails = new Set<string>();

    rawMembers.forEach((raw, idx) => {
      const m = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      const fullName = cleanLine(m.fullName).slice(0, 100);
      const email = normaliseEmail(m.email);
      const college = cleanLine(m.college).slice(0, 150);
      const programme = cleanLine(m.programme);

      if (!fullName) fieldErrors[`members.${idx}.fullName`] = "Name required.";
      if (!EMAIL_RE.test(email)) fieldErrors[`members.${idx}.email`] = "Valid email required.";
      else if (seenEmails.has(email)) fieldErrors[`members.${idx}.email`] = "Duplicate member email.";
      else seenEmails.add(email);

      if (!college) fieldErrors[`members.${idx}.college`] = "Institution required.";
      if (!(PROGRAMMES as readonly string[]).includes(programme)) {
        fieldErrors[`members.${idx}.programme`] = "Choose a valid programme.";
      }

      members.push({
        position: idx,
        full_name: fullName,
        email,
        college,
        programme,
      });
    });

    const leaderEmail = normaliseEmail(input.leaderEmail) || members[0]?.email || "";
    if (!EMAIL_RE.test(leaderEmail)) {
      fieldErrors.leaderEmail = "Enter a valid leader email.";
    }

    if (Object.keys(fieldErrors).length > 0) {
      return errorResponse(422, "Please fix the highlighted fields.", fieldErrors);
    }

    const id = newId("reg");
    const uploadToken = newUploadToken();
    const payloadHash = sha256Hex(
      JSON.stringify({ id, teamName: teamName.toLowerCase(), track, leaderEmail, members }),
    );

    try {
      await rpc<{ id: string; created_at: string }>("register_team", {
        p_team: {
          id,
          team_name: teamName,
          track,
          leader_email: leaderEmail,
          payload_hash: payloadHash,
          upload_token_hash: sha256Hex(uploadToken),
          rulebook_sha256: config.rulebookSha256 ?? "",
          participant_category: participantCategory,
          fee_amount: feeAmount,
          payment_utr: paymentUtr,
        },
        p_members: members,
      });
    } catch (error) {
      if (error instanceof SupabaseError && error.code === "23505") {
        const msg = error.message.includes("team_members_email_unique")
          ? "One of the member emails is already registered in another team."
          : "A team with this name is already registered.";
        return errorResponse(409, msg);
      }
      throw error;
    }

    const now = new Date().toISOString();
    if (confirmPayment) {
      await updateRows(
        "teams",
        { id: `eq.${id}` },
        {
          payment_status: "confirmed",
          payment_confirmed_at: now,
          payment_confirmed_by: auth.actor,
          ...(verifyImmediately
            ? {
                verification_status: "verified",
                verified_at: now,
                verified_by: auth.actor,
              }
            : {}),
        },
      );
    }

    await audit(auth.actor, "registration_created_manually", id, {
      teamName,
      track,
      participantCategory,
      feeAmount,
      confirmPayment,
      verifyImmediately,
    });

    let confirmationEmail: ConfirmationEmailResult | null = null;
    if (sendEmail) {
      confirmationEmail = await sendRegistrationConfirmationEmail(id);
      await audit(auth.actor, "registration_confirmation_emailed", id, {
        delivery: confirmationEmail.delivery,
        emailedCount: confirmationEmail.emailedCount,
      });
    }

    let portal: ActivationResult | null = null;
    if (verifyImmediately) {
      portal = await activateTeam(id);
      await audit(auth.actor, "portal_activated", id, {
        teamCode: portal.teamCode,
        delivery: portal.delivery,
        alreadyActive: portal.alreadyActive,
      });
    }

    return okResponse(
      {
        id,
        teamName,
        track,
        paymentStatus: confirmPayment ? "confirmed" : "pending",
        verificationStatus: verifyImmediately ? "verified" : "pending",
        ...(confirmationEmail ? { confirmationEmail } : {}),
        ...(portal ? { portal } : {}),
      },
      201,
    );
  } catch (error) {
    return serverError("admin-registration-create", error);
  }
}
