"use strict";

/* =========================================================
   SJR CROWNIA
   SEQUELIZE MODELS INDEX

   FILE:
   src/models/index.js

   RESPONSIBILITY
   ---------------------------------------------------------
   ✅ Load all Sequelize models
   ✅ Verify every model uses the same Sequelize instance
   ✅ Register model relationships
   ✅ Register Category self-referencing hierarchy
   ✅ Validate required associations
   ✅ Validate model registration
   ✅ Export all models
   ✅ Export shared Sequelize instance

   IMPORTANT
   ---------------------------------------------------------
   ❌ DO NOT call sequelize.sync() here
   ❌ DO NOT call sequelize.sync({ alter: true }) here
   ❌ DO NOT create database tables here
   ❌ DO NOT put business logic here
   ❌ DO NOT put OTP logic here
   ❌ DO NOT put authentication logic here

   Database synchronization is handled by:

       src/server.js

   during local development.

   Production database structure should be handled
   through Sequelize migrations.
========================================================= */


/* =========================================================
   IMPORT MODELS
========================================================= */

/*
   Seller
   ---------------------------------------------------------
   Main seller account model.
*/

const Seller =
    require("./Seller");


/*
   SellerRegistration
   ---------------------------------------------------------
   Temporary registration/session information.
*/

const SellerRegistration =
    require("./SellerRegistration");


/*
   SellerOtp
   ---------------------------------------------------------
   OTP records belonging to SellerRegistration.
*/

const SellerOtp =
    require("./SellerOtp");


/*
   SellerLoginOtp
   ---------------------------------------------------------
   Login OTP records belonging to Seller.
*/

const SellerLoginOtp =
    require("./SellerLoginOtp");


/*
   SellerLogin
   ---------------------------------------------------------
   Seller login history.
*/

const SellerLogin =
    require("./SellerLogin");


/*
   Category
   ---------------------------------------------------------
   Universal seller category hierarchy.

   Level:

       0 = CATEGORY
       1 = SUBCATEGORY
       2 = SUB-SUBCATEGORY

   Hierarchy:

       Category
          ↓
       Subcategory
          ↓
       Sub-Subcategory
*/

const Category =
    require("./seller/category/Category");


/* =========================================================
   COLLECT ALL MODELS
========================================================= */

const models = {

    Seller,

    SellerRegistration,

    SellerOtp,

    SellerLoginOtp,

    SellerLogin,

    Category,

};


/* =========================================================
   MODEL VALIDATION
========================================================= */

/*
   Every imported model must:

   1. Exist
   2. Be a Sequelize model
   3. Have a Sequelize instance
   4. Have a model name
   5. Have a table name
*/

Object.entries(models).forEach(
    ([name, model]) => {

        /* -------------------------------------------------
           MODEL EXISTS
        ------------------------------------------------- */

        if (!model) {

            throw new Error(
                `❌ Sequelize model "${name}" is undefined.`
            );

        }


        /* -------------------------------------------------
           SEQUELIZE INSTANCE
        ------------------------------------------------- */

        if (!model.sequelize) {

            throw new Error(
                `❌ ${name} is not initialized with Sequelize.`
            );

        }


        /* -------------------------------------------------
           MODEL NAME
        ------------------------------------------------- */

        if (
            typeof model.name !== "string" ||
            model.name.trim() === ""
        ) {

            throw new Error(
                `❌ ${name} has an invalid Sequelize model name.`
            );

        }


        /* -------------------------------------------------
           TABLE NAME
        ------------------------------------------------- */

        if (
            typeof model.tableName !== "string" ||
            model.tableName.trim() === ""
        ) {

            throw new Error(
                `❌ ${name} has an invalid Sequelize table name.`
            );

        }

    }
);


/* =========================================================
   VERIFY SAME SEQUELIZE INSTANCE
========================================================= */

/*
   All models MUST use exactly the same Sequelize instance.

   Incorrect:

       Seller        → sequelize instance A
       Category      → sequelize instance B

   Correct:

       Seller
       Category
       SellerOtp
       SellerLogin
       etc.

             ↓

       SAME Sequelize instance
*/

const sequelizeInstances =
    new Set(

        Object.values(models)
            .map(
                model =>
                    model.sequelize
            )

    );


if (
    sequelizeInstances.size !== 1
) {

    throw new Error(
        "❌ All SJR CROWNIA models must use the same Sequelize instance."
    );

}


/* =========================================================
   GET SHARED SEQUELIZE INSTANCE
========================================================= */

