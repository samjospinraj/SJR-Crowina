"use strict";

/* =========================================================
   SJR CROWNIA
   CATEGORY MODEL

   FILE:
   src/models/seller/category/Category.js

   FIXES IN THIS REVISION (round 3)
   ---------------------------------------------------------
   • 🔴 FIX (ownership guard): `beforeUpdate` now enforces
     the state diagram:
        - UNLOCKED  → only `createdBy` or admin may edit.
        - LOCKED    → only admin/superAdmin may edit.
     Callers MUST pass `options.context.actor` (or
     `options.context.system = true` for system ops).

   • 🔴 FIX (lock-state guard): a non-admin cannot flip
     `isLocked` directly. Locking is driven by product
     creation (`Category.lockOnProductCreate`) or an admin
     workflow (`Category.lockById` / `Category.unlockById`).

   • 🔴 FIX (delete guard): `beforeDestroy` now enforces the
     same rules for soft deletes (previously only *hard*
     deletes of locked categories were blocked). Hard
     deletes of locked categories remain banned entirely
     (existing policy preserved).

   • 🔴 FIX (restore guard): `beforeRestore` enforces the
     same ownership/lock rules.

   • 🔴 FIX (bulk guards): `beforeBulkUpdate` and
     `beforeBulkDestroy` now query the target set and
     reject non-admins that touch locked or foreign
     categories. `beforeBulkRestore` added with the same
     guard.

   • 🆕 ADDED: `Category.lockOnProductCreate(categoryId, {lockedBy})`
     The Product model's `afterCreate` hook should call this.
     It atomically flips the category to locked using a
     system context so the auth guards don't block it.

   • 🆕 ADDED: `Category.lockById(id, actor)` and
     `Category.unlockById(id, actor)` — admin-only manual
     lock/unlock entry points.

   • 🆕 ADDED: instance primitives `category.lock(lockedBy)`
     and `category.unlock()` — low-level, system-context,
     no auth. Intended for internal callers.

   • 🆕 ADDED: static helpers `Category.isAdminActor(actor)`,
     `Category.canActorEdit(category, actor)`,
     `Category.ADMIN_ROLE_NAMES`.

   • 🆕 ADDED: `CategoryAuthorizationError` with `.status = 403`
     and `.code` for controller mapping.

   PRESERVED FROM ROUND 2
   ---------------------------------------------------------
   • `order` column + `idx_categories_parent_order`.
   • Unique `idx_categories_parent_name`.
   • UUID validation on `parentId`.
   • Date validation on `lockedAt`.
   • `beforeBulkCreate` normalization.
   • `beforeBulkUpdate` field guard (blocks parentId/level).
   • `beforeBulkDestroy` hard-delete ban.
   • All existing columns, indexes, hooks, scopes.
   • `paranoid: true` soft delete.
   • FK `onDelete: "RESTRICT"` on parentId.
   • Field validators and fallbacks.

   CONTROLLER CONTRACT
   ---------------------------------------------------------
   Every mutating call MUST pass a context:

     await Category.update(payload, {
       where: { id },
       context: {
         actor: { id: user.id, role: user.role },
         // OR: { system: true }  (internal calls)
       },
       transaction,
     });

   Without `actor` or `system`, the hooks throw
   `CATEGORY_ACTOR_REQUIRED` (403) so that nothing
   silently bypasses the state diagram.
========================================================= */

const {
  DataTypes,
  Op,
} = require("sequelize");

const {
  sequelize,
} = require("../../../config/db");

/* =========================================================
   CATEGORY CONSTANTS
========================================================= */

const {
  CATEGORY_LEVELS,
  CATEGORY_MAX_LEVEL,
  CATEGORY_NAME_MIN_LENGTH,
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_DESCRIPTION_MAX_LENGTH,
  CATEGORY_IMAGE_MAX_LENGTH,
  CATEGORY_NAME_REGEX,
} = require(
  "../../../constants/seller/category/categoryConstants"
);

/* =========================================================
   FALLBACK VALUES
========================================================= */

const LEVEL_CATEGORY =
  Number.isInteger(CATEGORY_LEVELS?.CATEGORY)
    ? CATEGORY_LEVELS.CATEGORY
    : 0;

const LEVEL_SUBCATEGORY =
  Number.isInteger(CATEGORY_LEVELS?.SUBCATEGORY)
    ? CATEGORY_LEVELS.SUBCATEGORY
    : 1;

