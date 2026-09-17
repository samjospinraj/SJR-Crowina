
"use strict";

import React from "react";

import {
  Routes,
  Route,
} from "react-router-dom";

/* =========================================================
   WISHLIST CONTEXT
========================================================= */

import {
  WishlistProvider,
} from "../contexts/WishlistContext";

/* =========================================================
   ROUTE MODULES
========================================================= */

import PublicRoutes from "./PublicRoutes";
import SellerRoutes from "./SellerRoutes";

/* =========================================================
   SJR CROWNIA
   APP ROUTER

   ROUTE STRUCTURE
   ---------------------------------------------------------

   /seller/*
       │
       └── SellerRoutes
              │
              ├── SellerLogin
              │
              └── SellerProtectedRoute
                     │
                     ├── Dashboard
                     ├── Products
                     ├── Categories
                     └── Other seller pages


   /*
       │
       └── PublicRoutes
              │
              ├── Home
              ├── Products
              ├── Categories
              ├── Cart
              ├── Checkout
              ├── Login
              └── Other public pages


   IMPORTANT
   ---------------------------------------------------------
   Category management does NOT use CategoryProvider.

   Category state is handled by Redux Toolkit.

   Redux Provider is already mounted in main.jsx.

   Seller authentication / permissions continue to use
   SellerContext through SellerProvider in App.jsx.
========================================================= */

const AppRouter = () => {
  return (
    <WishlistProvider>

      <Routes>

        {/* =================================================
            SELLER APPLICATION
        ================================================= */}

        <Route
          path="/seller/*"
          element={
            <SellerRoutes />
          }
        />

        {/* =================================================
            PUBLIC APPLICATION
        ================================================= */}

        <Route
          path="/*"
          element={
            <PublicRoutes />
          }
        />

      </Routes>

    </WishlistProvider>
  );
};

export default AppRouter;