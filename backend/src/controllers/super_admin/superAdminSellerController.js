"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN — SELLER CONTROLLER

   FILE:
   src/controllers/super_admin/superAdminSellerController.js

   FIXES IN THIS REVISION (round 4)
   ---------------------------------------------------------
   • 🔴 FIX: `_seed()` now accepts a real `password`.
     Prior revisions generated a fake bcrypt hash
     ("$2b$12$abcdef…") that no one could ever authenticate
     against — the seeded seller could not log in. The
     endpoint now hashes the provided password with bcrypt
     (rounds = 12) and stores the real hash, so the seller
     can actually authenticate once they verify their
     email/phone.

   • 🔴 FIX: `_seed()` validates `password` (8–72 chars)
     BEFORE touching the DB, and returns a field-specific
     `field: "password"` error on failure. 72 is bcrypt's
     hard limit — anything longer is silently truncated,
     which would allow two different passwords to
     authenticate the same account.

   • 🔴 FIX: `_seed()` now REQUIRES `name`, `email`,
     `phone`, and `password`. Missing any one returns
     `400 SELLER_INVALID_INPUT` with the offending `field`.

   • ✅ KEPT: round-3 fixes — `_seed` validates name,
     email, and phone; audit entry is written only after
     validation passes; `superAdminActor().uuid` reads
     `req.superAdmin.uuid`; `reactivate` is a dedicated
     implementation.

   ⚠️  COMPANION REQUIREMENT
   ---------------------------------------------------------
   This controller assumes the route-level body validator
   (`validateSeedSellerBody` in
   `src/middleware/super_admin/validateSuperAdminSellerInput.js`)
   ALSO accepts `password` in its allowlist. If the
   validator still says `["name", "email", "phone"]`, every
   request is rejected with
   `400 SELLER_INVALID_INPUT: "Unexpected fields: password."`
   BEFORE this controller runs.
========================================================= */

const { Op } = require("sequelize");
const bcrypt = require("bcrypt");

const Seller = require("../../models/Seller");
const SuperAdminAuditLog = require(
    "../../models/admin/SuperAdminAuditLog"
);

/* =========================================================
   CONSTANTS
========================================================= */

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

const SEARCHABLE_FIELDS = Object.freeze([
    "firstName",
    "lastName",
    "storeName",
    "email",
]);

const SORT_MAP = Object.freeze({
    newest: [["createdAt", "DESC"]],
    oldest: [["createdAt", "ASC"]],
    name_asc: [
        ["firstName", "ASC"],
        ["lastName", "ASC"],
    ],
    name_desc: [
        ["firstName", "DESC"],
        ["lastName", "DESC"],
    ],
    store_asc: [["storeName", "ASC"]],
    store_desc: [["storeName", "DESC"]],
    status_asc: [["status", "ASC"], ["createdAt", "DESC"]],
});

const REJECTABLE = Object.freeze(["active", "inactive"]);
const SUSPENDABLE = Object.freeze(["active", "inactive"]);
const REINSTATABLE = Object.freeze(["suspended"]);
const APPROVABLE = Object.freeze(["active", "inactive"]);

/* --- Seed validation limits --- */
const SEED_NAME_MIN = 2;
const SEED_NAME_MAX = 80;
const SEED_EMAIL_MAX = 254;
const SEED_EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/* 10-digit Indian mobile: first digit 6–9. Accepts raw
   "9876543210", "+919876543210", "91 98765 43210", etc. */
const SEED_PHONE_NATIONAL = /^[6-9]\d{9}$/;
const SEED_PHONE_DIGITS = 10;

/* 72 is bcrypt's hard limit. Anything longer is silently
   truncated, which would allow two different passwords to
   authenticate the same account. */
const SEED_PASSWORD_MIN = 8;
const SEED_PASSWORD_MAX = 72;
const SEED_BCRYPT_ROUNDS = 12;

/* =========================================================
   RESPONSE HELPERS
========================================================= */

function noStore(res) {
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
}

function jsonOk(res, data, meta) {
    noStore(res);
    const body = { success: true };
    if (data !== undefined) body.data = data;
    if (meta && typeof meta === "object") body.meta = meta;
    return res.status(200).json(body);
}

