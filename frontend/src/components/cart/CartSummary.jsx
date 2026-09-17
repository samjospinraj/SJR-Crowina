import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import "../../styles/cart/CartSummary.css";

const CartSummary = ({
  cartItems = [],
  subtotal = 0,
  deliveryCharge = 0,
}) => {
  /* ============================================================
     SAFE VALUES
  ============================================================ */

  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  const safeDelivery = Math.max(0, Number(deliveryCharge) || 0);

  /* ============================================================
     ITEM COUNT
  ============================================================ */

  const itemCount = useMemo(() => {
    return cartItems.reduce(
      (total, item) => total + (Number(item.quantity) || 0),
      0
    );
  }, [cartItems]);

  const isEmpty = cartItems.length === 0;

  /* ============================================================
     COUPON
  ============================================================ */

  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponMessage, setCouponMessage] = useState("");
  const [couponApplied, setCouponApplied] = useState(false);

  /* ============================================================
     GIFT CARD
  ============================================================ */

  const [giftCode, setGiftCode] = useState("");
  const [giftDiscount, setGiftDiscount] = useState(0);
  const [giftMessage, setGiftMessage] = useState("");
  const [giftApplied, setGiftApplied] = useState(false);

  /* ============================================================
     RESET WHEN CART EMPTY
  ============================================================ */

  useEffect(() => {
    if (isEmpty) {
      setCouponCode("");
      setCouponDiscount(0);
      setCouponMessage("");
      setCouponApplied(false);

      setGiftCode("");
      setGiftDiscount(0);
      setGiftMessage("");
      setGiftApplied(false);
    }
  }, [isEmpty]);

  /* ============================================================
     APPLY COUPON
  ============================================================ */

  const handleApplyCoupon = () => {
    const code = couponCode.trim().toUpperCase();

    if (!code) {
      setCouponMessage("Please enter coupon code.");
      return;
    }

    if (couponApplied) return;

    let value = 0;

    if (code === "CROWN10") {
      value = 10;
    } else if (code === "SAVE50") {
      if (safeSubtotal < 300) {
        setCouponMessage("Minimum ₹300 required.");
        return;
      }
      value = 50;
    } else if (code === "SJR20") {
      if (safeSubtotal < 500) {
        setCouponMessage("Minimum ₹500 required.");
        return;
      }
      value = Math.round(safeSubtotal * 0.2);
    } else {
      setCouponMessage("Invalid coupon.");
      return;
    }

    setCouponDiscount(Math.min(value, safeSubtotal));
    setCouponApplied(true);
    setCouponMessage("Coupon applied successfully.");
  };

  const removeCoupon = () => {
    setCouponCode("");
    setCouponDiscount(0);
    setCouponApplied(false);
    setCouponMessage("");
  };

  /* ============================================================
     APPLY GIFT CARD
  ============================================================ */

  const handleApplyGift = () => {
    const code = giftCode.trim().toUpperCase();

    if (!code) {
      setGiftMessage("Please enter gift card.");
      return;
    }

    if (giftApplied) return;

    let value = 0;

    if (code === "GIFT100") value = 100;
    else if (code === "GIFT250") value = 250;
    else {
      setGiftMessage("Invalid gift card.");
      return;
    }

    setGiftDiscount(Math.min(value, safeSubtotal));
    setGiftApplied(true);
    setGiftMessage("Gift card applied.");
  };

  const removeGift = () => {
    setGiftCode("");
    setGiftDiscount(0);
    setGiftApplied(false);
    setGiftMessage("");
  };

  /* ============================================================
     FINAL TOTAL
  ============================================================ */

  const finalTotal = useMemo(() => {
    return Math.max(
      0,
      safeSubtotal +
        safeDelivery -
        couponDiscount -
        giftDiscount
    );
  }, [
    safeSubtotal,
    safeDelivery,
    couponDiscount,
    giftDiscount,
  ]);

  /* ============================================================
     RENDER
  ============================================================ */

  return (
    <aside className="cart-summary">
      <div className="cart-summary-header">
        <h2>Order Summary</h2>
        <span>
          {itemCount} {itemCount === 1 ? "item" : "items"}
        </span>
      </div>

      {/* COUPON */}

      <div className="cart-discount-box">
        <div className="cart-discount-title">
          <span>🏷️</span>
          <strong>Coupon</strong>
        </div>

        <div className="cart-code-row">
          <input
            type="text"
            placeholder="Coupon code"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value)}
            disabled={couponApplied || isEmpty}
          />

          {!couponApplied ? (
            <button
              type="button"
              onClick={handleApplyCoupon}
              disabled={isEmpty}
            >
              APPLY
            </button>
          ) : (
            <button
              type="button"
              className="remove-code-button"
              onClick={removeCoupon}
            >
              REMOVE
            </button>
          )}
        </div>

        {couponMessage && (
          <small className={couponApplied ? "code-success" : "code-error"}>
            {couponMessage}
          </small>
        )}

        {!couponApplied && !isEmpty && (
          <div className="coupon-hint">
            CROWN10 • SAVE50 • SJR20
          </div>
        )}
      </div>

      {/* GIFT CARD */}

      <div className="cart-discount-box">
        <div className="cart-discount-title">
          <span>🎁</span>
          <strong>Gift Card</strong>
        </div>

        <div className="cart-code-row">
          <input
            type="text"
            placeholder="Gift card"
            value={giftCode}
            onChange={(e) => setGiftCode(e.target.value)}
            disabled={giftApplied || isEmpty}
          />

          {!giftApplied ? (
            <button
              type="button"
              onClick={handleApplyGift}
              disabled={isEmpty}
            >
              APPLY
            </button>
          ) : (
            <button
              type="button"
              className="remove-code-button"
              onClick={removeGift}
            >
              REMOVE
            </button>
          )}
        </div>

        {giftMessage && (
          <small className={giftApplied ? "code-success" : "code-error"}>
            {giftMessage}
          </small>
        )}

        {!giftApplied && !isEmpty && (
          <div className="coupon-hint">
            GIFT100 • GIFT250
          </div>
        )}
      </div>

      {/* SUMMARY */}

      <div className="cart-summary-details">
        <div className="cart-summary-row">
          <span>Subtotal</span>
          <strong>₹{safeSubtotal.toFixed(2)}</strong>
        </div>

        <div className="cart-summary-row">
          <span>Delivery</span>
          <strong className={safeDelivery === 0 ? "free" : ""}>
            {safeDelivery === 0
              ? "FREE"
              : `₹${safeDelivery.toFixed(2)}`}
          </strong>
        </div>

        {couponDiscount > 0 && (
          <div className="cart-summary-row discount-row">
            <span>Coupon</span>
            <strong>-₹{couponDiscount.toFixed(2)}</strong>
          </div>
        )}

        {giftDiscount > 0 && (
          <div className="cart-summary-row discount-row">
            <span>Gift Card</span>
            <strong>-₹{giftDiscount.toFixed(2)}</strong>
          </div>
        )}
      </div>

      {/* TOTAL */}

      <div className="cart-summary-total">
        <span>Total</span>
        <strong>₹{finalTotal.toFixed(2)}</strong>
      </div>

      {isEmpty ? (
        <button
          type="button"
          className="cart-checkout-button disabled"
          disabled
        >
          PROCEED TO CHECKOUT
        </button>
      ) : (
        <Link
          to="/checkout"
          className="cart-checkout-button"
        >
          PROCEED TO CHECKOUT
        </Link>
      )}

      <Link
        to="/category"
        className="cart-continue-shopping"
      >
        ← Continue Shopping
      </Link>

      <div className="cart-summary-security">
        <span>🔒</span>
        <div>
          <strong>Secure Checkout</strong>
          <small>Your payment information is protected.</small>
        </div>
      </div>
    </aside>
  );
};

export default CartSummary;