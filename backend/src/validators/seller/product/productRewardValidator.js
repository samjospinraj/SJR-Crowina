"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT REWARD VALIDATOR

   FILE:
   validators/product/productRewardValidator.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Validate reward payload
   • Required (*) field validation
   • Automatic type validation
   • Automatic min / max validation
   • Strict integer validation
   • Boolean validation
   • UUID validation
   • String validation
   • Normalization
   • Cross-field reward validation
   • Support conditional/category-level required fields

   ✅ FIXES
   ---------------------------------------------------------
   • The cross-field rule is now: maximumCoinsRedeemable
     must be >= coinsRequiredToRedeem when BOTH are > 0.
     This matches the ProductReward model. The previous
     direction was inverted and contradicted the DB layer.

   • enabled, coinsEarned, coinsRequiredToRedeem, and
     maximumCoinsRedeemable are no longer treated as
     universally REQUIRED. The ProductReward model supplies
     defaults (false / 0 / 0 / 0). Omitting them means the
     defaults apply.

   • The model also enforces "when enabled, coinsEarned > 0".
     That is now mirrored here so callers fail fast with a
     clear message instead of hitting a Sequelize error.
========================================================= */

/* =========================================================
   UNIVERSAL REQUIRED FIELDS
   ---------------------------------------------------------
   The model provides defaults for the coin fields and
   `enabled`. Therefore none of them are strictly required
   from the caller's perspective.
========================================================= */

const REQUIRED_FIELDS = [];

/* =========================================================
   DEFAULTS
   ---------------------------------------------------------
   Mirrors the ProductReward model defaults.
========================================================= */

const DEFAULTS = {
    enabled: false,
    coinsEarned: 0,
    coinsRequiredToRedeem: 0,
    maximumCoinsRedeemable: 0,
};

/* =========================================================
   ALLOWED FIELDS
========================================================= */

const ALLOWED_FIELDS = [
    "productId",
    "enabled",
    "coinsEarned",
    "coinsRequiredToRedeem",
    "maximumCoinsRedeemable",
    "eligibilityRules",
];

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = {
    PRODUCT_ID_LENGTH: 36,

    COINS_MIN: 0,
    COINS_MAX: 1_000_000_000,

    ELIGIBILITY_RULES_MIN_LENGTH: 2,
    ELIGIBILITY_RULES_MAX_LENGTH: 5_000,
};

/* =========================================================
   ERROR MESSAGES
========================================================= */

const ERROR_MESSAGES = {
    INVALID_OBJECT: "Reward must be an object.",

    ENABLED_TYPE: "enabled must be true or false.",

    PRODUCT_ID_TYPE: "productId must be a valid UUID v4.",

    INVALID_REQUIRED_FIELDS: "requiredFields must be an array.",

    INVALID_REQUIRED_FIELD_NAME:
        "requiredFields must contain only non-empty strings.",

    DUPLICATE_REQUIRED_FIELD:
        "requiredFields cannot contain duplicate fields.",
};

/* =========================================================
   OBJECT HELPER
========================================================= */

const isPlainObject = (value) => {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
};

/* =========================================================
   PROVIDED VALUE HELPER
   ---------------------------------------------------------
   undefined / null = missing
   0                = valid
   false            = valid
   ""               = provided but fails content checks
========================================================= */

const isProvided = (value) => {
    return value !== undefined && value !== null;
};

const hasRequiredValue = (payload, field) => {
    return (
        Object.prototype.hasOwnProperty.call(payload, field) &&
        isProvided(payload[field])
    );
};

/* =========================================================
   UUID v4
========================================================= */

const UUID_V4_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isValidUUIDv4 = (value) => {
    if (typeof value !== "string") return false;

    const uuid = value.trim();

    return (
        uuid.length === LIMITS.PRODUCT_ID_LENGTH &&
        UUID_V4_REGEX.test(uuid)
    );
};

/* =========================================================
   PRODUCT ID VALIDATOR
   ---------------------------------------------------------
   productId is optional — the service/controller may inject
   it from the route parameter.
========================================================= */

const validateProductId = (payload, errors, normalized) => {
    if (!hasRequiredValue(payload, "productId")) {
        return true;
    }

    if (!isValidUUIDv4(payload.productId)) {
        errors.productId = ERROR_MESSAGES.PRODUCT_ID_TYPE;
        return false;
    }

    normalized.productId = payload.productId.trim().toLowerCase();

    return true;
};

