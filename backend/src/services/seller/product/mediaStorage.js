"use strict";

/*
=========================================================
SJR CROWNIA — PRODUCT MEDIA STORAGE
FILE: src/services/seller/product/mediaStorage.js

POLICY
---------------------------------------------------------
The same bytes are stored ONCE on disk. A manifest entry
per SHA-256 hash tracks:

  { hash, url, relativePath, size, mimetype,
    createdAt, lastAccessAt, refCount }

• Same bytes, same product       → DB rejects (409)
• Same bytes, different product  → ALLOWED; both products
                                    reference the same
                                    physical file; manifest
                                    refCount is incremented
• Deleting the last reference    → file + manifest removed

The manifest is a DISK LIFECYCLE INDEX, not a duplicate
rejecter. saveBuffer NEVER throws DuplicateMediaError by
default. Duplicate rejection is the caller's / DB's job.

`rejectDuplicates: true` is available for callers that want
the old "throw on manifest hit" behaviour (rarely useful).
=========================================================
*/

const fs = require("fs/promises");
const fssync = require("fs");
const path = require("path");
const crypto = require("crypto");

/* =========================================================
   CONFIG
========================================================= */

const UPLOAD_ROOT = path.resolve(
  process.env.MEDIA_UPLOAD_DIR || path.join(process.cwd(), "uploads")
);

const PUBLIC_PREFIX = (
  process.env.MEDIA_PUBLIC_PATH || "/uploads"
).replace(/\/+$/, "");

const MANIFEST_DIR_NAME = ".manifest";

const MANIFEST_ROOT = path.join(UPLOAD_ROOT, MANIFEST_DIR_NAME);

const SAFE_SEGMENT = /^[a-z0-9._-]+$/i;
const SAFE_EXTENSION = /^\.[a-z0-9]{2,5}$/i;
const HASH_REGEX = /^[0-9a-f]{64}$/;

/* =========================================================
   ERRORS
========================================================= */

class DuplicateMediaError extends Error {
  constructor({ hash, existingUrl, mimetype, size }) {
    super("This media file is already stored on the server.");
    this.name = "DuplicateMediaError";
    this.code = "DUPLICATE_MEDIA_CONTENT";
    this.statusCode = 409;
    this.isDuplicateMedia = true;
    this.hash = hash;
    this.existingUrl = existingUrl || null;
    this.mimetype = mimetype || null;
    this.size = typeof size === "number" ? size : null;
  }
}

class InvalidMediaInputError extends Error {
  constructor(message) {
    super(message);
    this.name = "InvalidMediaInputError";
    this.code = "INVALID_MEDIA_INPUT";
    this.statusCode = 400;
    this.isInvalidMediaInput = true;
  }
}

/* =========================================================
   PATH SAFETY
========================================================= */

function isInsideRoot(target) {
  const resolved = path.resolve(target);
  return (
    resolved === UPLOAD_ROOT ||
    resolved.startsWith(UPLOAD_ROOT + path.sep)
  );
}

function safeSegments(folder) {
  const segments = String(folder || "")
    .split("/")
    .filter(Boolean);

  if (segments.length === 0) {
    throw new InvalidMediaInputError("saveBuffer: folder is required.");
  }

  for (const segment of segments) {
    if (
      segment === "." ||
      segment === ".." ||
      !SAFE_SEGMENT.test(segment)
    ) {
      throw new InvalidMediaInputError(
        "saveBuffer: folder contains invalid segments."
      );
    }
  }

  return segments;
}

/* =========================================================
   HASHING
========================================================= */

function hashBuffer(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

/* =========================================================
   MANIFEST I/O
========================================================= */

async function ensureManifestRoot() {
  await fs.mkdir(MANIFEST_ROOT, { recursive: true });
}

function manifestPathFor(hash) {
  return path.join(MANIFEST_ROOT, `${hash}.json`);
}

async function readManifest(hash) {
  if (!HASH_REGEX.test(hash)) return null;

  try {
    const raw = await fs.readFile(manifestPathFor(hash), "utf8");
    if (!raw) return null;

    const parsed = JSON.parse(raw);

    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.url !== "string"
    ) {
      return null;
    }

    return parsed;
  } catch (error) {
    if (error && error.code === "ENOENT") return null;
    throw error;
  }
}