const sequelize =
    [...sequelizeInstances][0];


/* =========================================================
   HELPER
   ---------------------------------------------------------
   Register an association only if it does not already exist.

   This protects against accidental duplicate association
   registration when the models index is imported more than
   once during development/testing.
========================================================= */

function defineAssociationOnce(
    sourceModel,
    associationName,
    definition
) {

    if (
        sourceModel.associations &&
        sourceModel.associations[associationName]
    ) {

        return;

    }

    definition();

}


/* =========================================================
   REGISTRATION → OTP
========================================================= */

/*
    SellerRegistration
            │
            │ hasMany
            ▼
       SellerOtp

    Foreign Key:

       seller_otps.registrationId
                    ↓
       seller_registrations.id
*/


defineAssociationOnce(
    SellerRegistration,
    "otps",
    () => {

        SellerRegistration.hasMany(

            SellerOtp,

            {

                foreignKey:
                    "registrationId",

                sourceKey:
                    "id",

                as:
                    "otps",

                onDelete:
                    "CASCADE",

                onUpdate:
                    "CASCADE",

            }

        );

    }
);


defineAssociationOnce(
    SellerOtp,
    "registration",
    () => {

        SellerOtp.belongsTo(

            SellerRegistration,

            {

                foreignKey:
                    "registrationId",

                targetKey:
                    "id",

                as:
                    "registration",

                onDelete:
                    "CASCADE",

                onUpdate:
                    "CASCADE",

            }

        );

    }
);


/* =========================================================
   SELLER → LOGIN OTP
========================================================= */

/*
    Seller
       │
       │ hasMany
       ▼
   SellerLoginOtp

    Foreign Key:

       seller_login_otps.sellerId
                    ↓
               sellers.id
*/


defineAssociationOnce(
    Seller,
    "loginOtps",
    () => {

        Seller.hasMany(

            SellerLoginOtp,

            {

                foreignKey:
                    "sellerId",

                sourceKey:
                    "id",

                as:
                    "loginOtps",

                onDelete:
                    "CASCADE",

                onUpdate:
                    "CASCADE",

            }

        );

    }
);


defineAssociationOnce(
    SellerLoginOtp,
    "seller",
    () => {

        SellerLoginOtp.belongsTo(

            Seller,

            {

                foreignKey:
                    "sellerId",

                targetKey:
                    "id",

                as:
                    "seller",

                onDelete:
                    "CASCADE",

                onUpdate:
                    "CASCADE",

            }

        );

    }
);


/* =========================================================
   SELLER → LOGIN HISTORY
========================================================= */

/*
    Seller
       │
       │ hasMany
       ▼
   SellerLogin

    Foreign Key:

       seller_logins.sellerId
                    ↓
               sellers.id
*/


defineAssociationOnce(
    Seller,
    "loginHistory",
    () => {

        Seller.hasMany(

            SellerLogin,

            {

                foreignKey:
                    "sellerId",

                sourceKey:
                    "id",

                as:
                    "loginHistory",

                onDelete:
                    "CASCADE",

                onUpdate:
                    "CASCADE",

            }

        );

    }
);


defineAssociationOnce(
    SellerLogin,
    "seller",
    () => {

        SellerLogin.belongsTo(

            Seller,

            {

                foreignKey:
                    "sellerId",

                targetKey:
                    "id",

                as:
                    "seller",

                onDelete:
                    "CASCADE",

                onUpdate:
                    "CASCADE",

            }

        );

    }
);


/* =========================================================
   CATEGORY → CATEGORY
   SELF REFERENCING HIERARCHY
========================================================= */

/*
   Category hierarchy:

       CATEGORY
          │
          ├── SUBCATEGORY
          │       │
          │       └── SUB-SUBCATEGORY
          │
          └── SUBCATEGORY


   Database structure:

       categories.id
            ↑
            │
       categories.parentId


   Example:

       Electronics
       id = A
       parentId = NULL
       level = 0

            ↓

       Mobiles
       id = B
       parentId = A
       level = 1

            ↓

       Smartphones
       id = C
       parentId = B
       level = 2


   Sequelize associations:

       Category.hasMany(Category)
       Category.belongsTo(Category)
*/


/* ---------------------------------------------------------
   CATEGORY → CHILDREN
--------------------------------------------------------- */

defineAssociationOnce(
    Category,
    "children",
    () => {

        Category.hasMany(

            Category,

            {

                foreignKey:
                    "parentId",

                sourceKey:
                    "id",

                as:
                    "children",

                onDelete:
                    "RESTRICT",

                onUpdate:
                    "CASCADE",

            }

        );

    }
);


