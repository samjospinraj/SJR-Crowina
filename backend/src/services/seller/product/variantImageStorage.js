"use strict";

const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

/* ---------------------------------------------------------
   CONFIG
--------------------------------------------------------- */

const STORAGE_ROOT = path.join(process.cwd(), "uploads", "variants");

const PUBLIC_PREFIX = "/uploads/variants";

/* ---------------------------------------------------------
   ENSURE DIRECTORY
--------------------------------------------------------- */

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

/* ---------------------------------------------------------
   BUILD UNIQUE FILENAME
--------------------------------------------------------- */

function buildFilename(extension) {
  const id = crypto.randomUUID();
  const ts = Date.now();
  return `${ts}-${id}${extension}`;
}

/* ---------------------------------------------------------
   PERSIST ONE FILE
--------------------------------------------------------- */

async function persistUploadedFile(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw Object.assign(new Error("Invalid uploaded file."), {
      statusCode: 500,
      code: "INVALID_UPLOADED_FILE",
    });
  }

  const dateFolder = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const targetDir = path.join(STORAGE_ROOT, dateFolder);

  await ensureDir(targetDir);

  const filename = buildFilename(file.extension || ".webp");
  const absolutePath = path.join(targetDir, filename);

  await fs.writeFile(absolutePath, file.buffer);

  /* Public relative path — matches your isValidImagePath() rule */
  const publicPath = `${PUBLIC_PREFIX}/${dateFolder}/${filename}`;

  return {
    path: publicPath,
    absolutePath,
    size: file.size,
    mimeType: file.mimeType,
    width: file.width,
    height: file.height,
  };
}

/* ---------------------------------------------------------
   DELETE ONE FILE (for cleanup on rollback)
--------------------------------------------------------- */

async function deleteUploadedFile(publicPath) {
  if (typeof publicPath !== "string") return;

  if (!publicPath.startsWith(PUBLIC_PREFIX)) return;

  const relative = publicPath.slice(PUBLIC_PREFIX.length);
  const absolutePath = path.join(STORAGE_ROOT, relative);

  try {
    await fs.unlink(absolutePath);
  } catch {
    /* ignore — file may already be gone */
  }
}

module.exports = {
  persistUploadedFile,
  deleteUploadedFile,
  STORAGE_ROOT,
  PUBLIC_PREFIX,
};