function jsonError(res, status, code, message, extra) {
    noStore(res);
    return res.status(status).json({
        success: false,
        code,
        message,
        ...(extra && typeof extra === "object" ? extra : {}),
    });
}

/* =========================================================
   AUDIT HELPERS
========================================================= */

async function audit(req, res, success, extra) {
    const statusCode =
        (extra && Number.isInteger(extra.statusCode)
            ? extra.statusCode
            : null) ||
        (typeof res?.statusCode === "number" ? res.statusCode : null) ||
        (success ? 200 : 500);

    try {
        await SuperAdminAuditLog.tryAppend({
            ...(req.auditContext || {}),
            success,
            statusCode,
            res,
            req,
            ...(extra && typeof extra === "object" ? extra : {}),
        });
    } catch (auditErr) {
        // tryAppend already logs; nothing more to do.
    }
}

/* =========================================================
   SELLER LOOKUP
========================================================= */

async function findSellerFromReq(req) {
    const parsed = req.sellerId;
    if (!parsed) return null;

    if (parsed.kind === "numeric") {
        return Seller.findByPk(parsed.value);
    }

    // UUID — Seller has no uuid column today.
    return null;
}

function superAdminActor(req) {
    const sa = req.superAdmin || {};
    const userId =
        Number.isInteger(sa.userId) && sa.userId > 0
            ? sa.userId
            : null;
    return {
        userId,
        email: typeof sa.email === "string" ? sa.email : null,
        uuid: typeof sa.uuid === "string" ? sa.uuid : null,
    };
}

/* =========================================================
   SELLER PUBLIC SHAPE
========================================================= */

function toSellerJSON(seller) {
    if (!seller) return null;
    const d = typeof seller.toJSON === "function"
        ? seller.toJSON()
        : seller;
    return {
        id: d.id,
        firstName: d.firstName,
        lastName: d.lastName,
        storeName: d.storeName,
        email: d.email,
        phone: d.phone,
        role: d.role,
        status: d.status,
        emailVerified: d.emailVerified,
        phoneVerified: d.phoneVerified,
        telegramChatId: d.telegramChatId,
        telegramVerified: d.telegramVerified,
        verificationMethod: d.verificationMethod,
        lastLoginAt: d.lastLoginAt,
        verifiedAt: d.verifiedAt,
        approvedAt: d.approvedAt,
        approvedBy: d.approvedBy,
        rejectedAt: d.rejectedAt,
        rejectedBy: d.rejectedBy,
        rejectionReason: d.rejectionReason,
        suspendedAt: d.suspendedAt,
        suspendedBy: d.suspendedBy,
        suspensionReason: d.suspensionReason,
        reactivatedAt: d.reactivatedAt,
        reactivatedBy: d.reactivatedBy,
        updatedBy: d.updatedBy,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
    };
}

/* =========================================================
   SEQUELIZE ERROR NORMALIZER
========================================================= */

function isUniqueConstraint(err) {
    return (
        err &&
        (err.name === "SequelizeUniqueConstraintError" ||
            err.parent?.code === "23505" ||
            err.parent?.errno === 1062)
    );
}

function isValidationError(err) {
    return err && err.name === "SequelizeValidationError";
}

/* =========================================================
   SEED FIELD NORMALIZERS
========================================================= */

function normalizeSeedName(raw) {
    if (typeof raw !== "string") return { ok: false, reason: "Name is required." };
    const trimmed = raw.trim();
    if (trimmed.length === 0) return { ok: false, reason: "Name is required." };
    if (trimmed.length < SEED_NAME_MIN) {
        return {
            ok: false,
            reason: `Name must be at least ${SEED_NAME_MIN} characters.`,
        };
    }
    if (trimmed.length > SEED_NAME_MAX) {
        return {
            ok: false,
            reason: `Name must be at most ${SEED_NAME_MAX} characters.`,
        };
    }
    // Reject control characters (but allow unicode letters).
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
        return { ok: false, reason: "Name contains invalid characters." };
    }
    return { ok: true, value: trimmed };
}

