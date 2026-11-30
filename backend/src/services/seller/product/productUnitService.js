"use strict";

/*
|--------------------------------------------------------------------------
| SJR CROWNIA
| PRODUCT UNIT SERVICE
|--------------------------------------------------------------------------
|
| FILE:
| services/seller/product/productUnitService.js
|
| PURPOSE
|--------------------------------------------------------------------------
| • Create product measurement / unit
| • Update product measurement / unit
| • Delete product measurement / unit
| • List active units
| • Get active unit by ID
| • Check unit existence
| • Normalize unit names
| • Automatic required (*) validation
| • Automatic min / max validation
| • Strict type validation
| • Duplicate prevention
| • Seller authentication validation
| • Seller ownership validation
| • Locked-unit protection
| • Default-unit protection
| • Transaction support
| • Keep validation rules centralized in productUnitValidator
|--------------------------------------------------------------------------
*/

const {
    Op,
} = require("sequelize");


/*
|--------------------------------------------------------------------------
| MODEL
|--------------------------------------------------------------------------
*/

const ProductUnit =
    require("../../../models/seller/product/ProductUnit");

const {
    emitToRooms,
    getSocketIO,
    LEGACY_ROOMS,
    ROLE_ROOMS,
} = require("../../../config/socket");


/*
|--------------------------------------------------------------------------
| CENTRAL VALIDATOR
|--------------------------------------------------------------------------
*/

const {
    validateUnitPayload,
    validateUnitName,
    normalizeUnitName: validatorNormalizeUnitName,

    REQUIRED_FIELDS,
    DEFAULTS,
    UNIT_LIMITS,
    UNIT_NAME_PATTERN,
} = require(
    "../../../validators/seller/product/productUnitValidator"
);


/*
|--------------------------------------------------------------------------
| ERROR HELPER
|--------------------------------------------------------------------------
*/

const createError = (
    message,
    statusCode = 400,
    code = "PRODUCT_UNIT_ERROR",
    details = undefined
) => {

    const error =
        new Error(message);

    error.name =
        "ProductUnitServiceError";

    error.statusCode =
        statusCode;

    error.code =
        code;

    if (
        details !== undefined
    ) {

        error.details =
            details;

    }

    return error;

};


/*
|--------------------------------------------------------------------------
| CONSTANTS
|--------------------------------------------------------------------------
*/

const UNIT_ID_MIN_LENGTH = 1;

const UNIT_ID_MAX_LENGTH = 100;


/*
|--------------------------------------------------------------------------
| NORMALIZE UNIT NAME
|--------------------------------------------------------------------------
|
| Examples:
|
| kg       → KG
| Kg       → KG
|  kg      → KG
| SQ   FT   → SQ FT
| pack-6   → PACK-6
|
|--------------------------------------------------------------------------
*/

const normalizeUnitName = (
    value
) => {

    return validatorNormalizeUnitName(
        value
    );

};


/*
|--------------------------------------------------------------------------
| NORMALIZE LABEL
|--------------------------------------------------------------------------
*/

const normalizeLabel = (
    value
) => {

    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {

        return null;

    }


    if (
        typeof value !== "string"
    ) {

        return value;

    }


    const normalized =
        value
            .trim()
            .replace(/\s+/g, " ");


    return normalized.length > 0
        ? normalized
        : null;

};


/*
|--------------------------------------------------------------------------
| SELLER ID VALIDATION
|--------------------------------------------------------------------------
|
| sellerId*
|
| Requirements:
| • required
| • string or number
| • positive integer
| • safe integer
| • min/max validation
|
|--------------------------------------------------------------------------
*/

