"use strict";

/*
=========================================================
SJR CROWNIA
SELLER PROFILE MODEL

FILE:
src/models/seller/profile/SellerProfile.js

✅ FIXES IN THIS VERSION
---------------------------------------------------------
• Auto-fill logic in `beforeValidate` (not `beforeCreate`)
  so notNull validators see populated values.
• beforeValidate is ASYNC (awaits Seller.findByPk).
• Fail-fast if Seller row is missing or incomplete.
• email / phone locks enforced in `beforeUpdate`.
• NEW: `afterCreate` + `afterUpdate` hooks push name
  changes up to the Seller model via
  `Seller.syncNamesFromProfile(...)`:
    - sellerName   → Seller.firstName + Seller.lastName
    - businessName → Seller.storeName
  Uses the caller's transaction so both rows roll back
  together if the store name is taken (409).
=========================================================
*/

const { DataTypes } = require("sequelize");
const { sequelize } = require("../../../config/db");

/* =========================================================
   PARENT MODEL — needed for auto-fill AND name sync
========================================================= */

const Seller = require("../../Seller");

/* =========================================================
   LOGIN SOURCE ENUM
========================================================= */

const LOGIN_SOURCE_VALUES = Object.freeze(["LOGIN", "MANUAL"]);

const SellerProfile = sequelize.define(
  "SellerProfile",
  {
    // =========================================================
    // ID
    // =========================================================
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },

    // =========================================================
    // SELLER ID *
    // =========================================================
    sellerId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      unique: true,

      comment: "Authenticated seller ID from JWT",

      validate: {
        notNull: { msg: "Seller is required." },
        isInt: { msg: "Seller ID must be a valid number." },
        min: {
          args: [1],
          msg: "Seller ID must be greater than 0.",
        },
      },
    },

    // =========================================================
    // SELLER NAME *
    // =========================================================
    sellerName: {
      type: DataTypes.STRING(120),
      allowNull: false,

      set(value) {
        this.setDataValue(
          "sellerName",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        notNull: { msg: "Seller name is required." },
        notEmpty: { msg: "Seller name cannot be empty." },
        len: {
          args: [2, 120],
          msg: "Seller name must be between 2 and 120 characters.",
        },
        isClean(value) {
          if (typeof value !== "string") return;
          if (!/^[A-Za-z0-9 .'&\-()]+$/.test(value)) {
            throw new Error("Seller name contains invalid characters.");
          }
        },
      },
    },

    // =========================================================
    // BUSINESS NAME *
    // =========================================================
    businessName: {
      type: DataTypes.STRING(180),
      allowNull: false,

      set(value) {
        this.setDataValue(
          "businessName",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        notNull: { msg: "Business name is required." },
        notEmpty: { msg: "Business name cannot be empty." },
        len: {
          args: [2, 180],
          msg: "Business name must be between 2 and 180 characters.",
        },
      },
    },

    // =========================================================
    // PHONE *  (LOCKED — auto-filled from Seller.phone)
    // =========================================================
    phone: {
      type: DataTypes.STRING(15),
      allowNull: false,

      set(value) {
        if (typeof value === "string") {
          this.setDataValue(
            "phone",
            value.replace(/[\s\-().]/g, "")
          );
        } else {
          this.setDataValue("phone", value);
        }
      },

      validate: {
        notNull: { msg: "Phone number is required." },
        notEmpty: { msg: "Phone number cannot be empty." },
        len: {
          args: [7, 15],
          msg: "Phone number must be between 7 and 15 digits.",
        },
        is: {
          args: /^\+?[0-9]+$/,
          msg:
            "Phone number may contain only digits, optionally prefixed with +.",
        },
      },
    },

    // =========================================================
    // PHONE SOURCE
    // =========================================================
    phoneSource: {
      type: DataTypes.ENUM(...LOGIN_SOURCE_VALUES),
      allowNull: false,
      defaultValue: "LOGIN",

      validate: {
        isIn: {
          args: [LOGIN_SOURCE_VALUES],
          msg: "phoneSource must be LOGIN or MANUAL.",
        },
      },
    },

    // =========================================================
    // ALTERNATE PHONE  (OPTIONAL)
    // =========================================================
    alternatePhone: {
      type: DataTypes.STRING(15),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (value === null || value === undefined) {
          this.setDataValue("alternatePhone", null);
          return;
        }

        if (typeof value === "string") {
          const cleaned = value.replace(/[\s\-().]/g, "").trim();
          this.setDataValue(
            "alternatePhone",
            cleaned.length > 0 ? cleaned : null
          );
        } else {
          this.setDataValue("alternatePhone", value);
        }
      },

      validate: {
        len: {
          args: [7, 15],
          msg: "Alternate phone must be between 7 and 15 digits.",
        },
        is: {
          args: /^\+?[0-9]+$/,
          msg:
            "Alternate phone may contain only digits, optionally prefixed with +.",
        },
      },
    },

    // =========================================================
    // WHATSAPP NUMBER  (OPTIONAL)
    // =========================================================
    whatsappNumber: {
      type: DataTypes.STRING(15),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (value === null || value === undefined) {
          this.setDataValue("whatsappNumber", null);
          return;
        }

        if (typeof value === "string") {
          const cleaned = value.replace(/[\s\-().]/g, "").trim();
          this.setDataValue(
            "whatsappNumber",
            cleaned.length > 0 ? cleaned : null
          );
        } else {
          this.setDataValue("whatsappNumber", value);
        }
      },

      validate: {
        len: {
          args: [7, 15],
          msg: "WhatsApp number must be between 7 and 15 digits.",
        },
        is: {
          args: /^\+?[0-9]+$/,
          msg:
            "WhatsApp number may contain only digits, optionally prefixed with +.",
        },
      },
    },

    // =========================================================
    // EMAIL *  (LOCKED — auto-filled from Seller.email)
    // =========================================================
    email: {
      type: DataTypes.STRING(180),
      allowNull: false,

      set(value) {
        this.setDataValue(
          "email",
          typeof value === "string"
            ? value.trim().toLowerCase()
            : value
        );
      },

      validate: {
        notNull: { msg: "Email is required." },
        notEmpty: { msg: "Email cannot be empty." },
        isEmail: {
          msg: "Email must be a valid email address.",
        },
        len: {
          args: [5, 180],
          msg: "Email must be between 5 and 180 characters.",
        },
      },
    },

    // =========================================================
    // EMAIL SOURCE
    // =========================================================
    emailSource: {
      type: DataTypes.ENUM(...LOGIN_SOURCE_VALUES),
      allowNull: false,
      defaultValue: "LOGIN",

      validate: {
        isIn: {
          args: [LOGIN_SOURCE_VALUES],
          msg: "emailSource must be LOGIN or MANUAL.",
        },
      },
    },

    // =========================================================
    // PROFILE IMAGE  (OPTIONAL)
    // =========================================================
    profileImage: {
      type: DataTypes.STRING(1000),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "profileImage",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        len: {
          args: [1, 1000],
          msg: "Profile image URL must be between 1 and 1,000 characters.",
        },
        isValidUrl(value) {
          if (!value) return;
          const isAbsoluteUrl = /^https?:\/\/[^\s]+$/i.test(value);
          const isRelativePath = /^\/[^\s]+$/i.test(value);
          if (!isAbsoluteUrl && !isRelativePath) {
            throw new Error(
              "Profile image must be a valid HTTP/HTTPS URL or relative path."
            );
          }
        },
      },
    },

    // =========================================================
    // ADDRESS *
    // =========================================================
    address: {
      type: DataTypes.STRING(500),
      allowNull: false,

      set(value) {
        this.setDataValue(
          "address",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        notNull: { msg: "Address is required." },
        notEmpty: { msg: "Address cannot be empty." },
        len: {
          args: [5, 500],
          msg: "Address must be between 5 and 500 characters.",
        },
      },
    },

    // =========================================================
    // LANDMARK  (OPTIONAL)
    // =========================================================
    landmark: {
      type: DataTypes.STRING(180),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "landmark",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        len: {
          args: [2, 180],
          msg: "Landmark must be between 2 and 180 characters.",
        },
      },
    },

    // =========================================================
    // AREA / LOCALITY  (OPTIONAL)
    // =========================================================
    area: {
      type: DataTypes.STRING(180),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "area",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        len: {
          args: [2, 180],
          msg: "Area must be between 2 and 180 characters.",
        },
      },
    },

    // =========================================================
    // CITY *
    // =========================================================
    city: {
      type: DataTypes.STRING(100),
      allowNull: false,

      set(value) {
        this.setDataValue(
          "city",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        notNull: { msg: "City is required." },
        notEmpty: { msg: "City cannot be empty." },
        len: {
          args: [2, 100],
          msg: "City must be between 2 and 100 characters.",
        },
      },
    },

    // =========================================================
    // STATE *
    // =========================================================
    state: {
      type: DataTypes.STRING(100),
      allowNull: false,

      set(value) {
        this.setDataValue(
          "state",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        notNull: { msg: "State is required." },
        notEmpty: { msg: "State cannot be empty." },
        len: {
          args: [2, 100],
          msg: "State must be between 2 and 100 characters.",
        },
      },
    },

    // =========================================================
    // PINCODE *
    // =========================================================
    pincode: {
      type: DataTypes.STRING(10),
      allowNull: false,

      set(value) {
        this.setDataValue(
          "pincode",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        notNull: { msg: "Pincode is required." },
        notEmpty: { msg: "Pincode cannot be empty." },
        len: {
          args: [4, 10],
          msg: "Pincode must be between 4 and 10 characters.",
        },
        is: {
          args: /^[A-Za-z0-9\- ]+$/,
          msg:
            "Pincode may contain only letters, numbers, spaces, and hyphens.",
        },
      },
    },

    // =========================================================
    // COUNTRY *  DEFAULT: India
    // =========================================================
    country: {
      type: DataTypes.STRING(100),
      allowNull: false,
      defaultValue: "India",

      set(value) {
        this.setDataValue(
          "country",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        notNull: { msg: "Country is required." },
        len: {
          args: [2, 100],
          msg: "Country must be between 2 and 100 characters.",
        },
      },
    },

    // =========================================================
    // LATITUDE  (OPTIONAL)
    // =========================================================
    latitude: {
      type: DataTypes.DECIMAL(10, 7),
      allowNull: true,
      defaultValue: null,

      validate: {
        isValidLatitude(value) {
          if (value === null || value === undefined) return;
          const num = Number(value);
          if (!Number.isFinite(num)) {
            throw new Error("Latitude must be a valid number.");
          }
          if (num < -90 || num > 90) {
            throw new Error("Latitude must be between -90 and 90.");
          }
        },
      },
    },

    // =========================================================
    // LONGITUDE  (OPTIONAL)
    // =========================================================
    longitude: {
      type: DataTypes.DECIMAL(10, 7),
      allowNull: true,
      defaultValue: null,

      validate: {
        isValidLongitude(value) {
          if (value === null || value === undefined) return;
          const num = Number(value);
          if (!Number.isFinite(num)) {
            throw new Error("Longitude must be a valid number.");
          }
          if (num < -180 || num > 180) {
            throw new Error("Longitude must be between -180 and 180.");
          }
        },
      },
    },

    // =========================================================
    // GOOGLE MAP URL  (OPTIONAL)
    // =========================================================
    googleMapUrl: {
      type: DataTypes.STRING(1000),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "googleMapUrl",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        len: {
          args: [1, 1000],
          msg: "Google map URL must be between 1 and 1,000 characters.",
        },
        isValidUrl(value) {
          if (!value) return;
          const isAbsoluteUrl = /^https?:\/\/[^\s]+$/i.test(value);
          const isRelativePath = /^\/[^\s]+$/i.test(value);
          if (!isAbsoluteUrl && !isRelativePath) {
            throw new Error(
              "Google map URL must be a valid HTTP/HTTPS URL or relative path."
            );
          }
        },
      },
    },

    // =========================================================
    // BUSINESS DETAILS  (OPTIONAL)
    // =========================================================
    businessDetails: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "businessDetails",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        len: {
          args: [2, 5000],
          msg: "Business details must be between 2 and 5,000 characters.",
        },
      },
    },

    // =========================================================
    // GST NUMBER  (OPTIONAL)
    // =========================================================
    gstNumber: {
      type: DataTypes.STRING(15),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "gstNumber",
          typeof value === "string"
            ? value.trim().toUpperCase()
            : value
        );
      },

      validate: {
        len: {
          args: [15, 15],
          msg: "GST number must be exactly 15 characters.",
        },
        isGST(value) {
          if (value == null || value === "") return;
          const gstRegex =
            /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
          if (!gstRegex.test(value)) {
            throw new Error(
              "GST number must be a valid 15-character GSTIN."
            );
          }
        },
      },
    },

    // =========================================================
    // PAN NUMBER  (OPTIONAL)
    // =========================================================
    panNumber: {
      type: DataTypes.STRING(10),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "panNumber",
          typeof value === "string"
            ? value.trim().toUpperCase()
            : value
        );
      },

      validate: {
        len: {
          args: [10, 10],
          msg: "PAN number must be exactly 10 characters.",
        },
        isPAN(value) {
          if (value == null || value === "") return;
          const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
          if (!panRegex.test(value)) {
            throw new Error(
              "PAN number must be a valid 10-character PAN."
            );
          }
        },
      },
    },

    // =========================================================
    // LOGO / BUSINESS LOGO  (OPTIONAL)
    // =========================================================
    logo: {
      type: DataTypes.STRING(1000),
      allowNull: true,
      defaultValue: null,

      set(value) {
        this.setDataValue(
          "logo",
          typeof value === "string" ? value.trim() : value
        );
      },

      validate: {
        len: {
          args: [1, 1000],
          msg: "Logo URL must be between 1 and 1,000 characters.",
        },
        isValidUrl(value) {
          if (!value) return;
          const isAbsoluteUrl = /^https?:\/\/[^\s]+$/i.test(value);
          const isRelativePath = /^\/[^\s]+$/i.test(value);
          if (!isAbsoluteUrl && !isRelativePath) {
            throw new Error(
              "Logo must be a valid HTTP/HTTPS URL or relative path."
            );
          }
        },
      },
    },

    // =========================================================
    // PROFILE COMPLETE FLAG  (BACKEND CONTROLLED)
    // =========================================================
    isProfileComplete: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },

    // =========================================================
    // ACTIVE FLAG  (BACKEND CONTROLLED)
    // =========================================================
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
  },

  {
    tableName: "SellerProfiles",
    timestamps: true,

    indexes: [
      {
        name: "uq_seller_profiles_seller_id",
        unique: true,
        fields: ["sellerId"],
      },
      { name: "idx_seller_profiles_email", fields: ["email"] },
      { name: "idx_seller_profiles_phone", fields: ["phone"] },
      {
        name: "idx_seller_profiles_city_state",
        fields: ["city", "state"],
      },
      { name: "idx_seller_profiles_pincode", fields: ["pincode"] },
      { name: "idx_seller_profiles_gst", fields: ["gstNumber"] },
    ],
  }
);

