import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Link,
  useParams,
} from "react-router-dom";


import Header from "../../components/header/Header";
import Footer from "../../components/footer/Footer";
import ProductGrid from "../../components/product/ProductGrid";
import Subcategory from "../../components/category/Subcategory";
import ProductFilter from "../../components/category/ProductFilter";
import SearchBar from "../../components/category/SearchBar";
import Pagination from "../../components/category/Pagination";

import { products } from "../../data/products/products";
import { categories } from "../../data/categories/categories";
import { publicProductApi } from "../../api/publicProductApi";

import "../../styles/category/CategoryPage.css";
import CategoryMenu from "../../components/header/CategoryMenu";

const Category = () => {
  const { categoryName } = useParams();

  /* =====================================================
     SAFE CATEGORY NAME
  ===================================================== */

  const selectedCategory = useMemo(() => {
    if (!categoryName) {
      return "";
    }

    try {
      return decodeURIComponent(
        categoryName
      )
        .trim()
        .toLowerCase();
    } catch (error) {
      console.error(
        "Invalid category URL:",
        error
      );

      return String(categoryName)
        .trim()
        .toLowerCase();
    }
  }, [categoryName]);

  /* =====================================================
     CURRENT CATEGORY
  ===================================================== */

  const currentCategory = useMemo(() => {
    if (!selectedCategory) {
      return null;
    }

    return categories.find(
      (category) =>
        String(category.id)
          .trim()
          .toLowerCase() ===
        selectedCategory
    );
  }, [selectedCategory]);

  /* =====================================================
     STATE
  ===================================================== */

  const [selectedSubcategory, setSelectedSubcategory] =
    useState("");

  const [searchTerm, setSearchTerm] =
    useState("");

  const [filters, setFilters] = useState({
    minPrice: "",
    maxPrice: "",
    rating: "",
    availability: "",
    sort: "",
  });

  const [currentPage, setCurrentPage] =
    useState(1);

  const [approvedProducts, setApprovedProducts] =
    useState([]);

  const [productLoadError, setProductLoadError] =
    useState("");

  const productsPerPage = 12;

  useEffect(() => {
    const controller = new AbortController();

    publicProductApi
      .listAll({ signal: controller.signal })
      .then(({ items }) => {
        setApprovedProducts(items);
        setProductLoadError("");
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setProductLoadError(error.message);
        }
      });

    return () => controller.abort();
  }, []);

  const allProducts = useMemo(() => {
    const productById = new Map();
    approvedProducts.forEach((product) => {
      productById.set(String(product.id), product);
    });

    (Array.isArray(products) ? products : [])
      .filter(Boolean)
      .forEach((product) => {
        const id = String(product.id);
        if (!productById.has(id)) {
          productById.set(id, product);
        }
      });

    return [...productById.values()];
  }, [approvedProducts]);

  /* =====================================================
     RESET WHEN CATEGORY CHANGES
  ===================================================== */

  useEffect(() => {
    setSelectedSubcategory("");
    setSearchTerm("");

    setFilters({
      minPrice: "",
      maxPrice: "",
      rating: "",
      availability: "",
      sort: "",
    });

    setCurrentPage(1);
  }, [selectedCategory]);

  /* =====================================================
     CATEGORY PRODUCTS
  ===================================================== */

  const categoryProducts = useMemo(() => {
    /* -----------------------------------------------
       NO CATEGORY
       Show all products
    ----------------------------------------------- */

    if (!selectedCategory) {
      return allProducts;
    }

    /* -----------------------------------------------
       CATEGORY FILTER
    ----------------------------------------------- */

    return allProducts.filter((product) => {
      if (!product) {
        return false;
      }

      const productCategory = String(
        product.category || ""
      )
        .trim()
        .toLowerCase();
      const productCategoryId = String(
        product.categoryId || ""
      )
        .trim()
        .toLowerCase();
      const productCategoryKey = productCategory
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

      return (
        productCategory ===
          selectedCategory ||
        productCategoryKey === selectedCategory ||
        productCategoryId === selectedCategory
      );
    });
  }, [allProducts, selectedCategory]);

  /* =====================================================
     SUBCATEGORIES
  ===================================================== */

  const subcategories = useMemo(() => {
    const values = categoryProducts
      .map((product) =>
        String(
          product.subcategory || ""
        ).trim()
      )
      .filter(Boolean);

    return [...new Set(values)];
  }, [categoryProducts]);

  /* =====================================================
     FILTER + SEARCH + SORT
  ===================================================== */

  const filteredProducts = useMemo(() => {
    let result = [...categoryProducts];

    /* =================================================
       SUBCATEGORY
    ================================================= */

    if (selectedSubcategory) {
      const selectedSub =
        selectedSubcategory
          .trim()
          .toLowerCase();

      result = result.filter((product) => {
        const productSubcategory =
          String(
            product.subcategory || ""
          )
            .trim()
            .toLowerCase();

        return (
          productSubcategory ===
          selectedSub
        );
      });
    }

    /* =================================================
       SEARCH
    ================================================= */

    const search =
      searchTerm
        .trim()
        .toLowerCase();

    if (search) {
      result = result.filter(
        (product) => {
          const name =
            String(
              product.name || ""
            ).toLowerCase();

          const category =
            String(
              product.category || ""
            ).toLowerCase();

          const subcategory =
            String(
              product.subcategory || ""
            ).toLowerCase();

          const description =
            String(
              product.description || ""
            ).toLowerCase();

          const seller =
            String(
              product.seller || ""
            ).toLowerCase();

          return (
            name.includes(search) ||
            category.includes(search) ||
            subcategory.includes(search) ||
            description.includes(search) ||
            seller.includes(search)
          );
        }
      );
    }

    /* =================================================
       MIN PRICE
    ================================================= */

    if (filters.minPrice !== "") {
      const minPrice =
        Number(filters.minPrice);

      if (!Number.isNaN(minPrice)) {
        result = result.filter(
          (product) =>
            Number(product.price || 0) >=
            minPrice
        );
      }
    }

    /* =================================================
       MAX PRICE
    ================================================= */

    if (filters.maxPrice !== "") {
      const maxPrice =
        Number(filters.maxPrice);

      if (!Number.isNaN(maxPrice)) {
        result = result.filter(
          (product) =>
            Number(product.price || 0) <=
            maxPrice
        );
      }
    }

    /* =================================================
       RATING
    ================================================= */

    if (filters.rating !== "") {
      const minimumRating =
        Number(filters.rating);

      if (!Number.isNaN(minimumRating)) {
        result = result.filter(
          (product) =>
            Number(product.rating || 0) >=
            minimumRating
        );
      }
    }

    /* =================================================
       AVAILABILITY
    ================================================= */

    if (
      filters.availability ===
      "in-stock"
    ) {
      result = result.filter(
        (product) => {
          const stock = Number(
            product.stock ??
              product.stack ??
              0
          );

          return stock > 0;
        }
      );
    }

    if (
      filters.availability ===
      "out-of-stock"
    ) {
      result = result.filter(
        (product) => {
          const stock = Number(
            product.stock ??
              product.stack ??
              0
          );

          return stock <= 0;
        }
      );
    }

    /* =================================================
       SORT
    ================================================= */

    switch (filters.sort) {
      /* -----------------------------------------------
         LOW PRICE
      ----------------------------------------------- */

      case "price-low":
        result.sort(
          (a, b) =>
            Number(a.price || 0) -
            Number(b.price || 0)
        );
        break;

      /* -----------------------------------------------
         HIGH PRICE
      ----------------------------------------------- */

      case "price-high":
        result.sort(
          (a, b) =>
            Number(b.price || 0) -
            Number(a.price || 0)
        );
        break;

      /* -----------------------------------------------
         HIGH RATING
      ----------------------------------------------- */

      case "rating-high":
        result.sort(
          (a, b) =>
            Number(b.rating || 0) -
            Number(a.rating || 0)
        );
        break;

      /* -----------------------------------------------
         NAME A-Z
      ----------------------------------------------- */

      case "name-az":
        result.sort(
          (a, b) =>
            String(a.name || "").localeCompare(
              String(b.name || "")
            )
        );
        break;

      /* -----------------------------------------------
         DEFAULT
      ----------------------------------------------- */

      default:
        break;
    }

    return result;
  }, [
    categoryProducts,
    selectedSubcategory,
    searchTerm,
    filters,
  ]);

  /* =====================================================
     PAGINATION
  ===================================================== */

  const totalPages = Math.max(
    1,
    Math.ceil(
      filteredProducts.length /
        productsPerPage
    )
  );

  /* =====================================================
     KEEP PAGE VALID
  ===================================================== */

  useEffect(() => {
    if (
      currentPage > totalPages
    ) {
      setCurrentPage(totalPages);
    }
  }, [
    currentPage,
    totalPages,
  ]);

  /* =====================================================
     PAGE DATA
  ===================================================== */

  const startIndex =
    (currentPage - 1) *
    productsPerPage;

  const endIndex =
    startIndex +
    productsPerPage;

  const paginatedProducts =
    filteredProducts.slice(
      startIndex,
      endIndex
    );

  /* =====================================================
     HANDLERS
  ===================================================== */

  const handleSubcategoryChange =
    (value) => {
      setSelectedSubcategory(
        value || ""
      );

      setCurrentPage(1);
    };

  const handleSearchChange =
    (value) => {
      setSearchTerm(
        value || ""
      );

      setCurrentPage(1);
    };

  const handleFilterChange =
    (name, value) => {
      setFilters(
        (previous) => ({
          ...previous,
          [name]: value,
        })
      );

      setCurrentPage(1);
    };

  const handleResetFilters = () => {
    setFilters({
      minPrice: "",
      maxPrice: "",
      rating: "",
      availability: "",
      sort: "",
    });

    setCurrentPage(1);
  };

  const handleClearAll = () => {
    setSearchTerm("");
    setSelectedSubcategory("");

    setFilters({
      minPrice: "",
      maxPrice: "",
      rating: "",
      availability: "",
      sort: "",
    });

    setCurrentPage(1);
  };

  const handlePageChange =
    (page) => {
      const safePage = Math.min(
        Math.max(
          Number(page) || 1,
          1
        ),
        totalPages
      );

      setCurrentPage(
        safePage
      );

      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });
    };

  /* =====================================================
     DISPLAY DATA
  ===================================================== */

  const displayCategory =
    currentCategory?.name ||
    (selectedCategory
      ? selectedCategory
          .charAt(0)
          .toUpperCase() +
        selectedCategory.slice(1)
      : "All Products");

  const categoryDescription =
    currentCategory?.description ||
    `Explore the best ${displayCategory.toLowerCase()} products on CROWNIA.`;

  /* =====================================================
     CATEGORY IMAGE
  ===================================================== */

  const categoryImage =
    currentCategory?.image || "";

  /* =====================================================
     RENDER
  ===================================================== */

  return (
    
    <main className="category-page">
      <Header/>
      <CategoryMenu/>

      {/* =================================================
         CATEGORY HERO
      ================================================= */}

      <section className="category-hero">

        <div className="category-hero-content">

          <span className="category-label">
            CROWNIA CATEGORY
          </span>

          <h1>
            {displayCategory}
          </h1>

          <p>
            {categoryDescription}
          </p>

          {productLoadError && (
            <p className="product-load-error" role="status">
              Live products could not be loaded: {productLoadError}
            </p>
          )}

          <span className="category-product-count">
            {filteredProducts.length}{" "}
            products available
          </span>

        </div>

        {categoryImage && (
          <div className="category-hero-image">

            <img
              src={categoryImage}
              alt={displayCategory}
              loading="lazy"
            />

          </div>
        )}

      </section>

      {/* =================================================
         CATEGORY NAVIGATION
      ================================================= */}

      {Array.isArray(categories) &&
        categories.length > 0 && (
          <section
            className="category-navigation"
            aria-label="Categories"
          >

            <div className="category-navigation-inner">

              {/* ALL PRODUCTS */}

              <Link
                to="/category"
                className={`category-navigation-item ${
                  !selectedCategory
                    ? "active"
                    : ""
                }`}
              >

                <span>
                  All Products
                </span>

              </Link>

              {/* CATEGORIES */}

              {categories.map(
                (category) => {

                  if (!category) {
                    return null;
                  }

                  const categoryId =
                    String(
                      category.id || ""
                    ).trim();

                  if (!categoryId) {
                    return null;
                  }

                  const isActive =
                    selectedCategory ===
                    categoryId.toLowerCase();

                  return (
                    <Link
                      key={categoryId}
                      to={`/category/${encodeURIComponent(
                        categoryId
                      )}`}
                      className={`category-navigation-item ${
                        isActive
                          ? "active"
                          : ""
                      }`}
                    >

                      {category.image && (
                        <img
                          src={
                            category.image
                          }
                          alt={
                            category.name ||
                            categoryId
                          }
                          loading="lazy"
                        />
                      )}

                      <span>
                        {category.name ||
                          categoryId}
                      </span>

                    </Link>
                  );
                }
              )}

            </div>

          </section>
        )}

      {/* =================================================
         PRODUCTS SECTION
      ================================================= */}

      <section className="category-products-section">

        {/* =================================================
           PRODUCTS HEADER
        ================================================= */}

        <div className="category-products-header">

          <div>

            <span className="category-products-label">
              SHOP NOW
            </span>

            <h2>
              {displayCategory}{" "}
              Products
            </h2>

          </div>

          <Link
            to="/"
            className="category-back-button"
          >
            ← Back Home
          </Link>

        </div>

        {/* =================================================
           SEARCH
        ================================================= */}

        <SearchBar
          searchTerm={searchTerm}
          onSearchChange={
            handleSearchChange
          }
          onClear={() =>
            handleSearchChange("")
          }
        />

        {/* =================================================
           SUBCATEGORY
        ================================================= */}

        {subcategories.length > 0 && (
          <Subcategory
            subcategories={
              subcategories
            }
            selectedSubcategory={
              selectedSubcategory
            }
            onSubcategoryChange={
              handleSubcategoryChange
            }
          />
        )}

        {/* =================================================
           FILTER
        ================================================= */}

        <ProductFilter
          filters={filters}
          onFilterChange={
            handleFilterChange
          }
          onReset={
            handleResetFilters
          }
        />

        {/* =================================================
           RESULT COUNT
        ================================================= */}

        {filteredProducts.length >
          0 && (
          <div className="category-result-count">

            Showing{" "}
            <strong>
              {startIndex + 1}
            </strong>
            –
            <strong>
              {Math.min(
                endIndex,
                filteredProducts.length
              )}
            </strong>{" "}
            of{" "}
            <strong>
              {
                filteredProducts.length
              }
            </strong>{" "}
            products

          </div>
        )}

        {/* =================================================
           NO PRODUCTS
        ================================================= */}

        {filteredProducts.length ===
        0 ? (

          <div className="category-empty">

            <div
              className="category-empty-icon"
              aria-hidden="true"
            >
              🛍️
            </div>

            <h3>
              No Products Found
            </h3>

            <p>
              Try changing your
              search or filters
              to find products.
            </p>

            <button
              type="button"
              className="category-empty-button"
              onClick={
                handleClearAll
              }
            >
              Clear Filters
            </button>

          </div>

        ) : (

          <>

            {/* =================================================
               PRODUCT GRID
            ================================================= */}

            <ProductGrid
              products={
                paginatedProducts
              }
            />

            {/* =================================================
               PAGINATION
            ================================================= */}

            {totalPages > 1 && (
              <Pagination
                currentPage={
                  currentPage
                }
                totalPages={
                  totalPages
                }
                onPageChange={
                  handlePageChange
                }
              />
            )}

          </>

        )}

      </section>
      <Footer/>
    </main>
  );
};

export default Category;