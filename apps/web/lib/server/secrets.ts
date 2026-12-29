import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { config } from "./config";

/**
 * AES-256-GCM. `context` (for example "tenant-id:access") is authenticated but
 * not stored, so a value copied to another business's row will not decrypt.
 */
export function encryptSecret(plain: string, context: string, key = config.tokenEncryptionKey): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), data].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

export function decryptSecret(stored: string, context: string, key = config.tokenEncryptionKey): string {
  const [version, iv, tag, data] = stored.split(".");
  if (version !== "v1" || !iv || !tag || data === undefined) throw new Error("Unknown encrypted value format");
  const authTag = Buffer.from(tag, "base64url");
  if (authTag.length !== 16) throw new Error("Unknown encrypted value format");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"), { authTagLength: 16 })
    .setAAD(Buffer.from(context))
    .setAuthTag(authTag);
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}
