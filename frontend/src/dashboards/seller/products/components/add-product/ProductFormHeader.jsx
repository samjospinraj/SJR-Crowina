import React from "react";
import "../../../../../styles/seller/ProductFormHeader.css";

const ProductFormHeader = ({
  product = {},
  mode = "add",
}) => {
  const isEditMode = mode === "edit";

  /* =========================================================
     SAFE PRODUCT DATA
  ========================================================= */

  const basic =
    product?.basic &&
    typeof product.basic === "object"
      ? product.basic
      : {};

  const media =
    product?.media &&
    typeof product.media === "object"
      ? product.media
      : {};

  const variants = Array.isArray(product?.variants)
    ? product.variants
    : [];

  const specifications =
    product?.specifications &&
    typeof product.specifications === "object"
      ? product.specifications
      : {};

  /* =========================================================
     PRODUCT INFORMATION
  ========================================================= */

  const productName =
    typeof basic.productName === "string" &&
    basic.productName.trim()
      ? basic.productName.trim()
      : "New Product";

  const productType =
    typeof basic.productType === "string" &&
    basic.productType.trim()
      ? basic.productType.trim()
      : "General Product";

  const productStatus =
    typeof basic.productStatus === "string" &&
    basic.productStatus.trim()
      ? basic.productStatus.trim()
      : "Draft";

  /* =========================================================
     MEDIA COUNTS
  ========================================================= */

  const galleryCount = Array.isArray(
    media.galleryImages
  )
    ? media.galleryImages.length
    : 0;

  const videoCount = Array.isArray(media.videos)
    ? media.videos.length
    : 0;

  /* =========================================================
     SPECIFICATION COUNT
  ========================================================= */

  const specificationCount =
    getSpecificationCount(specifications);

  /* =========================================================
     STATUS CLASS
  ========================================================= */

  const statusClass = getStatusClass(productStatus);

  return (
    <header className="product-form-header">

      {/* =====================================================
          MAIN HEADER
      ====================================================== */}

      <div className="product-form-header-inner">

        {/* =================================================
            LEFT CONTENT
        ================================================== */}

        <div className="product-form-header-left">

          <div className="product-form-header-icon">
            <i className="bi bi-box-seam" />
          </div>

          <div className="product-form-header-content">

            {/* BREADCRUMB */}

            <div className="product-form-breadcrumb">

              <span>Seller</span>

              <i className="bi bi-chevron-right" />

              <span>Products</span>

              <i className="bi bi-chevron-right" />

              <strong>
                {isEditMode
                  ? "Edit Product"
                  : "Add Product"}
              </strong>

            </div>

            {/* TITLE */}

            <h1>
              {isEditMode
                ? "Edit Product"
                : "Add New Product"}
            </h1>

            {/* DESCRIPTION */}

            <p>
              {isEditMode
                ? "Update pricing, inventory, media, shipping, offers and product information."
                : "Create and publish a complete product with pricing, inventory, media, shipping, offers and product information."}
            </p>

          </div>

        </div>

        {/* =================================================
            RIGHT CONTENT
        ================================================== */}

        <div className="product-form-header-right">

          {/* PRODUCT TYPE */}

          <div className="product-type-badge">

            <span className="product-type-badge-icon">
              <i className="bi bi-grid-3x3-gap" />
            </span>

            <div className="product-type-badge-content">

              <small>
                Product Type
              </small>

              <strong
                title={productType}
              >
                {productType}
              </strong>

            </div>

          </div>

          {/* STATUS */}

          <div
            className={`product-status-badge ${statusClass}`}
          >

            <span className="status-dot" />

            <span>
              {formatStatus(productStatus)}
            </span>

          </div>

        </div>

      </div>

      {/* =====================================================
          PRODUCT SUMMARY
      ====================================================== */}

      <div className="product-form-header-summary">

        {/* PRODUCT */}

        <HeaderSummaryItem
          icon="bi-box"
          label="Product"
          value={productName}
          title={productName}
          product
        />

        <SummaryDivider />

        {/* GALLERY */}

        <HeaderSummaryItem
          icon="bi-images"
          label="Gallery"
          value={`${Math.min(
            galleryCount,
            5
          )}/5`}
          progress={galleryCount}
          max={5}
        />

        <SummaryDivider />

        {/* VIDEOS */}

        <HeaderSummaryItem
          icon="bi-camera-video"
          label="Videos"
          value={`${Math.min(
            videoCount,
            5
          )}/5`}
          progress={videoCount}
          max={5}
        />

        <SummaryDivider />

        {/* VARIANTS */}

        <HeaderSummaryItem
          icon="bi-layers"
          label="Variants"
          value={variants.length}
        />

        <SummaryDivider />

        {/* SPECIFICATIONS */}

        <HeaderSummaryItem
          icon="bi-card-checklist"
          label="Specifications"
          value={specificationCount}
        />

      </div>

    </header>
  );
};