const LEVEL_SUB_SUBCATEGORY =
  Number.isInteger(
    CATEGORY_LEVELS?.SUB_SUBCATEGORY
  )
    ? CATEGORY_LEVELS.SUB_SUBCATEGORY
    : 2;

const MAX_LEVEL =
  Number.isInteger(CATEGORY_MAX_LEVEL)
    ? CATEGORY_MAX_LEVEL
    : LEVEL_SUB_SUBCATEGORY;

const NAME_MIN_LENGTH =
  Number.isInteger(CATEGORY_NAME_MIN_LENGTH)
    ? CATEGORY_NAME_MIN_LENGTH
    : 2;

const NAME_MAX_LENGTH =
  Number.isInteger(CATEGORY_NAME_MAX_LENGTH)
    ? CATEGORY_NAME_MAX_LENGTH
    : 150;

const DESCRIPTION_MAX_LENGTH =
  Number.isInteger(
    CATEGORY_DESCRIPTION_MAX_LENGTH
  )
    ? CATEGORY_DESCRIPTION_MAX_LENGTH
    : 2000;

const IMAGE_MAX_LENGTH =
  Number.isInteger(CATEGORY_IMAGE_MAX_LENGTH)
    ? CATEGORY_IMAGE_MAX_LENGTH
    : 500;

const MAX_ORDER = 100000;

/* =========================================================
   CATEGORY NAME REGEX
========================================================= */