/* =========================================================
   BOOLEAN VALIDATOR
   ---------------------------------------------------------
   If the field is missing, `enabled` falls back to the
   default (false) — it is NOT an error.
========================================================= */

const validateBooleanField = (
    payload,
    field,
    errors,
    normalized,
    options = {}
) => {
    const { required = false, defaultValue = undefined } = options;

    if (!hasRequiredValue(payload, field)) {
        if (required) {
            errors[field] = `${field} is required.`;
            return false;
        }

        if (defaultValue !== undefined) {
            normalized[field] = defaultValue;
        }

        return false;
    }

    if (typeof payload[field] !== "boolean") {
        errors[field] = `${field} must be true or false.`;
        return false;
    }

    normalized[field] = payload[field];
    return true;
};

/* =========================================================
   STRICT INTEGER VALIDATOR
========================================================= */

const isValidInteger = (
    value,
    min = LIMITS.COINS_MIN,
    max = LIMITS.COINS_MAX
) => {
    return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        Number.isInteger(value) &&
        value >= min &&
        value <= max
    );
};

/* =========================================================
   INTEGER FIELD VALIDATOR
   ---------------------------------------------------------
   Missing + default → apply default, no error.
   Missing + no default → error (only when required).
========================================================= */

const validateIntegerField = (
    payload,
    field,
    errors,
    normalized,
    options = {}
) => {
    const {
        min = LIMITS.COINS_MIN,
        max = LIMITS.COINS_MAX,
        required = false,
        defaultValue = undefined,
    } = options;

    if (!hasRequiredValue(payload, field)) {
        if (required) {
            errors[field] = `${field} is required.`;
            return false;
        }

        if (defaultValue !== undefined) {
            normalized[field] = defaultValue;
        }

        return false;
    }

    if (!isValidInteger(payload[field], min, max)) {
        errors[field] =
            `${field} must be an integer between ${min} and ${max}.`;
        return false;
    }

    normalized[field] = payload[field];
    return true;
};

/* =========================================================
   TEXT VALIDATOR
========================================================= */

const validateTextField = (
    payload,
    field,
    errors,
    normalized,
    options = {}
) => {
    const { min = 1, max = 5000, required = false } = options;

    if (!hasRequiredValue(payload, field)) {
        if (required) {
            errors[field] = `${field} is required.`;
            return false;
        }

        normalized[field] = null;
        return false;
    }

    if (typeof payload[field] !== "string") {
        errors[field] = `${field} must be text.`;
        return false;
    }

    const value = payload[field].trim();

    if (value.length === 0) {
        if (required) {
            errors[field] = `${field} is required.`;
        } else {
            normalized[field] = null;
        }
        return false;
    }

    if (value.length < min) {
        errors[field] = `${field} must be at least ${min} characters.`;
        return false;
    }

    if (value.length > max) {
        errors[field] = `${field} cannot exceed ${max} characters.`;
        return false;
    }

    normalized[field] = value;
    return true;
};

/* =========================================================
   REQUIRED FIELD LIST
========================================================= */

const validateRequiredFields = (payload, requiredFields, errors) => {
    if (requiredFields === undefined) return true;

    if (!Array.isArray(requiredFields)) {
        errors.requiredFields = ERROR_MESSAGES.INVALID_REQUIRED_FIELDS;
        return false;
    }

    const seen = new Set();

    for (const rawField of requiredFields) {
        if (typeof rawField !== "string" || rawField.trim() === "") {
            errors.requiredFields =
                ERROR_MESSAGES.INVALID_REQUIRED_FIELD_NAME;
            continue;
        }

        const field = rawField.trim();

        if (seen.has(field)) {
            errors.requiredFields =
                ERROR_MESSAGES.DUPLICATE_REQUIRED_FIELD;
            continue;
        }

        seen.add(field);

        if (!hasRequiredValue(payload, field)) {
            errors[field] = `${field} is required.`;
        }
    }

    return true;
};

/* =========================================================
   MAIN VALIDATOR
========================================================= */

