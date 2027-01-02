import crypto from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

export type StorageBucket = "uploads" | "media";
export type RasterExt = "jpg" | "png" | "webp";

export const MAX_PRINT_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_MEDIA_UPLOAD_BYTES = 8 * 1024 * 1024;
export const MAX_UPLOADS_DIR_BYTES = 512 * 1024 * 1024;
export const ORPHAN_MIN_AGE_MS = 30 * 60 * 1000;

const SAFE_STORAGE_FILE_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{3,90}$/;

const EXT_TO_MIME: Record<RasterExt, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/**
 * Resolves the root storage directory alongside store-db.json (or /data on Railway Volume).
 */
export function resolveStorageDir(bucket: StorageBucket): string {
  const explicit = process.env.STORE_STORAGE_DIR?.trim();
  if (explicit) {
    return path.join(path.resolve(explicit), bucket);
  }

  const volumeDir = process.env.RAILWAY_VOLUME_MOUNT_PATH?.trim();
  if (volumeDir) {
    return path.join(path.resolve(volumeDir), bucket);
  }

  return path.join(process.cwd(), "src", "data", "storage", bucket);
}

/**
 * Normalizes and validates storage file IDs against path traversal and unexpected characters.
 */
export function sanitizeStorageFileId(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.includes("..") ||
    trimmed.includes("/") ||
    trimmed.includes("\\")
  ) {
    return undefined;
  }
  if (!SAFE_STORAGE_FILE_REGEX.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

/**
 * Inspects file magic bytes to allowlist strictly binary JPEG, PNG, or WebP images.
 * Blocks SVG, HTML, scripts, and disguised payloads regardless of filename or MIME header.
 */
export function detectRasterImageSignature(
  buffer: Buffer
): { ext: RasterExt; mimeType: string } | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: "jpg", mimeType: EXT_TO_MIME.jpg };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: "png", mimeType: EXT_TO_MIME.png };
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mimeType: EXT_TO_MIME.webp };
  }

  return null;
}

export class StorageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageValidationError";
  }
}

export async function saveBinaryImage(
  bucket: StorageBucket,
  buffer: Buffer,
  prefix = "img"
): Promise<{
  fileId: string;
  ext: RasterExt;
  mimeType: string;
  bytes: number;
}> {
  const maxBytes =
    bucket === "uploads" ? MAX_PRINT_UPLOAD_BYTES : MAX_MEDIA_UPLOAD_BYTES;
  if (buffer.length === 0 || buffer.length > maxBytes) {
    throw new StorageValidationError(
      `Размер файла должен быть не больше ${Math.round(maxBytes / (1024 * 1024))} МБ.`
    );
  }

  const detected = detectRasterImageSignature(buffer);
  if (!detected) {
    throw new StorageValidationError(
      "Поддерживаются только настоящие растровые изображения JPEG, PNG или WebP."
    );
  }

  const cleanPrefix =
    prefix.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 18) || "img";
  const fileId = `${cleanPrefix}-${Date.now()}-${crypto.randomBytes(8).toString("hex")}.${detected.ext}`;
  const dir = resolveStorageDir(bucket);
  const targetPath = path.join(dir, fileId);

  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(targetPath, buffer);

  return {
    fileId,
    ext: detected.ext,
    mimeType: detected.mimeType,
    bytes: buffer.length,
  };
}

export async function readBinaryImage(
  bucket: StorageBucket,
  rawFileId: unknown
): Promise<{
  fileId: string;
  buffer: Buffer;
  mimeType: string;
} | null> {
  const fileId = sanitizeStorageFileId(rawFileId);
  if (!fileId) return null;

  const dir = resolveStorageDir(bucket);
  const resolvedPath = path.resolve(/*turbopackIgnore: true*/ dir, fileId);
  const resolvedRoot = path.resolve(/*turbopackIgnore: true*/ dir);

  if (!resolvedPath.startsWith(`${resolvedRoot}${path.sep}`)) {
    return null;
  }

  try {
    const buffer = await fs.readFile(/*turbopackIgnore: true*/ resolvedPath);
    const detected = detectRasterImageSignature(buffer);
    if (!detected) return null;
    return {
      fileId,
      buffer,
      mimeType: detected.mimeType,
    };
  } catch {
    return null;
  }
}

