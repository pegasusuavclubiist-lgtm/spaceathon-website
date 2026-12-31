/**
 * AES-256-GCM encryption for problem statements & datasets at rest in Supabase
 * Storage, plus lightweight PDF watermark injection for binary statements.
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function deriveEncryptionKey(): Buffer {
  const secret =
    process.env.PROBLEM_ENCRYPTION_KEY?.trim() ||
    process.env.TEAM_SEED_SECRET?.trim() ||
    process.env.ADMIN_API_TOKEN?.trim() ||
    "kosmodrome-2027-problem-vault-fallback";
  return createHash("sha256").update(`kosmodrome-aes256gcm:${secret}`).digest();
}

export function encryptBuffer(plain: Uint8Array): {
  ciphertext: Buffer;
  iv: string;
  tag: string;
} {
  const key = deriveEncryptionKey();
  const ivBuf = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, ivBuf);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tagBuf = cipher.getAuthTag();
  return {
    ciphertext: encrypted,
    iv: ivBuf.toString("base64"),
    tag: tagBuf.toString("base64"),
  };
}

export function decryptBuffer(
  ciphertext: Uint8Array,
  ivBase64: string,
  tagBase64: string,
): Buffer {
  const key = deriveEncryptionKey();
  const ivBuf = Buffer.from(ivBase64, "base64");
  const tagBuf = Buffer.from(tagBase64, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, ivBuf);
  decipher.setAuthTag(tagBuf);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function isPdf(contentType: string, name: string): boolean {
  return /^application\/pdf/i.test(contentType) || /\.pdf$/i.test(name);
}

/**
 * Append a traceable, spec-safe PDF comment watermark right before %%EOF (or
 * at end of stream) so leaked PDF statements can be traced back to the team
 * without breaking PDF readers.
 */
export function watermarkPdf(
  pdfBytes: Uint8Array,
  teamCode: string,
  teamSeed: string,
): Buffer {
  const buf = Buffer.from(pdfBytes);
  const stamp = `\n% KOSMODROME-2027-WATERMARK TEAM=${teamCode} SEED=${teamSeed.slice(0, 12)} ISSUED=${new Date().toISOString()}\n`;
  const stampBuf = Buffer.from(stamp, "ascii");
  const eofIdx = buf.lastIndexOf(Buffer.from("%%EOF", "ascii"));
  if (eofIdx !== -1) {
    return Buffer.concat([buf.subarray(0, eofIdx), stampBuf, buf.subarray(eofIdx)]);
  }
  return Buffer.concat([buf, stampBuf]);
}
