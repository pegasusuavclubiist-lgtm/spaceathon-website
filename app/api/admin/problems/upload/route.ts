import { requireAdmin } from "@/lib/admin";
import { TECH } from "@/lib/admin-routes";
import { audit } from "@/lib/audit";
import { encryptBuffer } from "@/lib/crypto-files";
import { errorResponse, okResponse } from "@/lib/http";
import { appendLedger } from "@/lib/ledger";
import { route } from "@/lib/route";
import { TRACKS } from "@/lib/rules";
import { newId, sha256Hex } from "@/lib/security";
import { insertRow, PROBLEMS_BUCKET, uploadObject } from "@/lib/supabase";
import { cleanLine } from "@/lib/validation";

const KINDS = ["statement", "dataset", "starter", "other"];
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB per encrypted problem file

/**
 * POST /api/admin/problems/upload (multipart/form-data)
 * Encrypts the uploaded problem statement/dataset with AES-256-GCM before
 * storing it in the private `problems` bucket. Problem files remain completely
 * hidden from teams until the admin presses Release (and clock sync allows).
 */
export const POST = route("admin-problem-upload", async (request) => {
  const auth = await requireAdmin(request, TECH);
  if (!auth.ok) return auth.response;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse(400, "Send multipart/form-data with a file.");
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return errorResponse(422, "Attach a non-empty file to upload.");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return errorResponse(413, "File exceeds the 20 MB encrypted upload limit.");
  }

  const track = cleanLine(form.get("track"));
  const kind = cleanLine(form.get("kind")) || "statement";
  const name = cleanLine(form.get("name") || file.name).slice(0, 120);
  const problemGroup = cleanLine(form.get("problemGroup")).slice(0, 60) || null;
  const description = cleanLine(form.get("description")).slice(0, 400) || null;

  const fieldErrors: Record<string, string> = {};
  if (!(TRACKS as readonly string[]).includes(track)) {
    fieldErrors.track = "Choose Beginner or Advanced.";
  }
  if (!KINDS.includes(kind)) {
    fieldErrors.kind = `Kind must be one of ${KINDS.join(", ")}.`;
  }
  if (!name) fieldErrors.name = "Give the file a name.";
  if (Object.keys(fieldErrors).length > 0) {
    return errorResponse(422, "Please fix the highlighted fields.", fieldErrors);
  }

  const plainBytes = new Uint8Array(await file.arrayBuffer());
  const plainSha256 = sha256Hex(plainBytes);
  const { ciphertext, iv, tag } = encryptBuffer(plainBytes);

  const id = newId("prob");
  const safeName = file.name.replace(/[^\w.-]/g, "_").slice(0, 80) || "problem.bin";
  const objectPath = `${track.toLowerCase()}/${id}_${safeName}.enc`;

  await uploadObject(objectPath, ciphertext, "application/octet-stream", PROBLEMS_BUCKET);

  const contentType = file.type || "application/octet-stream";
  try {
    await insertRow(
      "problem_files",
      {
        id,
        track,
        kind,
        name,
        content_type: contentType,
        object_path: objectPath,
        size_bytes: plainBytes.byteLength,
        sha256: plainSha256,
        uploaded_by: auth.actor,
        encrypted: true,
        enc_iv: iv,
        enc_tag: tag,
        problem_group: problemGroup,
        description,
      },
      "id",
    );
  } catch {
    return errorResponse(
      500,
      "Failed to save encrypted metadata. Make sure SQL migration 0005_problems_release_master_announcements.sql has been run in Supabase.",
    );
  }

  await audit(auth.actor, "problem_file_uploaded_encrypted", id, {
    track,
    kind,
    problemGroup,
    sha256: plainSha256,
    encrypted: true,
  });
  await appendLedger("problem_file_encrypted", id, {
    track,
    kind,
    problemGroup,
    sha256: plainSha256,
  });

  return okResponse(
    {
      id,
      track,
      kind,
      name,
      problemGroup,
      size: plainBytes.byteLength,
      sha256: plainSha256,
      encrypted: true,
    },
    201,
  );
});
