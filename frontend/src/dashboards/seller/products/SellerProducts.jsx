
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { useNavigate } from "react-router-dom";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../../styles/seller/SellerProducts.css";

import productsData from "../../../data/products/sellerproducts";

const PRODUCTS_PER_PAGE = 10;

const PLACEHOLDER_IMAGE =
  "/images/product-placeholder.png";

/* =========================================================
   SELLER PRODUCTS
========================================================= */

const SellerProducts = () => {
  const navigate = useNavigate();

  /* =========================================================
     PRODUCTS
  ========================================================= */

  const [products, setProducts] = useState(() =>
    Array.isArray(productsData)
      ? productsData
      : []
  );

  /* =========================================================
     FILTER STATE
  ========================================================= */

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [status, setStatus] = useState("All");

  /* =========================================================
     VIEW STATE
  ========================================================= */

  const [viewMode, setViewMode] = useState("table");

  /* =========================================================
     PAGINATION
  ========================================================= */

  const [currentPage, setCurrentPage] = useState(1);

  /* =========================================================
     DELETE STATE
  ========================================================= */

  const [deletingId, setDeletingId] = useState(null);

  /* =========================================================
     NORMALIZE PRODUCT
  ========================================================= */

  const getProductName = useCallback((product) => {
    return (
      product?.name ||
      product?.basic?.productName ||
      "Unnamed Product"
    );
  }, []);

  const getProductCategory = useCallback(
    (product) => {
      return (
        product?.category ||
        product?.basic?.category ||
        "General"
      );
    },
    []
  );

  const getProductSeller = useCallback((product) => {
    return (
      product?.seller ||
      product?.sellerInformation?.storeName ||
      product?.sellerInformation?.sellerName ||
      "Seller"
    );
  }, []);

  const getProductPrice = useCallback((product) => {
    return Number(
      product?.price ??
        product?.basic?.price ??
        0
    );
  }, []);

  const getProductOldPrice = useCallback(
    (product) => {
      return Number(
        product?.oldPrice ??
          product?.basic?.oldPrice ??
          0
      );
    },
    []
  );

  const getProductStock = useCallback((product) => {
    return Number(
      product?.stock ??
        product?.stack ??
        product?.basic?.stockQuantity ??
        0
    );
  }, []);

  const getProductRating = useCallback((product) => {
    return (
      product?.rating ??
      product?.reviews?.rating ??
      0
    );
  }, []);

  const getProductReviewCount = useCallback(
    (product) => {
      return (
        product?.reviewCount ??
        product?.reviews?.count ??
        0
      );
    },
    []
  );

  const getProductImage = useCallback((product) => {
    return (
      product?.image ||
      product?.basic?.image ||
      product?.media?.mainImage?.url ||
      product?.media?.mainImage ||
      product?.media?.galleryImages?.[0]?.url ||
      product?.media?.galleryImages?.[0] ||
      PLACEHOLDER_IMAGE
    );
  }, []);

  /* =========================================================
     PRODUCT STATUS
  ========================================================= */

  const getProductStatus = useCallback(
    (product) => {
      /*
       * If the product has an explicit status,
       * use it first.
       */

      const explicitStatus =
        product?.status ||
        product?.basic?.productStatus;

      if (explicitStatus) {
        const normalizedStatus =
          String(explicitStatus)
            .trim()
            .toLowerCase();

        if (
          normalizedStatus === "draft"
        ) {
          return "Draft";
        }

        if (
          normalizedStatus === "inactive"
        ) {
          return "Inactive";
        }

        if (
          normalizedStatus === "active"
        ) {
          const stock = getProductStock(product);

          if (stock <= 0) {
            return "Out of Stock";
          }

          if (stock <= 10) {
            return "Low Stock";
          }

          return "Active";
        }

        if (
          normalizedStatus ===
          "out of stock"
        ) {
          return "Out of Stock";
        }

        if (
          normalizedStatus ===
          "low stock"
        ) {
          return "Low Stock";
        }
      }

      /*
       * Fallback to stock-based status.
       */

      const stock = getProductStock(product);

      if (stock <= 0) {
        return "Out of Stock";
      }

      if (stock <= 10) {
        return "Low Stock";
      }

      return "Active";
    },
    [getProductStock]
  );

  /* =========================================================
     STATUS CLASS
  ========================================================= */

  const getStatusClass = useCallback(
    (productStatus) => {
      switch (productStatus) {
        case "Active":
          return "product-status-active";

        case "Low Stock":
          return "product-status-low";

        case "Out of Stock":
          return "product-status-out";

        case "Draft":
          return "product-status-draft";

        case "Inactive":
          return "product-status-inactive";

        default:
          return "";
      }
    },
    []
  );

  /* =========================================================
     CATEGORIES
  ========================================================= */

  const categories = useMemo(() => {
    const uniqueCategories = [
      ...new Set(
        products
          .map(getProductCategory)
          .filter(Boolean)
      ),
    ];

    return [
      "All",
      ...uniqueCategories.sort((a, b) =>
        String(a).localeCompare(String(b))
      ),
    ];
  }, [products, getProductCategory]);

  /* =========================================================
     FILTER PRODUCTS
  ========================================================= */

  const filteredProducts = useMemo(() => {
    const keyword =
      search.trim().toLowerCase();

    return products.filter((product) => {
      const productName =
        getProductName(product);

      const productCategory =
        getProductCategory(product);

      const productSeller =
        getProductSeller(product);

      const productId =
        product?.id ||
        product?.productId ||
        "";

      const productSku =
        product?.sku ||
        product?.basic?.sku ||
        "";

      const productStatus =
        getProductStatus(product);

      const matchesSearch =
        !keyword ||
        String(productName)
          .toLowerCase()
          .includes(keyword) ||
        String(productId)
          .toLowerCase()
          .includes(keyword) ||
        String(productSeller)
          .toLowerCase()
          .includes(keyword) ||
        String(productSku)
          .toLowerCase()
          .includes(keyword);

      const matchesCategory =
        category === "All" ||
        productCategory === category;

      const matchesStatus =
        status === "All" ||
        productStatus === status;

      return (
        matchesSearch &&
        matchesCategory &&
        matchesStatus
      );
    });
  }, [
    products,
    search,
    category,
    status,
    getProductName,
    getProductCategory,
    getProductSeller,
    getProductStatus,
  ]);

  /* =========================================================
     RESET PAGE WHEN FILTER CHANGES
  ========================================================= */

  useEffect(() => {
    setCurrentPage(1);
  }, [search, category, status]);

  /* =========================================================
     PAGINATION
  ========================================================= */

  const totalPages = Math.max(
    1,
    Math.ceil(
      filteredProducts.length /
        PRODUCTS_PER_PAGE
    )
  );

  const safeCurrentPage = Math.min(
    Math.max(currentPage, 1),
    totalPages
  );

  const startIndex =
    (safeCurrentPage - 1) *
    PRODUCTS_PER_PAGE;

  const endIndex =
    startIndex + PRODUCTS_PER_PAGE;

  const paginatedProducts =
    filteredProducts.slice(
      startIndex,
      endIndex
    );

  /* =========================================================
     PAGE NUMBERS
  ========================================================= */

  const pageNumbers = useMemo(() => {
    if (totalPages <= 1) {
      return [];
    }

    if (totalPages <= 7) {
      return Array.from(
        { length: totalPages },
        (_, index) => index + 1
      );
    }

    const pages = [];

    pages.push(1);

    if (safeCurrentPage > 4) {
      pages.push("left-ellipsis");
    }

    const startPage = Math.max(
      2,
      safeCurrentPage - 1
    );

    const endPage = Math.min(
      totalPages - 1,
      safeCurrentPage + 1
    );

    for (
      let page = startPage;
      page <= endPage;
      page += 1
    ) {
      pages.push(page);
    }

    if (
      safeCurrentPage <
      totalPages - 3
    ) {
      pages.push("right-ellipsis");
    }

    pages.push(totalPages);

    return pages;
  }, [totalPages, safeCurrentPage]);

  /* =========================================================
     SUMMARY
  ========================================================= */

  const productSummary = useMemo(() => {
    let active = 0;
    let lowStock = 0;
    let outOfStock = 0;
    let drafts = 0;
    let inactive = 0;

    products.forEach((product) => {
      const productStatus =
        getProductStatus(product);

      switch (productStatus) {
        case "Active":
          active += 1;
          break;

        case "Low Stock":
          lowStock += 1;
          break;

        case "Out of Stock":
          outOfStock += 1;
          break;

        case "Draft":
          drafts += 1;
          break;

        case "Inactive":
          inactive += 1;
          break;

        default:
          break;
      }
    });

    return {
      total: products.length,
      active,
      lowStock,
      outOfStock,
      drafts,
      inactive,
    };
  }, [products, getProductStatus]);

  /* =========================================================
     SEARCH
  ========================================================= */

  const handleSearchChange = (event) => {
    setSearch(event.target.value);
  };

  /* =========================================================
     CATEGORY
  ========================================================= */

  const handleCategoryChange = (event) => {
    setCategory(event.target.value);
  };

  /* =========================================================
     STATUS
  ========================================================= */

  const handleStatusChange = (event) => {
    setStatus(event.target.value);
  };

  /* =========================================================
     CLEAR FILTERS
  ========================================================= */

  const clearFilters = () => {
    setSearch("");
    setCategory("All");
    setStatus("All");
    setCurrentPage(1);
  };

  /* =========================================================
     DELETE PRODUCT
  ========================================================= */

  const handleDelete = async (id) => {
    const product =
      products.find(
        (item) =>
          item?.id === id
      );

    if (!product) {
      return;
    }

    const productName =
      getProductName(product);

    const confirmed =
      window.confirm(
        `Delete "${productName}"?\n\nThis action cannot be undone.`
      );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(id);

      /*
       * Backend/API can be connected here later:
       *
       * await deleteProduct(id);
       */

      setProducts((currentProducts) =>
        currentProducts.filter(
          (item) =>
            item?.id !== id
        )
      );

      /*
       * Correct page if the deleted item
       * was the final item on the page.
       */

      setCurrentPage((previousPage) => {
        const remainingCount =
          Math.max(
            filteredProducts.length - 1,
            0
          );

        const newTotalPages =
          Math.max(
            1,
            Math.ceil(
              remainingCount /
                PRODUCTS_PER_PAGE
            )
          );

        return Math.min(
          previousPage,
          newTotalPages
        );
      });
    } catch (error) {
      console.error(
        "Delete product error:",
        error
      );

      window.alert(
        "Unable to delete the product. Please try again."
      );
    } finally {
      setDeletingId(null);
    }
  };

  /* =========================================================
     PAGINATION
  ========================================================= */

  const goToPage = (page) => {
    if (
      page < 1 ||
      page > totalPages ||
      page === safeCurrentPage
    ) {
      return;
    }

    setCurrentPage(page);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const goToPrevious = () => {
    goToPage(
      safeCurrentPage - 1
    );
  };

  const goToNext = () => {
    goToPage(
      safeCurrentPage + 1
    );
  };

  /* =========================================================
     RANGE
  ========================================================= */

  const showingStart =
    filteredProducts.length === 0
      ? 0
      : startIndex + 1;

  const showingEnd =
    filteredProducts.length === 0
      ? 0
      : Math.min(
          endIndex,
          filteredProducts.length
        );

  /* =========================================================
     NAVIGATION
  ========================================================= */

  const handleAddProduct = () => {
    navigate(
      "/seller/products/add"
    );
  };

  const handleViewProduct = (id) => {
    navigate(
      `/seller/products/${id}`
    );
  };

  const handleEditProduct = (id) => {
    navigate(
      `/seller/products/edit/${id}`
    );
  };

  const handleInventory = () => {
    navigate(
      "/seller/inventory"
    );
  };

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div className="seller-products">

      {/* =====================================================
          PAGE HEADER
      ====================================================== */}

      <section className="products-page-header">

        <div className="products-heading">

          <span className="products-eyebrow">
            PRODUCT MANAGEMENT
          </span>

          <h1>
            Products
          </h1>

          <p>
            Manage your store products,
            pricing, inventory, media and
            product status from one place.
          </p>

        </div>

        <button
          type="button"
          className="products-add-button"
          onClick={handleAddProduct}
        >
          <i
            className="bi bi-plus-lg"
            aria-hidden="true"
          />

          <span>
            Add Product
          </span>
        </button>

      </section>

      {/* =====================================================
          SUMMARY
      ====================================================== */}

      <section className="products-summary">

        <SummaryCard
          icon="bi-box-seam"
          label="Total Products"
          value={productSummary.total}
          className="summary-total"
        />

        <SummaryCard
          icon="bi-check-circle"
          label="Active"
          value={productSummary.active}
          className="summary-active"
        />

        <SummaryCard
          icon="bi-exclamation-triangle"
          label="Low Stock"
          value={productSummary.lowStock}
          className="summary-low"
        />

        <SummaryCard
          icon="bi-x-circle"
          label="Out of Stock"
          value={productSummary.outOfStock}
          className="summary-out"
        />

        <SummaryCard
          icon="bi-file-earmark"
          label="Drafts"
          value={productSummary.drafts}
          className="summary-draft"
        />

      </section>

      {/* =====================================================
          PRODUCTS CARD
      ====================================================== */}

      <section className="products-card">

        {/* ===================================================
            TOOLBAR
        ==================================================== */}

        <div className="products-toolbar">

          {/* SEARCH */}

          <div className="products-search">

            <i
              className="bi bi-search"
              aria-hidden="true"
            />

            <input
              type="search"
              value={search}
              onChange={handleSearchChange}
              placeholder="Search products, ID, SKU or seller..."
              aria-label="Search products"
            />

            {search && (
              <button
                type="button"
                className="clear-search-button"
                onClick={() =>
                  setSearch("")
                }
                aria-label="Clear search"
                title="Clear search"
              >
                <i className="bi bi-x-circle-fill" />
              </button>
            )}

          </div>

          {/* FILTERS */}

          <div className="products-filters">

            <select
              value={category}
              onChange={handleCategoryChange}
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
              value={status}
              onChange={handleStatusChange}
              aria-label="Filter by status"
            >
              <option value="All">
                All Status
              </option>

              <option value="Active">
                Active
              </option>

              <option value="Low Stock">
                Low Stock
              </option>

              <option value="Out of Stock">
                Out of Stock
              </option>

              <option value="Draft">
                Draft
              </option>

              <option value="Inactive">
                Inactive
              </option>

            </select>

          </div>

          {/* VIEW */}

          <div
            className="products-view-toggle"
            role="group"
            aria-label="Product view"
          >

            <button
              type="button"
              className={
                viewMode === "table"
                  ? "active"
                  : ""
              }
              onClick={() =>
                setViewMode("table")
              }
              title="Table View"
              aria-label="Table View"
              aria-pressed={
                viewMode === "table"
              }
            >
              <i className="bi bi-table" />
            </button>

            <button
              type="button"
              className={
                viewMode === "card"
                  ? "active"
                  : ""
              }
              onClick={() =>
                setViewMode("card")
              }
              title="Card View"
              aria-label="Card View"
              aria-pressed={
                viewMode === "card"
              }
            >
              <i className="bi bi-grid-3x3-gap" />
            </button>

          </div>

        </div>

        {/* ===================================================
            RESULT INFO
        ==================================================== */}

        <div className="products-result-info">

          <div>
            <strong>
              {filteredProducts.length}
            </strong>

            <span>
              {" "}
              {filteredProducts.length === 1
                ? "product"
                : "products"}{" "}
              found
            </span>
          </div>

          {(search ||
            category !== "All" ||
            status !== "All") && (
            <button
              type="button"
              onClick={clearFilters}
            >
              <i className="bi bi-arrow-counterclockwise" />
              Clear Filters
            </button>
          )}

        </div>

        {/* ===================================================
            TABLE VIEW
        ==================================================== */}

        {viewMode === "table" && (

          <div className="products-table-wrapper">

            <table className="products-table">

              <thead>

                <tr>

                  <th>
                    Product
                  </th>

                  <th>
                    Category
                  </th>

                  <th>
                    Seller
                  </th>

                  <th>
                    Price
                  </th>

                  <th>
                    Stock
                  </th>

                  <th>
                    Rating
                  </th>

                  <th>
                    Status
                  </th>

                  <th>
                    Action
                  </th>

                </tr>

              </thead>

              <tbody>

                {paginatedProducts.length > 0 ? (

                  paginatedProducts.map(
                    (product) => {

                      const productId =
                        product?.id;

                      const productName =
                        getProductName(product);

                      const productCategory =
                        getProductCategory(product);

                      const productSeller =
                        getProductSeller(product);

                      const productPrice =
                        getProductPrice(product);

                      const productOldPrice =
                        getProductOldPrice(product);

                      const productStock =
                        getProductStock(product);

                      const productRating =
                        getProductRating(product);

                      const reviewCount =
                        getProductReviewCount(
                          product
                        );

                      const productStatus =
                        getProductStatus(product);

                      const productImage =
                        getProductImage(product);

                      return (
                        <tr
                          key={productId}
                        >

                          {/* PRODUCT */}

                          <td>

                            <div className="product-table-info">

                              <div className="product-table-image">

                                <img
                                  src={
                                    productImage
                                  }
                                  alt={
                                    productName
                                  }
                                  onError={(
                                    event
                                  ) => {
                                    if (
                                      event
                                        .currentTarget
                                        .src
                                        .includes(
                                          PLACEHOLDER_IMAGE
                                        )
                                    ) {
                                      return;
                                    }

                                    event.currentTarget.src =
                                      PLACEHOLDER_IMAGE;
                                  }}
                                />

                              </div>

                              <div>

                                <strong
                                  title={
                                    productName
                                  }
                                >
                                  {productName}
                                </strong>

                                <span>
                                  {productId ||
                                    "No ID"}
                                </span>

                                {(product?.sku ||
                                  product?.basic
                                    ?.sku) && (
                                  <small>
                                    SKU:{" "}
                                    {product?.sku ||
                                      product?.basic
                                        ?.sku}
                                  </small>
                                )}

                              </div>

                            </div>

                          </td>

                          {/* CATEGORY */}

                          <td>

                            <span className="product-category">

                              {productCategory}

                            </span>

                          </td>

                          {/* SELLER */}

                          <td>

                            <span className="product-seller">

                              <i className="bi bi-shop" />

                              {productSeller}

                            </span>

                          </td>

                          {/* PRICE */}

                          <td>

                            <div className="product-price-wrapper">

                              <strong className="product-price">

                                ₹
                                {productPrice.toLocaleString(
                                  "en-IN"
                                )}

                              </strong>

                              {productOldPrice >
                                productPrice && (
                                <del>
                                  ₹
                                  {productOldPrice.toLocaleString(
                                    "en-IN"
                                  )}
                                </del>
                              )}

                            </div>

                          </td>

                          {/* STOCK */}

                          <td>

                            <span
                              className={
                                productStock <= 0
                                  ? "product-stock product-stock-out"
                                  : productStock <=
                                    10
                                  ? "product-stock product-stock-low"
                                  : "product-stock"
                              }
                            >
                              {productStock}
                            </span>

                          </td>

                          {/* RATING */}

                          <td>

                            <div className="product-rating">

                              <i className="bi bi-star-fill" />

                              <strong>
                                {Number(
                                  productRating
                                ).toFixed(1)}
                              </strong>

                              <span>
                                (
                                {
                                  reviewCount
                                }
                                )
                              </span>

                            </div>

                          </td>

                          {/* STATUS */}

                          <td>

                            <span
                              className={`product-status ${getStatusClass(
                                productStatus
                              )}`}
                            >

                              <span className="product-status-dot" />

                              {productStatus}

                            </span>

                          </td>

                          {/* ACTION */}

                          <td>

                            <div className="product-actions">

                              <button
                                type="button"
                                title="View product"
                                aria-label={`View ${productName}`}
                                onClick={() =>
                                  handleViewProduct(
                                    productId
                                  )
                                }
                              >
                                <i className="bi bi-eye" />
                              </button>

                              <button
                                type="button"
                                title="Edit product"
                                aria-label={`Edit ${productName}`}
                                onClick={() =>
                                  handleEditProduct(
                                    productId
                                  )
                                }
                              >
                                <i className="bi bi-pencil" />
                              </button>

                              <button
                                type="button"
                                className="delete-action"
                                title="Delete product"
                                aria-label={`Delete ${productName}`}
                                disabled={
                                  deletingId ===
                                  productId
                                }
                                onClick={() =>
                                  handleDelete(
                                    productId
                                  )
                                }
                              >
                                {deletingId ===
                                productId ? (
                                  <span className="mini-spinner" />
                                ) : (
                                  <i className="bi bi-trash3" />
                                )}
                              </button>

                            </div>

                          </td>

                        </tr>
                      );
                    }
                  )

                ) : (

                  <tr>

                    <td
                      colSpan="8"
                      className="products-empty"
                    >
                      <EmptyProducts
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

        {/* ===================================================
            CARD VIEW
        ==================================================== */}

        {viewMode === "card" && (

          <div className="products-grid">

            {paginatedProducts.length > 0 ? (

              paginatedProducts.map(
                (product) => {

                  const productId =
                    product?.id;

                  const productName =
                    getProductName(product);

                  const productCategory =
                    getProductCategory(product);

                  const productSeller =
                    getProductSeller(product);

                  const productPrice =
                    getProductPrice(product);

                  const productOldPrice =
                    getProductOldPrice(product);

                  const productStock =
                    getProductStock(product);

                  const productRating =
                    getProductRating(product);

                  const reviewCount =
                    getProductReviewCount(
                      product
                    );

                  const productStatus =
                    getProductStatus(product);

                  const productImage =
                    getProductImage(product);

                  return (
                    <article
                      className="seller-product-card"
                      key={productId}
                    >

                      {/* IMAGE */}

                      <div className="seller-product-image">

                        <img
                          src={productImage}
                          alt={productName}
                          onError={(
                            event
                          ) => {
                            if (
                              event
                                .currentTarget
                                .src
                                .includes(
                                  PLACEHOLDER_IMAGE
                                )
                            ) {
                              return;
                            }

                            event.currentTarget.src =
                              PLACEHOLDER_IMAGE;
                          }}
                        />

                        {product.badge && (
                          <span className="product-badge">
                            {product.badge}
                          </span>
                        )}

                        <span
                          className={`product-status card-status ${getStatusClass(
                            productStatus
                          )}`}
                        >
                          <span className="product-status-dot" />
                          {productStatus}
                        </span>

                      </div>

                      {/* CONTENT */}

                      <div className="seller-product-content">

                        <div className="seller-product-top">

                          <span className="product-card-category">
                            {productCategory}
                          </span>

                          <span className="product-card-id">
                            {productId}
                          </span>

                        </div>

                        <h3 title={productName}>
                          {productName}
                        </h3>

                        <p className="product-card-seller">

                          <i className="bi bi-shop" />

                          {productSeller}

                        </p>

                        {/* RATING */}

                        <div className="product-card-rating">

                          <span>

                            <i className="bi bi-star-fill" />

                            {Number(
                              productRating
                            ).toFixed(1)}

                          </span>

                          <small>
                            (
                            {
                              reviewCount
                            }{" "}
                            reviews)
                          </small>

                        </div>

                        {/* PRICE */}

                        <div className="product-card-price">

                          <strong>
                            ₹
                            {productPrice.toLocaleString(
                              "en-IN"
                            )}
                          </strong>

                          {productOldPrice >
                            productPrice && (
                            <del>
                              ₹
                              {productOldPrice.toLocaleString(
                                "en-IN"
                              )}
                            </del>
                          )}

                        </div>

                        {/* STOCK */}

                        <div className="product-card-stock">

                          <span>

                            <i className="bi bi-box-seam" />

                            Stock

                          </span>

                          <strong
                            className={
                              productStock <= 0
                                ? "stock-out"
                                : productStock <=
                                  10
                                ? "stock-low"
                                : ""
                            }
                          >
                            {productStock}
                          </strong>

                        </div>

                        {/* ACTIONS */}

                        <div className="product-card-actions">

                          <button
                            type="button"
                            onClick={() =>
                              handleViewProduct(
                                productId
                              )
                            }
                          >
                            <i className="bi bi-eye" />
                            View
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleEditProduct(
                                productId
                              )
                            }
                          >
                            <i className="bi bi-pencil" />
                            Edit
                          </button>

                          <button
                            type="button"
                            className="delete-action"
                            disabled={
                              deletingId ===
                              productId
                            }
                            onClick={() =>
                              handleDelete(
                                productId
                              )
                            }
                            aria-label={`Delete ${productName}`}
                          >
                            {deletingId ===
                            productId ? (
                              <span className="mini-spinner" />
                            ) : (
                              <i className="bi bi-trash3" />
                            )}
                          </button>

                        </div>

                      </div>

                    </article>
                  );
                }
              )

            ) : (

              <div className="products-card-empty">

                <EmptyProducts
                  onClear={clearFilters}
                />

              </div>

            )}

          </div>
        )}

        {/* ===================================================
            PAGINATION
        ==================================================== */}

        {filteredProducts.length > 0 &&
          totalPages > 1 && (

            <div className="products-pagination">

              <div className="pagination-info">

                <span>
                  Showing{" "}
                  <strong>
                    {showingStart}
                  </strong>
                  {" - "}
                  <strong>
                    {showingEnd}
                  </strong>
                  {" of "}
                  <strong>
                    {
                      filteredProducts.length
                    }
                  </strong>
                  {" products"}
                </span>

              </div>

              <div className="pagination-controls">

                <button
                  type="button"
                  className="pagination-arrow"
                  disabled={
                    safeCurrentPage ===
                    1
                  }
                  onClick={
                    goToPrevious
                  }
                  aria-label="Previous page"
                >
                  <i className="bi bi-chevron-left" />
                </button>

                <div className="pagination-pages">

                  {pageNumbers.map(
                    (page, index) => {

                      if (
                        page ===
                          "left-ellipsis" ||
                        page ===
                          "right-ellipsis"
                      ) {
                        return (
                          <span
                            className="pagination-ellipsis"
                            key={`${page}-${index}`}
                          >
                            ...
                          </span>
                        );
                      }

                      return (
                        <button
                          type="button"
                          key={page}
                          className={
                            safeCurrentPage ===
                            page
                              ? "active"
                              : ""
                          }
                          onClick={() =>
                            goToPage(
                              page
                            )
                          }
                          aria-label={`Go to page ${page}`}
                          aria-current={
                            safeCurrentPage ===
                            page
                              ? "page"
                              : undefined
                          }
                        >
                          {page}
                        </button>
                      );
                    }
                  )}

                </div>

                <button
                  type="button"
                  className="pagination-arrow"
                  disabled={
                    safeCurrentPage ===
                    totalPages
                  }
                  onClick={
                    goToNext
                  }
                  aria-label="Next page"
                >
                  <i className="bi bi-chevron-right" />
                </button>

              </div>

            </div>
          )}

        {/* ===================================================
            FOOTER
        ==================================================== */}

        <div className="products-footer">

          <span>
            Showing{" "}
            <strong>
              {paginatedProducts.length}
            </strong>{" "}
            products on this page
          </span>

          <button
            type="button"
            onClick={
              handleInventory
            }
          >
            <i className="bi bi-archive" />
            Manage Inventory
          </button>

        </div>

      </section>

    </div>
  );
};

/* =========================================================
   SUMMARY CARD
========================================================= */

const SummaryCard = ({
  icon,
  label,
  value,
  className = "",
}) => {
  return (
    <div
      className={`product-summary-card ${className}`}
    >
      <div className="summary-icon">
        <i
          className={`bi ${icon}`}
          aria-hidden="true"
        />
      </div>

      <div className="summary-content">

        <span>
          {label}
        </span>

        <strong>
          {value}
        </strong>

      </div>
    </div>
  );
};

/* =========================================================
   EMPTY PRODUCTS
========================================================= */

const EmptyProducts = ({
  onClear,
}) => {
  return (
    <div className="products-empty-content">

      <div className="empty-products-icon">
        <i className="bi bi-box-seam" />
      </div>

      <h3>
        No products found
      </h3>

      <p>
        No products match your current
        search or filters.
      </p>

      <button
        type="button"
        onClick={onClear}
      >
        <i className="bi bi-arrow-counterclockwise" />
        Clear Filters
      </button>

    </div>
  );
};

export default SellerProducts;