/* =============================================================
   HOOK — AUTO-FILL + NORMALIZE (beforeValidate)
   -------------------------------------------------------------
   • Runs BEFORE any validator, on CREATE and UPDATE.
   • On CREATE: auto-fills email / phone / sellerName /
     businessName from the Seller row (fail-fast if anything
     required is missing).
   • On BOTH: trims and normalizes string fields.
============================================================= */
SellerProfile.addHook("beforeValidate", async (profile, options) => {
  /* ---------------------------------------------------------
     STEP 1 — AUTO-FILL FROM SELLER (CREATE ONLY)
  --------------------------------------------------------- */
  if (profile.isNewRecord) {
    if (!profile.sellerId) {
      throw new Error(
        "Cannot create SellerProfile: sellerId is required."
      );
    }

    const seller = await Seller.findByPk(profile.sellerId, {
      transaction: options?.transaction,
    });

    if (!seller) {
      throw new Error(
        `Cannot create SellerProfile: Seller ${profile.sellerId} does not exist.`
      );
    }

    const missingSellerFields = [];

    /* EMAIL */
    const sellerEmail =
      typeof seller.email === "string" ? seller.email.trim() : "";
    if (!sellerEmail) {
      missingSellerFields.push("email");
    } else {
      profile.setDataValue("email", sellerEmail.toLowerCase());
    }

    /* PHONE */
    const sellerPhone =
      typeof seller.phone === "string"
        ? seller.phone.replace(/[\s\-().]/g, "").trim()
        : "";
    if (!sellerPhone) {
      missingSellerFields.push("phone");
    } else {
      profile.setDataValue("phone", sellerPhone);
    }

    /* SELLER NAME */
    if (
      profile.sellerName === null ||
      profile.sellerName === undefined ||
      (typeof profile.sellerName === "string" &&
        profile.sellerName.trim() === "")
    ) {
      const firstName =
        typeof seller.firstName === "string"
          ? seller.firstName.trim()
          : "";
      const lastName =
        typeof seller.lastName === "string" ? seller.lastName.trim() : "";
      const fullName = [firstName, lastName]
        .filter(Boolean)
        .join(" ")
        .trim();

      if (fullName) {
        profile.setDataValue("sellerName", fullName);
      } else {
        missingSellerFields.push("firstName/lastName");
      }
    }

    /* BUSINESS NAME */
    if (
      profile.businessName === null ||
      profile.businessName === undefined ||
      (typeof profile.businessName === "string" &&
        profile.businessName.trim() === "")
    ) {
      const storeName =
        typeof seller.storeName === "string"
          ? seller.storeName.trim()
          : "";

      if (storeName) {
        profile.setDataValue("businessName", storeName);
      } else {
        missingSellerFields.push("storeName");
      }
    }

    if (missingSellerFields.length > 0) {
      throw new Error(
        `Cannot create SellerProfile: Seller ${profile.sellerId} is missing required account data (${missingSellerFields.join(", ")}). Please complete the seller account first.`
      );
    }

    profile.setDataValue("emailSource", "LOGIN");
    profile.setDataValue("phoneSource", "LOGIN");
  }

  /* ---------------------------------------------------------
     STEP 2 — NORMALIZE ALL STRING FIELDS
  --------------------------------------------------------- */

  if (typeof profile.sellerName === "string") {
    profile.setDataValue("sellerName", profile.sellerName.trim());
  }

  if (typeof profile.businessName === "string") {
    profile.setDataValue("businessName", profile.businessName.trim());
  }

  if (typeof profile.email === "string") {
    profile.setDataValue("email", profile.email.trim().toLowerCase());
  }

  if (typeof profile.phone === "string") {
    profile.setDataValue(
      "phone",
      profile.phone.replace(/[\s\-().]/g, "")
    );
  }

  if (typeof profile.alternatePhone === "string") {
    const cleaned = profile.alternatePhone
      .replace(/[\s\-().]/g, "")
      .trim();
    profile.setDataValue(
      "alternatePhone",
      cleaned === "" ? null : cleaned
    );
  }

  if (typeof profile.whatsappNumber === "string") {
    const cleaned = profile.whatsappNumber
      .replace(/[\s\-().]/g, "")
      .trim();
    profile.setDataValue(
      "whatsappNumber",
      cleaned === "" ? null : cleaned
    );
  }

  ["city", "state", "country", "area", "landmark"].forEach((field) => {
    if (typeof profile[field] === "string") {
      const trimmed = profile[field].trim();
      if (
        trimmed === "" &&
        field !== "city" &&
        field !== "state" &&
        field !== "country"
      ) {
        profile.setDataValue(field, null);
      } else {
        profile.setDataValue(field, trimmed);
      }
    }
  });

  if (typeof profile.pincode === "string") {
    profile.setDataValue("pincode", profile.pincode.trim());
  }

  if (typeof profile.gstNumber === "string") {
    const gst = profile.gstNumber.trim().toUpperCase();
    profile.setDataValue("gstNumber", gst === "" ? null : gst);
  }

  if (typeof profile.panNumber === "string") {
    const pan = profile.panNumber.trim().toUpperCase();
    profile.setDataValue("panNumber", pan === "" ? null : pan);
  }

  if (typeof profile.businessDetails === "string") {
    const details = profile.businessDetails.trim();
    profile.setDataValue(
      "businessDetails",
      details === "" ? null : details
    );
  }

  ["profileImage", "logo", "googleMapUrl"].forEach((field) => {
    if (typeof profile[field] === "string") {
      const trimmed = profile[field].trim();
      profile.setDataValue(field, trimmed === "" ? null : trimmed);
    }
  });
});

