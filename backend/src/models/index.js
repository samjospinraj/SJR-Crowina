"use strict";

const { sequelize } = require("../config/db");
const { DataTypes } = require("sequelize");

/* =========================================================
   SELLER MODELS
========================================================= */
const Seller             = require("./Seller");
const SellerRegistration = require("./SellerRegistration");
const SellerOtp          = require("./SellerOtp");
const SellerLoginOtp     = require("./SellerLoginOtp");
const SellerLogin        = require("./SellerLogin");

/* =========================================================
   SELLER PASSWORD RESET MODELS
========================================================= */
const SellerPasswordReset   = require("./SellerPasswordReset");
const SellerPasswordHistory = require("./SellerPasswordHistory");
const SellerProfile         = require("./seller/profile/SellerProfile");

/* =========================================================
   ADMIN MODELS & AUDIT LOGS
========================================================= */
const Admin         = require("./admin/adminModel");
const AdminAuditLog = require("./admin/AdminAuditLog");
const Moderator         = require("./admin/moderatorModel");
const ModeratorAuditLog = require("./admin/ModeratorAuditLog");
const SuperAdmin         = require("./admin/superAdminModel");
const SuperAdminAuditLog = require("./admin/SuperAdminAuditLog");

/* =========================================================
   CATEGORY & PRODUCT MODELS
========================================================= */
const Category = require("./seller/category/Category");

const Product              = require("./seller/product/Product");
const ProductMedia         = require("./seller/product/ProductMedia");
const ProductVariant       = require("./seller/product/ProductVariant");
const ProductSpecification = require("./seller/product/ProductSpecification");
const ProductDetail        = require("./seller/product/ProductDetail");
const ProductUsageStep     = require("./seller/product/ProductUsageStep");
const ProductNutrition     = require("./seller/product/ProductNutrition");
const ProductShipping      = require("./seller/product/ProductShipping");
const ProductOffer         = require("./seller/product/ProductOffer");
const ProductCoupon        = require("./seller/product/ProductCoupon");
const ProductReward        = require("./seller/product/ProductReward");
const ProductReturnPolicy  = require("./seller/product/ProductReturnPolicy");
const ProductWarranty      = require("./seller/product/ProductWarranty");
const ProductCompliance    = require("./seller/product/ProductCompliance");
const ProductUnit          = require("./seller/product/ProductUnit");

/* =========================================================
   MISSING MODELS (STUBS CREATED SO SYNC() WORKS)
========================================================= */
const SellerOrder = sequelize.define("SellerOrder", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    sellerId: { type: DataTypes.INTEGER, allowNull: false },
    totalAmount: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
    status: { type: DataTypes.STRING, defaultValue: "pending" }
}, { tableName: "seller_orders", timestamps: true });

const SellerOrderItem = sequelize.define("SellerOrderItem", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    orderId: { type: DataTypes.INTEGER, allowNull: false },
    productId: { type: DataTypes.INTEGER, allowNull: false },
    quantity: { type: DataTypes.INTEGER, defaultValue: 1 },
    price: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 }
}, { tableName: "seller_order_items", timestamps: true });

const SellerNotification = sequelize.define("SellerNotification", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    sellerId: { type: DataTypes.INTEGER, allowNull: false },
    title: { type: DataTypes.STRING },
    message: { type: DataTypes.TEXT },
    isRead: { type: DataTypes.BOOLEAN, defaultValue: false }
}, { tableName: "seller_notifications", timestamps: true });

const SellerPayout = sequelize.define("SellerPayout", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    sellerId: { type: DataTypes.INTEGER, allowNull: false },
    amount: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
    status: { type: DataTypes.STRING, defaultValue: "pending" }
}, { tableName: "seller_payouts", timestamps: true });

/* =========================================================
   COLLECT ALL MODELS
========================================================= */
const models = {
  Seller, SellerRegistration, SellerOtp, SellerLoginOtp, SellerLogin,
  SellerPasswordReset, SellerPasswordHistory, SellerProfile,
  Admin, AdminAuditLog, Moderator, ModeratorAuditLog,
  SuperAdmin, SuperAdminAuditLog, Category,
  Product, ProductMedia, ProductVariant, ProductSpecification, ProductDetail,
  ProductUsageStep, ProductNutrition, ProductShipping, ProductOffer, ProductCoupon,
  ProductReward, ProductReturnPolicy, ProductWarranty, ProductCompliance, ProductUnit,
  SellerOrder, SellerOrderItem, SellerNotification, SellerPayout
};

