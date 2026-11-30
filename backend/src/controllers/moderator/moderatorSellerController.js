"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR SELLER CONTROLLER

   FILE:
   src/controllers/moderator/moderatorSellerController.js

   FIXES (this revision)
   ---------------------------------------------------------
   • list() no longer assigns to proxyReq.query directly.
     Express 5 defines req.query as a getter-only accessor
     on IncomingMessage; assigning through the prototype
     chain throws
       "Cannot set property query of #<IncomingMessage>
        which has only a getter".
     The query object is now installed as an OWN data property
     on the proxy via Object.defineProperty. Works on Express 4
     and 5.
   • Everything else is unchanged from the prior correction:
     principalOf prefers req.moderator; self-dealing guard
     compares UUID; workflow status via resolveWorkflowStatus;
     model-legal patches; audit via ModeratorAuditLog.tryAppend;
     response envelope { success, data: { seller } }.
========================================================= */

const crypto = require("crypto");

const Seller = require("../../models/Seller");
const ModeratorAuditLog = require("../../models/admin/ModeratorAuditLog");
const adminSellerController = require("../admin/adminSellerController");

const {
    resolveWorkflowStatus,
    toPublicSeller,
} = adminSellerController;

/* =========================================================
   CONSTANTS
========================================================= */

const MODERATOR_ROLES = Object.freeze(["moderator"]);

const MIN_SUSPEND_REASON_LEN = 10;
const MAX_REASON_LEN = 500;

const MODERATOR_VISIBLE_STATUSES = Object.freeze([
    "pending",
    "approved",
    "rejected",
    "suspended",
]);

const ALLOWED_SORT = Object.freeze([
    "newest",
    "oldest",
    "name_asc",
    "name_desc",
]);

/* =========================================================
   INTERNAL HELPERS
========================================================= */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
}

function fail(res, status, code, message, details) {
    setNoStore(res);
    const body = { success: false, code, message };
    if (details !== undefined) body.details = details;
    return res.status(status).json(body);
}

function ok(res, data, message) {
    setNoStore(res);
    const body = { success: true, data };
    if (message) body.message = message;
    return res.status(200).json(body);
}

function requestId(req) {
    return (
        (req && req.id) ||
        (req && req.headers && req.headers["x-request-id"]) ||
        crypto.randomBytes(12).toString("hex")
    );
}

function principalOf(req) {
    const m = (req && req.moderator) || (req && req.admin) || null;
    if (!m || typeof m !== "object") return null;
    return {
        uuid:
            m.uuid ||
            (typeof m.id === "string" && m.id.includes("-") ? m.id : null),
        userId: m.userId != null ? m.userId : null,
        role: typeof m.role === "string" ? m.role : null,
        email: m.email || null,
        name: m.name || null,
        isActive: m.isActive !== false,
    };
}

function isModeratorActor(req) {
    const p = principalOf(req);
    return !!p && p.isActive && MODERATOR_ROLES.includes(p.role);
}

function denyUnauthenticated(res) {
    return fail(res, 401, "UNAUTHENTICATED", "Authentication required.");
}

function denyForbidden(res, message, details) {
    return fail(
        res,
        403,
        "FORBIDDEN",
        message || "Insufficient role for this action.",
        details
    );
}

function normalizeReason(raw) {
    if (raw === undefined || raw === null) return { kind: "null" };
    if (typeof raw !== "string") return { kind: "null" };
    const trimmed = raw.trim();
    if (trimmed.length === 0) return { kind: "null" };
    if (trimmed.length > MAX_REASON_LEN) {
        return { kind: "too_long", length: trimmed.length };
    }
    return { kind: "ok", value: trimmed };
}

async function writeOutcomeAudit(req, fields) {
    const p = principalOf(req) || {};
    const payload = {
        moderator: {
            id: p.uuid || null,
            email: p.email,
            role: p.role,
        },
        action: fields.action,
        permissionUsed: fields.permission_used || null,
        targetType: "seller",
        targetId: fields.target_id != null ? String(fields.target_id) : null,
        method: req.method,
        path: req.originalUrl || req.url || null,
        statusCode: fields.status_code || null,
        ip: req.ip || req.socket?.remoteAddress || null,
        userAgent: req.headers?.["user-agent"] || null,
        success: fields.outcome === "success",
        req,
    };

    try {
        await ModeratorAuditLog.tryAppend(payload);
    } catch (err) {
        // eslint-disable-next-line no-console
        console.error("[moderatorSellerController] audit failed", {
            code: err?.code,
            message: err?.message,
            action: fields.action,
        });
    }
}

async function guardSelfModeration(req, res, seller, action) {
    const p = principalOf(req);
    if (!p || !p.uuid) return null;

    const creator =
        typeof seller.createdBy === "string"
            ? seller.createdBy
            : seller.createdBy != null
            ? String(seller.createdBy)
            : null;

    if (creator && creator === p.uuid) {
        await writeOutcomeAudit(req, {
            action,
            target_id: seller.id,
            outcome: "denied",
            reason_code: "SELF_MODERATION_FORBIDDEN",
        });
        return denyForbidden(
            res,
            "You cannot moderate a seller you submitted."
        );
    }
    return null;
}