function normalizeSeedEmail(raw) {
    if (typeof raw !== "string") return { ok: false, reason: "Email is required." };
    const trimmed = raw.trim().toLowerCase();
    if (trimmed.length === 0) return { ok: false, reason: "Email is required." };
    if (trimmed.length > SEED_EMAIL_MAX) {
        return {
            ok: false,
            reason: `Email must be at most ${SEED_EMAIL_MAX} characters.`,
        };
    }
    if (!SEED_EMAIL_SHAPE.test(trimmed)) {
        return { ok: false, reason: "Enter a valid email address." };
    }
    return { ok: true, value: trimmed };
}

/**
 * Accepts:
 *   "9876543210"        → 9876543210
 *   "+919876543210"     → 9876543210
 *   "91 98765 43210"    → 9876543210
 *   "98765-43210"       → 9876543210
 * Returns the 10-digit national number, or an error.
 */
function normalizeSeedPhone(raw) {
    if (typeof raw !== "string") return { ok: false, reason: "Phone number is required." };
    const digits = raw.replace(/\D/g, "");
    if (digits.length === 0) {
        return { ok: false, reason: "Phone number is required." };
    }
    const national =
        digits.startsWith("91") && digits.length > SEED_PHONE_DIGITS
            ? digits.slice(2)
            : digits;
    if (national.length !== SEED_PHONE_DIGITS) {
        return {
            ok: false,
            reason: "Enter a 10-digit Indian mobile number.",
        };
    }
    if (!SEED_PHONE_NATIONAL.test(national)) {
        return {
            ok: false,
            reason: "Indian mobile numbers start with 6, 7, 8, or 9.",
        };
    }
    return { ok: true, value: national };
}

/**
 * Validates a raw password. Returns the raw value (the
 * controller hashes it) or an error. Does NOT hash here so
 * the normalizer stays pure and testable.
 */
function normalizeSeedPassword(raw) {
    if (typeof raw !== "string") {
        return { ok: false, reason: "Password is required." };
    }
    if (raw.length === 0) {
        return { ok: false, reason: "Password is required." };
    }
    if (raw.length < SEED_PASSWORD_MIN) {
        return {
            ok: false,
            reason: `Password must be at least ${SEED_PASSWORD_MIN} characters.`,
        };
    }
    if (raw.length > SEED_PASSWORD_MAX) {
        return {
            ok: false,
            reason: `Password must be at most ${SEED_PASSWORD_MAX} characters (bcrypt limit).`,
        };
    }
    return { ok: true, value: raw };
}

/* =========================================================
   LIST
========================================================= */

exports.list = async function list(req, res, next) {
    try {
        const q = req.normalizedQuery || {};
        const page = q.page || 1;
        const limit = Math.min(
            q.limit || DEFAULT_PAGE_SIZE,
            MAX_PAGE_SIZE
        );
        const offset = (page - 1) * limit;
        const status = q.status || null;
        const search = q.q || null;
        const sort = q.sort || "newest";

        const where = {};

        if (status) {
            where.status = status;
        }

        if (search) {
            const like =
                Seller.sequelize?.getDialect?.() === "postgres"
                    ? { [Op.iLike]: `%${search}%` }
                    : { [Op.like]: `%${search}%` };

            where[Op.or] = SEARCHABLE_FIELDS.map((field) => ({
                [field]: like,
            }));
        }

        const order = SORT_MAP[sort] || SORT_MAP.newest;

        const { rows, count } = await Seller.findAndCountAll({
            where,
            order,
            limit,
            offset,
        });

        const totalPages = Math.max(1, Math.ceil(count / limit));

        noStore(res);
        res.set("X-Total-Count", String(count));
        res.set("X-Page", String(page));
        res.set("X-Page-Size", String(limit));

        return res.status(200).json({
            success: true,
            data: rows.map(toSellerJSON),
            meta: {
                page,
                limit,
                total: count,
                total_pages: totalPages,
                status,
                q: search,
                sort,
            },
        });
    } catch (err) {
        return next(err);
    }
};

/* =========================================================
   GET ONE
========================================================= */

exports.getOne = async function getOne(req, res, next) {
    try {
        const seller = await findSellerFromReq(req);
        if (!seller) {
            return jsonError(
                res,
                404,
                "SELLER_NOT_FOUND",
                "Seller not found."
            );
        }
        return jsonOk(res, toSellerJSON(seller));
    } catch (err) {
        return next(err);
    }
};

/* =========================================================
   APPROVE
========================================================= */