/* =========================================================
   SUMMARY ITEM
========================================================= */

const HeaderSummaryItem = ({
  icon,
  label,
  value,
  title,
  progress,
  max,
  product = false,
}) => {

  const showProgress =
    typeof progress === "number" &&
    typeof max === "number" &&
    max > 0;

  const progressPercentage = showProgress
    ? Math.min(
        Math.max(
          (progress / max) * 100,
          0
        ),
        100
      )
    : 0;

  return (
    <div
      className={`header-summary-item ${
        product
          ? "header-summary-product"
          : ""
      }`}
    >

      <div className="header-summary-icon">

        <i
          className={`bi ${icon}`}
        />

      </div>

      <div className="header-summary-content">

        <span>
          {label}
        </span>

        <strong
          title={
            title ||
            String(value ?? "")
          }
        >
          {value}
        </strong>

        {showProgress && (
          <div
            className="header-summary-progress"
            aria-label={`${progress} of ${max}`}
          >

            <span
              style={{
                width: `${progressPercentage}%`,
              }}
            />

          </div>
        )}

      </div>

    </div>
  );
};


/* =========================================================
   SUMMARY DIVIDER
========================================================= */

const SummaryDivider = () => (
  <div
    className="header-summary-divider"
    aria-hidden="true"
  />
);


/* =========================================================
   SPECIFICATION COUNT
========================================================= */

const getSpecificationCount = (
  specifications
) => {

  if (
    !specifications ||
    typeof specifications !== "object" ||
    Array.isArray(specifications)
  ) {
    return 0;
  }

  return Object.values(
    specifications
  ).reduce(
    (total, items) => {

      /* Array specification */

      if (Array.isArray(items)) {
        return total + items.length;
      }

      /* Object specification */

      if (
        items &&
        typeof items === "object"
      ) {
        return (
          total +
          Object.keys(items).length
        );
      }

      /* Single value */

      if (
        items !== null &&
        items !== undefined &&
        String(items).trim() !== ""
      ) {
        return total + 1;
      }

      return total;
    },
    0
  );
};


/* =========================================================
   STATUS CLASS
========================================================= */

const getStatusClass = (status) => {

  const normalized = String(
    status || "Draft"
  )
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, "-");

  const allowedStatuses = [
    "draft",
    "active",
    "published",
    "inactive",
    "pending",
    "out-of-stock",
    "archived",
    "scheduled",
    "rejected",
  ];

  if (
    allowedStatuses.includes(
      normalized
    )
  ) {
    return `product-status-${normalized}`;
  }

  return "product-status-default";
};


/* =========================================================
   FORMAT STATUS
========================================================= */

const formatStatus = (status) => {

  if (!status) {
    return "Draft";
  }

  return String(status)
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(
      /\b\w/g,
      (letter) =>
        letter.toUpperCase()
    );
};


export default ProductFormHeader;