const validateSellerId = (
    sellerId
) => {

    /*
    |--------------------------------------------------------------------------
    | REQUIRED *
    |--------------------------------------------------------------------------
    */

    if (
        sellerId === undefined ||
        sellerId === null ||
        sellerId === ""
    ) {

        throw createError(
            "Authenticated seller is required.",
            401,
            "SELLER_AUTH_REQUIRED"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | TYPE
    |--------------------------------------------------------------------------
    */

    if (
        typeof sellerId !== "string" &&
        typeof sellerId !== "number"
    ) {

        throw createError(
            "Authenticated seller ID must be a valid value.",
            401,
            "INVALID_SELLER_ID"
        );

    }


    let normalizedSellerId;


    /*
    |--------------------------------------------------------------------------
    | NUMBER
    |--------------------------------------------------------------------------
    */

    if (
        typeof sellerId === "number"
    ) {

        normalizedSellerId =
            sellerId;

    }


    /*
    |--------------------------------------------------------------------------
    | STRING
    |--------------------------------------------------------------------------
    */

    else {

        const value =
            sellerId.trim();


        if (!value) {

            throw createError(
                "Authenticated seller ID is required.",
                401,
                "SELLER_AUTH_REQUIRED"
            );

        }


        /*
        | Only decimal integer strings.
        |
        | Valid:
        | 123
        | 00123
        |
        | Invalid:
        | 1.5
        | 1e5
        | abc
        | +123
        | -123
        */

        if (
            !/^\d+$/.test(value)
        ) {

            throw createError(
                "Authenticated seller ID must be a positive integer.",
                401,
                "INVALID_SELLER_ID"
            );

        }


        normalizedSellerId =
            Number(value);

    }


    /*
    |--------------------------------------------------------------------------
    | INTEGER
    |--------------------------------------------------------------------------
    */

    if (
        !Number.isInteger(
            normalizedSellerId
        )
    ) {

        throw createError(
            "Authenticated seller ID must be a whole number.",
            401,
            "INVALID_SELLER_ID"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | SAFE INTEGER
    |--------------------------------------------------------------------------
    */

    if (
        !Number.isSafeInteger(
            normalizedSellerId
        )
    ) {

        throw createError(
            "Authenticated seller ID exceeds the supported integer range.",
            401,
            "SELLER_ID_OUT_OF_RANGE"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | MIN
    |--------------------------------------------------------------------------
    */

    if (
        normalizedSellerId < 1
    ) {

        throw createError(
            "Authenticated seller ID must be at least 1.",
            401,
            "SELLER_ID_OUT_OF_RANGE"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | MAX
    |--------------------------------------------------------------------------
    */

    if (
        normalizedSellerId >
        Number.MAX_SAFE_INTEGER
    ) {

        throw createError(
            "Authenticated seller ID exceeds the maximum supported value.",
            401,
            "SELLER_ID_OUT_OF_RANGE"
        );

    }


    return normalizedSellerId;

};

const resolveUnitActor = (actor, sellerId) => {
    if (!actor && sellerId !== undefined && sellerId !== null) {
        return {
            role: "seller",
            id: validateSellerId(sellerId),
        };
    }

    const role = String(actor?.role || "").trim().toLowerCase();
    const id = actor?.id === undefined || actor?.id === null
        ? ""
        : String(actor.id).trim();

    if (role === "seller") {
        return { role, id: validateSellerId(id) };
    }
    if (role === "admin" || role === "super_admin") {
        if (!id || id.length > 64) {
            throw createError(
                "Authenticated admin identity is required.",
                401,
                "ADMIN_AUTH_REQUIRED"
            );
        }
        return { role, id };
    }

    throw createError(
        "A valid authenticated user is required.",
        401,
        "PRODUCT_UNIT_AUTH_REQUIRED"
    );
};

const canManageProductUnit = (unit, actor) => {
    if (actor.role === "admin" || actor.role === "super_admin") {
        return unit.isDefault !== true;
    }

    if (actor.role !== "seller") return false;

    if (unit.createdBySellerId !== null && unit.createdBySellerId !== undefined) {
        return String(unit.createdBySellerId) === String(actor.id);
    }

    return (
        unit.createdByRole === "seller" &&
        String(unit.createdById) === String(actor.id)
    );
};


/*
|--------------------------------------------------------------------------
| UNIT ID VALIDATION
|--------------------------------------------------------------------------
|
| unitId*
|
| The actual database ID type is not forced here because the model
| may use UUID/BIGINT depending on the project migration.
|
|--------------------------------------------------------------------------
*/

const validateUnitId = (
    unitId
) => {

    /*
    |--------------------------------------------------------------------------
    | REQUIRED *
    |--------------------------------------------------------------------------
    */

    if (
        unitId === undefined ||
        unitId === null ||
        unitId === ""
    ) {

        throw createError(
            "Unit ID is required.",
            400,
            "UNIT_ID_REQUIRED"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | STRING
    |--------------------------------------------------------------------------
    */

    if (
        typeof unitId !== "string" &&
        typeof unitId !== "number"
    ) {

        throw createError(
            "Unit ID must be a valid string or number.",
            400,
            "INVALID_UNIT_ID"
        );

    }


    const normalizedUnitId =
        String(unitId).trim();


    /*
    |--------------------------------------------------------------------------
    | EMPTY
    |--------------------------------------------------------------------------
    */

    if (
        !normalizedUnitId
    ) {

        throw createError(
            "Unit ID is required.",
            400,
            "UNIT_ID_REQUIRED"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | MIN
    |--------------------------------------------------------------------------
    */

    if (
        normalizedUnitId.length <
        UNIT_ID_MIN_LENGTH
    ) {

        throw createError(
            `Unit ID must contain at least ${UNIT_ID_MIN_LENGTH} character.`,
            400,
            "UNIT_ID_TOO_SHORT"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | MAX
    |--------------------------------------------------------------------------
    */

    if (
        normalizedUnitId.length >
        UNIT_ID_MAX_LENGTH
    ) {

        throw createError(
            `Unit ID cannot exceed ${UNIT_ID_MAX_LENGTH} characters.`,
            400,
            "UNIT_ID_TOO_LONG"
        );

    }


    return unitId;

};


/*
|--------------------------------------------------------------------------
| VALIDATE CREATE UNIT PAYLOAD
|--------------------------------------------------------------------------
*/

const validateCreateUnitPayload = ({
    name,
    label = null,
}) => {

    const payload = {

        name,

        label,

    };


    /*
    |--------------------------------------------------------------------------
    | CENTRAL VALIDATION
    |--------------------------------------------------------------------------
    */

    const validation =
        validateUnitPayload(
            payload
        );


    if (
        !validation.valid
    ) {

        throw createError(
            "Product unit validation failed.",
            422,
            "PRODUCT_UNIT_VALIDATION_ERROR",
            validation.errors
        );

    }


    /*
    |--------------------------------------------------------------------------
    | NORMALIZED RESULT
    |--------------------------------------------------------------------------
    */

    return {

        name:
            normalizeUnitName(
                payload.name
            ),

        label:
            normalizeLabel(
                payload.label
            ),

    };

};


/*
|--------------------------------------------------------------------------
| VALIDATE UPDATE UNIT PAYLOAD
|--------------------------------------------------------------------------
|
| For update:
|
| • name is optional
| • label is optional
| • if name is supplied → full name validation
| • if label is supplied → min/max/type validation
|
|--------------------------------------------------------------------------
*/

const validateUpdateUnitPayload = ({
    name,
    label,
}) => {

    const result = {};


    /*
    |--------------------------------------------------------------------------
    | NAME
    |--------------------------------------------------------------------------
    */

    if (
        name !== undefined
    ) {

        if (
            typeof name !== "string"
        ) {

            throw createError(
                "Unit name must be a string.",
                422,
                "INVALID_UNIT_NAME_TYPE"
            );

        }


        const trimmedName =
            name.trim();


        if (
            !trimmedName
        ) {

            throw createError(
                "Unit name cannot be empty.",
                422,
                "UNIT_NAME_REQUIRED"
            );

        }


        const validation =
            validateUnitName(
                trimmedName
            );


        if (
            !validation.valid
        ) {

            throw createError(
                "Invalid product unit name.",
                422,
                "INVALID_UNIT_NAME",
                validation.errors
            );

        }


        result.name =
            normalizeUnitName(
                trimmedName
            );

    }


    /*
    |--------------------------------------------------------------------------
    | LABEL
    |--------------------------------------------------------------------------
    */

    if (
        label !== undefined
    ) {

        if (
            label !== null &&
            typeof label !== "string"
        ) {

            throw createError(
                "Unit label must be a string or null.",
                422,
                "INVALID_UNIT_LABEL_TYPE"
            );

        }


        const normalizedLabel =
            normalizeLabel(
                label
            );


        /*
        |------------------------------------------------------
        | MIN
        |------------------------------------------------------
        */

        if (
            normalizedLabel !== null &&
            normalizedLabel.length <
            UNIT_LIMITS.LABEL.MIN
        ) {

            throw createError(
                `Unit label must contain at least ${UNIT_LIMITS.LABEL.MIN} characters.`,
                422,
                "UNIT_LABEL_TOO_SHORT"
            );

        }


        /*
        |------------------------------------------------------
        | MAX
        |------------------------------------------------------
        */

        if (
            normalizedLabel !== null &&
            normalizedLabel.length >
            UNIT_LIMITS.LABEL.MAX
        ) {

            throw createError(
                `Unit label cannot exceed ${UNIT_LIMITS.LABEL.MAX} characters.`,
                422,
                "UNIT_LABEL_TOO_LONG"
            );

        }


        result.label =
            normalizedLabel;

    }


    /*
    |--------------------------------------------------------------------------
    | NOTHING TO UPDATE
    |--------------------------------------------------------------------------
    */

    if (
        Object.keys(result).length === 0
    ) {

        throw createError(
            "At least one unit field must be provided for update.",
            422,
            "UNIT_UPDATE_DATA_REQUIRED"
        );

    }


    return result;

};


/*
|--------------------------------------------------------------------------
| LOCKED UNIT GUARD
|--------------------------------------------------------------------------
|
| Locked custom units can still be USED by sellers.
| Sellers cannot:
| • rename
| • relabel
| • delete
| Admins and super-admins may override the lock.
|
|--------------------------------------------------------------------------
*/

const assertUnitCanBeModified = (
    unit,
    actor
) => {

    if (
        !unit
    ) {

        throw createError(
            "Product unit not found.",
            404,
            "UNIT_NOT_FOUND"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | DEFAULT UNIT
    |--------------------------------------------------------------------------
    |
    | Default/master units are system-managed.
    |
    |--------------------------------------------------------------------------
    */

    if (
        unit.isDefault === true
    ) {

        throw createError(
            "Default product units cannot be modified by sellers.",
            403,
            "DEFAULT_UNIT_MODIFICATION_BLOCKED"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | LOCKED CUSTOM UNIT
    |--------------------------------------------------------------------------
    */

    if (unit.isLocked === true && actor?.role === "seller") {

        throw createError(
            "This product unit is currently locked because it is being used by a product.",
            409,
            "PRODUCT_UNIT_LOCKED"
        );

    }


    return true;

};

const lockProductUnitsForUse = async ({
    unitNames,
    transaction,
}) => {
    if (!transaction) {
        throw createError(
            "Product units must be locked in the product transaction.",
            500,
            "PRODUCT_UNIT_LOCK_TRANSACTION_REQUIRED"
        );
    }

    const names = [
        ...new Set(
            (Array.isArray(unitNames) ? unitNames : [unitNames])
                .filter((name) => typeof name === "string" && name.trim())
                .map((name) => normalizeUnitName(name))
        ),
    ].sort();

    if (names.length === 0) return [];

    const changedUnits = [];

    for (const name of names) {
        const unit = await ProductUnit.findOne({
            where: { name, isActive: true },
            transaction,
            lock: transaction.LOCK?.UPDATE,
        });

        if (!unit) {
            throw createError(
                `Unit "${name}" does not exist or is inactive.`,
                400,
                "UNIT_NOT_FOUND"
            );
        }

        if (unit.isDefault === true || unit.isLocked === true) continue;

        unit.isLocked = true;
        await unit.save({ transaction });
        changedUnits.push(unit);
    }

    if (changedUnits.length > 0) {
        transaction.afterCommit(() => {
            const io = getSocketIO();
            if (!io) return;

            const rooms = [
                ROLE_ROOMS.seller,
                ROLE_ROOMS.admin,
                ROLE_ROOMS.super_admin,
                LEGACY_ROOMS.seller,
                LEGACY_ROOMS.admin,
                LEGACY_ROOMS.super_admin,
            ];

            for (const unit of changedUnits) {
                const emitted = emitToRooms(io, rooms, "unit:updated", {
                    success: true,
                    code: "PRODUCT_UNIT_LOCKED",
                    unit,
                });
                if (!emitted) {
                    console.warn(
                        `[ProductUnitService] Socket broadcast failed for locked unit ${unit.id}.`
                    );
                }
            }
        });
    }

    return changedUnits;
};


/*
|--------------------------------------------------------------------------
| LIST ACTIVE UNITS
|--------------------------------------------------------------------------
|
| Default units and seller-created units are both returned.
|
|--------------------------------------------------------------------------
*/

const listProductUnits = async ({
    transaction = null,
} = {}) => {

    console.log(
        "[SJR CROWNIA] PRODUCT UNIT LIST START"
    );


    const units =
        await ProductUnit.findAll({

            where: {

                isActive:
                    true,

            },

            order: [

                [
                    "isDefault",
                    "DESC",
                ],

                [
                    "name",
                    "ASC",
                ],

            ],

            transaction,

        });


    console.log(
        "[SJR CROWNIA] PRODUCT UNIT LIST SUCCESS:",
        {
            count:
                units.length,
        }
    );


    return units;

};


/*
|--------------------------------------------------------------------------
| GET SINGLE UNIT
|--------------------------------------------------------------------------
*/

const getProductUnitById = async (
    unitId,
    {
        transaction = null,
    } = {}
) => {

    const normalizedUnitId =
        validateUnitId(
            unitId
        );


    const unit =
        await ProductUnit.findOne({

            where: {

                id:
                    normalizedUnitId,

                isActive:
                    true,

            },

            transaction,

        });


    return unit;

};


/*
|--------------------------------------------------------------------------
| CREATE UNIT
|--------------------------------------------------------------------------
*/

const createProductUnit = async ({
    name,
    label = null,
    actor,
    sellerId,
    transaction = null,
}) => {

    console.log(
        "\n======================================================"
    );

    console.log(
        "SJR CROWNIA — CREATE PRODUCT UNIT"
    );

    console.log(
        "======================================================"
    );

    console.log(
        "► REQUIRED (*) FIELDS :",
        REQUIRED_FIELDS.join(", ")
    );

    console.log(
        "► NAME MIN            :",
        UNIT_LIMITS.NAME.MIN
    );

    console.log(
        "► NAME MAX            :",
        UNIT_LIMITS.NAME.MAX
    );

    console.log(
        "► LABEL MIN           :",
        UNIT_LIMITS.LABEL.MIN
    );

    console.log(
        "► LABEL MAX           :",
        UNIT_LIMITS.LABEL.MAX
    );

    const unitActor = resolveUnitActor(actor, sellerId);
    const normalizedSellerId =
        unitActor.role === "seller" ? validateSellerId(unitActor.id) : null;

    /*
    |--------------------------------------------------------------------------
    | PAYLOAD VALIDATION
    |--------------------------------------------------------------------------
    */

    const validated =
        validateCreateUnitPayload({

            name,

            label,

        });


    /*
    |--------------------------------------------------------------------------
    | NORMALIZED VALUES
    |--------------------------------------------------------------------------
    */

    const normalizedName =
        validated.name;

    const normalizedLabel =
        validated.label;


    console.log(
        "► NORMALIZED NAME     :",
        normalizedName
    );

    console.log(
        "► NORMALIZED LABEL    :",
        normalizedLabel
    );


    /*
    |--------------------------------------------------------------------------
    | EXTRA DEFENSIVE NAME VALIDATION
    |--------------------------------------------------------------------------
    */

    const nameValidation =
        validateUnitName(
            normalizedName
        );


    if (
        !nameValidation.valid
    ) {

        throw createError(
            "Invalid product unit name.",
            422,
            "INVALID_UNIT_NAME",
            nameValidation.errors
        );

    }


    /*
    |--------------------------------------------------------------------------
    | DUPLICATE CHECK
    |--------------------------------------------------------------------------
    */

    const existing =
        await ProductUnit.findOne({

            where: {

                name:
                    normalizedName,

            },

            transaction,

        });


    /*
    |--------------------------------------------------------------------------
    | EXISTING UNIT
    |--------------------------------------------------------------------------
    */

    if (
        existing
    ) {

        console.log(
            "[SJR CROWNIA] PRODUCT UNIT DUPLICATE:",
            {
                id:
                    existing.id,

                name:
                    existing.name,

                isDefault:
                    existing.isDefault,

                isActive:
                    existing.isActive,

                isLocked:
                    existing.isLocked,

                createdBySellerId:
                    existing.createdBySellerId,
            }
        );


        /*
        |--------------------------------------------------------------------------
        | EXISTING LOCKED UNIT GUARD
        |--------------------------------------------------------------------------
        |
        | Locked units cannot be modified by sellers.
        |
        | They can still be returned because sellers are allowed
        | to USE an existing locked unit.
        |
        |--------------------------------------------------------------------------
        */

        if (
            existing.isLocked === true &&
            existing.isDefault === false
        ) {

            console.log(
                "[SJR CROWNIA] EXISTING UNIT IS LOCKED:",
                {
                    id:
                        existing.id,

                    name:
                        existing.name,
                }
            );


            return {

                created:
                    false,

                duplicate:
                    true,

                locked:
                    true,

                unit:
                    existing,

            };

        }


        /*
        |--------------------------------------------------------------------------
        | EXISTING ACTIVE UNIT
        |--------------------------------------------------------------------------
        */

        if (
            existing.isActive === true
        ) {

            return {

                created:
                    false,

                duplicate:
                    true,

                locked:
                    existing.isLocked === true,

                unit:
                    existing,

            };

        }


        /*
        |--------------------------------------------------------------------------
        | DEFAULT INACTIVE UNIT
        |--------------------------------------------------------------------------
        |
        | Default units remain system-managed.
        |
        |--------------------------------------------------------------------------
        */

        if (
            existing.isDefault === true
        ) {

            existing.isActive =
                true;


            await existing.save({

                transaction,

            });


            return {

                created:
                    false,

                duplicate:
                    true,

                reactivated:
                    true,

                default:
                    true,

                unit:
                    existing,

            };

        }


        /*
        |--------------------------------------------------------------------------
        | REACTIVATE CUSTOM UNIT
        |--------------------------------------------------------------------------
        */

        existing.isActive =
            true;


        if (unitActor.role === "seller") {
            existing.createdBySellerId =
                normalizedSellerId;
            existing.createdByRole = "seller";
            existing.createdById = String(normalizedSellerId);
        }


        /*
        |--------------------------------------------------------------------------
        | REACTIVATED CUSTOM UNIT IS NOT AUTOMATICALLY LOCKED
        |--------------------------------------------------------------------------
        */

        existing.isLocked =
            false;


        await existing.save({

            transaction,

        });


        console.log(
            "[SJR CROWNIA] PRODUCT UNIT REACTIVATED:",
            {
                id:
                    existing.id,

                name:
                    existing.name,

                createdBySellerId:
                    existing.createdBySellerId,

                isLocked:
                    existing.isLocked,
            }
        );


        return {

            created:
                false,

            duplicate:
                true,

            reactivated:
                true,

            locked:
                false,

            unit:
                existing,

        };

    }


    /*
    |--------------------------------------------------------------------------
    | CREATE
    |--------------------------------------------------------------------------
    */

    const unit =
        await ProductUnit.create(

            {

                name:
                    normalizedName,

                label:
                    normalizedLabel,

                /*
                |--------------------------------------------------------------------------
                | Seller-created units are never default units.
                |--------------------------------------------------------------------------
                */

                isDefault:
                    false,

                createdBySellerId:
                    normalizedSellerId,

                createdByRole:
                    unitActor.role,

                createdById:
                    String(unitActor.id),

                isActive:
                    true,

                isLocked:
                    false,

            },

            {

                transaction,

            }

        );


    console.log(
        "[SJR CROWNIA] PRODUCT UNIT CREATED:",
        {
            id:
                unit.id,

            name:
                unit.name,

            label:
                unit.label,

            isDefault:
                unit.isDefault,

            createdBySellerId:
                unit.createdBySellerId,

            createdByRole:
                unit.createdByRole,

            createdById:
                unit.createdById,

            isActive:
                unit.isActive,

            isLocked:
                unit.isLocked,
        }
    );


    console.log(
        "======================================================\n"
    );


    return {

        created:
            true,

        duplicate:
            false,

        locked:
            false,

        unit,

    };

};


/*
|--------------------------------------------------------------------------
| UPDATE PRODUCT UNIT
|--------------------------------------------------------------------------
|
| Seller can update:
| • name
| • label
|
| Seller CANNOT update:
| • isDefault
| • isLocked
| • createdBySellerId
| • isActive directly
|
|--------------------------------------------------------------------------
*/

const updateProductUnit = async ({
    unitId,
    name,
    label,
    actor,
    sellerId,
    transaction = null,
}) => {

    console.log(
        "[SJR CROWNIA] PRODUCT UNIT UPDATE START:",
        {
            unitId,
            actor: actor?.role || "seller",
        }
    );


    /*
    |--------------------------------------------------------------------------
    | VALIDATE REQUIRED *
    |--------------------------------------------------------------------------
    */

    const normalizedUnitId =
        validateUnitId(
            unitId
        );

    const unitActor = resolveUnitActor(actor, sellerId);
    const normalizedSellerId =
        unitActor.role === "seller" ? validateSellerId(unitActor.id) : null;


    /*
    |--------------------------------------------------------------------------
    | VALIDATE UPDATE PAYLOAD
    |--------------------------------------------------------------------------
    */

    const validated =
        validateUpdateUnitPayload({

            name,

            label,

        });


    /*
    |--------------------------------------------------------------------------
    | FIND UNIT
    |--------------------------------------------------------------------------
    */

    const unit =
        await ProductUnit.findOne({

            where: {

                id:
                    normalizedUnitId,

            },

            transaction,

        });


    /*
    |--------------------------------------------------------------------------
    | EXISTENCE
    |--------------------------------------------------------------------------
    */

    if (
        !unit
    ) {

        throw createError(
            "Product unit not found.",
            404,
            "UNIT_NOT_FOUND"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | ACTIVE CHECK
    |--------------------------------------------------------------------------
    */

    if (
        unit.isActive !== true
    ) {

        throw createError(
            "Inactive product units cannot be edited.",
            409,
            "INACTIVE_UNIT_EDIT_BLOCKED"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | OWNERSHIP / DEFAULT GUARD
    |--------------------------------------------------------------------------
    */

    if (
        unit.isDefault === true
    ) {

        throw createError(
            "Default product units cannot be modified by sellers.",
            403,
            "DEFAULT_UNIT_MODIFICATION_BLOCKED"
        );

    }


    if (!canManageProductUnit(unit, unitActor)) {

        throw createError(
            "You do not have permission to modify this product unit.",
            403,
            "UNIT_OWNERSHIP_REQUIRED"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | LOCK GUARD
    |--------------------------------------------------------------------------
    */

    assertUnitCanBeModified(unit, unitActor);


    /*
    |--------------------------------------------------------------------------
    | DUPLICATE NAME CHECK
    |--------------------------------------------------------------------------
    */

    if (
        validated.name !== undefined
    ) {

        const duplicate =
            await ProductUnit.findOne({

                where: {

                    name:
                        validated.name,

                    id: {
                        [Op.ne]:
                            normalizedUnitId,
                    },

                },

                transaction,

            });


        if (
            duplicate
        ) {

            throw createError(
                "A product unit with this name already exists.",
                409,
                "PRODUCT_UNIT_DUPLICATE"
            );

        }

    }


    /*
    |--------------------------------------------------------------------------
    | APPLY CHANGES
    |--------------------------------------------------------------------------
    */

    if (
        validated.name !== undefined
    ) {

        unit.name =
            validated.name;

    }


    if (
        validated.label !== undefined
    ) {

        unit.label =
            validated.label;

    }


    /*
    |--------------------------------------------------------------------------
    | PROTECTED FLAGS
    |--------------------------------------------------------------------------
    |
    | Never allow seller request body to modify these.
    |
    |--------------------------------------------------------------------------
    */

    unit.isDefault =
        false;

    if (unitActor.role === "seller") {
        unit.createdBySellerId = normalizedSellerId;
        unit.createdByRole = "seller";
        unit.createdById = String(normalizedSellerId);
    }


    /*
    |--------------------------------------------------------------------------
    | SAVE
    |--------------------------------------------------------------------------
    */

    await unit.save({

        transaction,

    });


    console.log(
        "[SJR CROWNIA] PRODUCT UNIT UPDATED:",
        {
            id:
                unit.id,

            name:
                unit.name,

            label:
                unit.label,

            sellerId:
                normalizedSellerId,

            isLocked:
                unit.isLocked,
        }
    );


    return {

        updated:
            true,

        unit,

    };

};


/*
|--------------------------------------------------------------------------
| DELETE PRODUCT UNIT
|--------------------------------------------------------------------------
|
| Rules:
| • default units cannot be deleted
| • sellers cannot delete locked custom units
| • inactive custom units can be deleted if owned
| • seller must own custom unit
|
|--------------------------------------------------------------------------
*/

const deleteProductUnit = async ({
    unitId,
    actor,
    sellerId,
    transaction = null,
}) => {

    console.log(
        "[SJR CROWNIA] PRODUCT UNIT DELETE START:",
        {
            unitId,
            actor: actor?.role || "seller",
        }
    );


    /*
    |--------------------------------------------------------------------------
    | REQUIRED *
    |--------------------------------------------------------------------------
    */

    const normalizedUnitId =
        validateUnitId(
            unitId
        );

    const unitActor = resolveUnitActor(actor, sellerId);
    const normalizedSellerId =
        unitActor.role === "seller" ? validateSellerId(unitActor.id) : null;


    /*
    |--------------------------------------------------------------------------
    | FIND UNIT
    |--------------------------------------------------------------------------
    */

    const unit =
        await ProductUnit.findOne({

            where: {

                id:
                    normalizedUnitId,

            },

            transaction,

        });


    /*
    |--------------------------------------------------------------------------
    | EXISTENCE
    |--------------------------------------------------------------------------
    */

    if (
        !unit
    ) {

        throw createError(
            "Product unit not found.",
            404,
            "UNIT_NOT_FOUND"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | DEFAULT UNIT GUARD
    |--------------------------------------------------------------------------
    */

    if (
        unit.isDefault === true
    ) {

        throw createError(
            "Default product units cannot be deleted.",
            403,
            "DEFAULT_UNIT_DELETE_BLOCKED"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | OWNERSHIP
    |--------------------------------------------------------------------------
    */

    if (!canManageProductUnit(unit, unitActor)) {

        throw createError(
            "You do not have permission to delete this product unit.",
            403,
            "UNIT_OWNERSHIP_REQUIRED"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | LOCKED UNIT GUARD
    |--------------------------------------------------------------------------
    */

    if (unit.isLocked === true && unitActor.role === "seller") {

        throw createError(
            "This product unit is currently locked because it is being used by a product.",
            409,
            "PRODUCT_UNIT_LOCKED"
        );

    }


    /*
    |--------------------------------------------------------------------------
    | DELETE
    |--------------------------------------------------------------------------
    */

    const destroyWhere = {
        id: normalizedUnitId,
        isDefault: false,
    };
    if (unitActor.role === "seller") {
        destroyWhere.createdBySellerId = normalizedSellerId;
        destroyWhere.isLocked = false;
    }

    const deletedCount = await ProductUnit.destroy({
        where: destroyWhere,
        transaction,
    });


    /*
    |--------------------------------------------------------------------------
    | DELETE SAFETY
    |--------------------------------------------------------------------------
    */

    if (
        deletedCount !== 1
    ) {

        throw createError(
            "Product unit could not be deleted.",
            409,
            "PRODUCT_UNIT_DELETE_FAILED"
        );

    }


    console.log(
        "[SJR CROWNIA] PRODUCT UNIT DELETED:",
        {
            id:
                normalizedUnitId,

            sellerId:
                normalizedSellerId,

            name:
                unit.name,
        }
    );


    return {

        deleted:
            true,

        unitId:
            normalizedUnitId,

        sellerId:
            normalizedSellerId,

        name:
            unit.name,

    };

};


const restoreProductUnit = async ({
    unitId,
    actor,
    sellerId,
    transaction = null,
}) => {
    const normalizedUnitId = validateUnitId(unitId);
    const unitActor = resolveUnitActor(actor, sellerId);
    const unit = await ProductUnit.findOne({
        where: { id: normalizedUnitId },
        transaction,
    });

    if (!unit) {
        throw createError("Product unit not found.", 404, "UNIT_NOT_FOUND");
    }

    if (unit.isActive === true) {
        return { restored: false, unit };
    }

    if (!canManageProductUnit(unit, unitActor)) {
        throw createError(
            "You do not have permission to reactivate this product unit.",
            403,
            "UNIT_OWNERSHIP_REQUIRED"
        );
    }

    unit.isActive = true;
    await unit.save({ transaction });

    return { restored: true, unit };
};


/*
|--------------------------------------------------------------------------
| CHECK UNIT NAME
|--------------------------------------------------------------------------
|
| Useful for frontend / API duplicate checking.
|--------------------------------------------------------------------------
*/

const checkProductUnitExists = async (
    name,
    {
        transaction = null,
    } = {}
) => {

    /*
    |--------------------------------------------------------------------------
    | TYPE / REQUIRED
    |--------------------------------------------------------------------------
    */

    if (
        name === undefined ||
        name === null ||
        name === ""
    ) {

        return {

            exists:
                false,

            name:
                null,

            unit:
                null,

        };

    }


    if (
        typeof name !== "string"
    ) {

        throw createError(
            "Unit name must be a string.",
            422,
            "INVALID_UNIT_NAME_TYPE"
        );

    }


    const normalizedName =
        normalizeUnitName(
            name
        );


    if (
        !normalizedName
    ) {

        return {

            exists:
                false,

            name:
                normalizedName,

            unit:
                null,

        };

    }


    /*
    |--------------------------------------------------------------------------
    | CENTRAL NAME VALIDATION
    |--------------------------------------------------------------------------
    */

    const validation =
        validateUnitName(
            normalizedName
        );


    if (
        !validation.valid
    ) {

        throw createError(
            "Invalid product unit name.",
            422,
            "INVALID_UNIT_NAME",
            validation.errors
        );

    }


    /*
    |--------------------------------------------------------------------------
    | FIND
    |--------------------------------------------------------------------------
    */

    const unit =
        await ProductUnit.findOne({

            where: {

                name:
                    normalizedName,

            },

            transaction,

        });


    return {

        exists:
            Boolean(unit),

        name:
            normalizedName,

        unit:
            unit || null,

    };

};


/*
|--------------------------------------------------------------------------
| EXPORTS
|--------------------------------------------------------------------------
*/

module.exports = {

    createProductUnit,

    updateProductUnit,

    deleteProductUnit,

    restoreProductUnit,

    listProductUnits,

    getProductUnitById,

    checkProductUnitExists,

    normalizeUnitName,

    normalizeLabel,

    validateCreateUnitPayload,

    validateUpdateUnitPayload,

    validateSellerId,

    validateUnitId,

    assertUnitCanBeModified,

    lockProductUnitsForUse,

    createError,

    REQUIRED_FIELDS,

    DEFAULTS,

    UNIT_LIMITS,

    UNIT_NAME_PATTERN,

};
