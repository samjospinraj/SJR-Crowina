import React, { useEffect, useState } from "react";
import "../../../../../styles/seller/ProductSeo.css";

const LIMITS = {
  metaTitle: 60,
  metaDescription: 160,
  keywords: 300,
  slug: 100,
  canonicalUrl: 500,
  socialTitle: 60,
  socialDescription: 160,
};

const ProductSeo = ({
  data = {},
  errors = {},
  onChange,
}) => {
  /* =========================================================
     EDIT / SAVE STATE
  ========================================================= */

  const [isEditing, setIsEditing] = useState(true);
  const [localErrors, setLocalErrors] = useState({});

  /* =========================================================
     UPDATE FIELD
  ========================================================= */

  const updateField = (field, value) => {
    if (typeof onChange === "function") {
      onChange("seo", field, value);
    }

    setLocalErrors((previous) => ({
      ...previous,
      [field]: "",
    }));
  };

  /* =========================================================
     ERROR HELPER
  ========================================================= */

  const getError = (field) => {
    return (
      localErrors[field] ||
      errors?.[`seo.${field}`] ||
      ""
    );
  };

  /* =========================================================
     VALUE HELPERS
  ========================================================= */

  const getValue = (field) => {
    return data?.[field] ?? "";
  };

  /* =========================================================
     CHARACTER COUNTERS
  ========================================================= */

  const titleLength =
    String(getValue("metaTitle")).length;

  const descriptionLength =
    String(getValue("metaDescription")).length;

  const keywordsLength =
    String(getValue("keywords")).length;

  const slugLength =
    String(getValue("slug")).length;

  const canonicalLength =
    String(getValue("canonicalUrl")).length;

  const socialTitleLength =
    String(getValue("socialTitle")).length;

  const socialDescriptionLength =
    String(getValue("socialDescription")).length;

  /* =========================================================
     VALIDATION
  ========================================================= */

  const validateForm = () => {
    const newErrors = {};

    const metaTitle =
      String(getValue("metaTitle")).trim();

    const metaDescription =
      String(getValue("metaDescription")).trim();

    const keywords =
      String(getValue("keywords")).trim();

    const slug =
      String(getValue("slug")).trim();

    const canonicalUrl =
      String(getValue("canonicalUrl")).trim();

    const socialTitle =
      String(getValue("socialTitle")).trim();

    const socialDescription =
      String(getValue("socialDescription")).trim();

    /* -------------------------------------------------------
       META TITLE
    ------------------------------------------------------- */

    if (!metaTitle) {
      newErrors.metaTitle =
        "Meta Title is required.";
    } else if (metaTitle.length < 10) {
      newErrors.metaTitle =
        "Meta Title must contain at least 10 characters.";
    } else if (
      metaTitle.length > LIMITS.metaTitle
    ) {
      newErrors.metaTitle =
        `Meta Title cannot exceed ${LIMITS.metaTitle} characters.`;
    }

    /* -------------------------------------------------------
       META DESCRIPTION
    ------------------------------------------------------- */

    if (!metaDescription) {
      newErrors.metaDescription =
        "Meta Description is required.";
    } else if (metaDescription.length < 50) {
      newErrors.metaDescription =
        "Meta Description must contain at least 50 characters.";
    } else if (
      metaDescription.length >
      LIMITS.metaDescription
    ) {
      newErrors.metaDescription =
        `Meta Description cannot exceed ${LIMITS.metaDescription} characters.`;
    }

    /* -------------------------------------------------------
       KEYWORDS
    ------------------------------------------------------- */

    if (keywords && keywords.length > LIMITS.keywords) {
      newErrors.keywords =
        `SEO Keywords cannot exceed ${LIMITS.keywords} characters.`;
    }

    /* -------------------------------------------------------
       SLUG
    ------------------------------------------------------- */

    if (!slug) {
      newErrors.slug =
        "Product URL Slug is required.";
    } else if (slug.length > LIMITS.slug) {
      newErrors.slug =
        `URL Slug cannot exceed ${LIMITS.slug} characters.`;
    } else if (
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
    ) {
      newErrors.slug =
        "Use lowercase letters, numbers and hyphens only.";
    }

    /* -------------------------------------------------------
       CANONICAL URL
    ------------------------------------------------------- */

    if (canonicalUrl) {
      if (canonicalUrl.length > LIMITS.canonicalUrl) {
        newErrors.canonicalUrl =
          `Canonical URL cannot exceed ${LIMITS.canonicalUrl} characters.`;
      } else {
        try {
          const url = new URL(canonicalUrl);

          if (
            url.protocol !== "http:" &&
            url.protocol !== "https:"
          ) {
            newErrors.canonicalUrl =
              "Canonical URL must use http or https.";
          }
        } catch {
          newErrors.canonicalUrl =
            "Enter a valid canonical URL.";
        }
      }
    }

    /* -------------------------------------------------------
       SOCIAL TITLE
    ------------------------------------------------------- */

    if (
      socialTitle.length >
      LIMITS.socialTitle
    ) {
      newErrors.socialTitle =
        `Social Title cannot exceed ${LIMITS.socialTitle} characters.`;
    }

    /* -------------------------------------------------------
       SOCIAL DESCRIPTION
    ------------------------------------------------------- */

    if (
      socialDescription.length >
      LIMITS.socialDescription
    ) {
      newErrors.socialDescription =
        `Social Description cannot exceed ${LIMITS.socialDescription} characters.`;
    }

    setLocalErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  /* =========================================================
     SAVE
  ========================================================= */

  const handleSave = () => {
    if (!validateForm()) {
      setIsEditing(true);

      setTimeout(() => {
        const firstError =
          document.querySelector(
            ".seo-error"
          );

        if (firstError) {
          firstError.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
        }
      }, 50);

      return;
    }

    setIsEditing(false);
  };

  /* =========================================================
     EDIT
  ========================================================= */

  const handleEdit = () => {
    setLocalErrors({});
    setIsEditing(true);
  };

  /* =========================================================
     REVALIDATE WHEN EXTERNAL ERRORS CHANGE
  ========================================================= */

  useEffect(() => {
    if (errors && Object.keys(errors).length > 0) {
      setIsEditing(true);
    }
  }, [errors]);

  /* =========================================================
     ERROR CLASS
  ========================================================= */

  const inputClass = (field) => {
    return getError(field)
      ? "seo-input seo-input-error"
      : "seo-input";
  };

  /* =========================================================
     COUNTER CLASS
  ========================================================= */

  const counterClass = (
    value,
    limit
  ) => {
    if (value >= limit) {
      return "seo-counter danger";
    }

    if (value >= limit * 0.9) {
      return "seo-counter warning";
    }

    return "seo-counter";
  };

  /* =========================================================
     ERROR COMPONENT
  ========================================================= */

  const FieldError = ({ field }) => {
    const error = getError(field);

    if (!error) return null;

    return (
      <span className="seo-error">
        <i className="bi bi-exclamation-circle" />
        {error}
      </span>
    );
  };

  /* =========================================================
     REQUIRED LABEL
  ========================================================= */

  const Required = () => (
    <span className="seo-required">*</span>
  );

  /* =========================================================
     SAVE BUTTON
  ========================================================= */

  const SaveButton = () => (
    <button
      type="button"
      className="seo-save-button"
      onClick={handleSave}
    >
      <i className="bi bi-check2-circle" />
      Save SEO
    </button>
  );

  /* =========================================================
     EDIT BUTTON
  ========================================================= */

  const EditButton = () => (
    <button
      type="button"
      className="seo-edit-button"
      onClick={handleEdit}
    >
      <i className="bi bi-pencil-square" />
      Edit SEO
    </button>
  );

  /* =========================================================
     TOGGLE
  ========================================================= */

  const SeoToggle = ({
    field,
    icon,
    title,
    description,
  }) => {
    const enabled =
      data[field] !== false;

    return (
      <div className="seo-option">

        <div className="seo-option-content">

          <div className="seo-option-icon">
            <i className={icon} />
          </div>

          <div>
            <strong>{title}</strong>

            <span>{description}</span>
          </div>

        </div>

        <button
          type="button"
          disabled={!isEditing}
          className={`seo-toggle ${
            enabled ? "active" : ""
          }`}
          onClick={() =>
            updateField(
              field,
              !enabled
            )
          }
          aria-pressed={enabled}
        >
          <span className="seo-toggle-track">
            <span className="seo-toggle-thumb" />
          </span>

          <span className="seo-toggle-label">
            {enabled ? "ON" : "OFF"}
          </span>
        </button>

      </div>
    );
  };

  /* =========================================================
     SAVED SUMMARY
  ========================================================= */

  if (!isEditing) {
    return (
      <section className="product-seo-section">

        {/* HEADER */}
        <div className="product-seo-header">

          <div className="product-seo-header-left">

            <div className="product-seo-icon">
              <i className="bi bi-search" />
            </div>

            <div>
              <span className="product-seo-number">
                12
              </span>

              <h2>
                Search Engine Optimization
              </h2>

              <p>
                Optimize your product information
                for search engines and product
                discovery.
              </p>
            </div>

          </div>

          <div className="product-seo-badge saved">
            <i className="bi bi-check-circle-fill" />
            Saved
          </div>

        </div>

        {/* SAVED CARD */}
        <div className="product-seo-saved-card">

          <div className="seo-saved-header">

            <div>
              <span className="seo-saved-status">
                <i className="bi bi-check-circle-fill" />
                SEO configuration saved
              </span>

              <h3>
                Search Preview & Metadata
              </h3>

              <p>
                Your SEO information is currently
                saved. Click Edit SEO to modify it.
              </p>
            </div>

            <EditButton />

          </div>

          {/* SUMMARY GRID */}
          <div className="seo-saved-grid">

            <div className="seo-saved-item seo-saved-full">
              <span>Meta Title</span>
              <strong>
                {getValue("metaTitle") ||
                  "Not specified"}
              </strong>
            </div>

            <div className="seo-saved-item seo-saved-full">
              <span>Meta Description</span>
              <strong>
                {getValue("metaDescription") ||
                  "Not specified"}
              </strong>
            </div>

            <div className="seo-saved-item">
              <span>SEO Keywords</span>
              <strong>
                {getValue("keywords") ||
                  "Not specified"}
              </strong>
            </div>

            <div className="seo-saved-item">
              <span>URL Slug</span>
              <strong>
                /product/
                {getValue("slug") ||
                  "product-name"}
              </strong>
            </div>

            <div className="seo-saved-item">
              <span>Canonical URL</span>
              <strong>
                {getValue("canonicalUrl") ||
                  "Not specified"}
              </strong>
            </div>

            <div className="seo-saved-item">
              <span>Social Title</span>
              <strong>
                {getValue("socialTitle") ||
                  "Not specified"}
              </strong>
            </div>

            <div className="seo-saved-item">
              <span>Social Image</span>
              <strong>
                {getValue("socialImage") ||
                  "Not specified"}
              </strong>
            </div>

            <div className="seo-saved-item seo-saved-full">
              <span>Social Description</span>
              <strong>
                {getValue("socialDescription") ||
                  "Not specified"}
              </strong>
            </div>

          </div>

          {/* SEO STATUS */}
          <div className="seo-saved-options">

            <div>
              <i
                className={
                  data.allowIndexing !== false
                    ? "bi bi-check-circle-fill"
                    : "bi bi-x-circle-fill"
                }
              />

              Search Engine Indexing:
              <strong>
                {data.allowIndexing !== false
                  ? " ON"
                  : " OFF"}
              </strong>
            </div>

            <div>
              <i
                className={
                  data.allowFollowing !== false
                    ? "bi bi-check-circle-fill"
                    : "bi bi-x-circle-fill"
                }
              />

              Search Engine Following:
              <strong>
                {data.allowFollowing !== false
                  ? " ON"
                  : " OFF"}
              </strong>
            </div>

          </div>

          {/* SEARCH PREVIEW */}
          <div className="seo-preview-card">

            <div className="seo-preview-heading">
              <i className="bi bi-search" />

              <span>
                Search Result Preview
              </span>
            </div>

            <div className="seo-preview-result">

              <div className="seo-preview-url">
                example.com/product/
                {data.slug ||
                  "product-name"}
              </div>

              <h4>
                {data.metaTitle ||
                  "Your Product Title"}
              </h4>

              <p>
                {data.metaDescription ||
                  "Your product description will appear here in search results."}
              </p>

            </div>

          </div>

        </div>

      </section>
    );
  }

  /* =========================================================
     EDIT MODE
  ========================================================= */

  return (
    <section className="product-seo-section">

      {/* =====================================================
          SECTION HEADER
      ====================================================== */}

      <div className="product-seo-header">

        <div className="product-seo-header-left">

          <div className="product-seo-icon">
            <i className="bi bi-search" />
          </div>

          <div>

            <span className="product-seo-number">
              12
            </span>

            <h2>
              Search Engine Optimization
            </h2>

            <p>
              Optimize your product information for
              search engines and product discovery.
            </p>

          </div>

        </div>

        <div className="product-seo-header-actions">

          <div className="product-seo-badge">
            <i className="bi bi-graph-up-arrow" />
            SEO
          </div>

          <SaveButton />

        </div>

      </div>

      {/* =====================================================
          SEO CARD
      ====================================================== */}

      <div className="product-seo-card">

        <div className="product-seo-card-heading">

          <div className="product-seo-card-icon">
            <i className="bi bi-google" />
          </div>

          <div>

            <h3>
              Search Preview & Metadata
            </h3>

            <p>
              These fields help search engines
              understand and display your product.
            </p>

          </div>

        </div>

        {/* =================================================
            META TITLE
        ================================================== */}

        <div className="seo-field">

          <div className="seo-label-row">

            <label htmlFor="metaTitle">
              Meta Title <Required />
            </label>

            <span
              className={counterClass(
                titleLength,
                LIMITS.metaTitle
              )}
            >
              {titleLength}/{LIMITS.metaTitle}
            </span>

          </div>

          <input
            id="metaTitle"
            type="text"
            className={inputClass("metaTitle")}
            value={getValue("metaTitle")}
            onChange={(event) =>
              updateField(
                "metaTitle",
                event.target.value
              )
            }
            maxLength={LIMITS.metaTitle}
            placeholder="Enter SEO-friendly product title"
          />

          <FieldError field="metaTitle" />

          <small className="seo-help">
            Recommended: 30–60 characters.
          </small>

        </div>

        {/* =================================================
            META DESCRIPTION
        ================================================== */}

        <div className="seo-field">

          <div className="seo-label-row">

            <label htmlFor="metaDescription">
              Meta Description <Required />
            </label>

            <span
              className={counterClass(
                descriptionLength,
                LIMITS.metaDescription
              )}
            >
              {descriptionLength}/
              {LIMITS.metaDescription}
            </span>

          </div>

          <textarea
            id="metaDescription"
            rows="4"
            className={inputClass(
              "metaDescription"
            )}
            value={getValue("metaDescription")}
            onChange={(event) =>
              updateField(
                "metaDescription",
                event.target.value
              )
            }
            maxLength={LIMITS.metaDescription}
            placeholder="Write a short description that explains the product clearly..."
          />

          <FieldError field="metaDescription" />

          <small className="seo-help">
            Recommended length: around 120–160
            characters.
          </small>

        </div>

        {/* =================================================
            KEYWORDS
        ================================================== */}

        <div className="seo-field">

          <div className="seo-label-row">

            <label htmlFor="seoKeywords">
              SEO Keywords
            </label>

            <span
              className={counterClass(
                keywordsLength,
                LIMITS.keywords
              )}
            >
              {keywordsLength}/{LIMITS.keywords}
            </span>

          </div>

          <input
            id="seoKeywords"
            type="text"
            className={inputClass("keywords")}
            value={getValue("keywords")}
            onChange={(event) =>
              updateField(
                "keywords",
                event.target.value
              )
            }
            maxLength={LIMITS.keywords}
            placeholder="milk, fresh milk, dairy, organic milk"
          />

          <FieldError field="keywords" />

          <small className="seo-help">
            Separate keywords with commas.
          </small>

        </div>

        {/* =================================================
            URL SLUG
        ================================================== */}

        <div className="seo-field">

          <div className="seo-label-row">

            <label htmlFor="slug">
              Product URL Slug <Required />
            </label>

            <span
              className={counterClass(
                slugLength,
                LIMITS.slug
              )}
            >
              {slugLength}/{LIMITS.slug}
            </span>

          </div>

          <div
            className={`seo-slug-wrapper ${
              getError("slug")
                ? "seo-wrapper-error"
                : ""
            }`}
          >

            <span className="seo-slug-prefix">
              /product/
            </span>

            <input
              id="slug"
              type="text"
              value={getValue("slug")}
              onChange={(event) =>
                updateField(
                  "slug",
                  event.target.value
                    .toLowerCase()
                    .replace(/\s+/g, "-")
                    .replace(
                      /[^a-z0-9-]/g,
                      ""
                    )
                )
              }
              maxLength={LIMITS.slug}
              placeholder="fresh-whole-milk"
            />

          </div>

          <FieldError field="slug" />

          <small className="seo-help">
            Use lowercase words separated by hyphens.
          </small>

        </div>

        {/* =================================================
            CANONICAL URL
        ================================================== */}

        <div className="seo-field">

          <div className="seo-label-row">

            <label htmlFor="canonicalUrl">
              Canonical URL
            </label>

            <span
              className={counterClass(
                canonicalLength,
                LIMITS.canonicalUrl
              )}
            >
              {canonicalLength}/
              {LIMITS.canonicalUrl}
            </span>

          </div>

          <input
            id="canonicalUrl"
            type="url"
            className={inputClass(
              "canonicalUrl"
            )}
            value={getValue("canonicalUrl")}
            onChange={(event) =>
              updateField(
                "canonicalUrl",
                event.target.value
              )
            }
            maxLength={LIMITS.canonicalUrl}
            placeholder="https://example.com/product/product-name"
          />

          <FieldError field="canonicalUrl" />

          <small className="seo-help">
            Optional. Use the preferred URL for this
            product page.
          </small>

        </div>

        {/* =================================================
            SEARCH ENGINE INDEXING
        ================================================== */}

        <div className="seo-options">

          <SeoToggle
            field="allowIndexing"
            icon="bi bi-eye"
            title="Search Engine Indexing"
            description="Allow search engines to index this product."
          />

          <SeoToggle
            field="allowFollowing"
            icon="bi bi-link-45deg"
            title="Search Engine Following"
            description="Allow search engines to follow product links."
          />

        </div>

        {/* =================================================
            SOCIAL SHARING
        ================================================== */}

        <div className="seo-social-card">

          <div className="seo-social-heading">

            <div className="seo-social-icon">
              <i className="bi bi-share" />
            </div>

            <div>

              <h3>
                Social Sharing Information
              </h3>

              <p>
                Customize how this product appears
                when shared on social platforms.
              </p>

            </div>

          </div>

          <div className="seo-social-grid">

            {/* SOCIAL TITLE */}

            <div className="seo-field">

              <div className="seo-label-row">

                <label htmlFor="socialTitle">
                  Social Title
                </label>

                <span
                  className={counterClass(
                    socialTitleLength,
                    LIMITS.socialTitle
                  )}
                >
                  {socialTitleLength}/
                  {LIMITS.socialTitle}
                </span>

              </div>

              <input
                id="socialTitle"
                type="text"
                className={inputClass(
                  "socialTitle"
                )}
                value={getValue("socialTitle")}
                onChange={(event) =>
                  updateField(
                    "socialTitle",
                    event.target.value
                  )
                }
                maxLength={LIMITS.socialTitle}
                placeholder="Product title for social sharing"
              />

              <FieldError field="socialTitle" />

            </div>

            {/* SOCIAL IMAGE */}

            <div className="seo-field">

              <label htmlFor="socialImage">
                Social Image URL
              </label>

              <input
                id="socialImage"
                type="url"
                className={inputClass(
                  "socialImage"
                )}
                value={getValue("socialImage")}
                onChange={(event) =>
                  updateField(
                    "socialImage",
                    event.target.value
                  )
                }
                placeholder="https://example.com/image.jpg"
              />

              <FieldError field="socialImage" />

            </div>

          </div>

          {/* SOCIAL DESCRIPTION */}

          <div className="seo-field">

            <div className="seo-label-row">

              <label htmlFor="socialDescription">
                Social Description
              </label>

              <span
                className={counterClass(
                  socialDescriptionLength,
                  LIMITS.socialDescription
                )}
              >
                {socialDescriptionLength}/
                {LIMITS.socialDescription}
              </span>

            </div>

            <textarea
              id="socialDescription"
              rows="3"
              className={inputClass(
                "socialDescription"
              )}
              value={getValue(
                "socialDescription"
              )}
              onChange={(event) =>
                updateField(
                  "socialDescription",
                  event.target.value
                )
              }
              maxLength={
                LIMITS.socialDescription
              }
              placeholder="Short description for social sharing..."
            />

            <FieldError field="socialDescription" />

          </div>

        </div>

        {/* =================================================
            SEARCH PREVIEW
        ================================================== */}

        <div className="seo-preview-card">

          <div className="seo-preview-heading">

            <i className="bi bi-search" />

            <span>
              Search Result Preview
            </span>

          </div>

          <div className="seo-preview-result">

            <div className="seo-preview-url">
              example.com/product/
              {getValue("slug") ||
                "product-name"}
            </div>

            <h4>
              {getValue("metaTitle") ||
                "Your Product Title"}
            </h4>

            <p>
              {getValue("metaDescription") ||
                "Your product description will appear here in search results."}
            </p>

          </div>

        </div>

        {/* =================================================
            BOTTOM SAVE
        ================================================== */}

        <div className="seo-bottom-actions">

          <div className="seo-validation-note">
            <i className="bi bi-shield-check" />

            <span>
              <strong>Automatic Validation</strong>
              <small>
                Required fields and limits are checked
                before saving.
              </small>
            </span>
          </div>

          <SaveButton />

        </div>

      </div>

    </section>
  );
};

export default ProductSeo;