import React, { useMemo } from "react";
import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/checkout/OrderReview.css";

const PLACEHOLDER_IMAGE = "/images/product-placeholder.png";

/* =====================================================
   HELPERS
===================================================== */

const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const formatPrice = (value) => {
  return Math.max(0, toNumber(value)).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const getProductId = (product, index) =>
  String(
    product?.id ||
      product?._id ||
      product?.productId ||
      `product-${index}`
  );

const getProductImage = (product) =>
  product?.image ||
  product?.mainImage ||
  product?.productImage ||
  product?.thumbnail ||
  PLACEHOLDER_IMAGE;

const getProductName = (product) =>
  product?.name ||
  product?.productName ||
  product?.title ||
  "Product";

const getProductPrice = (product) =>
  toNumber(
    product?.price ??
      product?.sellingPrice ??
      product?.salePrice ??
      product?.finalPrice ??
      0
  );

const getProductQuantity = (product) => {
  const quantity = toNumber(product?.quantity);
  return quantity > 0 ? quantity : 1;
};

const getProductVariant = (product) =>
  String(
    product?.variant ||
      product?.size ||
      product?.selectedSize ||
      ""
  ).trim();

const getProductTotal = (product) =>
  getProductPrice(product) * getProductQuantity(product);

const getVerificationLabel = (customer) => {
  const method = String(
    customer?.verificationMethod ||
      customer?.verificationType ||
      customer?.type ||
      ""
  ).toLowerCase();

  switch (method) {
    case "account":
    case "user":
    case "logged-in":
      return "Account Verified";

    case "email":
      return "Email Verified";

    case "sms":
      return "SMS Verified";

    case "whatsapp":
      return "WhatsApp Verified";

    case "telegram":
      return "Telegram Verified";

    default:
      return "Verified";
  }
};

const getDeliveryIcon = (delivery) => {
  if (delivery?.icon) {
    return delivery.icon;
  }

  switch (delivery?.id) {
    case "express":
      return "bi bi-lightning-charge-fill";

    case "same-day":
      return "bi bi-bicycle";

    default:
      return "bi bi-truck";
  }
};

const getPaymentIcon = (payment) => {
  if (payment?.icon) {
    return payment.icon;
  }

  switch (payment?.id) {
    case "upi":
      return "bi bi-phone";

    case "card":
      return "bi bi-credit-card-2-front";

    case "netbanking":
      return "bi bi-bank";

    case "cod":
      return "bi bi-cash-stack";

    default:
      return "bi bi-wallet2";
  }
};

const getCustomerName = (customer) =>
  customer?.name ||
  customer?.fullName ||
  customer?.username ||
  "Customer";

const getCustomerEmail = (customer) =>
  customer?.email ||
  customer?.emailAddress ||
  "Not provided";

const getCustomerPhone = (customer) =>
  customer?.phone ||
  customer?.mobile ||
  customer?.phoneNumber ||
  "Not provided";

/* =====================================================
   COMPONENT
===================================================== */

const OrderReview = ({
  customer = null,
  address = null,
  delivery = null,
  payment = null,
  products = [],

  subtotal = 0,
  deliveryCharge = 0,
  discount = 0,
  couponDiscount = 0,
  total = 0,

  onEditAddress,
  onEditDelivery,
  onEditPayment,
  onPlaceOrder,

  placingOrder = false,
}) => {
  /* ===================================================
     PRODUCTS
  =================================================== */

  const safeProducts = useMemo(() => {
    return Array.isArray(products) ? products : [];
  }, [products]);

  const itemCount = useMemo(() => {
    return safeProducts.reduce(
      (count, product) =>
        count + getProductQuantity(product),
      0
    );
  }, [safeProducts]);

  /* ===================================================
     PRICE
  =================================================== */

  const numericSubtotal = Math.max(
    0,
    toNumber(subtotal)
  );

  const numericDelivery = Math.max(
    0,
    toNumber(delivery?.price ?? deliveryCharge)
  );

  const numericDiscount = Math.max(
    0,
    toNumber(discount)
  );

  const numericCoupon = Math.max(
    0,
    toNumber(couponDiscount)
  );

  const calculatedTotal = Math.max(
    0,
    numericSubtotal +
      numericDelivery -
      numericDiscount -
      numericCoupon
  );

  const finalTotal =
    toNumber(total) > 0
      ? toNumber(total)
      : calculatedTotal;

  /* ===================================================
     CUSTOMER
  =================================================== */

  const customerName =
    getCustomerName(customer);

  const customerEmail =
    getCustomerEmail(customer);

  const customerPhone =
    getCustomerPhone(customer);

  /* ===================================================
     VALIDATION
  =================================================== */

  const hasCustomer =
    Boolean(
      customerName &&
        customerName !== "Customer"
    );

  const hasAddress =
    Boolean(
      address?.address &&
        address?.city &&
        address?.state &&
        /^\d{6}$/.test(
          String(address?.pincode || "")
        )
    );

  const hasDelivery =
    Boolean(delivery?.id);

  const hasPayment =
    Boolean(payment?.id);

  const canPlaceOrder =
    safeProducts.length > 0 &&
    hasCustomer &&
    hasAddress &&
    hasDelivery &&
    hasPayment &&
    typeof onPlaceOrder === "function" &&
    !placingOrder;

  /* ===================================================
     IMAGE ERROR
  =================================================== */

  const handleImageError = (event) => {
    if (
      event.currentTarget.src.includes(
        "product-placeholder.png"
      )
    ) {
      return;
    }

    event.currentTarget.src =
      PLACEHOLDER_IMAGE;
  };

  /* ===================================================
     RENDER
  =================================================== */

  return (
    <section
      className="order-review"
      aria-labelledby="order-review-title"
    >
      {/* =================================================
          HEADER
      ================================================= */}

      <header className="order-review-header">
        <div className="order-review-heading">
          <span className="checkout-section-label">
            STEP 5
          </span>

          <h2 id="order-review-title">
            Review Your Order
          </h2>

          <p>
            Check all your order details before
            placing the order.
          </p>
        </div>

        <div
          className="order-review-icon"
          aria-hidden="true"
        >
          <i className="bi bi-clipboard-check" />
        </div>
      </header>

      {/* =================================================
          CUSTOMER
      ================================================= */}

      <article className="review-card">
        <div className="review-card-header">
          <div className="review-card-title">
            <span className="review-card-icon">
              <i className="bi bi-person-fill" />
            </span>

            <h3>Customer Information</h3>
          </div>

          <span className="review-verified">
            <i className="bi bi-check-circle-fill" />
            {getVerificationLabel(customer)}
          </span>
        </div>

        <div className="review-info-grid">
          <div className="review-info-item">
            <span>Name</span>
            <strong>{customerName}</strong>
          </div>

          <div className="review-info-item">
            <span>Email</span>
            <strong>{customerEmail}</strong>
          </div>

          <div className="review-info-item">
            <span>Phone</span>
            <strong>{customerPhone}</strong>
          </div>
        </div>
      </article>

      {/* =================================================
          ADDRESS
      ================================================= */}

      <article className="review-card">
        <div className="review-card-header">
          <div className="review-card-title">
            <span className="review-card-icon">
              <i className="bi bi-geo-alt-fill" />
            </span>

            <h3>Delivery Address</h3>
          </div>

          {typeof onEditAddress ===
            "function" && (
            <button
              type="button"
              className="review-edit-button"
              onClick={onEditAddress}
              disabled={placingOrder}
            >
              <i className="bi bi-pencil" />
              Edit
            </button>
          )}
        </div>

        {address ? (
          <div className="review-address">
            <div className="review-address-type">
              <i
                className={
                  address.addressType === "work"
                    ? "bi bi-building-fill"
                    : "bi bi-house-door-fill"
                }
              />

              <strong>
                {address.addressType === "work"
                  ? "Work"
                  : "Home"}
              </strong>
            </div>

            <strong className="review-address-name">
              {customerName}
            </strong>

            {address.address && (
              <p>{address.address}</p>
            )}

            {address.apartment && (
              <p>{address.apartment}</p>
            )}

            {(address.city ||
              address.state ||
              address.pincode) && (
              <p>
                {address.city}
                {address.city &&
                  address.state &&
                  ", "}
                {address.state}
                {address.pincode &&
                  ` - ${address.pincode}`}
              </p>
            )}

            {address.landmark && (
              <p className="review-landmark">
                <i className="bi bi-signpost-2" />
                <span>
                  Landmark: {address.landmark}
                </span>
              </p>
            )}
          </div>
        ) : (
          <div className="review-empty-state">
            <i className="bi bi-geo-alt" />
            <span>No delivery address added.</span>
          </div>
        )}
      </article>

      {/* =================================================
          PRODUCTS
      ================================================= */}

      <article className="review-card">
        <div className="review-card-header">
          <div className="review-card-title">
            <span className="review-card-icon">
              <i className="bi bi-bag-check-fill" />
            </span>

            <h3>Products</h3>
          </div>

          <span className="review-item-count">
            {itemCount}{" "}
            {itemCount === 1 ? "Item" : "Items"}
          </span>
        </div>

        {safeProducts.length === 0 ? (
          <div className="empty-products">
            <i className="bi bi-cart-x" />
            <strong>No products found</strong>
            <p>
              Your cart does not contain any products.
            </p>
          </div>
        ) : (
          <div className="review-products">
            {safeProducts.map(
              (product, index) => {
                const quantity =
                  getProductQuantity(product);

                const productPrice =
                  getProductPrice(product);

                const productTotal =
                  getProductTotal(product);

                const productName =
                  getProductName(product);

                const variant =
                  getProductVariant(product);

                return (
                  <div
                    className="review-product"
                    key={getProductId(
                      product,
                      index
                    )}
                  >
                    <div className="review-product-image">
                      <img
                        src={getProductImage(
                          product
                        )}
                        alt={productName}
                        onError={
                          handleImageError
                        }
                      />

                      <span className="product-quantity">
                        {quantity}
                      </span>
                    </div>

                    <div className="review-product-info">
                      <h4>{productName}</h4>

                      {variant && (
                        <span className="product-variant">
                          {variant}
                        </span>
                      )}

                      <p>
                        ₹
                        {formatPrice(
                          productPrice
                        )}{" "}
                        × {quantity}
                      </p>
                    </div>

                    <strong className="review-product-total">
                      ₹
                      {formatPrice(
                        productTotal
                      )}
                    </strong>
                  </div>
                );
              }
            )}
          </div>
        )}
      </article>

      {/* =================================================
          DELIVERY
      ================================================= */}

      <article className="review-card">
        <div className="review-card-header">
          <div className="review-card-title">
            <span className="review-card-icon">
              <i className="bi bi-truck" />
            </span>

            <h3>Delivery Method</h3>
          </div>

          {typeof onEditDelivery ===
            "function" && (
            <button
              type="button"
              className="review-edit-button"
              onClick={onEditDelivery}
              disabled={placingOrder}
            >
              <i className="bi bi-pencil" />
              Edit
            </button>
          )}
        </div>

        {delivery ? (
          <div className="review-delivery">
            <div className="review-delivery-main">
              <span className="review-delivery-icon">
                <i
                  className={getDeliveryIcon(
                    delivery
                  )}
                />
              </span>

              <div>
                <strong>
                  {delivery.title ||
                    "Standard Delivery"}
                </strong>

                {delivery.description && (
                  <p>
                    {delivery.description}
                  </p>
                )}

                {delivery.estimatedTime && (
                  <small>
                    <i className="bi bi-clock" />
                    {delivery.estimatedTime}
                  </small>
                )}
              </div>
            </div>

            <strong
              className={
                numericDelivery === 0
                  ? "delivery-free"
                  : "delivery-price"
              }
            >
              {numericDelivery === 0
                ? "FREE"
                : `₹${formatPrice(
                    numericDelivery
                  )}`}
            </strong>
          </div>
        ) : (
          <div className="review-empty-state">
            <i className="bi bi-truck" />
            <span>
              No delivery method selected.
            </span>
          </div>
        )}
      </article>

      {/* =================================================
          PAYMENT
      ================================================= */}

      <article className="review-card">
        <div className="review-card-header">
          <div className="review-card-title">
            <span className="review-card-icon">
              <i className="bi bi-wallet2" />
            </span>

            <h3>Payment Method</h3>
          </div>

          {typeof onEditPayment ===
            "function" && (
            <button
              type="button"
              className="review-edit-button"
              onClick={onEditPayment}
              disabled={placingOrder}
            >
              <i className="bi bi-pencil" />
              Edit
            </button>
          )}
        </div>

        {payment ? (
          <div className="payment-review">
            <span className="payment-review-icon">
              <i
                className={getPaymentIcon(
                  payment
                )}
              />
            </span>

            <div>
              <strong>
                {payment.title ||
                  "Payment Method"}
              </strong>

              {payment.description && (
                <p>
                  {payment.description}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="review-empty-state">
            <i className="bi bi-wallet2" />
            <span>
              No payment method selected.
            </span>
          </div>
        )}
      </article>

      {/* =================================================
          PRICE DETAILS
      ================================================= */}

      <article className="review-card price-card">
        <div className="review-card-header">
          <div className="review-card-title">
            <span className="review-card-icon">
              <i className="bi bi-receipt" />
            </span>

            <h3>Price Details</h3>
          </div>
        </div>

        <div className="price-details">
          <div className="price-row">
            <span>Subtotal</span>
            <strong>
              ₹{formatPrice(numericSubtotal)}
            </strong>
          </div>

          {numericDiscount > 0 && (
            <div className="price-row discount-row">
              <span>Discount</span>
              <strong>
                -₹{formatPrice(
                  numericDiscount
                )}
              </strong>
            </div>
          )}

          {numericCoupon > 0 && (
            <div className="price-row discount-row">
              <span>Coupon Discount</span>
              <strong>
                -₹{formatPrice(
                  numericCoupon
                )}
              </strong>
            </div>
          )}

          <div className="price-row">
            <span>Delivery Charges</span>

            <strong
              className={
                numericDelivery === 0
                  ? "delivery-free"
                  : ""
              }
            >
              {numericDelivery === 0
                ? "FREE"
                : `₹${formatPrice(
                    numericDelivery
                  )}`}
            </strong>
          </div>

          <div className="price-divider" />

          <div className="price-row final-total">
            <span>Total Amount</span>

            <strong>
              ₹{formatPrice(finalTotal)}
            </strong>
          </div>

          <div className="price-tax-note">
            <i className="bi bi-info-circle" />
            <span>
              Final amount includes applicable
              delivery charges and discounts.
            </span>
          </div>
        </div>
      </article>

      {/* =================================================
          PLACE ORDER
      ================================================= */}

      <div className="place-order-section">
        <div className="place-order-security">
          <span className="security-icon">
            <i className="bi bi-shield-check" />
          </span>

          <div>
            <strong>Secure Checkout</strong>

            <p>
              Your order information is securely
              protected.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="place-order-button"
          onClick={onPlaceOrder}
          disabled={!canPlaceOrder}
        >
          {placingOrder ? (
            <>
              <span
                className="order-spinner"
                aria-hidden="true"
              />
              <span>
                Placing Order...
              </span>
            </>
          ) : (
            <>
              <span>
                Place Order
              </span>

              <strong>
                ₹{formatPrice(finalTotal)}
              </strong>

              <i className="bi bi-arrow-right" />
            </>
          )}
        </button>

        {!canPlaceOrder &&
          !placingOrder && (
            <div className="place-order-warning">
              <i className="bi bi-exclamation-circle" />

              <span>
                Complete all checkout steps
                before placing the order.
              </span>
            </div>
          )}
      </div>
    </section>
  );
};

export default OrderReview;