import React, { useMemo } from "react";
import { Link } from "react-router-dom";

import "bootstrap-icons/font/bootstrap-icons.css";

import { useAuth } from "../../contexts/AuthContext";
import { useCart } from "../../contexts/CartContext";
import { useWishlist } from "../../contexts/WishlistContext";
import { useOrders } from "../../contexts/OrderContext";

import { getGuestProfile } from "../../utils/checkout/checkoutStorage";

import "../../styles/profile/AccountSummary.css";


/* =========================================================
   HELPERS
========================================================= */

const toNumber = (value) => {
  const number = Number(value);

  return Number.isFinite(number) ? number : 0;
};


const normalizeStatus = (status) => {
  return String(status || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
};


const getOrderTotal = (order) => {
  return (
    order?.pricing?.total ??
    order?.pricing?.grandTotal ??
    order?.grandTotal ??
    order?.total ??
    order?.amount ??
    0
  );
};


const isPaidOrder = (order) => {
  const paymentStatus = normalizeStatus(
    order?.paymentStatus
  );

  const paymentStatusNested = normalizeStatus(
    order?.payment?.status
  );

  const paidStatuses = [
    "paid",
    "success",
    "successful",
    "completed",
  ];

  return (
    paidStatuses.includes(paymentStatus) ||
    paidStatuses.includes(paymentStatusNested)
  );
};


/* =========================================================
   COMPONENT
========================================================= */

const AccountSummary = () => {

  const {
    user,
    isLoggedIn,
  } = useAuth();


  const {
    cartCount = 0,
  } = useCart();


  const {
    wishlistCount = 0,
  } = useWishlist();


  const {
    orders = [],
  } = useOrders();


  /* =======================================================
     PROFILE
  ======================================================= */

  const guestProfile = useMemo(() => {
    if (isLoggedIn) {
      return null;
    }

    try {
      return getGuestProfile() || {};
    } catch (error) {
      console.error(
        "Unable to load guest profile:",
        error
      );

      return {};
    }
  }, [isLoggedIn]);


  const profile = isLoggedIn
    ? user || {}
    : guestProfile || {};


  /* =======================================================
     CUSTOMER NAME
  ======================================================= */

  const customerName =
    profile?.name ||
    profile?.fullName ||
    profile?.username ||
    "Guest User";


  /* =======================================================
     MEMBER SINCE
  ======================================================= */

  const memberSince = useMemo(() => {

    const dateValue =
      profile?.createdAt ||
      profile?.registeredAt ||
      profile?.updatedAt;

    if (!dateValue) {
      return "Recently";
    }

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
      return "Recently";
    }

    return date.toLocaleDateString(
      "en-IN",
      {
        month: "short",
        year: "numeric",
      }
    );

  }, [
    profile?.createdAt,
    profile?.registeredAt,
    profile?.updatedAt,
  ]);


  /* =======================================================
     ORDER STATISTICS
  ======================================================= */

  const stats = useMemo(() => {

    const safeOrders =
      Array.isArray(orders)
        ? orders
        : [];


    /* -----------------------------------------------------
       DELIVERED
    ----------------------------------------------------- */

    const delivered =
      safeOrders.filter((order) => {

        const status =
          normalizeStatus(
            order?.status
          );

        return [
          "delivered",
          "completed",
        ].includes(status);

      }).length;


    /* -----------------------------------------------------
       PENDING / ACTIVE
    ----------------------------------------------------- */

    const pending =
      safeOrders.filter((order) => {

        const status =
          normalizeStatus(
            order?.status
          );

        return [
          "pending",
          "placed",
          "confirmed",
          "processing",
          "packed",
          "shipped",
          "out_for_delivery",
        ].includes(status);

      }).length;


    /* -----------------------------------------------------
       TOTAL SPENT
    ----------------------------------------------------- */

    const spent =
      safeOrders
        .filter(isPaidOrder)
        .reduce(
          (sum, order) => {

            return (
              sum +
              toNumber(
                getOrderTotal(order)
              )
            );

          },
          0
        );


    return {
      totalOrders:
        safeOrders.length,

      delivered,

      pending,

      spent,
    };

  }, [orders]);


  /* =======================================================
     FORMAT SPENT
  ======================================================= */

  const formattedSpent =
    stats.spent.toLocaleString(
      "en-IN",
      {
        minimumFractionDigits:
          stats.spent % 1 !== 0
            ? 2
            : 0,

        maximumFractionDigits: 2,
      }
    );


  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <section className="account-summary-card">

      {/* =================================================
          HEADER
      ================================================= */}

      <div className="summary-header">

        <div className="summary-user">

          <span className="summary-tag">
            ACCOUNT OVERVIEW
          </span>

          <h2>
            {customerName}
          </h2>

          <p>
            Member since{" "}
            <strong>
              {memberSince}
            </strong>
          </p>

        </div>


        {/* AVATAR */}

        <div className="summary-avatar">

          {profile?.image ? (

            <img
              src={profile.image}
              alt={customerName}
              onError={(event) => {
                event.currentTarget.style.display =
                  "none";
              }}
            />

          ) : (

            <i className="bi bi-person-fill"></i>

          )}

        </div>

      </div>


      {/* =================================================
          STATISTICS
      ================================================= */}

      <div className="stats-grid">

        {/* TOTAL ORDERS */}

        <div className="stat-card">

          <div className="stat-icon">
            <i className="bi bi-bag-check-fill"></i>
          </div>

          <div className="stat-content">

            <span>
              Total Orders
            </span>

            <h3>
              {stats.totalOrders}
            </h3>

            <small>
              All orders
            </small>

          </div>

        </div>


        {/* DELIVERED */}

        <div className="stat-card">

          <div className="stat-icon">
            <i className="bi bi-check-circle-fill"></i>
          </div>

          <div className="stat-content">

            <span>
              Delivered
            </span>

            <h3>
              {stats.delivered}
            </h3>

            <small>
              Successfully delivered
            </small>

          </div>

        </div>


        {/* PENDING */}

        <div className="stat-card">

          <div className="stat-icon">
            <i className="bi bi-clock-fill"></i>
          </div>

          <div className="stat-content">

            <span>
              Pending
            </span>

            <h3>
              {stats.pending}
            </h3>

            <small>
              Active orders
            </small>

          </div>

        </div>


        {/* TOTAL SPENT */}

        <div className="stat-card">

          <div className="stat-icon">
            <i className="bi bi-currency-rupee"></i>
          </div>

          <div className="stat-content">

            <span>
              Total Spent
            </span>

            <h3>
              ₹{formattedSpent}
            </h3>

            <small>
              Paid orders
            </small>

          </div>

        </div>

      </div>


      {/* =================================================
          QUICK LINKS
      ================================================= */}

      <div className="quick-links">

        <div className="quick-links-title">

          <div>

            <span>
              QUICK ACCESS
            </span>

            <h3>
              Manage Your Account
            </h3>

          </div>

          <i className="bi bi-grid-3x3-gap-fill"></i>

        </div>


        {/* ORDERS */}

        <Link
          to="/orders"
          className="quick-link"
        >

          <div className="quick-left">

            <div className="quick-icon">
              <i className="bi bi-box-seam-fill"></i>
            </div>

            <div className="quick-text">

              <strong>
                My Orders
              </strong>

              <small>
                View and manage your orders
              </small>

            </div>

          </div>

          <div className="quick-right">

            <strong>
              {stats.totalOrders}
            </strong>

            <i className="bi bi-chevron-right"></i>

          </div>

        </Link>


        {/* WISHLIST */}

        <Link
          to="/wishlist"
          className="quick-link"
        >

          <div className="quick-left">

            <div className="quick-icon">
              <i className="bi bi-heart-fill"></i>
            </div>

            <div className="quick-text">

              <strong>
                Wishlist
              </strong>

              <small>
                View your saved products
              </small>

            </div>

          </div>

          <div className="quick-right">

            <strong>
              {Number(wishlistCount) || 0}
            </strong>

            <i className="bi bi-chevron-right"></i>

          </div>

        </Link>


        {/* CART */}

        <Link
          to="/cart"
          className="quick-link"
        >

          <div className="quick-left">

            <div className="quick-icon">
              <i className="bi bi-cart3"></i>
            </div>

            <div className="quick-text">

              <strong>
                Shopping Cart
              </strong>

              <small>
                Items currently in your cart
              </small>

            </div>

          </div>

          <div className="quick-right">

            <strong>
              {Number(cartCount) || 0}
            </strong>

            <i className="bi bi-chevron-right"></i>

          </div>

        </Link>

      </div>


      {/* =================================================
          GUEST MESSAGE
      ================================================= */}

      {!isLoggedIn && (

        <div className="guest-message">

          <div className="guest-message-icon">
            <i className="bi bi-shield-lock-fill"></i>
          </div>

          <div className="guest-message-content">

            <span>
              GUEST ACCOUNT
            </span>

            <strong>
              Create your permanent account
            </strong>

            <p>
              Register to securely save your
              profile, orders, addresses and
              wishlist across devices.
            </p>

          </div>

          <Link
            to="/register"
            className="guest-register-btn"
          >
            <i className="bi bi-person-plus-fill"></i>

            Register

          </Link>

        </div>

      )}

    </section>
  );
};


export default AccountSummary;