exports.approve = async function approve(req, res, next) {
    const actor = superAdminActor(req);
    const note =
        typeof req.body?.note === "string" ? req.body.note : null;

    try {
        const seller = await findSellerFromReq(req);
        if (!seller) {
            await audit(req, res, false, { statusCode: 404 });
            return jsonError(
                res,
                404,
                "SELLER_NOT_FOUND",
                "Seller not found."
            );
        }

        if (!APPROVABLE.includes(seller.status)) {
            await audit(req, res, false, { statusCode: 409 });
            return jsonError(
                res,
                409,
                "SELLER_INVALID_STATE",
                `Cannot approve a seller with status "${seller.status}".`,
                { current_status: seller.status }
            );
        }

        const now = new Date();
        const updates = {
            status: "active",
            approvedAt: now,
            approvedBy: actor.userId,
            rejectedAt: null,
            rejectedBy: null,
            rejectionReason: null,
            suspendedAt: null,
            suspendedBy: null,
            suspensionReason: null,
            reactivatedAt: null,
            reactivatedBy: null,
            updatedBy: actor.userId,
        };

        await seller.update(updates);

        await audit(req, res, true, {
            statusCode: 200,
            targetId: String(seller.id),
            targetRole: seller.role,
        });

        return jsonOk(res, {
            seller: toSellerJSON(seller),
            note,
        });
    } catch (err) {
        if (isValidationError(err)) {
            await audit(req, res, false, { statusCode: 400 });
            return jsonError(
                res,
                400,
                "SELLER_INVALID_INPUT",
                err.errors?.[0]?.message || "Invalid seller update."
            );
        }
        if (isUniqueConstraint(err)) {
            await audit(req, res, false, { statusCode: 409 });
            return jsonError(
                res,
                409,
                "SELLER_CONFLICT",
                "A unique field conflicts with another seller."
            );
        }
        await audit(req, res, false, { statusCode: 500 });
        return next(err);
    }
};

/* =========================================================
   REJECT
========================================================= */

exports.reject = async function reject(req, res, next) {
    const actor = superAdminActor(req);
    const reason = req.body?.reason || null;

    try {
        const seller = await findSellerFromReq(req);
        if (!seller) {
            await audit(req, res, false, { statusCode: 404 });
            return jsonError(
                res,
                404,
                "SELLER_NOT_FOUND",
                "Seller not found."
            );
        }

        if (!REJECTABLE.includes(seller.status)) {
            await audit(req, res, false, { statusCode: 409 });
            return jsonError(
                res,
                409,
                "SELLER_INVALID_STATE",
                `Cannot reject a seller with status "${seller.status}".`,
                { current_status: seller.status }
            );
        }

        const now = new Date();
        const updates = {
            status: "inactive",
            rejectedAt: now,
            rejectedBy: actor.userId,
            rejectionReason: reason,
            approvedAt: null,
            approvedBy: null,
            suspendedAt: null,
            suspendedBy: null,
            suspensionReason: null,
            updatedBy: actor.userId,
        };

        await seller.update(updates);

        await audit(req, res, true, {
            statusCode: 200,
            targetId: String(seller.id),
            targetRole: seller.role,
        });

        return jsonOk(res, { seller: toSellerJSON(seller) });
    } catch (err) {
        if (isValidationError(err)) {
            await audit(req, res, false, { statusCode: 400 });
            return jsonError(
                res,
                400,
                "SELLER_INVALID_INPUT",
                err.errors?.[0]?.message || "Invalid seller update."
            );
        }
        await audit(req, res, false, { statusCode: 500 });
        return next(err);
    }
};

/* =========================================================
   SUSPEND
========================================================= */

