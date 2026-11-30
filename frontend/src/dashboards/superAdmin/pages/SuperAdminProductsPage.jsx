"use strict";

import React from "react";
import ProductsConsole from "../../../components/products/ProductsConsole";
import { superAdminProductApi } from "../../../api/super_admin/superAdminProductApi";

export default function SuperAdminProductsPage() {
  return (
    <ProductsConsole
      role="super_admin"
      api={superAdminProductApi}
      basePath="/super-admin/products"
      title="Marketplace Products"
      subtitle="Review, moderate, and manage the marketplace product catalog."
      canDelete
      defaultStatus="all"
    />
  );
}