async function listBucketFiles(
  bucket: StorageBucket
): Promise<Array<{ name: string; fullPath: string; size: number; mtimeMs: number }>> {
  const dir = resolveStorageDir(bucket);
  const resolvedRoot = path.resolve(/*turbopackIgnore: true*/ dir);

  try {
    const entries = await fs.readdir(/*turbopackIgnore: true*/ resolvedRoot, {
      withFileTypes: true,
    });
    const results: Array<{
      name: string;
      fullPath: string;
      size: number;
      mtimeMs: number;
    }> = [];
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!sanitizeStorageFileId(entry.name)) continue;
      const fullPath = path.resolve(/*turbopackIgnore: true*/ resolvedRoot, entry.name);
      if (!fullPath.startsWith(`${resolvedRoot}${path.sep}`)) continue;
      try {
        const st = await fs.stat(/*turbopackIgnore: true*/ fullPath);
        results.push({
          name: entry.name,
          fullPath,
          size: st.size,
          mtimeMs: st.mtimeMs,
        });
      } catch {
        // Skip disappearing file
      }
    }
    return results;
  } catch {
    return [];
  }
}

/**
 * Computes file counts and byte totals for persistent print uploads and admin catalog media.
 */
export async function getStorageStats(
  referencedUploadIds?: Set<string>,
  minOrphanAgeMs = ORPHAN_MIN_AGE_MS
): Promise<{
  uploadsCount: number;
  uploadsBytes: number;
  mediaCount: number;
  mediaBytes: number;
  orphanUploadsCount: number;
}> {
  const [uploads, media] = await Promise.all([
    listBucketFiles("uploads"),
    listBucketFiles("media"),
  ]);

  const now = Date.now();
  const uploadsBytes = uploads.reduce((sum, f) => sum + f.size, 0);
  const mediaBytes = media.reduce((sum, f) => sum + f.size, 0);
  const orphanUploadsCount = referencedUploadIds
    ? uploads.filter(
        (f) =>
          !referencedUploadIds.has(f.name) &&
          (minOrphanAgeMs <= 0 || now - f.mtimeMs >= minOrphanAgeMs)
      ).length
    : 0;

  return {
    uploadsCount: uploads.length,
    uploadsBytes,
    mediaCount: media.length,
    mediaBytes,
    orphanUploadsCount,
  };
}

/**
 * Deletes uploaded 300 DPI originals that are no longer referenced by any saved order or cloud draft.
 */
export async function cleanupOrphanUploads(
  referencedIds: Set<string>,
  minAgeMs = ORPHAN_MIN_AGE_MS
): Promise<{ deletedCount: number; freedBytes: number }> {
  const uploads = await listBucketFiles("uploads");
  const now = Date.now();
  let deletedCount = 0;
  let freedBytes = 0;

  for (const file of uploads) {
    if (referencedIds.has(file.name)) continue;
    if (minAgeMs > 0 && now - file.mtimeMs < minAgeMs) continue;
    try {
      await fs.unlink(/*turbopackIgnore: true*/ file.fullPath);
      deletedCount += 1;
      freedBytes += file.size;
    } catch {
      // Ignore already-removed file
    }
  }

  return { deletedCount, freedBytes };
}

/**
 * Enforces a hard ceiling on total disk usage in the unauthenticated uploads bucket,
 * opportunistically sweeping >60-minute unreferenced orphans if usage exceeds 80% of quota.
 */
export async function enforceUploadsQuota(
  incomingBytes: number,
  referencedIds: Set<string>
): Promise<{ allowed: boolean; currentBytes: number }> {
  const initialFiles = await listBucketFiles("uploads");
  let currentBytes = initialFiles.reduce((sum, f) => sum + f.size, 0);

  if (currentBytes + incomingBytes > MAX_UPLOADS_DIR_BYTES * 0.8) {
    const swept = await cleanupOrphanUploads(referencedIds, 60 * 60 * 1000);
    if (swept.freedBytes > 0) {
      currentBytes = Math.max(0, currentBytes - swept.freedBytes);
    }
  }

  return {
    allowed: currentBytes + incomingBytes <= MAX_UPLOADS_DIR_BYTES,
    currentBytes,
  };
}