exports.suspend = async function suspend(req, res, next) {
    const actor = superAdminActor(req);
    const reason = req.body?.reason || null;

    try {
        const seller = await findSellerFromReq(req);
        if (!seller) {
            await audit(req, res, false, { statusCode: 404 });
            return jsonError(
                res,
                404,
                "SELLER_NOT_FOUND",
                "Seller not found."
            );
        }

        if (!SUSPENDABLE.includes(seller.status)) {
            await audit(req, res, false, { statusCode: 409 });
            return jsonError(
                res,
                409,
                "SELLER_INVALID_STATE",
                `Cannot suspend a seller with status "${seller.status}".`,
                { current_status: seller.status }
            );
        }

        const now = new Date();
        const updates = {
            status: "suspended",
            suspendedAt: now,
            suspendedBy: actor.userId,
            suspensionReason: reason,
            updatedBy: actor.userId,
        };

        await seller.update(updates);

        await audit(req, res, true, {
            statusCode: 200,
            targetId: String(seller.id),
            targetRole: seller.role,
        });

        return jsonOk(res, { seller: toSellerJSON(seller) });
    } catch (err) {
        if (isValidationError(err)) {
            await audit(req, res, false, { statusCode: 400 });
            return jsonError(
                res,
                400,
                "SELLER_INVALID_INPUT",
                err.errors?.[0]?.message || "Invalid seller update."
            );
        }
        await audit(req, res, false, { statusCode: 500 });
        return next(err);
    }
};

/* =========================================================
   REINSTATE
========================================================= */

exports.reinstate = async function reinstate(req, res, next) {
    const actor = superAdminActor(req);
    const note =
        typeof req.body?.note === "string" ? req.body.note : null;

    try {
        const seller = await findSellerFromReq(req);
        if (!seller) {
            await audit(req, res, false, { statusCode: 404 });
            return jsonError(
                res,
                404,
                "SELLER_NOT_FOUND",
                "Seller not found."
            );
        }

        if (!REINSTATABLE.includes(seller.status)) {
            await audit(req, res, false, { statusCode: 409 });
            return jsonError(
                res,
                409,
                "SELLER_INVALID_STATE",
                `Cannot reinstate a seller with status "${seller.status}". Use /activate to force.`,
                { current_status: seller.status }
            );
        }

        const now = new Date();
        const updates = {
            status: "active",
            reactivatedAt: now,
            reactivatedBy: actor.userId,
            suspendedAt: null,
            suspendedBy: null,
            suspensionReason: null,
            updatedBy: actor.userId,
        };

        await seller.update(updates);

        await audit(req, res, true, {
            statusCode: 200,
            targetId: String(seller.id),
            targetRole: seller.role,
        });

        return jsonOk(res, { seller: toSellerJSON(seller), note });
    } catch (err) {
        if (isValidationError(err)) {
            await audit(req, res, false, { statusCode: 400 });
            return jsonError(
                res,
                400,
                "SELLER_INVALID_INPUT",
                err.errors?.[0]?.message || "Invalid seller update."
            );
        }
        await audit(req, res, false, { statusCode: 500 });
        return next(err);
    }
};

/* =========================================================
   REACTIVATE  (dedicated implementation)
========================================================= */

exports.reactivate = async function reactivate(req, res, next) {
    const actor = superAdminActor(req);
    const note =
        typeof req.body?.note === "string" ? req.body.note : null;

    try {
        const seller = await findSellerFromReq(req);
        if (!seller) {
            await audit(req, res, false, { statusCode: 404 });
            return jsonError(
                res,
                404,
                "SELLER_NOT_FOUND",
                "Seller not found."
            );
        }

        if (!REINSTATABLE.includes(seller.status)) {
            await audit(req, res, false, { statusCode: 409 });
            return jsonError(
                res,
                409,
                "SELLER_INVALID_STATE",
                `Cannot reactivate a seller with status "${seller.status}". Use /activate to force.`,
                { current_status: seller.status }
            );
        }

        const now = new Date();
        const updates = {
            status: "active",
            reactivatedAt: now,
            reactivatedBy: actor.userId,
            suspendedAt: null,
            suspendedBy: null,
            suspensionReason: null,
            updatedBy: actor.userId,
        };

        await seller.update(updates);

        await audit(req, res, true, {
            statusCode: 200,
            targetId: String(seller.id),
            targetRole: seller.role,
        });

        return jsonOk(res, { seller: toSellerJSON(seller), note });
    } catch (err) {
        if (isValidationError(err)) {
            await audit(req, res, false, { statusCode: 400 });
            return jsonError(
                res,
                400,
                "SELLER_INVALID_INPUT",
                err.errors?.[0]?.message || "Invalid seller update."
            );
        }
        await audit(req, res, false, { statusCode: 500 });
        return next(err);
    }
};

/* =========================================================
   ACTIVATE  (force — ignores current status)
========================================================= */