/* =============================================================
   HOOK — FREEZE SOURCE FIELDS + LOCK EMAIL / PHONE (beforeUpdate)
============================================================= */
SellerProfile.addHook("beforeUpdate", (profile) => {
  /* Freeze emailSource */
  if (profile.changed("emailSource")) {
    const previousSource = profile.previous("emailSource") || "LOGIN";
    profile.setDataValue("emailSource", previousSource);
    profile._changed.delete("emailSource");
  }

  /* Freeze phoneSource */
  if (profile.changed("phoneSource")) {
    const previousSource = profile.previous("phoneSource") || "LOGIN";
    profile.setDataValue("phoneSource", previousSource);
    profile._changed.delete("phoneSource");
  }

  /* Lock email if LOGIN source */
  if (profile.changed("email")) {
    const previousEmail = profile.previous("email");
    const previousSource = profile.previous("emailSource") || "LOGIN";

    if (previousSource === "LOGIN") {
      profile.setDataValue("email", previousEmail);
      profile._changed.delete("email");

      throw new Error(
        "Email captured at login cannot be changed from the profile form."
      );
    }
  }

  /* Lock phone if LOGIN source */
  if (profile.changed("phone")) {
    const previousPhone = profile.previous("phone");
    const previousSource = profile.previous("phoneSource") || "LOGIN";

    if (previousSource === "LOGIN") {
      profile.setDataValue("phone", previousPhone);
      profile._changed.delete("phone");

      throw new Error(
        "Phone captured at login cannot be changed from the profile form."
      );
    }
  }
});

