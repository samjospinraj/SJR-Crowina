import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import Header from "../../components/header/Header";
import Footer from "../../components/footer/Footer";
import CategoryMenu from "../../components/header/CategoryMenu";
import Hero from "../../components/header/heroSlides";

import ProductGrid from "../../components/product/ProductGrid";
import TopSellers from "../../components/seller/TopSellers";

import { categories } from "../../data/categories/categories";
import { products } from "../../data/products/products";
import { publicProductApi } from "../../api/publicProductApi";

import "../../styles/home/Home.css";
import "../../styles/public/RoyalHeader.css";

/* ============================================================
   CATEGORY DRAG SCROLL

   Desktop:
   Mouse drag → horizontal scrolling

   Mobile:
   Normal touch scrolling is handled by CSS
============================================================ */

const useDragScroll = () => {
  const ref = useRef(null);

  const dragState = useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  /* ============================================================
     MOUSE DOWN
  ============================================================ */

  const handleMouseDown = (event) => {
    const element = ref.current;

    if (!element) {
      return;
    }

    /*
      Only handle left mouse button
    */

    if (event.button !== 0) {
      return;
    }

    dragState.current.isDown = true;
    dragState.current.moved = false;

    dragState.current.startX =
      event.pageX - element.offsetLeft;

    dragState.current.scrollLeft =
      element.scrollLeft;
  };

  /* ============================================================
     MOUSE MOVE
  ============================================================ */

  const handleMouseMove = (event) => {
    const element = ref.current;

    if (
      !element ||
      !dragState.current.isDown
    ) {
      return;
    }

    const currentX =
      event.pageX - element.offsetLeft;

    const distance =
      currentX -
      dragState.current.startX;

    /*
      Detect actual dragging
    */

    if (Math.abs(distance) > 5) {
      dragState.current.moved = true;
    }

    /*
      Prevent text selection
      while dragging
    */

    event.preventDefault();

    /*
      Drag speed
    */

    const dragSpeed = 1.5;

    element.scrollLeft =
      dragState.current.scrollLeft -
      distance * dragSpeed;
  };

  /* ============================================================
     END DRAG
  ============================================================ */

  const handleMouseUp = () => {
    dragState.current.isDown = false;
  };

  /* ============================================================
     MOUSE LEAVE
  ============================================================ */

  const handleMouseLeave = () => {
    dragState.current.isDown = false;
  };

  /* ============================================================
     PREVENT LINK CLICK AFTER DRAG
  ============================================================ */

  const handleClickCapture = (event) => {
    if (dragState.current.moved) {
      event.preventDefault();
      event.stopPropagation();

      /*
        Reset after blocking click
      */

      dragState.current.moved = false;
    }
  };

  /* ============================================================
     RETURN
  ============================================================ */

  return {
    ref,

    onMouseDown: handleMouseDown,

    onMouseMove: handleMouseMove,

    onMouseUp: handleMouseUp,

    onMouseLeave: handleMouseLeave,

    onClickCapture: handleClickCapture,
  };
};


/* ============================================================
   HOME COMPONENT
============================================================ */

