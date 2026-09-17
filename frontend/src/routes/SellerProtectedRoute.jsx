import React from "react";

import {
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";

import {
  useSeller,
} from "../contexts/seller/SellerContext";

import "../styles/seller/auth/SellerProtectedRoute.css";

/* =========================================================
   SELLER PROTECTED ROUTE
   SJR CROWNIA

   AUTHENTICATION RULE

   1. SellerContext loads stored seller session.
   2. While loading -> show loading screen.
   3. No valid seller -> redirect to /seller/login.
   4. Requested URL is saved in location.state.from.
   5. Valid seller -> allow access.
========================================================= */

const SellerProtectedRoute = () => {

  const {
    seller,
    loading,
  } = useSeller();

  const location = useLocation();


  /* =======================================================
     LOADING
  ======================================================= */

  if (loading) {

    return (
      <div className="seller-auth-loading">

        <div className="seller-auth-loading-card">

          {/* LOGO */}

          <div className="seller-auth-loading-logo">

            <div className="seller-auth-loading-logo-icon">
              <i className="bi bi-crown-fill" />
            </div>

            <div className="seller-auth-loading-logo-text">

              <strong>
                SJR
              </strong>

              <span>
                CROWNIA
              </span>

            </div>

          </div>


          {/* SPINNER */}

          <div className="seller-auth-loading-spinner">

            <span />

          </div>


          {/* TITLE */}

          <h2>
            Checking Seller Account
          </h2>


          {/* DESCRIPTION */}

          <p>
            Please wait while we verify
            your seller session...
          </p>


          {/* SECURITY */}

          <div className="seller-auth-loading-security">

            <i className="bi bi-shield-lock-fill" />

            <span>
              Secure Seller Access
            </span>

          </div>

        </div>

      </div>
    );
  }


  /* =======================================================
     AUTHENTICATION CHECK
     
     IMPORTANT:
     
     Do NOT allow access just because the user
     navigated directly to /seller/dashboard.

     A seller object MUST exist.
  ======================================================= */

  const isAuthenticated =
    Boolean(seller);


  /* =======================================================
     NOT LOGGED IN
  ======================================================= */

  if (!isAuthenticated) {

    return (
      <Navigate
        to="/seller/login"
        replace
        state={{
          from: {
            pathname:
              location.pathname,

            search:
              location.search,

            hash:
              location.hash,
          },
        }}
      />
    );
  }


  /* =======================================================
     AUTHENTICATED
  ======================================================= */

  return (
    <Outlet />
  );
};


export default SellerProtectedRoute;