/* ---------------------------------------------------------
   CATEGORY → PARENT
--------------------------------------------------------- */

defineAssociationOnce(
    Category,
    "parent",
    () => {

        Category.belongsTo(

            Category,

            {

                foreignKey:
                    "parentId",

                targetKey:
                    "id",

                as:
                    "parent",

                onDelete:
                    "RESTRICT",

                onUpdate:
                    "CASCADE",

            }

        );

    }
);


/* =========================================================
   SELLER REGISTRATION → SELLER
========================================================= */

/*
   NO ASSOCIATION HERE.

   Current registration flow:

       Register Form
            ↓
       SellerRegistration
            ↓
       SellerOtp
            ↓
       Verify OTP
            ↓
       POST /api/seller/register
            ↓
          Seller
            ↓
       Delete SellerRegistration


   Seller does NOT contain:

       registrationId


   Therefore we intentionally DO NOT create:

       SellerRegistration.hasOne(Seller)

   or:

       Seller.belongsTo(SellerRegistration)


   This keeps registration temporary and independent
   from the permanent Seller record.
========================================================= */


/* =========================================================
   CATEGORY → SELLER
========================================================= */

/*
   Category contains:

       createdBy

   which identifies the seller who created the category.

   IMPORTANT:

   We intentionally do NOT create a Sequelize association
   here unless the Category model is explicitly configured
   with a database foreign key referencing Seller.

   The current Category model uses:

       createdBy: UUID

   and ownership is enforced inside:

       CategoryService

   Therefore:

       createdBy

   is treated as a business-level ownership field.

   This avoids creating a misleading Sequelize association
   without a corresponding FK/migration contract.
========================================================= */


/* =========================================================
   ASSOCIATION VALIDATION
========================================================= */


/* =========================================================
   REGISTRATION → OTP
========================================================= */

if (
    !SellerRegistration.associations.otps
) {

    throw new Error(
        "❌ SellerRegistration → SellerOtp association was not created."
    );

}


if (
    !SellerOtp.associations.registration
) {

    throw new Error(
        "❌ SellerOtp → SellerRegistration association was not created."
    );

}


/* =========================================================
   SELLER → LOGIN OTP
========================================================= */

if (
    !Seller.associations.loginOtps
) {

    throw new Error(
        "❌ Seller → SellerLoginOtp association was not created."
    );

}


if (
    !SellerLoginOtp.associations.seller
) {

    throw new Error(
        "❌ SellerLoginOtp → Seller association was not created."
    );

}


/* =========================================================
   SELLER → LOGIN HISTORY
========================================================= */

if (
    !Seller.associations.loginHistory
) {

    throw new Error(
        "❌ Seller → SellerLogin association was not created."
    );

}


if (
    !SellerLogin.associations.seller
) {

    throw new Error(
        "❌ SellerLogin → Seller association was not created."
    );

}


/* =========================================================
   CATEGORY → CHILDREN
========================================================= */

if (
    !Category.associations.children
) {

    throw new Error(
        "❌ Category → children association was not created."
    );

}


/* =========================================================
   CATEGORY → PARENT
========================================================= */

if (
    !Category.associations.parent
) {

    throw new Error(
        "❌ Category → parent association was not created."
    );

}


/* =========================================================
   VERIFY REGISTERED MODELS
========================================================= */

const registeredModels =
    sequelize.models;


/* =========================================================
   SELLER
========================================================= */

if (
    registeredModels.Seller !== Seller
) {

    throw new Error(
        "❌ Seller model is not registered with the expected Sequelize instance."
    );

}


/* =========================================================
   SELLER REGISTRATION
========================================================= */

if (
    registeredModels.SellerRegistration !== SellerRegistration
) {

    throw new Error(
        "❌ SellerRegistration model is not registered correctly."
    );

}


/* =========================================================
   SELLER OTP
========================================================= */

if (
    registeredModels.SellerOtp !== SellerOtp
) {

    throw new Error(
        "❌ SellerOtp model is not registered correctly."
    );

}


/* =========================================================
   SELLER LOGIN OTP
========================================================= */

if (
    registeredModels.SellerLoginOtp !== SellerLoginOtp
) {

    throw new Error(
        "❌ SellerLoginOtp model is not registered correctly."
    );

}


/* =========================================================
   SELLER LOGIN
========================================================= */

