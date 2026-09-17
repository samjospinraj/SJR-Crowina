
"use strict";

import React from "react";

import {
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

/* =========================================================
   SELLER ROUTE PROTECTION
========================================================= */

import SellerProtectedRoute from "./SellerProtectedRoute";

/* =========================================================
   SELLER AUTHENTICATION
========================================================= */

import SellerLogin
  from "../dashboards/seller/auth/pages/SellerLogin";

import SellerLoginOtp
  from "../dashboards/seller/auth/pages/SellerLoginOtp";

import SellerRegister
  from "../dashboards/seller/auth/pages/SellerRegister";

import SellerRegisterOtp
  from "../dashboards/seller/auth/pages/SellerRegisterOtp.jsx";

/* =========================================================
   SELLER LAYOUT
========================================================= */

import SellerLayout
  from "../dashboards/seller/SellerLayout";

/* =========================================================
   SELLER DASHBOARD
========================================================= */

import SellerDashboard
  from "../dashboards/seller/SellerDashboard";

import SellerOverview
  from "../dashboards/seller/overview/SellerOverview";

/* =========================================================
   SELLER PRODUCTS
========================================================= */

import SellerProducts
  from "../dashboards/seller/products/SellerProducts";

import SellerProductDetails
  from "../dashboards/seller/products/SellerProductDetails";

import SellerInventory
  from "../dashboards/seller/products/SellerInventory";

import AddProduct
  from "../dashboards/seller/products/AddProduct";

import EditProduct
  from "../dashboards/seller/products/EditProduct";

/* =========================================================
   SELLER CATEGORIES
========================================================= */

import SellerCategories
  from "../dashboards/seller/category/pages/SellerCategories";

import SellerCategoryDetails
  from "../dashboards/seller/category/pages/SellerCategoryDetails";

import CategoryManagement
  from "../dashboards/seller/category/pages/CategoryManagement";

import CategoryForm
  from "../dashboards/seller/category/pages/CategoryForm";

import SubcategoryForm
  from "../dashboards/seller/category/pages/SubcategoryForm";

import SubSubcategoryForm
  from "../dashboards/seller/category/pages/SubSubcategoryForm";

/* =========================================================
   ERROR
========================================================= */

import NotFound
  from "../pages/errors/NotFound";

/* =========================================================
   SJR CROWNIA
   SELLER ROUTES

   BASE:
   /seller

   PUBLIC SELLER ROUTES:
   ---------------------------------------------------------
   /seller/login
   /seller/login/verify-otp
   /seller/register
   /seller/register/verify-otp

   PROTECTED SELLER ROUTES:
   ---------------------------------------------------------
   /seller
   /seller/dashboard
   /seller/overview
   /seller/products
   /seller/products/add
   /seller/products/edit/:id
   /seller/products/:id
   /seller/inventory
   /seller/categories
   /seller/categories/manage
   /seller/categories/add
   /seller/categories/edit/:categoryId
   /seller/categories/subcategory/add
   /seller/categories/subcategory/edit/:subcategoryId
   /seller/categories/sub-subcategory/add
   /seller/categories/sub-subcategory/edit/:subSubcategoryId

   IMPORTANT
   ---------------------------------------------------------
   CategoryContext is NOT used.

   Category state is handled by Redux Toolkit.

   SellerContext is still used for:
   - Seller authentication
   - Seller information
   - Seller role
   - Seller permissions
   - Admin / Super Admin access
========================================================= */

const SellerRoutes = () => {
  return (
    <Routes>

      {/* =====================================================
          PUBLIC SELLER AUTHENTICATION
      ===================================================== */}

      {/* -----------------------------------------------------
          SELLER LOGIN

          /seller/login
      ----------------------------------------------------- */}

      <Route
        path="login"
        element={
          <SellerLogin />
        }
      />

      {/* -----------------------------------------------------
          SELLER LOGIN OTP

          /seller/login/verify-otp
      ----------------------------------------------------- */}

      <Route
        path="login/verify-otp"
        element={
          <SellerLoginOtp />
        }
      />

      {/* -----------------------------------------------------
          SELLER REGISTER

          /seller/register
      ----------------------------------------------------- */}

      <Route
        path="register"
        element={
          <SellerRegister />
        }
      />

      {/* -----------------------------------------------------
          SELLER REGISTER OTP

          /seller/register/verify-otp
      ----------------------------------------------------- */}

      <Route
        path="register/verify-otp"
        element={
          <SellerRegisterOtp />
        }
      />

      {/* =====================================================
          PROTECTED SELLER APPLICATION
      ===================================================== */}

      <Route
        element={
          <SellerProtectedRoute />
        }
      >

        {/* ===================================================
            SELLER LAYOUT
        =================================================== */}

        <Route
          element={
            <SellerLayout />
          }
        >

          {/* =================================================
              SELLER ROOT

              /seller

              Redirects to:

              /seller/dashboard
          ================================================= */}

          <Route
            index
            element={
              <Navigate
                to="dashboard"
                replace
              />
            }
          />

          {/* =================================================
              DASHBOARD

              /seller/dashboard
          ================================================= */}

          <Route
            path="dashboard"
            element={
              <SellerDashboard />
            }
          />

          {/* =================================================
              OVERVIEW

              /seller/overview
          ================================================= */}

          <Route
            path="overview"
            element={
              <SellerOverview />
            }
          />

          {/* =================================================
              PRODUCTS
          ================================================= */}

          {/* -------------------------------------------------
              Product List

              /seller/products
          ------------------------------------------------- */}

          <Route
            path="products"
            element={
              <SellerProducts />
            }
          />

          {/* -------------------------------------------------
              Add Product

              /seller/products/add
          ------------------------------------------------- */}

          <Route
            path="products/add"
            element={
              <AddProduct />
            }
          />

          {/* -------------------------------------------------
              Edit Product

              /seller/products/edit/:id
          ------------------------------------------------- */}

          <Route
            path="products/edit/:id"
            element={
              <EditProduct />
            }
          />

          {/* -------------------------------------------------
              Product Details

              /seller/products/:id
          ------------------------------------------------- */}

          <Route
            path="products/:id"
            element={
              <SellerProductDetails />
            }
          />

          {/* -------------------------------------------------
              Inventory

              /seller/inventory
          ------------------------------------------------- */}

          <Route
            path="inventory"
            element={
              <SellerInventory />
            }
          />

          {/* =================================================
              CATEGORIES
          ================================================= */}

          {/* -------------------------------------------------
              Category List

              /seller/categories
          ------------------------------------------------- */}

          <Route
            path="categories"
            element={
              <SellerCategories />
            }
          />

          {/* -------------------------------------------------
              Category Details

              /seller/categories/details/category/:categoryId
          ------------------------------------------------- */}

          <Route
            path="categories/details/category/:categoryId"
            element={
              <SellerCategoryDetails
                type="category"
              />
            }
          />

          {/* -------------------------------------------------
              Subcategory Details

              /seller/categories/details/subcategory/:categoryId
          ------------------------------------------------- */}

          <Route
            path="categories/details/subcategory/:categoryId"
            element={
              <SellerCategoryDetails
                type="subcategory"
              />
            }
          />

          {/* -------------------------------------------------
              Sub-subcategory Details

              /seller/categories/details/sub-subcategory/:categoryId
          ------------------------------------------------- */}

          <Route
            path="categories/details/sub-subcategory/:categoryId"
            element={
              <SellerCategoryDetails
                type="subsubcategory"
              />
            }
          />

          {/* -------------------------------------------------
              Category Management

              /seller/categories/manage
          ------------------------------------------------- */}

          <Route
            path="categories/manage"
            element={
              <CategoryManagement />
            }
          />

          {/* -------------------------------------------------
              Add Category

              /seller/categories/add
          ------------------------------------------------- */}

          <Route
            path="categories/add"
            element={
              <CategoryForm />
            }
          />

          {/* -------------------------------------------------
              Edit Category

              /seller/categories/edit/:categoryId
          ------------------------------------------------- */}

          <Route
            path="categories/edit/:categoryId"
            element={
              <CategoryForm />
            }
          />

          {/* -------------------------------------------------
              Add Subcategory

              /seller/categories/subcategory/add
          ------------------------------------------------- */}

          <Route
            path="categories/subcategory/add"
            element={
              <SubcategoryForm />
            }
          />

          {/* -------------------------------------------------
              Edit Subcategory

              /seller/categories/subcategory/edit/:subcategoryId
          ------------------------------------------------- */}

          <Route
            path="categories/subcategory/edit/:subcategoryId"
            element={
              <SubcategoryForm />
            }
          />

          {/* -------------------------------------------------
              Add Sub-subcategory

              /seller/categories/sub-subcategory/add
          ------------------------------------------------- */}

          <Route
            path="categories/sub-subcategory/add"
            element={
              <SubSubcategoryForm />
            }
          />

          {/* -------------------------------------------------
              Edit Sub-subcategory

              /seller/categories/sub-subcategory/edit/:subSubcategoryId
          ------------------------------------------------- */}

          <Route
            path="categories/sub-subcategory/edit/:subSubcategoryId"
            element={
              <SubSubcategoryForm />
            }
          />

        </Route>

      </Route>

      {/* =====================================================
          SELLER 404

          Any unknown /seller/... URL reaches here.
      ===================================================== */}

      <Route
        path="*"
        element={
          <NotFound />
        }
      />

    </Routes>
  );
};

export default SellerRoutes;