const DEFAULT_CATEGORY_NAME_REGEX =
  /^[A-Za-z0-9À-ÿ\u0100-\uFFFF][A-Za-z0-9À-ÿ\u0100-\uFFFF\s&'().,\-/]*$/;

const CATEGORY_NAME_PATTERN =
  CATEGORY_NAME_REGEX instanceof RegExp
    ? CATEGORY_NAME_REGEX
    : DEFAULT_CATEGORY_NAME_REGEX;

/* =========================================================
   UUID v4 REGEX
========================================================= */

const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   AUTHORIZATION CONSTANTS
========================================================= */

const ADMIN_ROLE_NAMES = new Set([
  "admin",
  "superadmin",
  "super_admin",
  "super-admin",
  "owner",
]);

/* =========================================================
   AUTHORIZATION HELPERS
   ---------------------------------------------------------
   These are intentionally defensive: they accept several
   common actor shapes so controllers/services can pass
   whatever they already have.
========================================================= */

function normalizeActor(options) {
  if (!options || typeof options !== "object") {
    return null;
  }

  const ctx =
    options.context && typeof options.context === "object"
      ? options.context
      : null;

  if (ctx) {
    if (ctx.actor && typeof ctx.actor === "object") return ctx.actor;
    if (ctx.user && typeof ctx.user === "object") return ctx.user;
    if (ctx.userContext && typeof ctx.userContext === "object") return ctx.userContext;

    // Allow context to carry the actor fields directly.
    if (
      ctx.userId !== undefined ||
      ctx.actorId !== undefined ||
      ctx.role !== undefined
    ) {
      return ctx;
    }
  }

  // Allow passing the actor directly as options.actor.
  if (options.actor && typeof options.actor === "object") {
    return options.actor;
  }

  return null;
}

function isAdminActor(actor) {
  if (!actor || typeof actor !== "object") return false;
  if (actor.isAdmin === true) return true;
  if (actor.isSuperAdmin === true) return true;
  const role = String(
    actor.role ?? actor.userRole ?? actor.user_role ?? ""
  ).toLowerCase();
  return ADMIN_ROLE_NAMES.has(role);
}

function getActorId(actor) {
  if (!actor || typeof actor !== "object") return null;
  const raw =
    actor.id ??
    actor.userId ??
    actor.user_id ??
    actor.actorId ??
    actor.actor_id;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function isSystemContext(options) {
  const ctx = options && options.context;
  if (!ctx || typeof ctx !== "object") return false;
  return (
    ctx.system === true ||
    ctx.skipAuthorization === true ||
    ctx.bypassAuth === true
  );
}

function makeAuthorizationError(message, code, status = 403) {
  const err = new Error(message);
  err.name = "CategoryAuthorizationError";
  err.code = code;
  err.status = status;
  return err;
}

function assertCanEditCategory(category, options) {
  const actor = normalizeActor(options);
  if (!actor) {
    throw makeAuthorizationError(
      "Category edit requires options.context.actor (or options.context.system = true).",
      "CATEGORY_ACTOR_REQUIRED"
    );
  }

  if (category.isLocked === true) {
    if (!isAdminActor(actor)) {
      throw makeAuthorizationError(
        "Locked categories can only be edited by an admin/superAdmin.",
        "CATEGORY_LOCKED_FORBIDDEN"
      );
    }
    return;
  }

  if (isAdminActor(actor)) return;

  const actorId = getActorId(actor);
  if (actorId === null) {
    throw makeAuthorizationError(
      "Category edit requires an actor with a valid user id.",
      "CATEGORY_ACTOR_INVALID"
    );
  }

  if (Number(category.createdBy) !== actorId) {
    throw makeAuthorizationError(
      "Only the creator or an admin/superAdmin can edit an unused category.",
      "CATEGORY_OWNER_FORBIDDEN"
    );
  }
}

function assertCanDeleteCategory(category, options) {
  const actor = normalizeActor(options);
  if (!actor) {
    throw makeAuthorizationError(
      "Category delete requires options.context.actor (or options.context.system = true).",
      "CATEGORY_ACTOR_REQUIRED"
    );
  }

  if (category.isLocked === true) {
    if (!isAdminActor(actor)) {
      throw makeAuthorizationError(
        "Locked categories can only be deleted by an admin/superAdmin.",
        "CATEGORY_LOCKED_FORBIDDEN"
      );
    }
    return;
  }

  if (isAdminActor(actor)) return;

  const actorId = getActorId(actor);
  if (actorId === null) {
    throw makeAuthorizationError(
      "Category delete requires an actor with a valid user id.",
      "CATEGORY_ACTOR_INVALID"
    );
  }

  if (Number(category.createdBy) !== actorId) {
    throw makeAuthorizationError(
      "Only the creator or an admin/superAdmin can delete an unused category.",
      "CATEGORY_OWNER_FORBIDDEN"
    );
  }
}

async function assertBulkTargetsOwnedAndUnlocked(
  options,
  label,
  { includeDeleted = false } = {}
) {
  if (isSystemContext(options)) return;

  const actor = normalizeActor(options);
  if (!actor) {
    throw makeAuthorizationError(
      `${label} requires options.context.actor (or options.context.system = true).`,
      "CATEGORY_ACTOR_REQUIRED"
    );
  }

  if (isAdminActor(actor)) return;

  const baseWhere =
    (options && options.where) || {};

  const paranoid = includeDeleted
    ? false
    : options && options.paranoid === false
    ? false
    : true;

  const transaction =
    options ? options.transaction : undefined;

  // 1) No locked category may be touched by a non-admin.
  const lockedCount = await Category.count({
    where: {
      [Op.and]: [baseWhere, { isLocked: true }],
    },
    paranoid,
    transaction,
  });

  if (lockedCount > 0) {
    throw makeAuthorizationError(
      `${label} touches locked categories; only an admin/superAdmin may proceed in bulk.`,
      "CATEGORY_LOCKED_BULK_FORBIDDEN"
    );
  }

  // 2) Only rows owned by the actor.
  const actorId = getActorId(actor);
  if (actorId === null) {
    throw makeAuthorizationError(
      `${label} requires an actor with a valid user id.`,
      "CATEGORY_ACTOR_INVALID"
    );
  }

  const foreignCount = await Category.count({
    where: {
      [Op.and]: [
        baseWhere,
        { createdBy: { [Op.ne]: actorId } },
      ],
    },
    paranoid,
    transaction,
  });

  if (foreignCount > 0) {
    throw makeAuthorizationError(
      `${label} touches categories you do not own.`,
      "CATEGORY_OWNER_BULK_FORBIDDEN"
    );
  }
}

/* =========================================================
   CATEGORY MODEL
========================================================= */

const Category = sequelize.define(
  "Category",

  {
    /* =====================================================
       PRIMARY KEY
    ===================================================== */

    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },

    /* =====================================================
       CATEGORY NAME
    ===================================================== */

    name: {
      type: DataTypes.STRING(NAME_MAX_LENGTH),
      allowNull: false,
      validate: {
        notNull: {
          msg: "Category name is required.",
        },
        notEmpty: {
          msg: "Category name is required.",
        },
        len: {
          args: [NAME_MIN_LENGTH, NAME_MAX_LENGTH],
          msg: `Category name must be between ${NAME_MIN_LENGTH} and ${NAME_MAX_LENGTH} characters.`,
        },
        isValidCategoryName(value) {
          if (typeof value !== "string") {
            throw new Error(
              "Category name must be text."
            );
          }

          const normalized = value.trim();

          if (!normalized) {
            throw new Error(
              "Category name is required."
            );
          }

          if (!CATEGORY_NAME_PATTERN.test(normalized)) {
            throw new Error(
              "Category name contains invalid characters."
            );
          }
        },
      },
    },

    /* =====================================================
       DESCRIPTION
    ===================================================== */

    description: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,
      validate: {
        maxDescriptionLength(value) {
          if (
            value === null ||
            value === undefined ||
            value === ""
          ) {
            return;
          }

          if (typeof value !== "string") {
            throw new Error(
              "Category description must be text."
            );
          }

          if (value.length > DESCRIPTION_MAX_LENGTH) {
            throw new Error(
              `Category description cannot exceed ${DESCRIPTION_MAX_LENGTH} characters.`
            );
          }
        },
      },
    },

    /* =====================================================
       CATEGORY IMAGE
    ===================================================== */

    image: {
      type: DataTypes.STRING(IMAGE_MAX_LENGTH),
      allowNull: true,
      defaultValue: null,
      validate: {
        maxImageLength(value) {
          if (
            value === null ||
            value === undefined ||
            value === ""
          ) {
            return;
          }

          if (typeof value !== "string") {
            throw new Error(
              "Category image path must be text."
            );
          }

          if (value.length > IMAGE_MAX_LENGTH) {
            throw new Error(
              `Category image path cannot exceed ${IMAGE_MAX_LENGTH} characters.`
            );
          }
        },
      },
    },

    /* =====================================================
       PARENT CATEGORY
    ===================================================== */

    parentId: {
      type: DataTypes.UUID,
      allowNull: true,
      defaultValue: null,
      references: {
        model: "categories",
        key: "id",
      },
      onUpdate: "CASCADE",
      onDelete: "RESTRICT",
      validate: {
        isNotSelfParent(value) {
          if (
            value === null ||
            value === undefined ||
            value === ""
          ) {
            return;
          }

          if (typeof value !== "string") {
            throw new Error(
              "Category parentId must be a valid UUID v4."
            );
          }

          if (
            this.id &&
            String(value) === String(this.id)
          ) {
            throw new Error(
              "A category cannot be its own parent."
            );
          }
        },

        isValidUuid(value) {
          if (
            value === null ||
            value === undefined ||
            value === ""
          ) {
            return;
          }

          if (
            typeof value !== "string" ||
            !UUID_V4_PATTERN.test(value)
          ) {
            throw new Error(
              "Category parentId must be a valid UUID v4."
            );
          }
        },
      },
    },

    /* =====================================================
       CATEGORY LEVEL
    ===================================================== */

    level: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: LEVEL_CATEGORY,
      validate: {
        isInt: {
          msg: "Category level must be an integer.",
        },
        min: {
          args: [LEVEL_CATEGORY],
          msg: "Category level cannot be negative.",
        },
        max: {
          args: [MAX_LEVEL],
          msg: `Category level cannot be greater than ${MAX_LEVEL}.`,
        },
        isValidLevel(value) {
          const numericLevel = Number(value);

          if (!Number.isInteger(numericLevel)) {
            throw new Error(
              "Category level must be an integer."
            );
          }

          if (
            numericLevel < LEVEL_CATEGORY ||
            numericLevel > MAX_LEVEL
          ) {
            throw new Error(
              `Category level must be between ${LEVEL_CATEGORY} and ${MAX_LEVEL}.`
            );
          }
        },
      },
    },

    /* =====================================================
       ORDER
    ===================================================== */

    order: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      validate: {
        isInt: {
          msg: "Category order must be an integer.",
        },
        min: {
          args: [0],
          msg: "Category order cannot be negative.",
        },
        max: {
          args: [MAX_ORDER],
          msg: `Category order cannot exceed ${MAX_ORDER}.`,
        },
      },
    },

    /* =====================================================
       LOCK STATUS
    ===================================================== */

    isLocked: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      validate: {
        isBoolean(value) {
          if (value !== true && value !== false) {
            throw new Error(
              "Category isLocked must be a boolean."
            );
          }
        },
      },
    },

    /* =====================================================
       LOCKED BY
    ===================================================== */

    lockedBy: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: null,
      validate: {
        isValidLockedBy(value) {
          if (value === null || value === undefined) {
            return;
          }

          const numericValue = Number(value);

          if (
            !Number.isInteger(numericValue) ||
            numericValue <= 0
          ) {
            throw new Error(
              "Category lockedBy must be a valid user ID."
            );
          }
        },
      },
    },

    /* =====================================================
       LOCKED AT
    ===================================================== */

    lockedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      validate: {
        isDateOrNull(value) {
          if (value === null || value === undefined) {
            return;
          }

          const ms = new Date(value).getTime();

          if (!Number.isFinite(ms)) {
            throw new Error(
              "Category lockedAt must be a valid date or null."
            );
          }
        },
      },
    },

    /* =====================================================
       CREATED BY
    ===================================================== */

    createdBy: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notNull: {
          msg: "Category creator is required.",
        },
        isInt: {
          msg:
            "Category creator must be a valid user ID.",
        },
        isPositiveCreator(value) {
          const numericValue = Number(value);

          if (
            !Number.isInteger(numericValue) ||
            numericValue <= 0
          ) {
            throw new Error(
              "Category creator must be a valid user ID."
            );
          }
        },
      },
    },

    /* =====================================================
       UPDATED BY
    ===================================================== */

    updatedBy: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: null,
      validate: {
        isValidUpdatedBy(value) {
          if (value === null || value === undefined) {
            return;
          }

          const numericValue = Number(value);

          if (
            !Number.isInteger(numericValue) ||
            numericValue <= 0
          ) {
            throw new Error(
              "Category updatedBy must be a valid user ID."
            );
          }
        },
      },
    },

    /* =====================================================
       ACTIVE STATUS
    ===================================================== */

    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      validate: {
        isBoolean(value) {
          if (value !== true && value !== false) {
            throw new Error(
              "Category isActive must be a boolean."
            );
          }
        },
      },
    },
  },

  /* =======================================================
     MODEL OPTIONS
  ======================================================= */

  {
    tableName: "categories",
    timestamps: true,
    freezeTableName: true,
    paranoid: true,
    deletedAt: "deletedAt",

    /* =====================================================
       INDEXES
    ===================================================== */

    indexes: [
      {
        name: "idx_categories_parent_id",
        fields: ["parentId"],
      },
      {
        name: "idx_categories_level",
        fields: ["level"],
      },
      {
        name: "idx_categories_is_locked",
        fields: ["isLocked"],
      },
      {
        name: "idx_categories_created_by",
        fields: ["createdBy"],
      },
      {
        name: "idx_categories_updated_by",
        fields: ["updatedBy"],
      },
      {
        name: "idx_categories_locked_by",
        fields: ["lockedBy"],
      },
      {
        name: "idx_categories_is_active",
        fields: ["isActive"],
      },
      {
        name: "idx_categories_deleted_at",
        fields: ["deletedAt"],
      },
      {
        name: "idx_categories_parent_active",
        fields: ["parentId", "isActive"],
      },
      {
        name: "idx_categories_level_active",
        fields: ["level", "isActive"],
      },
      {
        name: "idx_categories_parent_name",
        unique: true,
        fields: ["parentId", "name"],
      },
      {
        name: "idx_categories_locked_active",
        fields: ["isLocked", "isActive"],
      },
      {
        name: "idx_categories_parent_order",
        fields: ["parentId", "order"],
      },
    ],

    /* =====================================================
       MODEL HOOKS
    ===================================================== */

    hooks: {
      beforeValidate: (category) => {
        if (typeof category.name === "string") {
          category.name = category.name.trim();
        }

        if (typeof category.description === "string") {
          const description =
            category.description.trim();
          category.description = description || null;
        }

        if (typeof category.image === "string") {
          const image = category.image.trim();
          category.image = image || null;
        }

        if (category.parentId === "") {
          category.parentId = null;
        }

        if (
          category.createdBy !== undefined &&
          category.createdBy !== null &&
          category.createdBy !== ""
        ) {
          const n = Number(category.createdBy);
          if (Number.isInteger(n)) {
            category.createdBy = n;
          }
        }

        if (
          category.updatedBy !== undefined &&
          category.updatedBy !== null &&
          category.updatedBy !== ""
        ) {
          const n = Number(category.updatedBy);
          if (Number.isInteger(n)) {
            category.updatedBy = n;
          }
        }

        if (
          category.lockedBy !== undefined &&
          category.lockedBy !== null &&
          category.lockedBy !== ""
        ) {
          const n = Number(category.lockedBy);
          if (Number.isInteger(n)) {
            category.lockedBy = n;
          }
        }

        if (
          category.level !== undefined &&
          category.level !== null &&
          category.level !== ""
        ) {
          const n = Number(category.level);
          if (Number.isInteger(n)) {
            category.level = n;
          }
        }

        if (
          category.order !== undefined &&
          category.order !== null &&
          category.order !== ""
        ) {
          const n = Number(category.order);
          if (Number.isInteger(n)) {
            category.order = n;
          }
        }

        if (category.isLocked === false) {
          category.lockedBy = null;
          category.lockedAt = null;
        }

        if (
          category.isLocked === true &&
          !category.lockedAt
        ) {
          category.lockedAt = new Date();
        }
      },

      beforeCreate: (category) => {
        if (!category.parentId) {
          category.level = LEVEL_CATEGORY;
        }

        if (
          category.isLocked === true &&
          !category.lockedAt
        ) {
          category.lockedAt = new Date();
        }
      },

      /* ---------------------------------------------------
         UPDATE — enforces the state diagram:
           UNLOCKED → creator or admin
           LOCKED   → admin only
         and forbids non-admins from flipping isLocked.
      --------------------------------------------------- */
      beforeUpdate: (category, options = {}) => {
        const system = isSystemContext(options);

        if (!system) {
          const actor = normalizeActor(options);

          if (!actor) {
            throw makeAuthorizationError(
              "Category update requires options.context.actor (or options.context.system = true).",
              "CATEGORY_ACTOR_REQUIRED"
            );
          }

          if (
            typeof category.changed === "function" &&
            category.changed("isLocked") &&
            !isAdminActor(actor)
          ) {
            throw makeAuthorizationError(
              "Only an admin/superAdmin can change Category.isLocked. Locking is driven by product creation or the admin workflow.",
              "CATEGORY_LOCK_FORBIDDEN"
            );
          }

          assertCanEditCategory(category, options);
        }

        const parentChanged =
          typeof category.changed === "function"
            ? category.changed("parentId")
            : true;

        if (parentChanged && !category.parentId) {
          category.level = LEVEL_CATEGORY;
        }

        if (category.isLocked === false) {
          category.lockedBy = null;
          category.lockedAt = null;
        }

        if (
          category.isLocked === true &&
          !category.lockedAt
        ) {
          category.lockedAt = new Date();
        }
      },

      /* 🆕 normalize every row in a bulk create. */
      beforeBulkCreate: (instances, _options) => {
        for (const instance of instances) {
          if (!instance.parentId) {
            instance.level = LEVEL_CATEGORY;
          }

          if (instance.isLocked === false) {
            instance.lockedBy = null;
            instance.lockedAt = null;
          }

          if (
            instance.isLocked === true &&
            !instance.lockedAt
          ) {
            instance.lockedAt = new Date();
          }
        }
      },

      /* ---------------------------------------------------
         BULK UPDATE — field guard + auth guard.
      --------------------------------------------------- */
      beforeBulkUpdate: async (options = {}) => {
        const fields =
          (options && options.fields) ||
          (options && options.attributes) ||
          null;

        const targetFields = Array.isArray(fields)
          ? fields
          : fields && typeof fields === "object"
          ? Object.keys(fields)
          : [];

        if (
          targetFields.includes("parentId") ||
          targetFields.includes("level")
        ) {
          throw new Error(
            "Bulk update of Category.parentId or Category.level is not allowed. Use the admin update endpoint (which cascades level changes) or update instances individually."
          );
        }

        await assertBulkTargetsOwnedAndUnlocked(
          options,
          "Bulk update of categories"
        );
      },

      /* ---------------------------------------------------
         PER-INSTANCE DESTROY — same rules as update,
         plus the absolute hard-delete ban for locked rows.
      --------------------------------------------------- */
      beforeDestroy: (category, options = {}) => {
        const force = options.force === true;

        if (force && category.isLocked === true) {
          throw new Error(
            "Locked categories cannot be hard-deleted. Deactivate the category instead, or unlock it first through the admin workflow."
          );
        }

        const system = isSystemContext(options);

        if (system) return;

        const actor = normalizeActor(options);

        if (!actor) {
          throw makeAuthorizationError(
            "Category delete requires options.context.actor (or options.context.system = true).",
            "CATEGORY_ACTOR_REQUIRED"
          );
        }

        if (category.isLocked === true) {
          if (!isAdminActor(actor)) {
            throw makeAuthorizationError(
              "Locked categories can only be deleted by an admin/superAdmin.",
              "CATEGORY_LOCKED_FORBIDDEN"
            );
          }
          return;
        }

        if (!isAdminActor(actor)) {
          const actorId = getActorId(actor);

          if (
            actorId === null ||
            Number(category.createdBy) !== actorId
          ) {
            throw makeAuthorizationError(
              "Only the creator or an admin/superAdmin can delete an unused category.",
              "CATEGORY_OWNER_FORBIDDEN"
            );
          }
        }
      },

      /* ---------------------------------------------------
         BULK DESTROY — hard-delete ban + auth guard.
      --------------------------------------------------- */
      beforeBulkDestroy: async (options = {}) => {
        if (options.force === true) {
          throw new Error(
            "Bulk hard-delete of categories is not allowed. Use the admin delete endpoint (soft delete) which respects locked categories."
          );
        }

        await assertBulkTargetsOwnedAndUnlocked(
          options,
          "Bulk delete of categories"
        );
      },

      /* ---------------------------------------------------
         BULK RESTORE — Sequelize v6 supports this hook.
      --------------------------------------------------- */
      beforeBulkRestore: async (options = {}) => {
        await assertBulkTargetsOwnedAndUnlocked(
          options,
          "Bulk restore of categories",
          { includeDeleted: true }
        );
      },

      /* ---------------------------------------------------
         RESTORE — same ownership/lock rules as update.
      --------------------------------------------------- */
      beforeRestore: (category, options = {}) => {
        const system = isSystemContext(options);

        if (!system) {
          const actor = normalizeActor(options);

          if (!actor) {
            throw makeAuthorizationError(
              "Category restore requires options.context.actor (or options.context.system = true).",
              "CATEGORY_ACTOR_REQUIRED"
            );
          }

          if (
            category.isLocked === true &&
            !isAdminActor(actor)
          ) {
            throw makeAuthorizationError(
              "Locked categories can only be restored by an admin/superAdmin.",
              "CATEGORY_LOCKED_FORBIDDEN"
            );
          }

          if (!isAdminActor(actor)) {
            const actorId = getActorId(actor);

            if (
              actorId === null ||
              Number(category.createdBy) !== actorId
            ) {
              throw makeAuthorizationError(
                "Only the creator or an admin/superAdmin can restore an unused category.",
                "CATEGORY_OWNER_FORBIDDEN"
              );
            }
          }
        }

        if (
          category.isLocked === true &&
          !category.lockedAt
        ) {
          category.lockedAt = new Date();
        }
      },
    },

    /* =====================================================
       SCOPES
    ===================================================== */

    scopes: {
      active: {
        where: { isActive: true },
      },
      inactive: {
        where: { isActive: false },
      },
      locked: {
        where: { isLocked: true },
      },
      unlocked: {
        where: { isLocked: false },
      },
      roots: {
        where: { parentId: null },
      },
      byLevel(level) {
        return { where: { level } };
      },
      byParent(parentId) {
        return { where: { parentId } };
      },
      byCreator(createdBy) {
        return { where: { createdBy } };
      },
    },
  }
);

