"use strict";

/* ============================================================================
 * SJR CROWNIA — ADMIN PRODUCTS MANAGEMENT PAGE
 * File: src/dashboards/admin/pages/AdminProducts.jsx
 * Route: /admin/products
 * ==========================================================================*/

import React from "react";
import ProductsConsole from "../../../components/products/ProductsConsole";
import { productApi } from "../../../api/admin/adminProductApi";
import adminCategoryApi from "../../../api/admin/adminCategoryApi";

export default function AdminProducts() {
  return (
    <ProductsConsole
      role="admin"
      api={productApi}
      categoriesApi={adminCategoryApi}
      basePath="/admin/products"
      title="Admin Products Catalog"
      subtitle="Comprehensive marketplace product moderation, review, and inventory oversight"
      canDelete={false}
      defaultStatus="all"
    />
  );
}
