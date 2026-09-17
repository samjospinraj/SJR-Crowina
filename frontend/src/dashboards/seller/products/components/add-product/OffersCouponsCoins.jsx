import React, { useEffect, useMemo, useState } from "react";
import "../../../../../styles/seller/OffersCouponsCoins.css";

const MAX_REDEEM_PERSONS = 20;

const EMPTY_REDEEM_PERSON = {
  id: "",
  name: "",
  contact: "",
};

const OffersCouponsCoins = ({
  offers = {},
  coupons = {},
  rewardCoins = {},
  errors = {},
  onChange,
}) => {
  const [saved, setSaved] = useState(false);
  const [localErrors, setLocalErrors] = useState({});

  const updateOffer = (field, value) => {
    if (typeof onChange === "function") {
      onChange("offers", field, value);
    }
    setSaved(false);
  };

  const updateCoupon = (field, value) => {
    if (typeof onChange === "function") {
      onChange("coupons", field, value);
    }
    setSaved(false);
  };

  const updateCoins = (field, value) => {
    if (typeof onChange === "function") {
      onChange("rewardCoins", field, value);
    }
    setSaved(false);
  };

  const getError = (path) =>
    localErrors[path] || errors?.[path] || "";

  /* =========================================================
     REDEEM PERSON NORMALIZATION
  ========================================================= */

  const redeemPersons = useMemo(() => {
    if (!Array.isArray(coupons.redeemPersons)) {
      return [];
    }

    return coupons.redeemPersons;
  }, [coupons.redeemPersons]);

  /* =========================================================
     SAVE DATA HELPER
  ========================================================= */

  const saveCouponData = (field, value) => {
    updateCoupon(field, value);
  };

  /* =========================================================
     REDEEM PERSON VALIDATION
  ========================================================= */

  const validateRedeemPersons = () => {
    const validationErrors = {};

    if (!coupons.enabled) {
      return validationErrors;
    }

    if (redeemPersons.length === 0) {
      validationErrors["coupons.redeemPersons"] =
        "At least one redeem person is required.";
      return validationErrors;
    }

    redeemPersons.forEach((person, index) => {
      const name = String(person?.name || "").trim();
      const contact = String(person?.contact || "").trim();

      if (!name) {
        validationErrors[
          `coupons.redeemPersons.${person.id}.name`
        ] = `Person ${index + 1} name is required.`;
      } else if (name.length < 2) {
        validationErrors[
          `coupons.redeemPersons.${person.id}.name`
        ] = "Name must contain at least 2 characters.";
      } else if (name.length > 100) {
        validationErrors[
          `coupons.redeemPersons.${person.id}.name`
        ] = "Name cannot exceed 100 characters.";
      }

      if (!contact) {
        validationErrors[
          `coupons.redeemPersons.${person.id}.contact`
        ] = `Person ${index + 1} email, phone or ID is required.`;
      } else if (contact.length > 150) {
        validationErrors[
          `coupons.redeemPersons.${person.id}.contact`
        ] = "Contact cannot exceed 150 characters.";
      }
    });

    return validationErrors;
  };

  /* =========================================================
     SAVE
  ========================================================= */

  const handleSave = () => {
    const validationErrors = validateRedeemPersons();

    setLocalErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSaved(true);
  };

  /* =========================================================
     EDIT
  ========================================================= */

  const handleEdit = () => {
    setSaved(false);
    setLocalErrors({});
  };

  /* =========================================================
     ADD REDEEM PERSON
  ========================================================= */

  const addRedeemPerson = () => {
    if (redeemPersons.length >= MAX_REDEEM_PERSONS) {
      setLocalErrors({
        ...localErrors,
        "coupons.redeemPersons": `Maximum ${MAX_REDEEM_PERSONS} redeem persons allowed.`,
      });
      return;
    }

    const person = {
      ...EMPTY_REDEEM_PERSON,
      id: `redeem-person-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`,
    };

    saveCouponData("redeemPersons", [
      ...redeemPersons,
      person,
    ]);

    setLocalErrors({});
  };

  /* =========================================================
     UPDATE REDEEM PERSON
  ========================================================= */

  const updateRedeemPerson = (id, field, value) => {
    const updatedPersons = redeemPersons.map((person) =>
      person.id === id
        ? {
            ...person,
            [field]: value,
          }
        : person
    );

    saveCouponData(
      "redeemPersons",
      updatedPersons
    );

    setLocalErrors((previous) => {
      const next = { ...previous };

      delete next[
        `coupons.redeemPersons.${id}.${field}`
      ];

      delete next["coupons.redeemPersons"];

      return next;
    });
  };

  /* =========================================================
     REMOVE REDEEM PERSON
  ========================================================= */

  const removeRedeemPerson = (id) => {
    const updatedPersons = redeemPersons.filter(
      (person) => person.id !== id
    );

    saveCouponData(
      "redeemPersons",
      updatedPersons
    );

    setLocalErrors({});
  };

  /* =========================================================
     REDEEM PERSON ERROR
  ========================================================= */

  const getRedeemPersonError = (id, field) =>
    getError(
      `coupons.redeemPersons.${id}.${field}`
    );

  /* =========================================================
     INPUT CLASS
  ========================================================= */

  const fieldClass = (path) =>
    getError(path)
      ? "seller-input seller-input-error"
      : "seller-input";

  /* =========================================================
     INITIAL DATA
  ========================================================= */

  useEffect(() => {
    if (
      coupons.redeemPersons &&
      !Array.isArray(coupons.redeemPersons)
    ) {
      saveCouponData("redeemPersons", []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className="offers-coupons-section">

      {/* =====================================================
          SECTION HEADER
      ===================================================== */}

      <div className="seller-form-section-header">

        <div className="seller-form-section-icon">
          <i className="bi bi-tags-fill" />
        </div>

        <div className="seller-form-section-header-content">
          <span className="seller-form-section-number">
            10
          </span>

          <div>
            <h2>
              Offers, Coupons &amp; Reward Coins
            </h2>

            <p>
              Create product-level offers, coupons and
              reward coin benefits for customers.
            </p>
          </div>
        </div>

      </div>

      {/* =====================================================
          SAVE / EDIT TOP BAR
      ===================================================== */}

      <div className="offers-save-bar">

        <div className="offers-save-status">

          {saved ? (
            <>
              <i className="bi bi-check-circle-fill" />
              <div>
                <strong>
                  Offers configuration saved
                </strong>

                <span>
                  Fields are hidden until you edit again.
                </span>
              </div>
            </>
          ) : (
            <>
              <i className="bi bi-pencil-square" />

              <div>
                <strong>
                  Offer configuration
                </strong>

                <span>
                  Complete the required fields and save.
                </span>
              </div>
            </>
          )}

        </div>

        {saved ? (
          <button
            type="button"
            className="offers-edit-btn"
            onClick={handleEdit}
          >
            <i className="bi bi-pencil-square" />
            Edit
          </button>
        ) : (
          <button
            type="button"
            className="offers-save-btn"
            onClick={handleSave}
          >
            <i className="bi bi-check2-circle" />
            Save
          </button>
        )}

      </div>

      <div className="offers-coupons-content">

        {/* =================================================
            PRODUCT OFFER
        ================================================== */}

        <div className="offer-card">

          <div className="offer-card-header">

            <div className="offer-card-title">

              <span className="offer-icon">
                <i className="bi bi-percent" />
              </span>

              <div>
                <h3>
                  Product Offer
                </h3>

                <p>
                  Apply a special discount directly to
                  this product.
                </p>
              </div>

            </div>

            <label className="seller-switch">

              <input
                type="checkbox"
                checked={Boolean(offers.enabled)}
                onChange={(e) =>
                  updateOffer(
                    "enabled",
                    e.target.checked
                  )
                }
                disabled={saved}
              />

              <span className="seller-switch-slider" />

            </label>

          </div>

          {!saved && offers.enabled && (
            <div className="offer-card-body">

              <div className="seller-form-grid">

                <div className="seller-form-field">

                  <label>
                    Offer Type
                  </label>

                  <select
                    value={
                      offers.type ||
                      "percentage"
                    }
                    onChange={(e) =>
                      updateOffer(
                        "type",
                        e.target.value
                      )
                    }
                  >
                    <option value="percentage">
                      Percentage Discount
                    </option>

                    <option value="flat">
                      Flat Discount
                    </option>

                    <option value="buy_get">
                      Buy &amp; Get
                    </option>

                    <option value="special_price">
                      Special Price
                    </option>
                  </select>

                </div>

                <div className="seller-form-field">

                  <label>
                    Discount Value
                    <span className="required">
                      *
                    </span>
                  </label>

                  <div className="input-with-prefix">

                    {offers.type ===
                      "percentage" && (
                      <span>%</span>
                    )}

                    {offers.type === "flat" && (
                      <span>₹</span>
                    )}

                    <input
                      type="number"
                      min="0"
                      max={
                        offers.type ===
                        "percentage"
                          ? "100"
                          : "1000000"
                      }
                      step="0.01"
                      value={
                        offers.discountValue ??
                        ""
                      }
                      onChange={(e) =>
                        updateOffer(
                          "discountValue",
                          e.target.value
                        )
                      }
                      placeholder="Enter discount"
                    />

                  </div>

                  {getError(
                    "offers.discountValue"
                  ) && (
                    <small className="field-error">
                      {getError(
                        "offers.discountValue"
                      )}
                    </small>
                  )}

                </div>

                <div className="seller-form-field">

                  <label>
                    Maximum Discount
                  </label>

                  <div className="input-with-prefix">
                    <span>₹</span>

                    <input
                      type="number"
                      min="0"
                      max="1000000"
                      step="0.01"
                      value={
                        offers.maximumDiscount ??
                        ""
                      }
                      onChange={(e) =>
                        updateOffer(
                          "maximumDiscount",
                          e.target.value
                        )
                      }
                      placeholder="Optional"
                    />
                  </div>

                </div>

                <div className="seller-form-field">

                  <label>
                    Minimum Order Value
                  </label>

                  <div className="input-with-prefix">
                    <span>₹</span>

                    <input
                      type="number"
                      min="0"
                      max="10000000"
                      step="0.01"
                      value={
                        offers.minimumOrderValue ??
                        ""
                      }
                      onChange={(e) =>
                        updateOffer(
                          "minimumOrderValue",
                          e.target.value
                        )
                      }
                      placeholder="Optional"
                    />
                  </div>

                </div>

                <div className="seller-form-field">

                  <label>
                    Start Date
                  </label>

                  <input
                    type="date"
                    value={
                      offers.startDate || ""
                    }
                    onChange={(e) =>
                      updateOffer(
                        "startDate",
                        e.target.value
                      )
                    }
                  />

                </div>

                <div className="seller-form-field">

                  <label>
                    End Date
                  </label>

                  <input
                    type="date"
                    value={
                      offers.endDate || ""
                    }
                    onChange={(e) =>
                      updateOffer(
                        "endDate",
                        e.target.value
                      )
                    }
                  />

                </div>

              </div>

              <div className="offer-description-field">

                <label>
                  Offer Description
                </label>

                <textarea
                  rows="3"
                  maxLength={500}
                  value={
                    offers.description || ""
                  }
                  onChange={(e) =>
                    updateOffer(
                      "description",
                      e.target.value
                    )
                  }
                  placeholder="Describe the offer for customers..."
                />

                <span className="character-count">
                  {(offers.description || "").length}
                  /500
                </span>

              </div>

            </div>
          )}

          {saved && offers.enabled && (
            <div className="saved-summary">
              <i className="bi bi-check-circle-fill" />

              <div>
                <strong>
                  Product offer enabled
                </strong>

                <span>
                  {offers.type === "percentage"
                    ? `${offers.discountValue || 0}% discount`
                    : offers.type === "flat"
                    ? `₹${offers.discountValue || 0} discount`
                    : "Offer configured"}
                </span>
              </div>
            </div>
          )}

        </div>

        {/* =================================================
            COUPON
        ================================================== */}

        <div className="offer-card">

          <div className="offer-card-header">

            <div className="offer-card-title">

              <span className="offer-icon">
                <i className="bi bi-ticket-perforated-fill" />
              </span>

              <div>
                <h3>
                  Product Coupon
                </h3>

                <p>
                  Allow customers to apply a coupon to
                  this product.
                </p>
              </div>

            </div>

            <label className="seller-switch">

              <input
                type="checkbox"
                checked={Boolean(coupons.enabled)}
                onChange={(e) =>
                  updateCoupon(
                    "enabled",
                    e.target.checked
                  )
                }
                disabled={saved}
              />

              <span className="seller-switch-slider" />

            </label>

          </div>

          {!saved && coupons.enabled && (
            <div className="offer-card-body">

              <div className="seller-form-grid">

                {/* COUPON CODE */}

                <div className="seller-form-field">

                  <label>
                    Coupon Code
                    <span className="required">
                      *
                    </span>
                  </label>

                  <input
                    type="text"
                    maxLength={30}
                    value={
                      coupons.code || ""
                    }
                    onChange={(e) =>
                      updateCoupon(
                        "code",
                        e.target.value
                          .toUpperCase()
                          .replace(/\s/g, "")
                      )
                    }
                    placeholder="Example: SAVE100"
                    data-field="coupons.code"
                  />

                  <span className="character-count">
                    {(coupons.code || "").length}
                    /30
                  </span>

                  {getError(
                    "coupons.code"
                  ) && (
                    <small className="field-error">
                      {getError(
                        "coupons.code"
                      )}
                    </small>
                  )}

                </div>

                {/* DISCOUNT TYPE */}

                <div className="seller-form-field">

                  <label>
                    Discount Type
                    <span className="required">
                      *
                    </span>
                  </label>

                  <select
                    value={
                      coupons.discountType ||
                      "percentage"
                    }
                    onChange={(e) =>
                      updateCoupon(
                        "discountType",
                        e.target.value
                      )
                    }
                  >
                    <option value="percentage">
                      Percentage
                    </option>

                    <option value="flat">
                      Flat Amount
                    </option>
                  </select>

                </div>

                {/* DISCOUNT VALUE */}

                <div className="seller-form-field">

                  <label>
                    Discount Value
                    <span className="required">
                      *
                    </span>
                  </label>

                  <div className="input-with-prefix">

                    <span>
                      {coupons.discountType ===
                      "flat"
                        ? "₹"
                        : "%"}
                    </span>

                    <input
                      type="number"
                      min="0"
                      max={
                        coupons.discountType ===
                        "flat"
                          ? "1000000"
                          : "100"
                      }
                      step="0.01"
                      value={
                        coupons.discountValue ??
                        ""
                      }
                      onChange={(e) =>
                        updateCoupon(
                          "discountValue",
                          e.target.value
                        )
                      }
                      placeholder="Enter value"
                    />

                  </div>

                  {getError(
                    "coupons.discountValue"
                  ) && (
                    <small className="field-error">
                      {getError(
                        "coupons.discountValue"
                      )}
                    </small>
                  )}

                </div>

                {/* MAX USES */}

                <div className="seller-form-field">

                  <label>
                    Maximum Uses
                  </label>

                  <input
                    type="number"
                    min="1"
                    max="1000000"
                    value={
                      coupons.maximumUses ??
                      ""
                    }
                    onChange={(e) =>
                      updateCoupon(
                        "maximumUses",
                        e.target.value
                      )
                    }
                    placeholder="Unlimited if empty"
                  />

                </div>

                {/* MIN ORDER */}

                <div className="seller-form-field">

                  <label>
                    Minimum Order Value
                  </label>

                  <div className="input-with-prefix">

                    <span>₹</span>

                    <input
                      type="number"
                      min="0"
                      max="10000000"
                      value={
                        coupons.minimumOrderValue ??
                        ""
                      }
                      onChange={(e) =>
                        updateCoupon(
                          "minimumOrderValue",
                          e.target.value
                        )
                      }
                      placeholder="Optional"
                    />

                  </div>

                </div>

                {/* START DATE */}

                <div className="seller-form-field">

                  <label>
                    Start Date
                  </label>

                  <input
                    type="date"
                    value={
                      coupons.startDate || ""
                    }
                    onChange={(e) =>
                      updateCoupon(
                        "startDate",
                        e.target.value
                      )
                    }
                  />

                </div>

                {/* END DATE */}

                <div className="seller-form-field">

                  <label>
                    End Date
                  </label>

                  <input
                    type="date"
                    value={
                      coupons.endDate || ""
                    }
                    onChange={(e) =>
                      updateCoupon(
                        "endDate",
                        e.target.value
                      )
                    }
                  />

                </div>

              </div>

              {/* =================================================
                  REDEEM PERSON
              ================================================= */}

              <div className="redeem-person-section">

                <div className="redeem-person-header">

                  <div>

                    <label>
                      Redeem Person
                      <span className="required">
                        *
                      </span>
                    </label>

                    <p>
                      Enter one or multiple customers
                      who are allowed to redeem this
                      coupon.
                    </p>

                  </div>

                  <span className="redeem-person-limit">
                    {redeemPersons.length}/
                    {MAX_REDEEM_PERSONS}
                  </span>

                </div>

                {redeemPersons.length === 0 && (
                  <div className="redeem-person-empty">

                    <i className="bi bi-person-plus" />

                    <div>
                      <strong>
                        No redeem person added
                      </strong>

                      <span>
                        Add at least one person to
                        activate person-specific
                        redemption.
                      </span>
                    </div>

                  </div>
                )}

                {redeemPersons.map(
                  (person, index) => (
                    <div
                      className="redeem-person-row"
                      key={
                        person.id || index
                      }
                    >

                      <div className="redeem-person-number">
                        {index + 1}
                      </div>

                      {/* PERSON NAME */}

                      <div className="seller-form-field">

                        <label>
                          Person Name
                          <span className="required">
                            *
                          </span>
                        </label>

                        <input
                          type="text"
                          maxLength={100}
                          className={
                            getRedeemPersonError(
                              person.id,
                              "name"
                            )
                              ? "seller-input seller-input-error"
                              : "seller-input"
                          }
                          value={
                            person.name || ""
                          }
                          onChange={(e) =>
                            updateRedeemPerson(
                              person.id,
                              "name",
                              e.target.value
                            )
                          }
                          placeholder="Example: John Smith"
                        />

                        <span className="character-count">
                          {(person.name || "")
                            .length}
                          /100
                        </span>

                        {getRedeemPersonError(
                          person.id,
                          "name"
                        ) && (
                          <small className="field-error">
                            {getRedeemPersonError(
                              person.id,
                              "name"
                            )}
                          </small>
                        )}

                      </div>

                      {/* EMAIL / PHONE / ID */}

                      <div className="seller-form-field">

                        <label>
                          Email / Phone / User ID
                          <span className="required">
                            *
                          </span>
                        </label>

                        <input
                          type="text"
                          maxLength={150}
                          className={
                            getRedeemPersonError(
                              person.id,
                              "contact"
                            )
                              ? "seller-input seller-input-error"
                              : "seller-input"
                          }
                          value={
                            person.contact ||
                            ""
                          }
                          onChange={(e) =>
                            updateRedeemPerson(
                              person.id,
                              "contact",
                              e.target.value
                            )
                          }
                          placeholder="email@example.com / 9876543210 / USER001"
                        />

                        <span className="character-count">
                          {(person.contact || "")
                            .length}
                          /150
                        </span>

                        {getRedeemPersonError(
                          person.id,
                          "contact"
                        ) && (
                          <small className="field-error">
                            {getRedeemPersonError(
                              person.id,
                              "contact"
                            )}
                          </small>
                        )}

                      </div>

                      {/* REMOVE */}

                      <button
                        type="button"
                        className="remove-redeem-person-btn"
                        onClick={() =>
                          removeRedeemPerson(
                            person.id
                          )
                        }
                        title="Remove person"
                      >
                        <i className="bi bi-trash3" />
                      </button>

                    </div>
                  )
                )}

                {getError(
                  "coupons.redeemPersons"
                ) && (
                  <div className="redeem-person-main-error">
                    <i className="bi bi-exclamation-circle" />

                    {getError(
                      "coupons.redeemPersons"
                    )}
                  </div>
                )}

                <div className="redeem-person-footer">

                  <button
                    type="button"
                    className="add-redeem-person-btn"
                    onClick={addRedeemPerson}
                    disabled={
                      redeemPersons.length >=
                      MAX_REDEEM_PERSONS
                    }
                  >
                    <i className="bi bi-plus-lg" />

                    {redeemPersons.length >=
                    MAX_REDEEM_PERSONS
                      ? `Maximum ${MAX_REDEEM_PERSONS} Persons`
                      : "Add Redeem Person"}
                  </button>

                  <span>
                    You can add up to{" "}
                    <strong>
                      {MAX_REDEEM_PERSONS}
                    </strong>{" "}
                    people.
                  </span>

                </div>

              </div>

              {/* COUPON OPTIONS */}

              <div className="coupon-options">

                <label className="checkbox-option">

                  <input
                    type="checkbox"
                    checked={Boolean(
                      coupons.firstOrderOnly
                    )}
                    onChange={(e) =>
                      updateCoupon(
                        "firstOrderOnly",
                        e.target.checked
                      )
                    }
                  />

                  <span>
                    First order customers only
                  </span>

                </label>

                <label className="checkbox-option">

                  <input
                    type="checkbox"
                    checked={Boolean(
                      coupons.newCustomersOnly
                    )}
                    onChange={(e) =>
                      updateCoupon(
                        "newCustomersOnly",
                        e.target.checked
                      )
                    }
                  />

                  <span>
                    New customers only
                  </span>

                </label>

              </div>

            </div>
          )}

          {saved && coupons.enabled && (
            <div className="saved-summary">

              <i className="bi bi-check-circle-fill" />

              <div>

                <strong>
                  Product coupon configured
                </strong>

                <span>
                  Code:{" "}
                  {coupons.code || "Not set"}{" "}
                  ·{" "}
                  {redeemPersons.length} redeem{" "}
                  {redeemPersons.length === 1
                    ? "person"
                    : "persons"}
                </span>

              </div>

            </div>
          )}

        </div>

        {/* =================================================
            REWARD COINS
        ================================================== */}

        <div className="offer-card">

          <div className="offer-card-header">

            <div className="offer-card-title">

              <span className="offer-icon coin-icon">
                <i className="bi bi-coin" />
              </span>

              <div>
                <h3>
                  Reward Coins
                </h3>

                <p>
                  Give customers reward coins when
                  purchasing this product.
                </p>
              </div>

            </div>

            <label className="seller-switch">

              <input
                type="checkbox"
                checked={Boolean(
                  rewardCoins.enabled
                )}
                onChange={(e) =>
                  updateCoins(
                    "enabled",
                    e.target.checked
                  )
                }
                disabled={saved}
              />

              <span className="seller-switch-slider" />

            </label>

          </div>

          {!saved && rewardCoins.enabled && (
            <div className="offer-card-body">

              <div className="seller-form-grid">

                <div className="seller-form-field">

                  <label>
                    Reward Coins
                    <span className="required">
                      *
                    </span>
                  </label>

                  <input
                    type="number"
                    min="0"
                    max="1000000"
                    step="1"
                    value={
                      rewardCoins.amount ?? ""
                    }
                    onChange={(e) =>
                      updateCoins(
                        "amount",
                        e.target.value
                      )
                    }
                    placeholder="Example: 20"
                    data-field="rewardCoins.amount"
                  />

                  {getError(
                    "rewardCoins.amount"
                  ) && (
                    <small className="field-error">
                      {getError(
                        "rewardCoins.amount"
                      )}
                    </small>
                  )}

                </div>

                <div className="seller-form-field">

                  <label>
                    Coin Value
                  </label>

                  <div className="input-with-prefix">

                    <span>₹</span>

                    <input
                      type="number"
                      min="0"
                      max="100000"
                      step="0.01"
                      value={
                        rewardCoins.coinValue ??
                        ""
                      }
                      onChange={(e) =>
                        updateCoins(
                          "coinValue",
                          e.target.value
                        )
                      }
                      placeholder="Value per coin"
                    />

                  </div>

                </div>

                <div className="seller-form-field">

                  <label>
                    Maximum Coins Redeemable
                  </label>

                  <input
                    type="number"
                    min="0"
                    max="1000000"
                    step="1"
                    value={
                      rewardCoins.maximumRedeemable ??
                      ""
                    }
                    onChange={(e) =>
                      updateCoins(
                        "maximumRedeemable",
                        e.target.value
                      )
                    }
                    placeholder="Optional"
                  />

                </div>

              </div>

              <div className="reward-info">

                <i className="bi bi-info-circle-fill" />

                <p>
                  Customers can earn these coins after
                  successfully completing their purchase.
                </p>

              </div>

            </div>
          )}

          {saved && rewardCoins.enabled && (
            <div className="saved-summary">

              <i className="bi bi-check-circle-fill" />

              <div>
                <strong>
                  Reward coins enabled
                </strong>

                <span>
                  {rewardCoins.amount || 0} coins
                  configured.
                </span>
              </div>

            </div>
          )}

        </div>

      </div>

      {/* =====================================================
          BOTTOM SAVE / EDIT
      ===================================================== */}

      <div className="offers-bottom-actions">

        {saved ? (
          <button
            type="button"
            className="offers-edit-btn"
            onClick={handleEdit}
          >
            <i className="bi bi-pencil-square" />
            Edit
          </button>
        ) : (
          <button
            type="button"
            className="offers-save-btn"
            onClick={handleSave}
          >
            <i className="bi bi-check2-circle" />
            Save Offers &amp; Coupons
          </button>
        )}

      </div>

    </section>
  );
};

export default OffersCouponsCoins;