async function writeManifest(hash, data) {
  await ensureManifestRoot();

  const target = manifestPathFor(hash);
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;

  await fs.writeFile(tmp, JSON.stringify(data, null, 2), {
    encoding: "utf8",
  });

  await fs.rename(tmp, target);
}

async function deleteManifest(hash) {
  if (!HASH_REGEX.test(hash)) return;

  try {
    await fs.unlink(manifestPathFor(hash));
  } catch (error) {
    if (error && error.code === "ENOENT") return;
    throw error;
  }
}

/* =========================================================
   URL <-> HASH LOOKUP
========================================================= */

async function findManifestByUrl(url) {
  if (typeof url !== "string" || !url.trim()) return null;

  const target = url.trim();

  let entries;

  try {
    entries = await fs.readdir(MANIFEST_ROOT);
  } catch (error) {
    if (error && error.code === "ENOENT") return null;
    throw error;
  }

  for (const entry of entries) {
    if (!entry.endsWith(".json")) continue;

    const hash = entry.slice(0, -5);
    if (!HASH_REGEX.test(hash)) continue;

    const manifest = await readManifest(hash).catch(() => null);
    if (!manifest) continue;

    if (manifest.url === target) {
      return { hash, manifest };
    }
  }

  return null;
}

/* =========================================================
   SAVE BUFFER
   ---------------------------------------------------------
   options:
     • buffer              (required)
     • extension           (required)
     • folder              (required)
     • mimetype            (optional)
     • rejectDuplicates    (default false)
         Only meaningful when skipDuplicateCheck is false.
         true  → throw DuplicateMediaError on a manifest hit.
         false → return the existing URL (default).

     • skipDuplicateCheck  (default false)
         true  → ignore the manifest and always write a new
                 file (creates orphan files when bytes match
                 an existing manifest entry — NOT recommended
                 for cross-product sharing).
         false → reuse the existing physical file for the
                 same hash and increment refCount
                 (RECOMMENDED).

   RECOMMENDED CALLS (from controller / middleware):
     saveBuffer({ ..., rejectDuplicates: false,
                       skipDuplicateCheck: false })
   → same bytes as an existing file share that file; DB decides
     whether the URL is allowed on this product.
========================================================= */