if (
    registeredModels.SellerLogin !== SellerLogin
) {

    throw new Error(
        "❌ SellerLogin model is not registered correctly."
    );

}


/* =========================================================
   CATEGORY
========================================================= */

if (
    registeredModels.Category !== Category
) {

    throw new Error(
        "❌ Category model is not registered correctly."
    );

}


/* =========================================================
   VERIFY CATEGORY HIERARCHY CONFIGURATION
========================================================= */

/*
   The Category model must contain the fields required
   for the universal hierarchy.

   Required:

       id
       name
       parentId
       level
       createdBy
       isLocked
       isActive
*/


const categoryAttributes =
    Category.getAttributes();


const requiredCategoryFields = [

    "id",

    "name",

    "parentId",

    "level",

    "createdBy",

    "isLocked",

    "isActive",

];


requiredCategoryFields.forEach(
    fieldName => {

        if (
            !categoryAttributes[fieldName]
        ) {

            throw new Error(
                `❌ Category model is missing required attribute "${fieldName}".`
            );

        }

    }
);


/* =========================================================
   VERIFY CATEGORY PARENT FIELD
========================================================= */

if (
    categoryAttributes.parentId.allowNull !== true
) {

    throw new Error(
        "❌ Category.parentId must allow NULL for root categories."
    );

}


/* =========================================================
   VERIFY CATEGORY LEVEL FIELD
========================================================= */

if (
    categoryAttributes.level.allowNull === true
) {

    throw new Error(
        "❌ Category.level must be required."
    );

}


/* =========================================================
   VERIFY CATEGORY LOCK FIELD
========================================================= */

if (
    categoryAttributes.isLocked.allowNull === true
) {

    throw new Error(
        "❌ Category.isLocked must be required."
    );

}


/* =========================================================
   VERIFY CATEGORY ACTIVE FIELD
========================================================= */

if (
    categoryAttributes.isActive.allowNull === true
) {

    throw new Error(
        "❌ Category.isActive must be required."
    );

}


/* =========================================================
   VERIFY CATEGORY CREATOR FIELD
========================================================= */

if (
    categoryAttributes.createdBy.allowNull === true
) {

    throw new Error(
        "❌ Category.createdBy must be required."
    );

}


/* =========================================================
   MODEL INITIALIZATION MESSAGE
========================================================= */

console.log(
    "=============================================="
);

console.log(
    "✅ SJR CROWNIA SEQUELIZE MODELS LOADED"
);

console.log(
    "=============================================="
);


/* ---------------------------------------------------------
   MODELS
--------------------------------------------------------- */

console.log(
    "📦 Seller"
);

console.log(
    "📦 SellerRegistration"
);

console.log(
    "📦 SellerOtp"
);

console.log(
    "📦 SellerLoginOtp"
);

console.log(
    "📦 SellerLogin"
);

console.log(
    "📦 Category"
);


console.log(
    "----------------------------------------------"
);


/* ---------------------------------------------------------
   ASSOCIATIONS
--------------------------------------------------------- */

console.log(
    "🔗 SellerRegistration → SellerOtp"
);

console.log(
    "🔗 Seller → SellerLoginOtp"
);

console.log(
    "🔗 Seller → SellerLogin"
);

console.log(
    "🔗 Category → Parent"
);

console.log(
    "🔗 Category → Children"
);


console.log(
    "----------------------------------------------"
);


/* ---------------------------------------------------------
   CATEGORY HIERARCHY
--------------------------------------------------------- */

console.log(
    "📂 Category hierarchy:"
);

console.log(
    "   LEVEL 0 → CATEGORY"
);

console.log(
    "   LEVEL 1 → SUBCATEGORY"
);

console.log(
    "   LEVEL 2 → SUB-SUBCATEGORY"
);


console.log(
    "----------------------------------------------"
);


/* ---------------------------------------------------------
   DATABASE INFORMATION
--------------------------------------------------------- */

console.log(
    "🗄️ Sequelize registered models:"
);


Object.keys(
    sequelize.models
).forEach(
    modelName => {

        console.log(
            `   📦 ${modelName}`
        );

    }
);


console.log(
    "=============================================="
);


/* =========================================================
   EXPORT ALL MODELS
========================================================= */

/*
   Exporting sequelize as well is useful for:

       transactions
       migrations/helpers
       database utilities
       services that need sequelize.transaction()

   Example:

       const {
           Category,
           sequelize,
       } = require("../models");
*/

module.exports = {

    ...models,

    sequelize,

};