const validateRewardPayload = (payload = {}, options = {}) => {
    const errors = {};
    const normalized = {};

    /* =====================================================
       PAYLOAD OBJECT VALIDATION
    ===================================================== */

    if (!isPlainObject(payload)) {
        return {
            valid: false,
            errors: { reward: ERROR_MESSAGES.INVALID_OBJECT },
            normalized: {},
        };
    }

    /* =====================================================
       DEFAULTS
    ===================================================== */

    Object.assign(normalized, DEFAULTS);

    /* =====================================================
       PRODUCT ID (optional)
    ===================================================== */

    validateProductId(payload, errors, normalized);

    /* =====================================================
       UNIVERSAL REQUIRED FIELDS
    ===================================================== */

    for (const field of REQUIRED_FIELDS) {
        if (!hasRequiredValue(payload, field)) {
            errors[field] = `${field} is required.`;
        }
    }

    /* =====================================================
       ADDITIONAL REQUIRED FIELDS
    ===================================================== */

    validateRequiredFields(payload, options.requiredFields, errors);

    /* =====================================================
       ENABLED
    ===================================================== */

    validateBooleanField(payload, "enabled", errors, normalized, {
        required: false,
        defaultValue: DEFAULTS.enabled,
    });

    /* =====================================================
       COINS EARNED
    ===================================================== */

    validateIntegerField(
        payload,
        "coinsEarned",
        errors,
        normalized,
        {
            min: LIMITS.COINS_MIN,
            max: LIMITS.COINS_MAX,
            required: false,
            defaultValue: DEFAULTS.coinsEarned,
        }
    );

    /* =====================================================
       COINS REQUIRED TO REDEEM
    ===================================================== */

    validateIntegerField(
        payload,
        "coinsRequiredToRedeem",
        errors,
        normalized,
        {
            min: LIMITS.COINS_MIN,
            max: LIMITS.COINS_MAX,
            required: false,
            defaultValue: DEFAULTS.coinsRequiredToRedeem,
        }
    );

    /* =====================================================
       MAXIMUM COINS REDEEMABLE
    ===================================================== */

    validateIntegerField(
        payload,
        "maximumCoinsRedeemable",
        errors,
        normalized,
        {
            min: LIMITS.COINS_MIN,
            max: LIMITS.COINS_MAX,
            required: false,
            defaultValue: DEFAULTS.maximumCoinsRedeemable,
        }
    );

    /* =====================================================
       ELIGIBILITY RULES
    ===================================================== */

    validateTextField(
        payload,
        "eligibilityRules",
        errors,
        normalized,
        {
            min: LIMITS.ELIGIBILITY_RULES_MIN_LENGTH,
            max: LIMITS.ELIGIBILITY_RULES_MAX_LENGTH,
            required: false,
        }
    );

    /* =====================================================
       CROSS-FIELD VALIDATION
       -----------------------------------------------------
       Mirrors the ProductReward model:

         maximumCoinsRedeemable >= coinsRequiredToRedeem
         (only enforced when both are > 0)

         when enabled === true:
           coinsEarned > 0
    ===================================================== */

    const coinsEarnedIsValid = isValidInteger(
        normalized.coinsEarned,
        LIMITS.COINS_MIN,
        LIMITS.COINS_MAX
    );

    const requiredCoinsIsValid = isValidInteger(
        normalized.coinsRequiredToRedeem,
        LIMITS.COINS_MIN,
        LIMITS.COINS_MAX
    );

    const maximumCoinsIsValid = isValidInteger(
        normalized.maximumCoinsRedeemable,
        LIMITS.COINS_MIN,
        LIMITS.COINS_MAX
    );

    if (
        requiredCoinsIsValid &&
        maximumCoinsIsValid &&
        normalized.coinsRequiredToRedeem > 0 &&
        normalized.maximumCoinsRedeemable > 0 &&
        normalized.maximumCoinsRedeemable <
            normalized.coinsRequiredToRedeem
    ) {
        errors.maximumCoinsRedeemable =
            "maximumCoinsRedeemable cannot be less than coinsRequiredToRedeem.";
    }

    if (
        normalized.enabled === true &&
        coinsEarnedIsValid &&
        normalized.coinsEarned <= 0
    ) {
        errors.coinsEarned =
            "coinsEarned must be greater than 0 when the reward is enabled.";
    }

    /* =====================================================
       RESULT
    ===================================================== */

    const valid = Object.keys(errors).length === 0;

    return {
        valid,
        errors,
        normalized: valid ? normalized : null,
    };
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    validateRewardPayload,

    REQUIRED_FIELDS,
    DEFAULTS,
    ALLOWED_FIELDS,
    LIMITS,

    isPlainObject,
    isProvided,
    hasRequiredValue,
    isValidUUIDv4,
    isValidInteger,
    validateProductId,
    validateBooleanField,
    validateIntegerField,
    validateTextField,
    validateRequiredFields,
};