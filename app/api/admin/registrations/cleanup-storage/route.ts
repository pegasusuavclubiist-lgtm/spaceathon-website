import { requireAdmin } from "@/lib/admin";
import { audit } from "@/lib/audit";
import { getConfig, isDatabaseConfigured } from "@/lib/config";
import { notConfigured, okResponse, serverError } from "@/lib/http";
import {
  ID_BUCKET,
  PAYMENT_PROOFS_BUCKET,
  removeObjects,
  selectRows,
  updateRows,
} from "@/lib/supabase";

interface StorageTeamRow {
  id: string;
  payment_status: string | null;
  payment_proof_path: string | null;
  verification_status: string;
  team_members: Array<{
    id_object_path: string | null;
  }>;
}

/**
 * POST /api/admin/registrations/cleanup-storage
 * Clears Supabase Storage files for already-verified items:
 * 1) Payment proofs on teams where payment_status = 'confirmed'
 * 2) College IDs on teams where verification_status = 'verified'
 * Keeps uploaded_at timestamps for audit history while freeing storage space.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    if (!isDatabaseConfigured(getConfig())) return notConfigured();
    const auth = await requireAdmin(request, ["oc"]);
    if (!auth.ok) return auth.response;

    const { rows } = await selectRows<StorageTeamRow>("teams", {
      select: "id,payment_status,payment_proof_path,verification_status,team_members(id_object_path)",
      limit: "1000",
    });

    const proofPaths: string[] = [];
    const proofTeamIds: string[] = [];
    const idPaths: string[] = [];
    const idTeamIds: string[] = [];

    for (const t of rows) {
      if (t.payment_status === "confirmed" && t.payment_proof_path) {
        proofPaths.push(t.payment_proof_path);
        proofTeamIds.push(t.id);
      }
      if (t.verification_status === "verified") {
        const memberPaths = (t.team_members ?? [])
          .map((m) => m.id_object_path)
          .filter((p): p is string => Boolean(p));
        if (memberPaths.length > 0) {
          idPaths.push(...memberPaths);
          idTeamIds.push(t.id);
        }
      }
    }

    if (proofPaths.length > 0) {
      await removeObjects(proofPaths, PAYMENT_PROOFS_BUCKET).catch(() => undefined);
      for (const tid of proofTeamIds) {
        await updateRows(
          "teams",
          { id: `eq.${tid}` },
          {
            payment_proof_path: null,
            payment_proof_content_type: null,
            payment_proof_size_bytes: null,
          },
        );
      }
    }

    if (idPaths.length > 0) {
      await removeObjects(idPaths, ID_BUCKET).catch(() => undefined);
      for (const tid of idTeamIds) {
        await updateRows(
          "team_members",
          { team_id: `eq.${tid}` },
          {
            id_object_path: null,
            id_content_type: null,
            id_size_bytes: null,
          },
        );
      }
    }

    await audit(auth.actor, "storage_cleanup_verified", null, {
      paymentProofsCleared: proofPaths.length,
      collegeIdsCleared: idPaths.length,
    });

    return okResponse({
      paymentProofsCleared: proofPaths.length,
      collegeIdsCleared: idPaths.length,
    });
  } catch (error) {
    return serverError("admin-cleanup-storage", error);
  }
}
