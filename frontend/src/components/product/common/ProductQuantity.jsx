import React from "react";
import "../../../styles/product/ProductQuantity.css";

const ProductQuantity = ({
  quantity,
  min = 1,
  max = 10,
  onChange,
}) => {
  const safeMin = Math.max(1, Number(min) || 1);
  const safeMax = Math.max(safeMin, Number(max) || 10);

  const currentQuantity =
    quantity === "" ? safeMin : Number(quantity) || safeMin;

  /* =========================
     DECREASE
  ========================= */

  const handleDecrease = () => {
    if (currentQuantity <= safeMin) return;
    onChange(currentQuantity - 1);
  };

  /* =========================
     INCREASE
  ========================= */

  const handleIncrease = () => {
    if (currentQuantity >= safeMax) return;
    onChange(currentQuantity + 1);
  };

  /* =========================
     INPUT CHANGE
  ========================= */

  const handleInputChange = (e) => {
    const value = e.target.value;

    if (value === "") {
      onChange("");
      return;
    }

    const qty = parseInt(value, 10);

    if (Number.isNaN(qty)) return;

    onChange(Math.min(Math.max(qty, safeMin), safeMax));
  };

  /* =========================
     INPUT BLUR
  ========================= */

  const handleBlur = () => {
    if (quantity === "") {
      onChange(safeMin);
    }
  };

  return (
    <div className="product-quantity-wrapper">
      <span className="product-quantity-label">
        Quantity
      </span>

      <div className="product-quantity-control">
        <button
          type="button"
          className="quantity-button quantity-minus"
          onClick={handleDecrease}
          disabled={currentQuantity <= safeMin}
        >
          −
        </button>

        <input
          type="number"
          className="quantity-input"
          value={quantity === "" ? "" : currentQuantity}
          min={safeMin}
          max={safeMax}
          onChange={handleInputChange}
          onBlur={handleBlur}
        />

        <button
          type="button"
          className="quantity-button quantity-plus"
          onClick={handleIncrease}
          disabled={currentQuantity >= safeMax}
        >
          +
        </button>
      </div>

      <span className="product-quantity-limit">
        Maximum {safeMax} per order
      </span>
    </div>
  );
};

export default ProductQuantity;