exports.activate = async function activate(req, res, next) {
    const actor = superAdminActor(req);

    try {
        const seller = await findSellerFromReq(req);
        if (!seller) {
            await audit(req, res, false, { statusCode: 404 });
            return jsonError(
                res,
                404,
                "SELLER_NOT_FOUND",
                "Seller not found."
            );
        }

        if (seller.status === "active") {
            await audit(req, res, true, { statusCode: 200 });
            return jsonOk(res, { seller: toSellerJSON(seller) });
        }

        const now = new Date();
        const updates = {
            status: "active",
            reactivatedAt: now,
            reactivatedBy: actor.userId,
            suspendedAt: null,
            suspendedBy: null,
            suspensionReason: null,
            updatedBy: actor.userId,
        };

        await seller.update(updates);

        await audit(req, res, true, {
            statusCode: 200,
            targetId: String(seller.id),
            targetRole: seller.role,
        });

        return jsonOk(res, { seller: toSellerJSON(seller) });
    } catch (err) {
        if (isValidationError(err)) {
            await audit(req, res, false, { statusCode: 400 });
            return jsonError(
                res,
                400,
                "SELLER_INVALID_INPUT",
                err.errors?.[0]?.message || "Invalid seller update."
            );
        }
        await audit(req, res, false, { statusCode: 500 });
        return next(err);
    }
};

/* =========================================================
   DEACTIVATE  (force — does NOT set suspendedAt)
========================================================= */

exports.deactivate = async function deactivate(req, res, next) {
    const actor = superAdminActor(req);

    try {
        const seller = await findSellerFromReq(req);
        if (!seller) {
            await audit(req, res, false, { statusCode: 404 });
            return jsonError(
                res,
                404,
                "SELLER_NOT_FOUND",
                "Seller not found."
            );
        }

        if (seller.status === "inactive") {
            await audit(req, res, true, { statusCode: 200 });
            return jsonOk(res, { seller: toSellerJSON(seller) });
        }

        const updates = {
            status: "inactive",
            updatedBy: actor.userId,
        };

        await seller.update(updates);

        await audit(req, res, true, {
            statusCode: 200,
            targetId: String(seller.id),
            targetRole: seller.role,
        });

        return jsonOk(res, { seller: toSellerJSON(seller) });
    } catch (err) {
        if (isValidationError(err)) {
            await audit(req, res, false, { statusCode: 400 });
            return jsonError(
                res,
                400,
                "SELLER_INVALID_INPUT",
                err.errors?.[0]?.message || "Invalid seller update."
            );
        }
        await audit(req, res, false, { statusCode: 500 });
        return next(err);
    }
};

/* =========================================================
   BULK
========================================================= */

const BULK_TRANSITIONS = Object.freeze({
    approve: {
        from: ["active", "inactive"],
        to: "active",
        build(actor, now) {
            return {
                status: "active",
                approvedAt: now,
                approvedBy: actor.userId,
                rejectedAt: null,
                rejectedBy: null,
                rejectionReason: null,
                suspendedAt: null,
                suspendedBy: null,
                suspensionReason: null,
                reactivatedAt: null,
                reactivatedBy: null,
                updatedBy: actor.userId,
            };
        },
    },
    reject: {
        from: ["active", "inactive"],
        to: "inactive",
        requiresReason: true,
        build(actor, now, reason) {
            return {
                status: "inactive",
                rejectedAt: now,
                rejectedBy: actor.userId,
                rejectionReason: reason,
                approvedAt: null,
                approvedBy: null,
                suspendedAt: null,
                suspendedBy: null,
                suspensionReason: null,
                updatedBy: actor.userId,
            };
        },
    },
    suspend: {
        from: ["active", "inactive"],
        to: "suspended",
        requiresReason: true,
        build(actor, now, reason) {
            return {
                status: "suspended",
                suspendedAt: now,
                suspendedBy: actor.userId,
                suspensionReason: reason,
                updatedBy: actor.userId,
            };
        },
    },
    reinstate: {
        from: ["suspended"],
        to: "active",
        build(actor, now) {
            return {
                status: "active",
                reactivatedAt: now,
                reactivatedBy: actor.userId,
                suspendedAt: null,
                suspendedBy: null,
                suspensionReason: null,
                updatedBy: actor.userId,
            };
        },
    },
    activate: {
        from: null,
        to: "active",
        build(actor, now) {
            return {
                status: "active",
                reactivatedAt: now,
                reactivatedBy: actor.userId,
                suspendedAt: null,
                suspendedBy: null,
                suspensionReason: null,
                updatedBy: actor.userId,
            };
        },
    },
    deactivate: {
        from: null,
        to: "inactive",
        build(actor) {
            return {
                status: "inactive",
                updatedBy: actor.userId,
            };
        },
    },
});