/* =============================================================
   HOOK — SYNC NAMES → SELLER (afterCreate)
   -------------------------------------------------------------
   If a profile is created with a sellerName / businessName that
   differs from the Seller row, push the change up. Runs in the
   same transaction as the profile INSERT.
============================================================= */
SellerProfile.addHook("afterCreate", async (profile, options) => {
  if (typeof Seller.syncNamesFromProfile !== "function") {
    /* Static helper missing — skip silently so we don't break
       profile creation in environments where Seller.js hasn't
       been updated yet. */
    return;
  }

  await Seller.syncNamesFromProfile(profile.sellerId, {
    sellerName: profile.sellerName,
    businessName: profile.businessName,
    transaction: options?.transaction,
  });
});

/* =============================================================
   HOOK — SYNC NAMES → SELLER (afterUpdate)
   -------------------------------------------------------------
   Runs AFTER the profile UPDATE has been committed inside the
   caller's transaction.

   • Same transaction → rollback rolls back BOTH rows.
   • If the new businessName is already owned by another seller,
     Seller.syncNamesFromProfile throws SELLER_STORE_NAME_TAKEN
     (409) which propagates and rolls back the profile update.
   • If neither sellerName nor businessName changed, this is a
     no-op.
============================================================= */
SellerProfile.addHook("afterUpdate", async (profile, options) => {
  if (typeof Seller.syncNamesFromProfile !== "function") {
    return;
  }

  const nameChanged =
    profile.changed("sellerName") || profile.changed("businessName");

  if (!nameChanged) return;

  await Seller.syncNamesFromProfile(profile.sellerId, {
    sellerName: profile.sellerName,
    businessName: profile.businessName,
    transaction: options?.transaction,
  });
});

module.exports = SellerProfile;