/* =========================================================
   AUTHORIZATION METADATA
========================================================= */

Category.ADMIN_ROLE_NAMES = Array.from(ADMIN_ROLE_NAMES);

Category.isAdminActor = isAdminActor;

Category.canActorEdit = function canActorEdit(
  category,
  actor
) {
  if (!category) return false;
  if (isAdminActor(actor)) return true;
  if (category.isLocked === true) return false;
  const actorId = getActorId(actor);
  if (actorId === null) return false;
  return Number(category.createdBy) === actorId;
};

Category.canActorDelete = Category.canActorEdit;

/* =========================================================
   STATE-TRANSITION PRIMITIVES
   ---------------------------------------------------------
   Used by Product hooks + admin workflow. All of these
   run with a system context so the update guard does not
   block them.
========================================================= */

/* 🆕 Called from the Product model's `afterCreate` hook:
       await Category.lockOnProductCreate(categoryId, {
         lockedBy: product.createdBy,
         transaction,
       });
*/
Category.lockOnProductCreate = async function lockOnProductCreate(
  categoryId,
  options = {}
) {
  if (!categoryId) return null;

  const category = await Category.findByPk(categoryId, {
    transaction: options.transaction,
  });

  if (!category) return null;
  if (category.isLocked === true) return category;

  await category.update(
    {
      isLocked: true,
      lockedAt: new Date(),
      lockedBy:
        options.lockedBy != null
          ? Number(options.lockedBy)
          : null,
    },
    {
      context: { system: true },
      transaction: options.transaction,
      hooks: true,
    }
  );

  return category;
};