async function saveBuffer({
  buffer,
  extension,
  folder,
  mimetype = null,
  rejectDuplicates = false,
  skipDuplicateCheck = false,
} = {}) {
  /* ---------------------------------------------
     INPUT VALIDATION
  --------------------------------------------- */

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new InvalidMediaInputError(
      "saveBuffer: a non-empty buffer is required."
    );
  }

  if (
    typeof extension !== "string" ||
    !SAFE_EXTENSION.test(extension)
  ) {
    throw new InvalidMediaInputError(
      "saveBuffer: invalid file extension."
    );
  }

  const segments = safeSegments(folder);

  const directory = path.resolve(UPLOAD_ROOT, ...segments);

  if (!isInsideRoot(directory)) {
    throw new InvalidMediaInputError(
      "saveBuffer: folder escapes the upload root."
    );
  }

  /* ---------------------------------------------
     HASH THE CONTENT
  --------------------------------------------- */

  const hash = hashBuffer(buffer);

  /* ---------------------------------------------
     DEDUPLICATION CHECK
     Only when the caller did NOT skip it.
  --------------------------------------------- */

  if (!skipDuplicateCheck) {
    const existing = await readManifest(hash);

    if (existing) {
      /* Same bytes already on disk — reuse the same URL. */

      if (rejectDuplicates) {
        throw new DuplicateMediaError({
          hash,
          existingUrl: existing.url,
          mimetype: existing.mimetype || mimetype,
          size: existing.size,
        });
      }

      const nextRefCount =
        Number.isSafeInteger(existing.refCount) && existing.refCount > 0
          ? existing.refCount + 1
          : 2;

      await writeManifest(hash, {
        ...existing,
        refCount: nextRefCount,
        lastAccessAt: new Date().toISOString(),
      });

      return {
        url: existing.url,
        hash,
        size: existing.size || buffer.length,
        mimetype: existing.mimetype || mimetype,
        refCount: nextRefCount,
        deduplicated: true,
      };
    }
  }

  /* ---------------------------------------------
     WRITE NEW FILE
  --------------------------------------------- */

  const fileName = `${crypto.randomUUID()}${extension.toLowerCase()}`;
  const absolutePath = path.join(directory, fileName);

  if (!isInsideRoot(absolutePath)) {
    throw new InvalidMediaInputError(
      "saveBuffer: resolved path escapes the upload root."
    );
  }

  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(absolutePath, buffer, { flag: "wx" });

  const relativePath = `${segments.join("/")}/${fileName}`;
  const publicUrl = `${PUBLIC_PREFIX}/${relativePath}`;

  const now = new Date().toISOString();

  await writeManifest(hash, {
    hash,
    url: publicUrl,
    relativePath,
    size: buffer.length,
    mimetype: mimetype || null,
    createdAt: now,
    lastAccessAt: now,
    refCount: 1,
  });

  return {
    url: publicUrl,
    hash,
    size: buffer.length,
    mimetype: mimetype || null,
    refCount: 1,
    deduplicated: false,
  };
}

/* =========================================================
   SAVE BUFFER (SIMPLE)
========================================================= */

async function saveBufferSimple(args) {
  const result = await saveBuffer(args);
  return result.url;
}

/* =========================================================
   REMOVE BY URL
========================================================= */

async function removeByUrl(url) {
  if (
    typeof url !== "string" ||
    !url.startsWith(PUBLIC_PREFIX + "/")
  ) {
    return false;
  }

  const found = await findManifestByUrl(url);
  if (!found) return false;

  const { hash, manifest } = found;

  const currentRef =
    Number.isSafeInteger(manifest.refCount) && manifest.refCount > 0
      ? manifest.refCount
      : 1;

  if (currentRef > 1) {
    await writeManifest(hash, {
      ...manifest,
      refCount: currentRef - 1,
      lastAccessAt: new Date().toISOString(),
    });

    return true;
  }

  const relative =
    typeof manifest.relativePath === "string" && manifest.relativePath
      ? manifest.relativePath
      : null;

  if (relative) {
    const target = path.resolve(UPLOAD_ROOT, relative);

    if (isInsideRoot(target)) {
      try {
        await fs.unlink(target);
      } catch (error) {
        if (!(error && error.code === "ENOENT")) {
          console.error(
            "[SJR CROWNIA] mediaStorage.removeByUrl: unlink failed:",
            error
          );
        }
      }
    }
  }

  await deleteManifest(hash);
  return true;
}

/* =========================================================
   FIND BY HASH / BUFFER
========================================================= */

async function findByHash(hash) {
  if (typeof hash !== "string" || !HASH_REGEX.test(hash)) {
    return null;
  }

  const manifest = await readManifest(hash);
  if (!manifest) return null;

  return {
    hash,
    url: manifest.url,
    size: manifest.size,
    mimetype: manifest.mimetype,
    refCount: manifest.refCount,
    createdAt: manifest.createdAt,
  };
}

async function findByBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return null;

  return findByHash(hashBuffer(buffer));
}

/* =========================================================
   SYNC HELPER
========================================================= */