exports.bulk = async function bulk(req, res, next) {
    const actor = superAdminActor(req);
    const action = req.body.action;
    const parsedIds = req.body.ids;
    const reason = req.body.reason || null;

    const transition = BULK_TRANSITIONS[action];
    if (!transition) {
        await audit(req, res, false, { statusCode: 400 });
        return jsonError(
            res,
            400,
            "SELLER_INVALID_INPUT",
            `Unsupported bulk action: ${action}.`
        );
    }

    if (transition.requiresReason && !reason) {
        await audit(req, res, false, { statusCode: 400 });
        return jsonError(
            res,
            400,
            "SELLER_INVALID_INPUT",
            `reason is required for bulk "${action}".`
        );
    }

    const numericIds = parsedIds
        .filter((p) => p.kind === "numeric")
        .map((p) => p.value);

    const uuidIds = parsedIds
        .filter((p) => p.kind === "uuid")
        .map((p) => p.value);

    const results = {
        action,
        requested: parsedIds.length,
        applied: [],
        skipped: [],
        not_found: [],
        invalid_state: [],
        errors: [],
    };

    for (const uuid of uuidIds) {
        results.not_found.push({ id: uuid, kind: "uuid" });
    }

    if (numericIds.length === 0) {
        await audit(req, res, true, {
            statusCode: 200,
            metadata: { action, counts: results },
        });
        return jsonOk(res, results);
    }

    let sellers = [];
    try {
        sellers = await Seller.findAll({
            where: { id: { [Op.in]: numericIds } },
        });
    } catch (err) {
        await audit(req, res, false, { statusCode: 500 });
        return next(err);
    }

    const byId = new Map(
        sellers.map((s) => [String(s.id), s])
    );

    const now = new Date();

    for (const idStr of numericIds) {
        const seller = byId.get(String(idStr));

        if (!seller) {
            results.not_found.push({ id: idStr, kind: "numeric" });
            continue;
        }

        if (
            Array.isArray(transition.from) &&
            !transition.from.includes(seller.status)
        ) {
            results.invalid_state.push({
                id: idStr,
                status: seller.status,
                reason: `Cannot ${action} a seller with status "${seller.status}".`,
            });
            continue;
        }

        const updates = transition.build(actor, now, reason);

        try {
            await seller.update(updates);
            results.applied.push({
                id: idStr,
                status: updates.status,
            });
        } catch (err) {
            if (isValidationError(err)) {
                results.errors.push({
                    id: idStr,
                    code: "SELLER_INVALID_INPUT",
                    message:
                        err.errors?.[0]?.message || "Validation failed.",
                });
            } else if (isUniqueConstraint(err)) {
                results.errors.push({
                    id: idStr,
                    code: "SELLER_CONFLICT",
                    message: "Unique constraint violation.",
                });
            } else {
                results.errors.push({
                    id: idStr,
                    code: "SELLER_UPDATE_FAILED",
                    message: err?.message || "Update failed.",
                });
            }
        }
    }

    // eslint-disable-next-line no-console
    console.info("[superAdminSellerController.bulk]", {
        action,
        reason_provided: Boolean(reason),
        requested: results.requested,
        applied: results.applied.length,
        not_found: results.not_found.length,
        invalid_state: results.invalid_state.length,
        errors: results.errors.length,
    });

    await audit(req, res, true, {
        statusCode: 200,
        metadata: {
            action,
            reason,
            counts: {
                requested: results.requested,
                applied: results.applied.length,
                not_found: results.not_found.length,
                invalid_state: results.invalid_state.length,
                errors: results.errors.length,
            },
        },
    });

    return jsonOk(res, results);
};

