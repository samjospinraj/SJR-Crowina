"use strict";

const { Op } = require("sequelize");
const Product = require("../../models/seller/product/Product");
const ProductMedia = require("../../models/seller/product/ProductMedia");
const ProductVariant = require("../../models/seller/product/ProductVariant");
const Category = require("../../models/seller/category/Category");
const Seller = require("../../models/Seller");

const PRODUCT_ATTRIBUTES = [
  "id",
  "name",
  "slug",
  "brand",
  "status",
  "price",
  "oldPrice",
  "discountPercent",
  "taxPercent",
  "currency",
  "stockQuantity",
  "minimumOrderQty",
  "unit",
  "weightGrams",
  "thumbnail",
  "images",
  "shortDescription",
  "description",
  "manufacturingDate",
  "expiryDate",
  "manufacturer",
  "countryOfOrigin",
  "isFeatured",
  "publishedAt",
  "createdAt",
];

const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const PRODUCT_INCLUDES = [
  {
    model: Category,
    as: "category",
    attributes: ["id", "name"],
    where: { isActive: true },
    required: true,
  },
  {
    model: Category,
    as: "subcategory",
    attributes: ["id", "name"],
    required: false,
  },
  {
    model: Seller,
    as: "seller",
    attributes: ["id", "storeName", "firstName", "lastName"],
    required: false,
  },
  {
    model: ProductMedia,
    as: "media",
    attributes: ["id", "type", "url", "thumbnailUrl", "title", "altText", "sortOrder"],
    where: { type: { [Op.in]: ["MAIN_IMAGE", "GALLERY_IMAGE"] } },
    separate: true,
    required: false,
    order: [["sortOrder", "ASC"]],
  },
  {
    model: ProductVariant,
    as: "variants",
    attributes: ["id", "name", "price", "oldPrice", "stock", "unit", "image", "status"],
    where: { status: "ACTIVE" },
    separate: true,
    required: false,
  },
];

function setNoStore(res) {
  res.set("Cache-Control", "no-store");
}

function parsePositiveInteger(value, fallback, maximum) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(String(value))) return null;

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    return null;
  }

  return parsed;
}

function activeProductWhere() {
  return {
    status: "ACTIVE",
    isDraft: false,
  };
}

function logFailure(event, error, req) {
  console.error("[PUBLIC_PRODUCT]", JSON.stringify({
    event,
    request_id: req.requestId || null,
    error_message: error?.message || "Unknown error",
  }));
}

async function list(req, res) {
  setNoStore(res);

  const page = parsePositiveInteger(req.query.page, 1, 100000);
  const limit = parsePositiveInteger(req.query.limit, 100, 100);
  if (page === null || limit === null) {
    return res.status(400).json({
      success: false,
      code: "PRODUCT_INVALID_PAGINATION",
      message: "Page and limit must be positive integers; limit cannot exceed 100.",
    });
  }

  try {
    const result = await Product.findAndCountAll({
      where: activeProductWhere(),
      attributes: PRODUCT_ATTRIBUTES,
      include: PRODUCT_INCLUDES,
      distinct: true,
      order: [
        ["publishedAt", "DESC"],
        ["createdAt", "DESC"],
        ["id", "ASC"],
      ],
      limit,
      offset: (page - 1) * limit,
    });

    return res.json({
      success: true,
      data: {
        items: result.rows,
        total: result.count,
        page,
        limit,
      },
    });
  } catch (error) {
    logFailure("product.list.failed", error, req);
    return res.status(500).json({
      success: false,
      code: "PUBLIC_PRODUCT_LIST_FAILED",
      message: "Unable to load products right now.",
    });
  }
}

async function getOne(req, res) {
  setNoStore(res);

  if (!UUID_V4_PATTERN.test(String(req.params.productId || ""))) {
    return res.status(404).json({
      success: false,
      code: "PRODUCT_NOT_FOUND",
      message: "This product is not available.",
    });
  }

  try {
    const product = await Product.findOne({
      where: {
        ...activeProductWhere(),
        id: req.params.productId,
      },
      attributes: PRODUCT_ATTRIBUTES,
      include: PRODUCT_INCLUDES,
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        code: "PRODUCT_NOT_FOUND",
        message: "This product is not available.",
      });
    }

    return res.json({
      success: true,
      data: { product },
    });
  } catch (error) {
    logFailure("product.get.failed", error, req);
    return res.status(500).json({
      success: false,
      code: "PUBLIC_PRODUCT_GET_FAILED",
      message: "Unable to load this product right now.",
    });
  }
}

module.exports = {
  list,
  getOne,
};