async function loadSellerOr404(res, rawId) {
    const seller = await Seller.findByPk(rawId);
    if (!seller) {
        fail(res, 404, "SELLER_NOT_FOUND", "Seller not found.");
        return null;
    }
    return seller;
}

/* =========================================================
   LIST  GET /sellers
   ---------------------------------------------------------
   FIX: In Express 5, req.query is a getter-only accessor
   on IncomingMessage. Assigning proxyReq.query = {...}
   throws because assignment resolution walks the prototype
   chain and finds a getter with no setter. We install the
   query object as an OWN data property on the proxy with
   Object.defineProperty, which works on Express 4 and 5.
========================================================= */

async function list(req, res, next) {
    try {
        if (!isModeratorActor(req)) return denyUnauthenticated(res);

        const nq = req.normalizedQuery || {};

        if (
            nq.status !== null &&
            nq.status !== undefined &&
            !MODERATOR_VISIBLE_STATUSES.includes(nq.status)
        ) {
            return fail(
                res,
                400,
                "SELLER_INVALID_QUERY",
                `status must be one of: ${MODERATOR_VISIBLE_STATUSES.join(", ")}.`
            );
        }

        const page =
            Number.isInteger(nq.page) && nq.page > 0 ? nq.page : 1;
        const limit =
            Number.isInteger(nq.limit) && nq.limit > 0 && nq.limit <= 100
                ? nq.limit
                : 20;

        /* Build the query object the admin controller expects,
           and install it as an OWN property on the proxy. */
        const proxyQuery = {
            page: String(page),
            limit: String(limit),
        };
        if (nq.status) proxyQuery.status = nq.status;
        if (nq.q) proxyQuery.q = nq.q;
        if (nq.sort) proxyQuery.sort = nq.sort;

        const proxyReq = Object.create(req);
        Object.defineProperty(proxyReq, "query", {
            value: proxyQuery,
            enumerable: true,
            configurable: true,
            writable: true,
        });

        return adminSellerController.list(proxyReq, res, next);
    } catch (err) {
        return next(err);
    }
}

/* =========================================================
   GET /sellers/:id
========================================================= */

async function getOne(req, res, next) {
    try {
        if (!isModeratorActor(req)) return denyUnauthenticated(res);

        const seller = await loadSellerOr404(res, req.params.id);
        if (!seller) return;

        return ok(res, { seller: toPublicSeller(seller) });
    } catch (err) {
        return next(err);
    }
}

/* =========================================================
   POST /sellers/:id/approve
========================================================= */

async function approve(req, res, next) {
    try {
        if (!isModeratorActor(req)) return denyUnauthenticated(res);

        const seller = await loadSellerOr404(res, req.params.id);
        if (!seller) return;

        const denied = await guardSelfModeration(
            req,
            res,
            seller,
            "seller.approve"
        );
        if (denied) return;

        const workflow = resolveWorkflowStatus(seller);
        if (workflow !== "pending") {
            return fail(
                res,
                409,
                "INVALID_STATE",
                `Seller cannot be approved from state "${workflow}".`,
                { current_status: workflow }
            );
        }

        const p = principalOf(req);
        const now = new Date();

        const patch = {
            status: "active",
            approvedAt: now,
            approvedBy: p.userId,
            rejectedAt: null,
            rejectedBy: null,
            rejectionReason: null,
            updatedBy: p.userId,
        };

        adminSellerController.assertSchemaHasPatch(Seller, patch);
        for (const [k, v] of Object.entries(patch)) seller[k] = v;

        await seller.save();
        await seller.reload();

        await writeOutcomeAudit(req, {
            action: "seller.approve",
            target_id: seller.id,
            outcome: "success",
            status_code: 200,
        });

        return ok(
            res,
            { seller: toPublicSeller(seller) },
            "Seller approved."
        );
    } catch (err) {
        return next(err);
    }
}

/* =========================================================
   POST /sellers/:id/reject
========================================================= */

async function reject(req, res, next) {
    try {
        if (!isModeratorActor(req)) return denyUnauthenticated(res);

        const seller = await loadSellerOr404(res, req.params.id);
        if (!seller) return;

        const denied = await guardSelfModeration(
            req,
            res,
            seller,
            "seller.reject"
        );
        if (denied) return;

        const workflow = resolveWorkflowStatus(seller);
        if (workflow !== "pending") {
            return fail(
                res,
                409,
                "INVALID_STATE",
                `Seller cannot be rejected from state "${workflow}".`,
                { current_status: workflow }
            );
        }

        const reason = normalizeReason(req.body && req.body.reason);
        if (reason.kind === "too_long") {
            return fail(
                res,
                400,
                "VALIDATION_ERROR",
                "reason exceeds maximum length.",
                { max: MAX_REASON_LEN, got: reason.length }
            );
        }
        const reasonValue = reason.kind === "ok" ? reason.value : null;

        const p = principalOf(req);
        const now = new Date();

        const patch = {
            status: "inactive",
            rejectedAt: now,
            rejectedBy: p.userId,
            rejectionReason: reasonValue,
            updatedBy: p.userId,
        };

        adminSellerController.assertSchemaHasPatch(Seller, patch);
        for (const [k, v] of Object.entries(patch)) seller[k] = v;

        await seller.save();
        await seller.reload();

        await writeOutcomeAudit(req, {
            action: "seller.reject",
            target_id: seller.id,
            outcome: "success",
            status_code: 200,
        });

        return ok(
            res,
            { seller: toPublicSeller(seller) },
            "Seller rejected."
        );
    } catch (err) {
        return next(err);
    }
}