/* 🆕 Admin-only manual lock. */
Category.lockById = async function lockById(
  categoryId,
  actor,
  options = {}
) {
  if (!isAdminActor(actor)) {
    throw makeAuthorizationError(
      "Only an admin/superAdmin can lock categories.",
      "CATEGORY_LOCK_FORBIDDEN"
    );
  }

  const category = await Category.findByPk(categoryId, {
    transaction: options.transaction,
  });

  if (!category) return null;
  if (category.isLocked === true) return category;

  const actorId = getActorId(actor);

  await category.update(
    {
      isLocked: true,
      lockedAt: new Date(),
      lockedBy: actorId,
      updatedBy: actorId ?? category.updatedBy ?? null,
    },
    {
      context: { system: true },
      transaction: options.transaction,
      hooks: true,
    }
  );

  return category;
};

/* 🆕 Admin-only manual unlock. */
Category.unlockById = async function unlockById(
  categoryId,
  actor,
  options = {}
) {
  if (!isAdminActor(actor)) {
    throw makeAuthorizationError(
      "Only an admin/superAdmin can unlock categories.",
      "CATEGORY_UNLOCK_FORBIDDEN"
    );
  }

  const category = await Category.findByPk(categoryId, {
    transaction: options.transaction,
  });

  if (!category) return null;
  if (category.isLocked === false) return category;

  const actorId = getActorId(actor);

  await category.update(
    {
      isLocked: false,
      lockedAt: null,
      lockedBy: null,
      updatedBy: actorId ?? category.updatedBy ?? null,
    },
    {
      context: { system: true },
      transaction: options.transaction,
      hooks: true,
    }
  );

  return category;
};

