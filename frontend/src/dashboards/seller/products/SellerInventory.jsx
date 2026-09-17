
import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../../styles/seller/SellerInventory.css";

import productsData from "../../../data/products/sellerproducts";

const ITEMS_PER_PAGE = 10;

const PLACEHOLDER_IMAGE = "/images/product-placeholder.png";

/* ================================================================
   HELPERS
================================================================ */

const toNumber = (value, fallback = 0) => {
  const number = Number(value);

  return Number.isFinite(number) ? number : fallback;
};

const safeString = (value, fallback = "") => {
  if (value === null || value === undefined) {
    return fallback;
  }

  return String(value);
};

/* ================================================================
   NORMALIZE SELLER PRODUCT
================================================================ */

const normalizeProduct = (product) => {
  if (!product || typeof product !== "object") {
    return null;
  }

  const basic = product.basic || {};
  const media = product.media || {};
  const sellerInformation =
    product.sellerInformation || {};
  const shipping = product.shipping || {};
  const variants = Array.isArray(product.variants)
    ? product.variants
    : [];

  /*
    ------------------------------------------------------------
    STOCK
    ------------------------------------------------------------
    Priority:

    1. basic.stockQuantity
    2. first active variant stock
    3. first variant stock
    4. stock
    5. stack
  */

  const firstVariant =
    variants.find((variant) => variant?.active !== false) ||
    variants[0];

  const stockQuantity = Math.max(
    toNumber(
      basic.stockQuantity ??
        firstVariant?.stock ??
        product.stock ??
        product.stack,
      0
    ),
    0
  );

  /*
    ------------------------------------------------------------
    IMAGE
    ------------------------------------------------------------
  */

  const mainImage =
    media?.mainImage?.url ||
    (Array.isArray(media?.galleryImages)
      ? media.galleryImages[0]?.url
      : "") ||
    product.image ||
    PLACEHOLDER_IMAGE;

  /*
    ------------------------------------------------------------
    MINIMUM ORDER
    ------------------------------------------------------------
  */

  const minimumOrderQuantity = Math.max(
    toNumber(
      basic.minimumOrderQuantity ??
        basic.minimumOrderQty ??
        product.minimumOrderQuantity ??
        product.minimumOrderQty ??
        1,
      1
    ),
    1
  );

  /*
    ------------------------------------------------------------
    REORDER LEVEL
    ------------------------------------------------------------
  */

  const reorderLevel = Math.max(
    toNumber(
      basic.lowStockAlert ??
        product.reorderLevel ??
        product.lowStockAlert ??
        10,
      10
    ),
    0
  );

  /*
    ------------------------------------------------------------
    RESERVED
    ------------------------------------------------------------
  */

  const reserved = Math.max(
    toNumber(
      basic.reserved ??
        product.reserved ??
        0,
      0
    ),
    0
  );

  /*
    ------------------------------------------------------------
    PRICE
    ------------------------------------------------------------
  */

  const price = Math.max(
    toNumber(
      basic.price ??
        firstVariant?.price ??
        product.price,
      0
    ),
    0
  );

  const oldPrice = Math.max(
    toNumber(
      basic.oldPrice ??
        product.oldPrice ??
        0,
      0
    ),
    0
  );

  /*
    ------------------------------------------------------------
    RETURN NORMALIZED PRODUCT
    ------------------------------------------------------------
  */

  return {
    ...product,

    /*
      Keep original nested objects.
    */

    basic: {
      ...basic,

      stockQuantity,
      lowStockAlert: reorderLevel,
      minimumOrderQuantity,
      price,
      oldPrice,
    },

    media: {
      ...media,
      mainImage: media.mainImage || {
        id: `main-${product.id}`,
        url: mainImage,
      },
    },

    variants,

    /*
      Flat compatibility fields.
      These make the inventory component easier to work with.
    */

    id: product.id,

    name:
      basic.productName ||
      product.name ||
      "Unnamed Product",

    productType:
      basic.productType ||
      product.productType ||
      "",

    category:
      basic.category ||
      product.category ||
      "",

    subcategory:
      basic.subcategory ||
      product.subcategory ||
      "",

    brand:
      basic.brand ||
      product.brand ||
      "",

    sku:
      basic.sku ||
      product.sku ||
      firstVariant?.sku ||
      "",

    seller:
      basic.seller ||
      sellerInformation.storeName ||
      product.seller ||
      "",

    productStatus:
      basic.productStatus ||
      product.productStatus ||
      "Active",

    price,

    oldPrice,

    discount:
      toNumber(
        basic.discount ??
          product.discount ??
          0
      ),

    stock: stockQuantity,

    /*
      Keep compatibility with your old
      "stack" spelling.
    */

    stack: stockQuantity,

    stockQuantity,

    reserved,

    reorderLevel,

    lowStockAlert: reorderLevel,

    unit:
      basic.unit ||
      product.unit ||
      "pcs",

    minimumOrderQuantity,

    minimumOrderQty: minimumOrderQuantity,

    minOrderQty: minimumOrderQuantity,

    image: mainImage,

    netQuantity:
      basic.netQuantity ||
      product.netQuantity ||
      "",

    expiryDate:
      basic.expiryDate ||
      product.expiryDate ||
      "",

    bestBefore:
      basic.bestBefore ||
      product.bestBefore ||
      "",

    shippingAvailable:
      shipping.shippingAvailable !== false,
  };
};