function findManifestByUrlSync(url) {
  if (typeof url !== "string" || !url.startsWith(PUBLIC_PREFIX + "/")) {
    return null;
  }

  let entries;

  try {
    entries = fssync.readdirSync(MANIFEST_ROOT);
  } catch (error) {
    if (error && error.code === "ENOENT") return null;
    throw error;
  }

  for (const entry of entries) {
    if (!entry.endsWith(".json")) continue;

    const hash = entry.slice(0, -5);
    if (!HASH_REGEX.test(hash)) continue;

    try {
      const raw = fssync.readFileSync(
        path.join(MANIFEST_ROOT, entry),
        "utf8"
      );
      const parsed = JSON.parse(raw);
      if (parsed && parsed.url === url) {
        return { hash, manifest: parsed };
      }
    } catch {
      /* ignore */
    }
  }

  return null;
}

/* =========================================================
   REBUILD MANIFEST FROM DISK
========================================================= */

async function rebuildManifestFromDisk({
  dryRun = false,
  scanRoot = "sjr-crownia",
} = {}) {
  const report = {
    scanned: 0,
    written: 0,
    skipped: 0,
    errors: [],
    orphanFiles: [],
  };

  const resolvedRoot =
    scanRoot === "*"
      ? UPLOAD_ROOT
      : path.join(UPLOAD_ROOT, scanRoot);

  if (!fssync.existsSync(resolvedRoot)) return report;

  async function walk(dir) {
    let entries;

    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (error) {
      report.errors.push({ path: dir, message: error.message });
      return;
    }

    for (const entry of entries) {
      const full = path.join(dir, entry.name);

      if (
        entry.isDirectory() &&
        path.resolve(full) === path.resolve(MANIFEST_ROOT)
      ) {
        continue;
      }

      if (entry.isDirectory()) {
        await walk(full);
        continue;
      }

      report.scanned += 1;

      try {
        const buffer = await fs.readFile(full);
        const hash = hashBuffer(buffer);

        const relative = path
          .relative(UPLOAD_ROOT, full)
          .split(path.sep)
          .join("/");

        const publicUrl = `${PUBLIC_PREFIX}/${relative}`;

        if (!dryRun) {
          await writeManifest(hash, {
            hash,
            url: publicUrl,
            relativePath: relative,
            size: buffer.length,
            mimetype: null,
            createdAt: new Date().toISOString(),
            lastAccessAt: new Date().toISOString(),
            refCount: 1,
          });
        }

        report.written += 1;
      } catch (error) {
        report.skipped += 1;
        report.orphanFiles.push({
          path: full,
          message: error.message,
        });
      }
    }
  }

  await walk(resolvedRoot);
  return report;
}

/* =========================================================
   RECONCILE MANIFEST WITH DB
   ---------------------------------------------------------
   Scoped-per-product policy:
   A manifest entry is orphaned when NO ProductMedia row
   references its URL. Two products referencing the same
   file share the same URL, so this still works.
========================================================= */

async function reconcileManifestsWithDb(
  ProductMediaModel,
  {
    dryRun = false,
    keepOrphanFiles = true,
    folderFilter = null,
  } = {}
) {
  if (
    !ProductMediaModel ||
    typeof ProductMediaModel.findAll !== "function"
  ) {
    throw new TypeError(
      "reconcileManifestsWithDb requires a Sequelize ProductMedia model."
    );
  }

  const report = {
    scanned: 0,
    kept: 0,
    removed: 0,
    orphaned: [],
    errors: [],
  };

  let entries;

  try {
    entries = await fs.readdir(MANIFEST_ROOT);
  } catch (error) {
    if (error && error.code === "ENOENT") return report;
    throw error;
  }

  for (const entry of entries) {
    if (!entry.endsWith(".json")) continue;

    const hash = entry.slice(0, -5);
    if (!HASH_REGEX.test(hash)) continue;

    report.scanned += 1;

    let manifest;

    try {
      manifest = await readManifest(hash);
    } catch (error) {
      report.errors.push({ hash, message: error.message });
      continue;
    }

    if (!manifest || typeof manifest.url !== "string") {
      report.errors.push({
        hash,
        message: "Manifest is unreadable or has no url.",
      });
      continue;
    }

    if (
      typeof folderFilter === "function" &&
      !folderFilter(manifest.url)
    ) {
      report.kept += 1;
      continue;
    }

    let row = null;

    try {
      row = await ProductMediaModel.findOne({
        where: { url: manifest.url },
        attributes: ["id", "productId", "type"],
      });
    } catch (error) {
      report.errors.push({
        hash,
        message: `DB lookup failed: ${error.message}`,
      });
      continue;
    }

    if (row) {
      report.kept += 1;
      continue;
    }

    report.orphaned.push({
      hash,
      url: manifest.url,
      refCount: manifest.refCount,
      size: manifest.size,
    });

    if (!dryRun) {
      try {
        if (
          !keepOrphanFiles &&
          typeof manifest.relativePath === "string"
        ) {
          const target = path.resolve(
            UPLOAD_ROOT,
            manifest.relativePath
          );

          if (isInsideRoot(target)) {
            await fs.unlink(target).catch(() => {});
          }
        }

        await deleteManifest(hash);
        report.removed += 1;
      } catch (error) {
        report.errors.push({
          hash,
          message: `Manifest delete failed: ${error.message}`,
        });
      }
    } else {
      report.removed += 1;
    }
  }

  return report;
}