/* =========================================================
   POST /sellers/:id/suspend
========================================================= */

async function suspend(req, res, next) {
    try {
        if (!isModeratorActor(req)) return denyUnauthenticated(res);

        const seller = await loadSellerOr404(res, req.params.id);
        if (!seller) return;

        const denied = await guardSelfModeration(
            req,
            res,
            seller,
            "seller.suspend"
        );
        if (denied) return;

        const workflow = resolveWorkflowStatus(seller);
        if (workflow !== "approved") {
            return fail(
                res,
                409,
                "INVALID_STATE",
                `Seller cannot be suspended from state "${workflow}".`,
                { current_status: workflow }
            );
        }

        const reason = normalizeReason(req.body && req.body.reason);
        if (reason.kind === "too_long") {
            return fail(
                res,
                400,
                "VALIDATION_ERROR",
                "reason exceeds maximum length.",
                { max: MAX_REASON_LEN, got: reason.length }
            );
        }
        const reasonValue = reason.kind === "ok" ? reason.value : null;

        const isLive = seller.approvedAt != null;
        if (
            isLive &&
            (!reasonValue || reasonValue.length < MIN_SUSPEND_REASON_LEN)
        ) {
            return fail(
                res,
                400,
                "REASON_REQUIRED",
                `A reason of at least ${MIN_SUSPEND_REASON_LEN} characters is required to suspend a live seller.`,
                { min: MIN_SUSPEND_REASON_LEN }
            );
        }

        const p = principalOf(req);
        const now = new Date();

        const patch = {
            status: "suspended",
            suspendedAt: now,
            suspendedBy: p.userId,
            suspensionReason: reasonValue,
            updatedBy: p.userId,
        };

        adminSellerController.assertSchemaHasPatch(Seller, patch);
        for (const [k, v] of Object.entries(patch)) seller[k] = v;

        await seller.save();
        await seller.reload();

        await writeOutcomeAudit(req, {
            action: "seller.suspend",
            target_id: seller.id,
            outcome: "success",
            status_code: 200,
        });

        return ok(
            res,
            { seller: toPublicSeller(seller) },
            "Seller suspended."
        );
    } catch (err) {
        return next(err);
    }
}

/* =========================================================
   POST /sellers/:id/reactivate
========================================================= */

async function reactivate(req, res, next) {
    try {
        if (!isModeratorActor(req)) return denyUnauthenticated(res);

        const seller = await loadSellerOr404(res, req.params.id);
        if (!seller) return;

        const denied = await guardSelfModeration(
            req,
            res,
            seller,
            "seller.reactivate"
        );
        if (denied) return;

        const workflow = resolveWorkflowStatus(seller);
        if (workflow !== "suspended") {
            return fail(
                res,
                409,
                "INVALID_STATE",
                `Seller cannot be reactivated from state "${workflow}".`,
                { current_status: workflow }
            );
        }

        const p = principalOf(req);
        const now = new Date();

        const patch = {
            status: "active",
            reactivatedAt: now,
            reactivatedBy: p.userId,
            suspendedAt: null,
            suspendedBy: null,
            suspensionReason: null,
            updatedBy: p.userId,
        };

        adminSellerController.assertSchemaHasPatch(Seller, patch);
        for (const [k, v] of Object.entries(patch)) seller[k] = v;

        await seller.save();
        await seller.reload();

        await writeOutcomeAudit(req, {
            action: "seller.reactivate",
            target_id: seller.id,
            outcome: "success",
            status_code: 200,
        });

        return ok(
            res,
            { seller: toPublicSeller(seller) },
            "Seller reactivated."
        );
    } catch (err) {
        return next(err);
    }
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    list,
    getOne,
    approve,
    reject,
    suspend,
    reactivate,

    _constants: Object.freeze({
        MODERATOR_ROLES,
        MIN_SUSPEND_REASON_LEN,
        MAX_REASON_LEN,
        MODERATOR_VISIBLE_STATUSES,
        ALLOWED_SORT,
    }),
    _internal: Object.freeze({
        principalOf,
        isModeratorActor,
        normalizeReason,
        writeOutcomeAudit,
        guardSelfModeration,
    }),
};