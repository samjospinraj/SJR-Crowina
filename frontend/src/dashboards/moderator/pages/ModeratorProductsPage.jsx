"use strict";

import React from "react";
import ProductsConsole from "../../../components/products/ProductsConsole";
import { moderatorProductApi } from "../../../api/moderator/moderatorProductApi";

export default function ModeratorProductsPage() {
  return (
    <ProductsConsole
      role="moderator"
      api={moderatorProductApi}
      basePath="/moderator/products"
      title="Product Review Queue"
      subtitle="Review marketplace products and moderate listings in real time."
      canDelete={false}
      defaultStatus="pending"
    />
  );
}
