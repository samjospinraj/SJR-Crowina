"use strict";

/*
|--------------------------------------------------------------------------
| SJR CROWNIA
| PRODUCT ASSOCIATION MODULE
|--------------------------------------------------------------------------
|
| PURPOSE
|--------------------------------------------------------------------------
| This file only exports Product-related models for backward compatibility.
|
| IMPORTANT
|--------------------------------------------------------------------------
| Product associations are registered centrally in:
|
|     src/models/index.js
|
| DO NOT define associations here:
|
|     Product.hasMany(...)
|     Product.hasOne(...)
|     Product.belongsTo(...)
|
|     ProductMedia.belongsTo(...)
|     ProductVariant.belongsTo(...)
|     etc.
|
| This prevents duplicate Sequelize association aliases such as:
|
|     media
|     variants
|     specifications
|     details
|     offer
|     coupon
|
| from being registered multiple times.
|
|--------------------------------------------------------------------------
*/

/*
|--------------------------------------------------------------------------
| MODELS
|--------------------------------------------------------------------------
|
| These models are exported only for backward compatibility.
|
| Example:
|
|     const {
|       Product,
|       ProductMedia,
|       ProductVariant,
|     } = require("./productAssociations");
|
| Associations themselves are NOT defined in this file.
|
|--------------------------------------------------------------------------
*/

const Product = require("./product/Product");
const ProductMedia = require("./product/ProductMedia");
const ProductVariant = require("./product/ProductVariant");
const ProductSpecification = require("./product/ProductSpecification");
const ProductDetail = require("./product/ProductDetail");
const ProductUsageStep = require("./product/ProductUsageStep");
const ProductNutrition = require("./product/ProductNutrition");
const ProductShipping = require("./product/ProductShipping");
const ProductOffer = require("./product/ProductOffer");
const ProductCoupon = require("./product/ProductCoupon");
const ProductReward = require("./product/ProductReward");
const ProductReturnPolicy = require("./product/ProductReturnPolicy");
const ProductWarranty = require("./product/ProductWarranty");
const ProductCompliance = require("./product/ProductCompliance");
const ProductUnit = require("./product/ProductUnit");

/*
|--------------------------------------------------------------------------
| ASSOCIATIONS
|--------------------------------------------------------------------------
|
| NO Sequelize associations are defined here.
|
| All associations are registered centrally in:
|
|     src/models/index.js
|
| This file intentionally contains NO:
|
|     hasMany()
|     hasOne()
|     belongsTo()
|
|--------------------------------------------------------------------------
*/

/*
|--------------------------------------------------------------------------
| EXPORTS
|--------------------------------------------------------------------------
*/

module.exports = {
  Product,
  ProductMedia,
  ProductVariant,
  ProductSpecification,
  ProductDetail,
  ProductUsageStep,
  ProductNutrition,
  ProductShipping,
  ProductOffer,
  ProductCoupon,
  ProductReward,
  ProductReturnPolicy,
  ProductWarranty,
  ProductCompliance,
  ProductUnit,
};