/* =========================================================
   DEV-ONLY SEED
   ---------------------------------------------------------
   Guarded at the router level by IS_PRODUCTION.

   🔴 `name`, `email`, `phone`, and `password` are REQUIRED.
   Any one missing (or invalid) → 400 SELLER_INVALID_INPUT
   with a field-specific `field` value.

   The password is hashed with bcrypt (rounds = 12) and
   stored in `passwordHash`. The seeded seller can actually
   authenticate once they verify their email/phone.
========================================================= */

exports._seed = async function _seed(req, res, next) {
    const actor = superAdminActor(req);
    const body = req.body || {};

    /* ---- Validate name ---- */
    const nameResult = normalizeSeedName(body.name);
    if (!nameResult.ok) {
        return jsonError(
            res,
            400,
            "SELLER_INVALID_INPUT",
            nameResult.reason,
            { field: "name" }
        );
    }

    /* ---- Validate email ---- */
    const emailResult = normalizeSeedEmail(body.email);
    if (!emailResult.ok) {
        return jsonError(
            res,
            400,
            "SELLER_INVALID_INPUT",
            emailResult.reason,
            { field: "email" }
        );
    }

    /* ---- Validate phone ---- */
    const phoneResult = normalizeSeedPhone(body.phone);
    if (!phoneResult.ok) {
        return jsonError(
            res,
            400,
            "SELLER_INVALID_INPUT",
            phoneResult.reason,
            { field: "phone" }
        );
    }

    /* ---- Validate password ---- */
    const passwordResult = normalizeSeedPassword(body.password);
    if (!passwordResult.ok) {
        return jsonError(
            res,
            400,
            "SELLER_INVALID_INPUT",
            passwordResult.reason,
            { field: "password" }
        );
    }

    const name = nameResult.value;
    const email = emailResult.value;
    const phone = phoneResult.value;
    const password = passwordResult.value;

    try {
        const parts = name.split(/\s+/);
        const firstName = parts[0];
        const lastName = parts.length > 1 ? parts.slice(1).join(" ") : "";

        const suffix = Date.now().toString(36);
        const generatedStoreName = `Store ${suffix}`;

        /* 🔴 Real bcrypt hash — the seller can actually
           authenticate. Rounds = 12 matches the rest of the
           app's bcrypt configuration. */
        const passwordHash = await bcrypt.hash(
            password,
            SEED_BCRYPT_ROUNDS
        );

        const created = await Seller.create({
            firstName,
            lastName,
            storeName: generatedStoreName,
            email,
            phone,
            passwordHash,
            role: "seller",
            emailVerified: false,
            phoneVerified: false,
            telegramChatId: null,
            telegramVerified: false,
            verificationMethod: "email",
            status: "active",
            updatedBy: actor.userId,
        });

        await audit(req, res, true, {
            statusCode: 201,
            targetId: String(created.id),
            targetRole: created.role,
        });

        noStore(res);
        return res.status(201).json({
            success: true,
            data: toSellerJSON(created),
        });
    } catch (err) {
        if (isValidationError(err)) {
            await audit(req, res, false, { statusCode: 400 });
            return jsonError(
                res,
                400,
                "SELLER_INVALID_INPUT",
                err.errors?.[0]?.message || "Invalid seed payload."
            );
        }
        if (isUniqueConstraint(err)) {
            await audit(req, res, false, { statusCode: 409 });
            return jsonError(
                res,
                409,
                "SELLER_CONFLICT",
                "A seller with that email, phone, or store name already exists.",
                {
                    field:
                        err?.errors?.[0]?.path ||
                        err?.fields?.email
                            ? "email"
                            : err?.fields?.phone
                            ? "phone"
                            : undefined,
                }
            );
        }
        await audit(req, res, false, { statusCode: 500 });
        return next(err);
    }
};

/* =========================================================
   EXPORTS (helpers for tests)
========================================================= */

exports._internals = Object.freeze({
    toSellerJSON,
    superAdminActor,
    findSellerFromReq,
    isUniqueConstraint,
    isValidationError,
    SORT_MAP,
    SEARCHABLE_FIELDS,
    BULK_TRANSITIONS,
    DEFAULT_PAGE_SIZE,
    MAX_PAGE_SIZE,
    normalizeSeedName,
    normalizeSeedEmail,
    normalizeSeedPhone,
    normalizeSeedPassword,
});