/* =========================================================
   MODEL VALIDATION
========================================================= */
Object.entries(models).forEach(([name, model]) => {
  if (!model) throw new Error(`❌ Sequelize model "${name}" is undefined.`);
  if (!model.sequelize) throw new Error(`❌ ${name} is not initialized with Sequelize.`);
  if (typeof model.name !== "string" || model.name.trim() === "") throw new Error(`❌ ${name} has an invalid Sequelize model name.`);
  if (typeof model.tableName !== "string" || model.tableName.trim() === "") throw new Error(`❌ ${name} has an invalid Sequelize table name.`);
});

const sequelizeInstances = new Set(Object.values(models).map((model) => model.sequelize));
if (sequelizeInstances.size !== 1) throw new Error("❌ All SJR CROWNIA models must use the same Sequelize instance.");
if ([...sequelizeInstances][0] !== sequelize) throw new Error("❌ SJR CROWNIA models are not using the shared Sequelize instance from config/db.js.");

/* =========================================================
   ASSOCIATION HELPER
========================================================= */
function defineAssociationOnce(sourceModel, associationName, definition) {
  if (sourceModel.associations && sourceModel.associations[associationName]) return;
  definition();
}

/* =========================================================
   SELLER REGISTRATION → OTP
========================================================= */
defineAssociationOnce(SellerRegistration, "otps", () => {
  SellerRegistration.hasMany(SellerOtp, { foreignKey: "registrationId", sourceKey: "id", as: "otps", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(SellerOtp, "registration", () => {
  SellerOtp.belongsTo(SellerRegistration, { foreignKey: "registrationId", targetKey: "id", as: "registration", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

/* =========================================================
   SELLER → LOGIN OTP
========================================================= */
defineAssociationOnce(Seller, "loginOtps", () => {
  Seller.hasMany(SellerLoginOtp, { foreignKey: "sellerId", sourceKey: "id", as: "loginOtps", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(SellerLoginOtp, "seller", () => {
  SellerLoginOtp.belongsTo(Seller, { foreignKey: "sellerId", targetKey: "id", as: "seller", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

/* =========================================================
   SELLER → LOGIN HISTORY
========================================================= */
defineAssociationOnce(Seller, "loginHistory", () => {
  Seller.hasMany(SellerLogin, { foreignKey: "sellerId", sourceKey: "id", as: "loginHistory", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(SellerLogin, "seller", () => {
  SellerLogin.belongsTo(Seller, { foreignKey: "sellerId", targetKey: "id", as: "seller", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

/* =========================================================
   SELLER → PASSWORD RESETS & HISTORY
========================================================= */
defineAssociationOnce(Seller, "passwordResets", () => {
  Seller.hasMany(SellerPasswordReset, { foreignKey: "sellerId", sourceKey: "id", as: "passwordResets", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(SellerPasswordReset, "seller", () => {
  SellerPasswordReset.belongsTo(Seller, { foreignKey: "sellerId", targetKey: "id", as: "seller", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

defineAssociationOnce(Seller, "passwordHistories", () => {
  Seller.hasMany(SellerPasswordHistory, { foreignKey: "sellerId", sourceKey: "id", as: "passwordHistories", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(SellerPasswordHistory, "seller", () => {
  SellerPasswordHistory.belongsTo(Seller, { foreignKey: "sellerId", targetKey: "id", as: "seller", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

/* =========================================================
   PASSWORD RESET → PASSWORD HISTORY
========================================================= */
defineAssociationOnce(SellerPasswordReset, "passwordHistory", () => {
  SellerPasswordReset.hasOne(SellerPasswordHistory, { foreignKey: "resetId", sourceKey: "id", as: "passwordHistory", onDelete: "SET NULL", onUpdate: "CASCADE", constraints: false });
});
defineAssociationOnce(SellerPasswordHistory, "reset", () => {
  SellerPasswordHistory.belongsTo(SellerPasswordReset, { foreignKey: "resetId", targetKey: "id", as: "reset", onDelete: "SET NULL", onUpdate: "CASCADE", constraints: false });
});

defineAssociationOnce(SellerPasswordHistory, "consumedByReset", () => {
  SellerPasswordHistory.hasOne(SellerPasswordReset, { foreignKey: "passwordHistoryId", sourceKey: "id", as: "consumedByReset", onDelete: "SET NULL", onUpdate: "CASCADE", constraints: false });
});
defineAssociationOnce(SellerPasswordReset, "passwordHistoryRecord", () => {
  SellerPasswordReset.belongsTo(SellerPasswordHistory, { foreignKey: "passwordHistoryId", targetKey: "id", as: "passwordHistoryRecord", onDelete: "SET NULL", onUpdate: "CASCADE", constraints: false });
});

/* =========================================================
   SELLER → SELLER PROFILE
========================================================= */
defineAssociationOnce(Seller, "profile", () => {
  Seller.hasOne(SellerProfile, { foreignKey: "sellerId", sourceKey: "id", as: "profile", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(SellerProfile, "seller", () => {
  SellerProfile.belongsTo(Seller, { foreignKey: "sellerId", targetKey: "id", as: "seller", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

/* =========================================================
   SELLER → ORDERS, NOTIFICATIONS, PAYOUTS
========================================================= */
defineAssociationOnce(Seller, "orders", () => {
  Seller.hasMany(SellerOrder, { foreignKey: "sellerId", sourceKey: "id", as: "orders", onDelete: "CASCADE" });
});
defineAssociationOnce(SellerOrder, "seller", () => {
  SellerOrder.belongsTo(Seller, { foreignKey: "sellerId", targetKey: "id", as: "seller" });
});

defineAssociationOnce(Seller, "notifications", () => {
  Seller.hasMany(SellerNotification, { foreignKey: "sellerId", sourceKey: "id", as: "notifications", onDelete: "CASCADE" });
});
defineAssociationOnce(SellerNotification, "seller", () => {
  SellerNotification.belongsTo(Seller, { foreignKey: "sellerId", targetKey: "id", as: "seller" });
});

defineAssociationOnce(Seller, "payouts", () => {
  Seller.hasMany(SellerPayout, { foreignKey: "sellerId", sourceKey: "id", as: "payouts", onDelete: "CASCADE" });
});
defineAssociationOnce(SellerPayout, "seller", () => {
  SellerPayout.belongsTo(Seller, { foreignKey: "sellerId", targetKey: "id", as: "seller" });
});

/* =========================================================
   CATEGORY → CATEGORY (SELF REFERENCING)
   🔴 FIX: Explicitly map foreignKey to parent_id
========================================================= */
defineAssociationOnce(Category, "children", () => {
  Category.hasMany(Category, { foreignKey: "parentId", sourceKey: "id", as: "children", onDelete: "RESTRICT", onUpdate: "CASCADE" });
});
defineAssociationOnce(Category, "parent", () => {
  Category.belongsTo(Category, { foreignKey: "parentId", targetKey: "id", as: "parent", onDelete: "RESTRICT", onUpdate: "CASCADE" });
});

/* =========================================================
   PRODUCT → PRODUCT MEDIA
========================================================= */
defineAssociationOnce(Product, "media", () => {
  Product.hasMany(ProductMedia, { foreignKey: "productId", sourceKey: "id", as: "media", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(ProductMedia, "product", () => {
  ProductMedia.belongsTo(Product, { foreignKey: "productId", targetKey: "id", as: "product", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

/* =========================================================
   PRODUCT → VARIANTS
========================================================= */
defineAssociationOnce(Product, "variants", () => {
  Product.hasMany(ProductVariant, { foreignKey: "productId", sourceKey: "id", as: "variants", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(ProductVariant, "product", () => {
  ProductVariant.belongsTo(Product, { foreignKey: "productId", targetKey: "id", as: "product", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

/* =========================================================
   PRODUCT → SPECIFICATIONS
========================================================= */
defineAssociationOnce(Product, "specifications", () => {
  Product.hasMany(ProductSpecification, { foreignKey: "productId", sourceKey: "id", as: "specifications", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(ProductSpecification, "product", () => {
  ProductSpecification.belongsTo(Product, { foreignKey: "productId", targetKey: "id", as: "product", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

/* =========================================================
   PRODUCT → DETAILS
========================================================= */
defineAssociationOnce(Product, "details", () => {
  Product.hasOne(ProductDetail, { foreignKey: "productId", sourceKey: "id", as: "details", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(ProductDetail, "product", () => {
  ProductDetail.belongsTo(Product, { foreignKey: "productId", targetKey: "id", as: "product", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

/* =========================================================
   PRODUCT → USAGE STEPS
========================================================= */
defineAssociationOnce(Product, "usageSteps", () => {
  Product.hasMany(ProductUsageStep, { foreignKey: "productId", sourceKey: "id", as: "usageSteps", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(ProductUsageStep, "product", () => {
  ProductUsageStep.belongsTo(Product, { foreignKey: "productId", targetKey: "id", as: "product", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

/* =========================================================
   PRODUCT → NUTRITION
========================================================= */
defineAssociationOnce(Product, "nutrition", () => {
  Product.hasOne(ProductNutrition, { foreignKey: "productId", sourceKey: "id", as: "nutrition", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(ProductNutrition, "product", () => {
  ProductNutrition.belongsTo(Product, { foreignKey: "productId", targetKey: "id", as: "product", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

/* =========================================================
   PRODUCT → SHIPPING
========================================================= */
defineAssociationOnce(Product, "shipping", () => {
  Product.hasOne(ProductShipping, { foreignKey: "productId", sourceKey: "id", as: "shipping", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(ProductShipping, "product", () => {
  ProductShipping.belongsTo(Product, { foreignKey: "productId", targetKey: "id", as: "product", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

/* =========================================================
   PRODUCT → OFFER, COUPON, REWARD, RETURN POLICY, WARRANTY, COMPLIANCE
========================================================= */
defineAssociationOnce(Product, "offer", () => {
  Product.hasOne(ProductOffer, { foreignKey: "productId", sourceKey: "id", as: "offer", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(ProductOffer, "product", () => {
  ProductOffer.belongsTo(Product, { foreignKey: "productId", targetKey: "id", as: "product", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

defineAssociationOnce(Product, "coupon", () => {
  Product.hasOne(ProductCoupon, { foreignKey: "productId", sourceKey: "id", as: "coupon", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(ProductCoupon, "product", () => {
  ProductCoupon.belongsTo(Product, { foreignKey: "productId", targetKey: "id", as: "product", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

defineAssociationOnce(Product, "reward", () => {
  Product.hasOne(ProductReward, { foreignKey: "productId", sourceKey: "id", as: "reward", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(ProductReward, "product", () => {
  ProductReward.belongsTo(Product, { foreignKey: "productId", targetKey: "id", as: "product", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

defineAssociationOnce(Product, "returnPolicy", () => {
  Product.hasOne(ProductReturnPolicy, { foreignKey: "productId", sourceKey: "id", as: "returnPolicy", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(ProductReturnPolicy, "product", () => {
  ProductReturnPolicy.belongsTo(Product, { foreignKey: "productId", targetKey: "id", as: "product", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

defineAssociationOnce(Product, "warranty", () => {
  Product.hasOne(ProductWarranty, { foreignKey: "productId", sourceKey: "id", as: "warranty", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(ProductWarranty, "product", () => {
  ProductWarranty.belongsTo(Product, { foreignKey: "productId", targetKey: "id", as: "product", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

defineAssociationOnce(Product, "compliance", () => {
  Product.hasOne(ProductCompliance, { foreignKey: "productId", sourceKey: "id", as: "compliance", onDelete: "CASCADE", onUpdate: "CASCADE" });
});
defineAssociationOnce(ProductCompliance, "product", () => {
  ProductCompliance.belongsTo(Product, { foreignKey: "productId", targetKey: "id", as: "product", onDelete: "CASCADE", onUpdate: "CASCADE" });
});

/* =========================================================
   PRODUCT → SELLER & CATEGORY
========================================================= */
defineAssociationOnce(Seller, "products", () => {
  Seller.hasMany(Product, { foreignKey: "sellerId", sourceKey: "id", as: "products", onDelete: "RESTRICT", onUpdate: "CASCADE" });
});
defineAssociationOnce(Product, "seller", () => {
  Product.belongsTo(Seller, { foreignKey: "sellerId", targetKey: "id", as: "seller", onDelete: "RESTRICT", onUpdate: "CASCADE" });
});

defineAssociationOnce(Product, "category", () => {
  Product.belongsTo(Category, { foreignKey: "categoryId", targetKey: "id", as: "category", onDelete: "RESTRICT", onUpdate: "CASCADE" });
});
defineAssociationOnce(Category, "products", () => {
  Category.hasMany(Product, { foreignKey: "categoryId", sourceKey: "id", as: "products", onDelete: "RESTRICT", onUpdate: "CASCADE" });
});

defineAssociationOnce(Product, "subcategory", () => {
  Product.belongsTo(Category, { foreignKey: "subcategoryId", targetKey: "id", as: "subcategory", onDelete: "RESTRICT", onUpdate: "CASCADE" });
});
defineAssociationOnce(Category, "subcategoryProducts", () => {
  Category.hasMany(Product, { foreignKey: "subcategoryId", sourceKey: "id", as: "subcategoryProducts", onDelete: "RESTRICT", onUpdate: "CASCADE" });
});

defineAssociationOnce(Product, "subSubcategory", () => {
  Product.belongsTo(Category, { foreignKey: "subSubcategoryId", targetKey: "id", as: "subSubcategory", onDelete: "RESTRICT", onUpdate: "CASCADE" });
});
defineAssociationOnce(Category, "subSubcategoryProducts", () => {
  Category.hasMany(Product, { foreignKey: "subSubcategoryId", sourceKey: "id", as: "subSubcategoryProducts", onDelete: "RESTRICT", onUpdate: "CASCADE" });
});

/* =========================================================
   PRODUCT UNIT → SELLER
========================================================= */
defineAssociationOnce(ProductUnit, "createdBySeller", () => {
  ProductUnit.belongsTo(Seller, { foreignKey: "createdBySellerId", targetKey: "id", as: "createdBySeller", onDelete: "SET NULL", onUpdate: "CASCADE", constraints: false });
});
defineAssociationOnce(Seller, "createdProductUnits", () => {
  Seller.hasMany(ProductUnit, { foreignKey: "createdBySellerId", sourceKey: "id", as: "createdProductUnits", onDelete: "SET NULL", onUpdate: "CASCADE" });
});

/* =========================================================
   RUN ASSOCIATIONS & VALIDATION
========================================================= */
Object.entries(models).forEach(([name, model]) => {
  if (typeof model.associate === "function") {
    try { model.associate(models); } catch (err) { throw new Error(`❌ ${name}.associate() threw during initialization: ${err.message}`); }
  }
});

if (!SellerRegistration.associations.otps) throw new Error("❌ SellerRegistration → SellerOtp association was not created.");
if (!SellerOtp.associations.registration) throw new Error("❌ SellerOtp → SellerRegistration association was not created.");
if (!Seller.associations.loginOtps) throw new Error("❌ Seller → SellerLoginOtp association was not created.");
if (!SellerLoginOtp.associations.seller) throw new Error("❌ SellerLoginOtp → Seller association was not created.");
if (!Seller.associations.loginHistory) throw new Error("❌ Seller → SellerLogin association was not created.");
if (!SellerLogin.associations.seller) throw new Error("❌ SellerLogin → Seller association was not created.");
if (!Seller.associations.profile) throw new Error("❌ Seller → SellerProfile association was not created.");
if (!SellerProfile.associations.seller) throw new Error("❌ SellerProfile → Seller association was not created.");

if (!Seller.associations.passwordResets) throw new Error("❌ Seller → SellerPasswordReset association was not created.");
if (!SellerPasswordReset.associations.seller) throw new Error("❌ SellerPasswordReset → Seller association was not created.");
if (!Seller.associations.passwordHistories) throw new Error("❌ Seller → SellerPasswordHistory association was not created.");
if (!SellerPasswordHistory.associations.seller) throw new Error("❌ SellerPasswordHistory → Seller association was not created.");
if (!SellerPasswordReset.associations.passwordHistory) throw new Error("❌ SellerPasswordReset → SellerPasswordHistory (passwordHistory) association was not created.");
if (!SellerPasswordHistory.associations.reset) throw new Error("❌ SellerPasswordHistory → SellerPasswordReset (reset) association was not created.");
if (!SellerPasswordHistory.associations.consumedByReset) throw new Error("❌ SellerPasswordHistory → SellerPasswordReset (consumedByReset) association was not created.");
if (!SellerPasswordReset.associations.passwordHistoryRecord) throw new Error("❌ SellerPasswordReset → SellerPasswordHistory (passwordHistoryRecord) association was not created.");

function assertReverseAssociation(parentModel, parentName, childModel, childName, parentAlias, childAlias) {
  const parentHas = parentModel.associations && parentModel.associations[parentAlias];
  const childHas = childModel.associations && childModel.associations[childAlias];
  if (!childHas) throw new Error(`❌ ${childName} → ${parentName} association was not created. Make sure ${childName}.associate() calls belongsTo(${parentName}, { as: "${childAlias}" }).`);
  if (!parentHas) console.warn(`⚠️  ${parentName} → ${childName} association "${parentAlias}" was not created.`);
}

assertReverseAssociation(Admin, "Admin", AdminAuditLog, "AdminAuditLog", "auditLogs", "admin");
assertReverseAssociation(Moderator, "Moderator", ModeratorAuditLog, "ModeratorAuditLog", "auditLogs", "moderator");
assertReverseAssociation(SuperAdmin, "SuperAdmin", SuperAdminAuditLog, "SuperAdminAuditLog", "auditLogs", "superAdmin");

if (!Category.associations.children) throw new Error("❌ Category → children association was not created.");
if (!Category.associations.parent) throw new Error("❌ Category → parent association was not created.");
if (!Category.associations.products) throw new Error("❌ Category → products association was not created.");
if (!Category.associations.subcategoryProducts) throw new Error("❌ Category → subcategoryProducts association was not created.");
if (!Category.associations.subSubcategoryProducts) throw new Error("❌ Category → subSubcategoryProducts association was not created.");

const requiredProductAssociations = ["media", "variants", "specifications", "details", "usageSteps", "nutrition", "shipping", "offer", "coupon", "reward", "returnPolicy", "warranty", "compliance", "seller", "category", "subcategory", "subSubcategory"];
requiredProductAssociations.forEach((name) => {
  if (!Product.associations[name]) throw new Error(`❌ Product → ${name} association was not created.`);
});

const productChildModels = [
  [ProductMedia, "product"], [ProductVariant, "product"], [ProductSpecification, "product"],
  [ProductDetail, "product"], [ProductUsageStep, "product"], [ProductNutrition, "product"],
  [ProductShipping, "product"], [ProductOffer, "product"], [ProductCoupon, "product"],
  [ProductReward, "product"], [ProductReturnPolicy, "product"], [ProductWarranty, "product"],
  [ProductCompliance, "product"],
];

productChildModels.forEach(([model, assocName]) => {
  if (!model.associations[assocName]) throw new Error(`❌ ${model.name} → Product association was not created.`);
});

if (!ProductUnit.associations.createdBySeller) throw new Error("❌ ProductUnit → Seller association was not created.");
if (!Seller.associations.createdProductUnits) throw new Error("❌ Seller → ProductUnit association was not created.");

const registeredModels = sequelize.models;
Object.entries(models).forEach(([modelName, model]) => {
  if (registeredModels[modelName] !== model) throw new Error(`❌ ${modelName} model is not registered with the expected Sequelize instance.`);
});

if (process.env.MODELS_VERBOSE !== "false") {
  console.log("================================================");
  console.log("✅ SJR CROWNIA SEQUELIZE MODELS LOADED");
  console.log("================================================");
  console.log("🗄️ Sequelize registered models:");
  Object.keys(sequelize.models).forEach((n) => console.log(`   📦 ${n}`));
  console.log("================================================");
}

module.exports = {
  Seller, SellerRegistration, SellerOtp, SellerLoginOtp, SellerLogin,
  SellerPasswordReset, SellerPasswordHistory, SellerProfile,
  Admin, AdminAuditLog, Moderator, ModeratorAuditLog,
  SuperAdmin, SuperAdminAuditLog, Category,
  Product, ProductMedia, ProductVariant, ProductSpecification, ProductDetail,
  ProductUsageStep, ProductNutrition, ProductShipping, ProductOffer, ProductCoupon,
  ProductReward, ProductReturnPolicy, ProductWarranty, ProductCompliance, ProductUnit,
  SellerOrder, SellerOrderItem, SellerNotification, SellerPayout,
  sequelize,
  ADMIN_ROLES: Admin.ADMIN_ROLES,
  ALL_ADMIN_ROLES: Admin.ALL_ADMIN_ROLES,
  MODERATOR_ROLE: Moderator.MODERATOR_ROLE,
  MODERATOR_PERMISSIONS: Moderator.MODERATOR_PERMISSIONS,
  MODERATOR_PERMISSION_SET: Moderator.MODERATOR_PERMISSION_SET,
  MODERATOR_LIMITS: Moderator.LIMITS,
  SUPER_ADMIN_ROLE: SuperAdmin.SUPER_ADMIN_ROLE,
  SUPER_ADMIN_LIMITS: SuperAdmin.LIMITS,
};