/* =========================================================
   INSTANCE PRIMITIVES (system-context, no auth)
   ---------------------------------------------------------
   Intended for internal callers that already ran auth.
========================================================= */

Category.prototype.lock = async function lock(
  lockedBy = null,
  options = {}
) {
  if (this.isLocked === true) return this;

  return this.update(
    {
      isLocked: true,
      lockedAt: new Date(),
      lockedBy:
        lockedBy != null ? Number(lockedBy) : null,
    },
    {
      context: { system: true },
      transaction: options.transaction,
      hooks: true,
    }
  );
};

Category.prototype.unlock = async function unlock(
  options = {}
) {
  if (this.isLocked === false) return this;

  return this.update(
    {
      isLocked: false,
      lockedAt: null,
      lockedBy: null,
    },
    {
      context: { system: true },
      transaction: options.transaction,
      hooks: true,
    }
  );
};

/* =========================================================
   MODEL METADATA
========================================================= */

Category.CATEGORY_LEVELS = {
  CATEGORY: LEVEL_CATEGORY,
  SUBCATEGORY: LEVEL_SUBCATEGORY,
  SUB_SUBCATEGORY: LEVEL_SUB_SUBCATEGORY,
};

Category.CATEGORY_MAX_LEVEL = MAX_LEVEL;
Category.CATEGORY_MAX_ORDER = MAX_ORDER;
Category.CATEGORY_NAME_MIN_LENGTH = NAME_MIN_LENGTH;
Category.CATEGORY_NAME_MAX_LENGTH = NAME_MAX_LENGTH;
Category.CATEGORY_DESCRIPTION_MAX_LENGTH = DESCRIPTION_MAX_LENGTH;
Category.CATEGORY_IMAGE_MAX_LENGTH = IMAGE_MAX_LENGTH;

/* =========================================================
   MODEL EXPORT
========================================================= */

module.exports = Category;