/* =========================================================
   STATS
========================================================= */

async function getStats() {
  const stats = {
    uploadRoot: UPLOAD_ROOT,
    publicPrefix: PUBLIC_PREFIX,
    manifestRoot: MANIFEST_ROOT,
    manifestCount: 0,
    totalBytes: 0,
    refCountBuckets: { one: 0, two: 0, threeOrMore: 0 },
  };

  let entries;

  try {
    entries = await fs.readdir(MANIFEST_ROOT);
  } catch (error) {
    if (error && error.code === "ENOENT") return stats;
    throw error;
  }

  for (const entry of entries) {
    if (!entry.endsWith(".json")) continue;

    const hash = entry.slice(0, -5);
    if (!HASH_REGEX.test(hash)) continue;

    const manifest = await readManifest(hash).catch(() => null);
    if (!manifest) continue;

    stats.manifestCount += 1;
    stats.totalBytes += Number(manifest.size) || 0;

    const refCount = Number(manifest.refCount) || 1;

    if (refCount <= 1) stats.refCountBuckets.one += 1;
    else if (refCount === 2) stats.refCountBuckets.two += 1;
    else stats.refCountBuckets.threeOrMore += 1;
  }

  return stats;
}

/* =========================================================
   PRINT RECONCILIATION REPORT
========================================================= */

function printReconciliationReport(report) {
  const line = "─".repeat(60);

  console.log(line);
  console.log("SJR CROWNIA — MEDIA MANIFEST RECONCILIATION");
  console.log(line);
  console.log(`Scanned : ${report.scanned}`);
  console.log(`Kept    : ${report.kept}`);
  console.log(`Removed : ${report.removed}`);
  console.log(`Errors  : ${report.errors.length}`);

  if (report.orphaned && report.orphaned.length > 0) {
    console.log(line);
    console.log("Orphan manifest entries:");
    for (const orphan of report.orphaned) {
      console.log(
        `  • ${orphan.hash.slice(0, 12)}…  ref=${orphan.refCount}  ${orphan.url}`
      );
    }
  }

  if (report.errors && report.errors.length > 0) {
    console.log(line);
    console.log("Errors:");
    for (const err of report.errors) {
      console.log(`  • ${err.hash || "?"} → ${err.message}`);
    }
  }

  console.log(line);
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  saveBuffer,
  saveBufferSimple,
  removeByUrl,

  findByHash,
  findByBuffer,

  rebuildManifestFromDisk,
  reconcileManifestsWithDb,
  getStats,
  printReconciliationReport,

  DuplicateMediaError,
  InvalidMediaInputError,

  hashBuffer,
  isInsideRoot,
  safeSegments,

  UPLOAD_ROOT,
  PUBLIC_PREFIX,
  MANIFEST_ROOT,

  findManifestByUrlSync,
};