const Home = () => {
  const categoryDrag = useDragScroll();
  const [approvedProducts, setApprovedProducts] = useState([]);
  const [productLoadError, setProductLoadError] = useState("");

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

  /*
    Make sure categories is always an array
  */

  const categoryList = Array.isArray(
    categories
  )
    ? categories.filter(Boolean)
    : [];

  /*
    Make sure products is always an array
  */

  const demoProductList = Array.isArray(
    products
  )
    ? products.filter(Boolean)
    : [];
  const approvedIds = new Set(
    approvedProducts.map((product) => String(product.id))
  );
  const productList = [
    ...approvedProducts,
    ...demoProductList.filter(
      (product) => !approvedIds.has(String(product.id))
    ),
  ];

  return (
    <div className="home-page">

      {/* ======================================================
          HEADER
      ====================================================== */}

      <Header />

      {/* ======================================================
          CATEGORY MENU
      ====================================================== */}

      <CategoryMenu />

      {/* ======================================================
          HERO
      ====================================================== */}

      <Hero />


      {/* ======================================================
          SHOP BY CATEGORY
      ====================================================== */}

      <section className="home-section categories-section">

        {/* ----------------------------------------------------
            SECTION HEADER
        ---------------------------------------------------- */}

        <div className="section-header">

          <div>

            <span className="section-label">
              Explore
            </span>

            <h2>
              Shop by Category
            </h2>

          </div>

        </div>

        {/* ----------------------------------------------------
            HORIZONTAL CATEGORY SCROLL
        ---------------------------------------------------- */}

        <div
          className="categories-scroll"
          ref={categoryDrag.ref}
          onMouseDown={
            categoryDrag.onMouseDown
          }
          onMouseMove={
            categoryDrag.onMouseMove
          }
          onMouseUp={
            categoryDrag.onMouseUp
          }
          onMouseLeave={
            categoryDrag.onMouseLeave
          }
          onClickCapture={
            categoryDrag.onClickCapture
          }
        >

          <div className="categories-grid">

            {categoryList.length > 0 ? (

              categoryList.map(
                (category) => {

                  /*
                    Safety check
                  */

                  if (!category?.id) {
                    return null;
                  }

                  const categoryId =
                    String(
                      category.id
                    ).trim();

                  const categoryName =
                    category.name ||
                    categoryId;

                  return (

                    <Link
                      key={categoryId}
                      to={`/category/${encodeURIComponent(
                        categoryId
                      )}`}
                      className="home-category-card"
                    >

                      {/* ==================================
                          CATEGORY IMAGE
                      ================================== */}

                      <div className="home-category-image-wrapper">

                        {category.image ? (

                          <img
                            src={
                              category.image
                            }
                            alt={
                              categoryName
                            }
                            className="home-category-image"
                            loading="lazy"
                            draggable="false"
                          />

                        ) : (

                          <div
                            className="home-category-icon"
                            aria-hidden="true"
                          >
                            📦
                          </div>

                        )}

                      </div>


                      {/* ==================================
                          CATEGORY NAME
                      ================================== */}

                      <strong>
                        {categoryName}
                      </strong>


                      {/* ==================================
                          PRODUCT COUNT
                      ================================== */}

                      {category.productCount !==
                        undefined && (

                        <small>
                          {
                            category.productCount
                          }{" "}
                          products
                        </small>

                      )}

                    </Link>

                  );
                }
              )

            ) : (

              /*
                No categories
              */

              <div className="category-empty">

                <div className="category-empty-icon">
                  📂
                </div>

                <p>
                  No categories available.
                </p>

              </div>

            )}

          </div>

        </div>

      </section>


      {/* ======================================================
          POPULAR PRODUCTS
      ====================================================== */}

      <section className="home-section products-section">

        {/* ----------------------------------------------------
            SECTION HEADER
        ---------------------------------------------------- */}

        <div className="section-header">

          <div>

            <span className="section-label">
              Featured
            </span>

            <h2>
              Popular Products
            </h2>

          </div>


          {/* --------------------------------------------------
              VIEW ALL
          -------------------------------------------------- */}

          <Link
            to="/category"
            className="view-all-button"
          >
            View All
          </Link>

        </div>

        {productLoadError && (
          <p className="product-load-error" role="status">
            Live products could not be loaded: {productLoadError}
          </p>
        )}

        {/* ----------------------------------------------------
            PRODUCT GRID
        ---------------------------------------------------- */}

        {productList.length > 0 ? (

          <ProductGrid
            products={productList}
          />

        ) : (

          <div className="category-empty">

            <div className="category-empty-icon">
              🛍️
            </div>

            <h3>
              No Products Available
            </h3>

            <p>
              Products will appear here
              when they are added.
            </p>

          </div>

        )}

      </section>


      {/* ======================================================
          TOP SELLERS
      ====================================================== */}

      <section className="home-section sellers-section">

        {/* ----------------------------------------------------
            SECTION HEADER
        ---------------------------------------------------- */}

        <div className="section-header">

          <div>

            <span className="section-label">
              Trusted Stores
            </span>

            <h2>
              Top Sellers
            </h2>

          </div>


          {/* --------------------------------------------------
              VIEW ALL
          -------------------------------------------------- */}

          <Link
            to="/sellers"
            className="view-all-button"
          >
            View All
          </Link>

        </div>


        {/* ----------------------------------------------------
            SELLERS
        ---------------------------------------------------- */}

        <TopSellers />

      </section>


      {/* ======================================================
          FOOTER
      ====================================================== */}

      <Footer />

    </div>
  );
};

export default Home;