/* ================================================================
   SELLER INVENTORY
================================================================ */

const SellerInventory = () => {
  const navigate = useNavigate();

  /* ============================================================
     STATE
  ============================================================ */

  const [products, setProducts] = useState(() => {
    if (!Array.isArray(productsData)) {
      return [];
    }

    return productsData
      .map(normalizeProduct)
      .filter(Boolean);
  });

  const [search, setSearch] = useState("");

  const [category, setCategory] =
    useState("All");

  const [productType, setProductType] =
    useState("All");

  const [status, setStatus] =
    useState("All");

  const [page, setPage] = useState(1);

  const [viewMode, setViewMode] =
    useState("table");

  const [editingId, setEditingId] =
    useState(null);

  const [editStock, setEditStock] =
    useState("");

  /* ============================================================
     CATEGORIES
  ============================================================ */

  const categories = useMemo(() => {
    const values = products
      .map((product) => product.category)
      .filter(Boolean);

    return [
      "All",
      ...new Set(values),
    ];
  }, [products]);

  /* ============================================================
     PRODUCT TYPES
  ============================================================ */

  const productTypes = useMemo(() => {
    const values = products
      .map((product) => product.productType)
      .filter(Boolean);

    return [
      "All",
      ...new Set(values),
    ];
  }, [products]);

  /* ============================================================
     INVENTORY HELPERS
  ============================================================ */

  const getStock = (product) => {
    return Math.max(
      toNumber(
        product?.basic?.stockQuantity ??
          product?.stockQuantity ??
          product?.stock ??
          product?.stack ??
          0
      ),
      0
    );
  };

  const getReserved = (product) => {
    return Math.max(
      toNumber(
        product?.basic?.reserved ??
          product?.reserved ??
          0
      ),
      0
    );
  };

  const getAvailable = (product) => {
    return Math.max(
      getStock(product) -
        getReserved(product),
      0
    );
  };

  const getReorderLevel = (product) => {
    return Math.max(
      toNumber(
        product?.basic?.lowStockAlert ??
          product?.reorderLevel ??
          product?.lowStockAlert ??
          10,
        10
      ),
      0
    );
  };

  const getUnit = (product) => {
    return (
      product?.basic?.unit ||
      product?.unit ||
      product?.basic?.netQuantity ||
      product?.netQuantity ||
      "pcs"
    );
  };

  const getMinimumOrderQty = (product) => {
    return Math.max(
      toNumber(
        product?.basic?.minimumOrderQuantity ??
          product?.basic?.minimumOrderQty ??
          product?.minimumOrderQuantity ??
          product?.minimumOrderQty ??
          product?.minOrderQty ??
          1,
        1
      ),
      1
    );
  };

  const getInventoryStatus = (product) => {
    const available =
      getAvailable(product);

    const reorderLevel =
      getReorderLevel(product);

    if (available <= 0) {
      return "Out of Stock";
    }

    if (available <= reorderLevel) {
      return "Low Stock";
    }

    return "In Stock";
  };

  const getStatusClass = (
    inventoryStatus
  ) => {
    switch (inventoryStatus) {
      case "In Stock":
        return "inventory-status-active";

      case "Low Stock":
        return "inventory-status-low";

      case "Out of Stock":
        return "inventory-status-out";

      default:
        return "";
    }
  };

  /* ============================================================
     PRICE
  ============================================================ */

  const getPrice = (product) => {
    return Math.max(
      toNumber(
        product?.basic?.price ??
          product?.price ??
          0
      ),
      0
    );
  };

  const getOldPrice = (product) => {
    return Math.max(
      toNumber(
        product?.basic?.oldPrice ??
          product?.oldPrice ??
          0
      ),
      0
    );
  };

  const getDiscount = (product) => {
    const price =
      getPrice(product);

    const oldPrice =
      getOldPrice(product);

    if (
      oldPrice > price &&
      price > 0
    ) {
      return Math.round(
        ((oldPrice - price) /
          oldPrice) *
          100
      );
    }

    return toNumber(
      product?.basic?.discount ??
        product?.discount ??
        0
    );
  };

  /* ============================================================
     INVENTORY VALUE
  ============================================================ */

  const getInventoryValue = (
    product
  ) => {
    return (
      getPrice(product) *
      getAvailable(product)
    );
  };

  /* ============================================================
     SEARCH
  ============================================================ */

  const filteredProducts = useMemo(() => {
    const keyword =
      search.trim().toLowerCase();

    return products.filter(
      (product) => {
        const inventoryStatus =
          getInventoryStatus(
            product
          );

        const searchableText = [
          product.name,
          product.id,
          product.sku,
          product.brand,
          product.seller,
          product.category,
          product.subcategory,
          product.productType,
          product.basic?.productName,
          product.basic?.sku,
          product.basic?.brand,
          product.basic?.seller,
          product.sellerInformation?.storeName,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        const matchesSearch =
          !keyword ||
          searchableText.includes(
            keyword
          );

        const matchesCategory =
          category === "All" ||
          product.category ===
            category;

        const matchesProductType =
          productType === "All" ||
          product.productType ===
            productType;

        const matchesStatus =
          status === "All" ||
          inventoryStatus ===
            status;

        return (
          matchesSearch &&
          matchesCategory &&
          matchesProductType &&
          matchesStatus
        );
      }
    );
  }, [
    products,
    search,
    category,
    productType,
    status,
  ]);

  /* ============================================================
     SUMMARY
  ============================================================ */

  const totalProducts =
    products.length;

  const totalStock =
    products.reduce(
      (total, product) =>
        total +
        getStock(product),
      0
    );

  const totalAvailable =
    products.reduce(
      (total, product) =>
        total +
        getAvailable(product),
      0
    );

  const totalReserved =
    products.reduce(
      (total, product) =>
        total +
        getReserved(product),
      0
    );

  const lowStockProducts =
    products.filter(
      (product) =>
        getInventoryStatus(
          product
        ) === "Low Stock"
    ).length;

  const outOfStockProducts =
    products.filter(
      (product) =>
        getInventoryStatus(
          product
        ) === "Out of Stock"
    ).length;

  const inventoryValue =
    products.reduce(
      (total, product) =>
        total +
        getInventoryValue(
          product
        ),
      0
    );

  /* ============================================================
     PAGINATION
  ============================================================ */

  const totalPages = Math.max(
    Math.ceil(
      filteredProducts.length /
        ITEMS_PER_PAGE
    ),
    1
  );

  const safePage = Math.min(
    page,
    totalPages
  );

  const startIndex =
    (safePage - 1) *
    ITEMS_PER_PAGE;

  const paginatedProducts =
    filteredProducts.slice(
      startIndex,
      startIndex +
        ITEMS_PER_PAGE
    );

  /* ============================================================
     PAGE NUMBERS
  ============================================================ */

  const pageNumbers = useMemo(() => {
    const pages = [];

    for (
      let number = 1;
      number <= totalPages;
      number += 1
    ) {
      pages.push(number);
    }

    return pages;
  }, [totalPages]);

  /* ============================================================
     PAGE CHANGE
  ============================================================ */

  const changePage = (
    newPage
  ) => {
    if (
      newPage < 1 ||
      newPage > totalPages
    ) {
      return;
    }

    setPage(newPage);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  /* ============================================================
     FILTER CHANGES
  ============================================================ */

  const handleSearchChange = (
    event
  ) => {
    setSearch(
      event.target.value
    );

    setPage(1);
  };

  const handleCategoryChange = (
    event
  ) => {
    setCategory(
      event.target.value
    );

    setPage(1);
  };

  const handleProductTypeChange = (
    event
  ) => {
    setProductType(
      event.target.value
    );

    setPage(1);
  };

  const handleStatusChange = (
    event
  ) => {
    setStatus(
      event.target.value
    );

    setPage(1);
  };

  /* ============================================================
     CLEAR FILTERS
  ============================================================ */

  const clearFilters = () => {
    setSearch("");
    setCategory("All");
    setProductType("All");
    setStatus("All");
    setPage(1);
  };

  /* ============================================================
     START STOCK EDIT
  ============================================================ */

  const startStockEdit = (
    product
  ) => {
    setEditingId(product.id);

    setEditStock(
      String(
        getStock(product)
      )
    );
  };

  /* ============================================================
     CANCEL STOCK EDIT
  ============================================================ */

  const cancelStockEdit = () => {
    setEditingId(null);
    setEditStock("");
  };

  /* ============================================================
     UPDATE PRODUCT STOCK
  ============================================================ */

  const updateProductStock = (
    product,
    newStock
  ) => {
    const variants =
      Array.isArray(
        product.variants
      )
        ? product.variants
        : [];

    /*
      Update all relevant stock
      representations.

      basic.stockQuantity
      flat stock
      flat stack
      flat stockQuantity
      variants stock
    */

    const updatedVariants =
      variants.map(
        (variant, index) => {
          if (index === 0) {
            return {
              ...variant,
              stock: newStock,
            };
          }

          return variant;
        }
      );

    return {
      ...product,

      stock: newStock,

      stack: newStock,

      stockQuantity: newStock,

      basic: {
        ...(product.basic || {}),
        stockQuantity:
          newStock,
      },

      variants:
        updatedVariants,
    };
  };

  /* ============================================================
     SAVE STOCK
  ============================================================ */

  const saveStock = (
    id
  ) => {
    const newStock =
      Number(editStock);

    if (
      !Number.isFinite(
        newStock
      ) ||
      newStock < 0
    ) {
      window.alert(
        "Please enter a valid stock quantity."
      );

      return;
    }

    const product =
      products.find(
        (item) =>
          item.id === id
      );

    if (!product) {
      return;
    }

    const reserved =
      getReserved(product);

    if (
      newStock < reserved
    ) {
      window.alert(
        `Stock cannot be less than reserved quantity (${reserved}).`
      );

      return;
    }

    const finalStock =
      Math.floor(newStock);

    setProducts(
      (currentProducts) =>
        currentProducts.map(
          (item) => {
            if (
              item.id !== id
            ) {
              return item;
            }

            return updateProductStock(
              item,
              finalStock
            );
          }
        )
    );

    setEditingId(null);
    setEditStock("");
  };

  /* ============================================================
     UPDATE REORDER LEVEL
  ============================================================ */

  const updateReorderLevel = (
    id,
    value
  ) => {
    const reorderLevel =
      Number(value);

    if (
      !Number.isFinite(
        reorderLevel
      ) ||
      reorderLevel < 0
    ) {
      return;
    }

    const finalReorderLevel =
      Math.floor(
        reorderLevel
      );

    setProducts(
      (currentProducts) =>
        currentProducts.map(
          (product) => {
            if (
              product.id !== id
            ) {
              return product;
            }

            return {
              ...product,

              reorderLevel:
                finalReorderLevel,

              lowStockAlert:
                finalReorderLevel,

              basic: {
                ...(product.basic ||
                  {}),
                lowStockAlert:
                  finalReorderLevel,
              },
            };
          }
        )
    );
  };

  /* ============================================================
     QUICK STOCK ACTION
  ============================================================ */

  const adjustStock = (
    product,
    amount
  ) => {
    const currentStock =
      getStock(product);

    const reserved =
      getReserved(product);

    const updatedStock =
      Math.max(
        currentStock + amount,
        reserved
      );

    setProducts(
      (currentProducts) =>
        currentProducts.map(
          (item) => {
            if (
              item.id !==
              product.id
            ) {
              return item;
            }

            return updateProductStock(
              item,
              updatedStock
            );
          }
        )
    );
  };

  /* ============================================================
     VIEW PRODUCT
  ============================================================ */

  const viewProduct = (
    product
  ) => {
    navigate(
      `/seller/products/${product.id}`
    );
  };

  /* ============================================================
     EDIT PRODUCT
  ============================================================ */

  const editProduct = (
    product
  ) => {
    navigate(
      `/seller/products/edit/${product.id}`
    );
  };

  /* ============================================================
     PRODUCT IMAGE
  ============================================================ */

  const getProductImage = (
    product
  ) => {
    return (
      product?.media?.mainImage
        ?.url ||
      product?.image ||
      product?.media
        ?.galleryImages?.[0]
        ?.url ||
      PLACEHOLDER_IMAGE
    );
  };

  /* ============================================================
     RENDER
  ============================================================ */

  return (
    <div className="seller-inventory">

      {/* ======================================================
          PAGE HEADER
      ====================================================== */}

      <section className="inventory-page-header">

        <div className="inventory-heading">

          <span className="inventory-eyebrow">
            INVENTORY MANAGEMENT
          </span>

          <h1>
            Inventory
          </h1>

          <p>
            Monitor stock levels,
            manage inventory and
            keep your products
            available for customers.
          </p>

        </div>

        <button
          type="button"
          className="inventory-products-button"
          onClick={() =>
            navigate(
              "/seller/products"
            )
          }
        >
          <i className="bi bi-box-seam"></i>

          <span>
            View Products
          </span>
        </button>

      </section>

      {/* ======================================================
          SUMMARY
      ====================================================== */}

      <section className="inventory-summary">

        <div className="inventory-summary-card">

          <div className="inventory-summary-icon">
            <i className="bi bi-boxes"></i>
          </div>

          <div>
            <span>
              Total Products
            </span>

            <strong>
              {totalProducts}
            </strong>
          </div>

        </div>

        <div className="inventory-summary-card">

          <div className="inventory-summary-icon">
            <i className="bi bi-box-seam"></i>
          </div>

          <div>
            <span>
              Total Stock
            </span>

            <strong>
              {totalStock.toLocaleString(
                "en-IN"
              )}
            </strong>
          </div>

        </div>

        <div className="inventory-summary-card">

          <div className="inventory-summary-icon">
            <i className="bi bi-check2-circle"></i>
          </div>

          <div>
            <span>
              Available
            </span>

            <strong>
              {totalAvailable.toLocaleString(
                "en-IN"
              )}
            </strong>
          </div>

        </div>

        <div className="inventory-summary-card">

          <div className="inventory-summary-icon">
            <i className="bi bi-lock"></i>
          </div>

          <div>
            <span>
              Reserved
            </span>

            <strong>
              {totalReserved.toLocaleString(
                "en-IN"
              )}
            </strong>
          </div>

        </div>

        <div className="inventory-summary-card inventory-warning-card">

          <div className="inventory-summary-icon">
            <i className="bi bi-exclamation-triangle"></i>
          </div>

          <div>
            <span>
              Low Stock
            </span>

            <strong>
              {lowStockProducts}
            </strong>
          </div>

        </div>

        <div className="inventory-summary-card inventory-danger-card">

          <div className="inventory-summary-icon">
            <i className="bi bi-x-circle"></i>
          </div>

          <div>
            <span>
              Out of Stock
            </span>

            <strong>
              {outOfStockProducts}
            </strong>
          </div>

        </div>

      </section>

      {/* ======================================================
          INVENTORY VALUE
      ====================================================== */}

      <section className="inventory-value-card">

        <div className="inventory-value-icon">
          <i className="bi bi-currency-rupee"></i>
        </div>

        <div className="inventory-value-content">

          <span>
            Current Inventory Value
          </span>

          <strong>
            ₹
            {inventoryValue.toLocaleString(
              "en-IN"
            )}
          </strong>

          <small>
            Available stock × selling price
          </small>

        </div>

      </section>

      {/* ======================================================
          MAIN CARD
      ====================================================== */}

      <section className="inventory-card">

        {/* ====================================================
            TOOLBAR
        ==================================================== */}

        <div className="inventory-toolbar">

          <div className="inventory-search">

            <i className="bi bi-search"></i>

            <input
              type="search"
              value={search}
              onChange={
                handleSearchChange
              }
              placeholder="Search product, ID, SKU, brand or seller..."
              aria-label="Search inventory"
            />

            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                aria-label="Clear search"
              >
                <i className="bi bi-x-circle-fill"></i>
              </button>
            )}

          </div>

          <div className="inventory-filters">

            <select
              value={category}
              onChange={
                handleCategoryChange
              }
              aria-label="Filter by category"
            >
              {categories.map(
                (item) => (
                  <option
                    key={item}
                    value={item}
                  >
                    {item === "All"
                      ? "All Categories"
                      : item}
                  </option>
                )
              )}
            </select>

            <select
              value={productType}
              onChange={
                handleProductTypeChange
              }
              aria-label="Filter by product type"
            >
              {productTypes.map(
                (item) => (
                  <option
                    key={item}
                    value={item}
                  >
                    {item === "All"
                      ? "All Product Types"
                      : item}
                  </option>
                )
              )}
            </select>

            <select
              value={status}
              onChange={
                handleStatusChange
              }
              aria-label="Filter by stock status"
            >
              <option value="All">
                All Stock Status
              </option>

              <option value="In Stock">
                In Stock
              </option>

              <option value="Low Stock">
                Low Stock
              </option>

              <option value="Out of Stock">
                Out of Stock
              </option>
            </select>

          </div>

          <div className="inventory-view-toggle">

            <button
              type="button"
              className={
                viewMode === "table"
                  ? "active"
                  : ""
              }
              onClick={() =>
                setViewMode(
                  "table"
                )
              }
              title="Table View"
            >
              <i className="bi bi-table"></i>
            </button>

            <button
              type="button"
              className={
                viewMode === "card"
                  ? "active"
                  : ""
              }
              onClick={() =>
                setViewMode(
                  "card"
                )
              }
              title="Card View"
            >
              <i className="bi bi-grid-3x3-gap"></i>
            </button>

          </div>

        </div>

        {/* ====================================================
            RESULT INFO
        ==================================================== */}

        <div className="inventory-result-info">

          <span>
            {filteredProducts.length}{" "}
            products found
          </span>

          {(search ||
            category !== "All" ||
            productType !== "All" ||
            status !== "All") && (
            <button
              type="button"
              onClick={
                clearFilters
              }
            >
              Clear Filters
            </button>
          )}

        </div>

        {/* ====================================================
            TABLE VIEW
        ==================================================== */}

        {viewMode === "table" && (
          <div className="inventory-table-wrapper">

            <table className="inventory-table">

              <thead>
                <tr>
                  <th>Product</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Reserved</th>
                  <th>Available</th>
                  <th>Reorder</th>
                  <th>Value</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>

                {paginatedProducts.length >
                0 ? (
                  paginatedProducts.map(
                    (product) => {

                      const stock =
                        getStock(
                          product
                        );

                      const reserved =
                        getReserved(
                          product
                        );

                      const available =
                        getAvailable(
                          product
                        );

                      const reorderLevel =
                        getReorderLevel(
                          product
                        );

                      const inventoryStatus =
                        getInventoryStatus(
                          product
                        );

                      const isEditing =
                        editingId ===
                        product.id;

                      return (
                        <tr
                          key={
                            product.id
                          }
                        >

                          {/* PRODUCT */}

                          <td>

                            <div className="inventory-product-info">

                              <div className="inventory-product-image">

                                <img
                                  src={getProductImage(
                                    product
                                  )}
                                  alt={
                                    product.name ||
                                    "Product"
                                  }
                                  onError={(
                                    event
                                  ) => {
                                    event.currentTarget.src =
                                      PLACEHOLDER_IMAGE;
                                  }}
                                />

                              </div>

                              <div>

                                <strong>
                                  {product.name ||
                                    "Unnamed Product"}
                                </strong>

                                <span>
                                  ID:{" "}
                                  {product.id ||
                                    "-"}
                                </span>

                                <small>
                                  {product.sku ||
                                    "No SKU"}
                                </small>

                                <small>
                                  {product.category ||
                                    "Uncategorized"}

                                  {product.subcategory
                                    ? ` • ${product.subcategory}`
                                    : ""}
                                </small>

                              </div>

                            </div>

                          </td>

                          {/* PRICE */}

                          <td>

                            <strong className="inventory-price">

                              ₹
                              {getPrice(
                                product
                              ).toLocaleString(
                                "en-IN"
                              )}

                            </strong>

                            {getOldPrice(
                              product
                            ) >
                              getPrice(
                                product
                              ) && (
                              <small className="inventory-old-price">

                                ₹
                                {getOldPrice(
                                  product
                                ).toLocaleString(
                                  "en-IN"
                                )}

                              </small>
                            )}

                            {getDiscount(
                              product
                            ) >
                              0 && (
                              <small className="inventory-discount">

                                {getDiscount(
                                  product
                                )}
                                % OFF

                              </small>
                            )}

                          </td>

                          {/* STOCK */}

                          <td>

                            {isEditing ? (
                              <div className="stock-edit">

                                <input
                                  type="number"
                                  min={
                                    reserved
                                  }
                                  step="1"
                                  value={
                                    editStock
                                  }
                                  onChange={(
                                    event
                                  ) =>
                                    setEditStock(
                                      event
                                        .target
                                        .value
                                    )
                                  }
                                  autoFocus
                                />

                              </div>
                            ) : (
                              <strong className="inventory-stock-number">

                                {stock}{" "}

                                <small>
                                  {getUnit(
                                    product
                                  )}
                                </small>

                              </strong>
                            )}

                          </td>

                          {/* RESERVED */}

                          <td>

                            <span className="reserved-stock">
                              {reserved}
                            </span>

                          </td>

                          {/* AVAILABLE */}

                          <td>

                            <strong
                              className={
                                available <=
                                reorderLevel
                                  ? "available-stock-low"
                                  : "available-stock"
                              }
                            >
                              {available}
                            </strong>

                          </td>

                          {/* REORDER */}

                          <td>

                            <input
                              className="reorder-input"
                              type="number"
                              min="0"
                              step="1"
                              value={
                                reorderLevel
                              }
                              onChange={(
                                event
                              ) =>
                                updateReorderLevel(
                                  product.id,
                                  event
                                    .target
                                    .value
                                )
                              }
                            />

                          </td>

                          {/* VALUE */}

                          <td>

                            <strong className="inventory-value">

                              ₹
                              {getInventoryValue(
                                product
                              ).toLocaleString(
                                "en-IN"
                              )}

                            </strong>

                          </td>

                          {/* STATUS */}

                          <td>

                            <span
                              className={`inventory-status ${getStatusClass(
                                inventoryStatus
                              )}`}
                            >

                              <span className="inventory-status-dot"></span>

                              {inventoryStatus}

                            </span>

                          </td>

                          {/* ACTION */}

                          <td>

                            {isEditing ? (
                              <div className="inventory-edit-actions">

                                <button
                                  type="button"
                                  className="save-stock-button"
                                  onClick={() =>
                                    saveStock(
                                      product.id
                                    )
                                  }
                                  title="Save stock"
                                >
                                  <i className="bi bi-check-lg"></i>
                                </button>

                                <button
                                  type="button"
                                  className="cancel-stock-button"
                                  onClick={
                                    cancelStockEdit
                                  }
                                  title="Cancel"
                                >
                                  <i className="bi bi-x-lg"></i>
                                </button>

                              </div>
                            ) : (
                              <div className="inventory-actions">

                                <button
                                  type="button"
                                  title="Decrease stock"
                                  onClick={() =>
                                    adjustStock(
                                      product,
                                      -1
                                    )
                                  }
                                  disabled={
                                    stock <=
                                    reserved
                                  }
                                >
                                  <i className="bi bi-dash-lg"></i>
                                </button>

                                <button
                                  type="button"
                                  className="edit-stock-action"
                                  title="Edit stock"
                                  onClick={() =>
                                    startStockEdit(
                                      product
                                    )
                                  }
                                >
                                  <i className="bi bi-pencil"></i>
                                </button>

                                <button
                                  type="button"
                                  title="Increase stock"
                                  onClick={() =>
                                    adjustStock(
                                      product,
                                      1
                                    )
                                  }
                                >
                                  <i className="bi bi-plus-lg"></i>
                                </button>

                                <button
                                  type="button"
                                  className="view-product-action"
                                  title="View product"
                                  onClick={() =>
                                    viewProduct(
                                      product
                                    )
                                  }
                                >
                                  <i className="bi bi-eye"></i>
                                </button>

                                <button
                                  type="button"
                                  title="Edit product"
                                  onClick={() =>
                                    editProduct(
                                      product
                                    )
                                  }
                                >
                                  <i className="bi bi-pencil-square"></i>
                                </button>

                              </div>
                            )}

                          </td>

                        </tr>
                      );
                    }
                  )
                ) : (
                  <tr>

                    <td
                      colSpan="9"
                      className="inventory-empty-cell"
                    >
                      <InventoryEmpty
                        onClear={
                          clearFilters
                        }
                      />
                    </td>

                  </tr>
                )}

              </tbody>

            </table>

          </div>
        )}

        {/* ====================================================
            CARD VIEW
        ==================================================== */}

        {viewMode === "card" && (
          <div className="inventory-grid">

            {paginatedProducts.length >
            0 ? (
              paginatedProducts.map(
                (product) => {

                  const stock =
                    getStock(
                      product
                    );

                  const reserved =
                    getReserved(
                      product
                    );

                  const available =
                    getAvailable(
                      product
                    );

                  const reorderLevel =
                    getReorderLevel(
                      product
                    );

                  const inventoryStatus =
                    getInventoryStatus(
                      product
                    );

                  const isEditing =
                    editingId ===
                    product.id;

                  return (
                    <article
                      className="inventory-product-card"
                      key={
                        product.id
                      }
                    >

                      {/* CARD TOP */}

                      <div className="inventory-card-top">

                        <div className="inventory-card-image">

                          <img
                            src={getProductImage(
                              product
                            )}
                            alt={
                              product.name ||
                              "Product"
                            }
                            onError={(
                              event
                            ) => {
                              event.currentTarget.src =
                                PLACEHOLDER_IMAGE;
                            }}
                          />

                        </div>

                        <span
                          className={`inventory-status ${getStatusClass(
                            inventoryStatus
                          )}`}
                        >

                          <span className="inventory-status-dot"></span>

                          {inventoryStatus}

                        </span>

                      </div>

                      {/* CARD CONTENT */}

                      <div className="inventory-card-content">

                        <span className="inventory-card-category">
                          {product.category ||
                            "Uncategorized"}
                        </span>

                        <h3>
                          {product.name ||
                            "Unnamed Product"}
                        </h3>

                        <span className="inventory-card-id">
                          ID:{" "}
                          {product.id ||
                            "-"}
                        </span>

                        <span className="inventory-card-id">
                          SKU:{" "}
                          {product.sku ||
                            "-"}
                        </span>

                        <div className="inventory-card-price">

                          <strong>
                            ₹
                            {getPrice(
                              product
                            ).toLocaleString(
                              "en-IN"
                            )}
                          </strong>

                          {getOldPrice(
                            product
                          ) >
                            getPrice(
                              product
                            ) && (
                            <del>
                              ₹
                              {getOldPrice(
                                product
                              ).toLocaleString(
                                "en-IN"
                              )}
                            </del>
                          )}

                        </div>

                        <div className="inventory-card-stock-grid">

                          <div>
                            <span>
                              Total Stock
                            </span>

                            <strong>
                              {stock}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Reserved
                            </span>

                            <strong>
                              {reserved}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Available
                            </span>

                            <strong>
                              {available}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Reorder
                            </span>

                            <strong>
                              {reorderLevel}
                            </strong>
                          </div>

                        </div>

                        <div className="inventory-card-extra">

                          <div>
                            <span>
                              Unit
                            </span>

                            <strong>
                              {getUnit(
                                product
                              )}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Min Order
                            </span>

                            <strong>
                              {getMinimumOrderQty(
                                product
                              )}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Brand
                            </span>

                            <strong>
                              {product.brand ||
                                "-"}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Seller
                            </span>

                            <strong>
                              {product.seller ||
                                product
                                  .sellerInformation
                                  ?.storeName ||
                                "-"}
                            </strong>
                          </div>

                        </div>

                        <div className="inventory-card-value">

                          <span>
                            Inventory Value
                          </span>

                          <strong>
                            ₹
                            {getInventoryValue(
                              product
                            ).toLocaleString(
                              "en-IN"
                            )}
                          </strong>

                        </div>

                        {product.basic
                          ?.expiryDate ||
                        product.expiryDate ||
                        product.basic
                          ?.bestBefore ||
                        product.bestBefore ? (
                          <div className="inventory-card-expiry">

                            <i className="bi bi-calendar-check"></i>

                            <span>
                              Expiry:{" "}
                              {product.basic
                                ?.bestBefore ||
                                product.basic
                                  ?.expiryDate ||
                                product.bestBefore ||
                                product.expiryDate}
                            </span>

                          </div>
                        ) : null}

                        {isEditing ? (
                          <div className="inventory-card-edit">

                            <label>
                              Update Stock
                            </label>

                            <input
                              type="number"
                              min={
                                reserved
                              }
                              step="1"
                              value={
                                editStock
                              }
                              onChange={(
                                event
                              ) =>
                                setEditStock(
                                  event
                                    .target
                                    .value
                                )
                              }
                            />

                            <div>

                              <button
                                type="button"
                                className="save-stock-button"
                                onClick={() =>
                                  saveStock(
                                    product.id
                                  )
                                }
                              >
                                <i className="bi bi-check-lg"></i>

                                Save
                              </button>

                              <button
                                type="button"
                                className="cancel-stock-button"
                                onClick={
                                  cancelStockEdit
                                }
                              >
                                Cancel
                              </button>

                            </div>

                          </div>
                        ) : (
                          <>
                            <div className="inventory-card-quick-actions">

                              <button
                                type="button"
                                onClick={() =>
                                  adjustStock(
                                    product,
                                    -1
                                  )
                                }
                                disabled={
                                  stock <=
                                  reserved
                                }
                                title="Decrease stock"
                              >
                                <i className="bi bi-dash-lg"></i>
                              </button>

                              <button
                                type="button"
                                className="edit-stock-action"
                                onClick={() =>
                                  startStockEdit(
                                    product
                                  )
                                }
                                title="Edit stock"
                              >
                                <i className="bi bi-pencil"></i>

                                Edit Stock
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  adjustStock(
                                    product,
                                    1
                                  )
                                }
                                title="Increase stock"
                              >
                                <i className="bi bi-plus-lg"></i>
                              </button>

                            </div>

                            <div className="inventory-card-buttons">

                              <button
                                type="button"
                                className="inventory-view-product"
                                onClick={() =>
                                  viewProduct(
                                    product
                                  )
                                }
                              >
                                <i className="bi bi-eye"></i>

                                View Product
                              </button>

                              <button
                                type="button"
                                className="inventory-edit-product"
                                onClick={() =>
                                  editProduct(
                                    product
                                  )
                                }
                              >
                                <i className="bi bi-pencil-square"></i>

                                Edit Product
                              </button>

                            </div>
                          </>
                        )}

                      </div>

                    </article>
                  );
                }
              )
            ) : (
              <div className="inventory-grid-empty">

                <InventoryEmpty
                  onClear={
                    clearFilters
                  }
                />

              </div>
            )}

          </div>
        )}

        {/* ====================================================
            PAGINATION
        ==================================================== */}

        {filteredProducts.length >
          0 && (
          <div className="inventory-pagination">

            <div className="pagination-info">

              Showing{" "}

              <strong>
                {startIndex + 1}
              </strong>

              {" – "}

              <strong>
                {Math.min(
                  startIndex +
                    ITEMS_PER_PAGE,
                  filteredProducts.length
                )}
              </strong>

              {" of "}

              <strong>
                {filteredProducts.length}
              </strong>

            </div>

            <div className="pagination-controls">

              <button
                type="button"
                disabled={
                  safePage === 1
                }
                onClick={() =>
                  changePage(
                    safePage - 1
                  )
                }
                title="Previous page"
              >
                <i className="bi bi-chevron-left"></i>
              </button>

              {pageNumbers.map(
                (number) => (
                  <button
                    type="button"
                    key={number}
                    className={
                      safePage ===
                      number
                        ? "active"
                        : ""
                    }
                    onClick={() =>
                      changePage(
                        number
                      )
                    }
                  >
                    {number}
                  </button>
                )
              )}

              <button
                type="button"
                disabled={
                  safePage ===
                  totalPages
                }
                onClick={() =>
                  changePage(
                    safePage + 1
                  )
                }
                title="Next page"
              >
                <i className="bi bi-chevron-right"></i>
              </button>

            </div>

          </div>
        )}

      </section>

    </div>
  );
};

/* ================================================================
   EMPTY INVENTORY
================================================================ */

const InventoryEmpty = ({
  onClear,
}) => {
  return (
    <div className="inventory-empty">

      <div className="inventory-empty-icon">
        <i className="bi bi-box-seam"></i>
      </div>

      <h3>
        No inventory found
      </h3>

      <p>
        Try changing your search or
        inventory filters.
      </p>

      <button
        type="button"
        onClick={onClear}
      >
        Clear Filters
      </button>

    </div>
  );
};

export default SellerInventory;
