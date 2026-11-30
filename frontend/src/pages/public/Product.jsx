import {
    useEffect,
    useState,
} from "react";

import {
    useParams,
    Link,
    useNavigate,
} from "react-router-dom";

import { products } from "../../data/products/products";
import { publicProductApi } from "../../api/publicProductApi";

import Header from "../../components/header/Header";
import Footer from "../../components/footer/Footer";
import CategoryMenu from "../../components/header/CategoryMenu";

import ProductImages from "../../components/product/common/ProductImages";
import ProductRating from "../../components/product/common/ProductRating";
import ProductQuantity from "../../components/product/common/ProductQuantity";
import ProductTabs from "../../components/product/common/ProductTabs";
import RelatedProducts from "../../components/product/common/RelatedProducts";
import ProductVideo from "../../components/product/common/ProductVideo";
import ProductVariants from "../../components/product/common/ProductVariants";

import { useCart } from "../../contexts/CartContext";

import {
    useWishlist,
} from "../../contexts/WishlistContext";

import "../../styles/product/Product.css";


const Product = () => {

    const {
        productId,
    } = useParams();

    const navigate =
        useNavigate();


    /* =====================================================
       CART CONTEXT
    ===================================================== */

    const {
        cartItems,
        addToCart,
    } = useCart();


    /* =====================================================
       WISHLIST CONTEXT
    ===================================================== */

    const {
        isWishlisted,
        toggleWishlist,
    } = useWishlist();


    const staticProduct =
        products.find(
            (item) =>
                String(item.id) ===
                String(productId)
        );

    const [
        remoteProductState,
        setRemoteProductState,
    ] = useState(() => ({
        productId,
        product: null,
        loading: !staticProduct,
        error: "",
    }));

    useEffect(() => {
        if (staticProduct) return undefined;

        const controller = new AbortController();

        publicProductApi
            .getOne(productId, { signal: controller.signal })
            .then((loadedProduct) => {
                setRemoteProductState({
                    productId,
                    product: loadedProduct,
                    loading: false,
                    error: "",
                });
            })
            .catch((error) => {
                if (error.name !== "AbortError") {
                    setRemoteProductState({
                        productId,
                        product: null,
                        loading: false,
                        error: error.message,
                    });
                }
            });

        return () => controller.abort();
    }, [productId, staticProduct]);

    const currentRemoteProductState =
        remoteProductState.productId === productId
            ? remoteProductState
            : null;

    const remoteProduct =
        currentRemoteProductState?.product || null;

    const product =
        staticProduct ||
        remoteProduct || {
            id: productId,
            variants: [],
            images: [],
            reviews: [],
            stockQuantity: 0,
        };

    const isProductLoading =
        !staticProduct &&
        (!currentRemoteProductState ||
            currentRemoteProductState.loading);

    const productLoadError =
        currentRemoteProductState?.error || "";


    /* =====================================================
       STATE
    ===================================================== */

    const [
        quantity,
        setQuantity,
    ] = useState(1);


    const [
        selectedVariant,
        setSelectedVariant,
    ] = useState(0);


    /* =====================================================
       BASIC PRODUCT DATA
    ===================================================== */

    const currentProductId =
        product.id;


    const productName =
        product.name ||
        "Unnamed Product";


    const productImage =
        product.image ||
        "";


    const productImages =
        Array.isArray(product.images) &&
        product.images.length > 0

            ? product.images.filter(Boolean)

            : productImage

            ? [productImage]

            : [];


    const productCategory =
        product.category ||
        "Other";


    const productSubcategory =
        product.subcategory ||
        "";


    const productSeller =
        product.seller ||
        product.sellerInfo?.name ||
        "Unknown Seller";


    const productRating =
        Number(product.rating) ||
        0;


    const productReviewCount =
        Number(product.reviewCount) ||
        (
            Array.isArray(product.reviews)
                ? product.reviews.length
                : 0
        );


    const description =
        product.description ||
        "Quality product from trusted seller.";


    /* =====================================================
       SHIPPING
    ===================================================== */

    const shipping =
        product.shipping || {};


    const deliveryText =
        shipping.delivery ||
        "Standard Delivery";


    const earliestDelivery =
        shipping.earliestDelivery ||
        "1-2 Days";


    const maximumDelivery =
        shipping.maximumDelivery ||
        "3-5 Days";


    const returnPolicy =
        shipping.returnPolicy ||
        "Standard Return Policy";


    const freeShipping =
        shipping.freeShipping === true;


    /* =====================================================
       DATES
    ===================================================== */

    const manufacturingDate =
        product.manufacturingDate ||
        product.manufactureDate ||
        "";


    const bestBefore =
        product.bestBefore ||
        "";


    /* =====================================================
       SELLER
    ===================================================== */

    const sellerVerified =
        product.sellerInfo?.verified === true;


    /* =====================================================
       BENEFITS & VIDEO
    ===================================================== */

    const benefits =
        Array.isArray(product.benefits)
            ? product.benefits
            : [];


    const productVideo =
        product.video ||
        product.productVideo ||
        "";


    /* =====================================================
       VARIANTS
    ===================================================== */

    const variants =
        Array.isArray(product.variants) &&
        product.variants.length > 0

            ? product.variants

            : [
                {
                    name: "Standard",

                    price:
                        Number(
                            product.price
                        ) || 0,

                    oldPrice:
                        Number(
                            product.oldPrice
                        ) || 0,

                    stack:
                        Number(
                            product.stack
                        ) || 0,
                },
            ];


    /* =====================================================
       CURRENT VARIANT
    ===================================================== */

    const currentVariant =
        variants[selectedVariant] ||
        variants[0];


    const variantName =
        currentVariant?.name ||
        "Standard";


    const currentPrice =
        Number(
            currentVariant?.price
        ) || 0;


    const oldPrice =
        Number(
            currentVariant?.oldPrice
        ) || 0;


    const currentVariantStock =
        Math.max(
            0,
            Number(
                currentVariant?.stack
            ) || 0
        );


    /* =====================================================
       MAXIMUM QUANTITY
    ===================================================== */

    const maximumProductOrder =
        Math.min(
            Number(
                product.maxOrderQuantity
            ) || 10,
            10
        );


    const maximumAllowedQuantity =
        Math.min(
            currentVariantStock,
            maximumProductOrder,
            10
        );


    const isVariantOutOfStock =
        currentVariantStock <= 0;


    /* =====================================================
       PRICE
    ===================================================== */

    const hasOldPrice =
        oldPrice > currentPrice;


    const discount =
        hasOldPrice
            ? Math.round(
                (
                    (
                        oldPrice -
                        currentPrice
                    ) /
                    oldPrice
                ) *
                100
            )
            : 0;


    /* =====================================================
       STOCK TEXT
    ===================================================== */

    const stockText =
        isVariantOutOfStock

            ? "Out of Stock"

            : currentVariantStock > 10

            ? "In Stock"

            : `Only ${currentVariantStock} left`;


    /* =====================================================
       WISHLIST STATE FROM CONTEXT
    ===================================================== */

    const productIsWishlisted =
        isWishlisted(
            currentProductId
        );


    /* =====================================================
       CART ITEM
    ===================================================== */

    const cartItem =
        Array.isArray(cartItems)
            ? cartItems.find(
                (item) => {

                    const sameProduct =
                        String(
                            item?.id
                        ) ===
                        String(
                            currentProductId
                        );


                    const itemVariant =
                        String(
                            item?.variant ||
                            "Standard"
                        )
                            .trim()
                            .toLowerCase();


                    const selectedVariantName =
                        String(
                            variantName ||
                            "Standard"
                        )
                            .trim()
                            .toLowerCase();


                    return (
                        sameProduct &&
                        itemVariant ===
                            selectedVariantName
                    );

                }
            )
            : undefined;


    const isInCart =
        Boolean(cartItem);


    /* =====================================================
       LOAD QUANTITY FROM CART
    ===================================================== */

    useEffect(() => {

        if (cartItem) {

            const savedQty =
                Number(
                    cartItem.quantity
                ) || 1;


            setQuantity(
                Math.min(
                    Math.max(
                        savedQty,
                        1
                    ),
                    maximumAllowedQuantity ||
                        1
                )
            );

        } else {

            setQuantity(1);

        }

    }, [
        currentProductId,
        variantName,
        cartItem,
        maximumAllowedQuantity,
    ]);

    if (!staticProduct && !remoteProduct) {
        return (
            <>
                <Header />
                <CategoryMenu />
                <main className="product-not-found">
                    <div className="product-not-found-content">
                        <h2>
                            {isProductLoading
                                ? "Loading Product"
                                : "Product Not Found"}
                        </h2>
                        <p>
                            {isProductLoading
                                ? "Please wait while we load this product."
                                : productLoadError ||
                                  "Sorry, this product is not available."}
                        </p>
                        <Link to="/">Back to Home</Link>
                    </div>
                </main>
                <Footer />
            </>
        );
    }


    /* =====================================================
       VARIANT CHANGE
    ===================================================== */

    const handleVariantChange =
        (index) => {

            if (
                index < 0 ||
                index >= variants.length
            ) {

                return;

            }


            setSelectedVariant(
                index
            );

        };


    /* =====================================================
       QUANTITY CHANGE
    ===================================================== */

    const handleQuantityChange =
        (value) => {

            if (value === "") {

                setQuantity("");

                return;

            }


            const qty =
                Number(value);


            if (
                Number.isNaN(qty)
            ) {

                return;

            }


            const safeQty =
                Math.min(
                    Math.max(
                        qty,
                        1
                    ),
                    maximumAllowedQuantity ||
                        1
                );


            setQuantity(
                safeQty
            );

        };


    /* =====================================================
       WISHLIST
    ===================================================== */

    const handleWishlist =
        () => {

            const success =
                toggleWishlist({

                    ...product,

                    id:
                        currentProductId,

                    name:
                        productName,

                    image:
                        productImage,

                    price:
                        currentPrice,

                    oldPrice,

                    category:
                        productCategory,

                    subcategory:
                        productSubcategory,

                    seller:
                        productSeller,

                    rating:
                        productRating,

                    reviewCount:
                        productReviewCount,

                    variant:
                        variantName,

                });


            /*
            -----------------------------------------------
            LOGIN REQUIRED
            -----------------------------------------------
            */

            if (!success) {

                alert(
                    "Please login to use wishlist."
                );

                navigate(
                    "/login"
                );

            }

        };


    /* =====================================================
       RELATED PRODUCTS
    ===================================================== */

    const relatedProducts =
        products.filter(
            (item) =>
                item.id !==
                    product.id &&
                item.category ===
                    productCategory
        );


    /* =====================================================
       CREATE CART VARIANT
    ===================================================== */

    const selectedVariantData = {

        ...currentVariant,

        name:
            variantName,

        price:
            currentPrice,

        oldPrice,

        stack:
            currentVariantStock,

    };


    /* =====================================================
       ADD TO BASKET
    ===================================================== */

    const handleAddToBasket =
        () => {

            if (
                isVariantOutOfStock
            ) {

                alert(
                    `${variantName} is out of stock.`
                );

                return;

            }


            const qty =
                Math.min(
                    Math.max(
                        Number(quantity) ||
                            1,
                        1
                    ),
                    maximumAllowedQuantity
                );


            const success =
                addToCart(
                    product,
                    qty,
                    selectedVariantData
                );


            if (success) {

                alert(
                    `${productName} (${variantName}) added to basket!`
                );

            }

        };


    /* =====================================================
       BUY NOW
       
       IMPORTANT:
       Buy Now should NOT use normal cart.

       It stores ONE product in:
       checkout_buy_now_item

       Then Checkout receives:
       ?type=buy-now
    ===================================================== */

    const handleBuyNow =
        () => {

            if (
                isVariantOutOfStock
            ) {

                alert(
                    `${variantName} is out of stock.`
                );

                return;

            }


            const qty =
                Math.min(
                    Math.max(
                        Number(quantity) ||
                            1,
                        1
                    ),
                    maximumAllowedQuantity
                );


            const buyNowItem = {

                ...product,

                id:
                    currentProductId,

                name:
                    productName,

                image:
                    productImage,

                price:
                    currentPrice,

                oldPrice,

                category:
                    productCategory,

                subcategory:
                    productSubcategory,

                seller:
                    productSeller,

                rating:
                    productRating,

                reviewCount:
                    productReviewCount,

                variant:
                    variantName,

                quantity:
                    qty,

                stack:
                    currentVariantStock,

                maxOrderQuantity:
                    maximumProductOrder,

            };


            try {

                localStorage.setItem(
                    "checkout_buy_now_item",
                    JSON.stringify(
                        buyNowItem
                    )
                );


                navigate(
                    "/checkout?type=buy-now"
                );

            } catch (error) {

                console.error(
                    "Buy Now error:",
                    error
                );

                alert(
                    "Unable to start Buy Now checkout."
                );

            }

        };


    /* =====================================================
       GO TO CART
    ===================================================== */

    const handleGoToCart =
        () => {

            navigate(
                "/cart"
            );

        };


    /* =====================================================
       RETURN
    ===================================================== */

    return (

        <>

            <Header />

            <CategoryMenu />


            <main className="product-detail-page">


                {/* =================================================
                    BACK BUTTON
                ================================================= */}

                <div className="product-top-nav">

                    <Link
                        to="/"
                        className="product-home-button"
                    >

                        🏠 Back to Home

                    </Link>

                </div>


                {/* =================================================
                    PRODUCT SECTION
                ================================================= */}

                <section className="product-detail-container">


                    {/* =================================================
                        LEFT
                    ================================================= */}

                    <div className="product-detail-left">

                        <ProductImages

                            images={
                                productImages
                            }

                            mainImage={
                                productImage
                            }

                            productName={
                                productName
                            }

                        />


                        {productVideo && (

                            <ProductVideo

                                video={
                                    productVideo
                                }

                                productName={
                                    productName
                                }

                            />

                        )}

                    </div>


                    {/* =================================================
                        RIGHT
                    ================================================= */}

                    <div className="product-detail-right">


                        {/* BADGE */}

                        {product.badge && (

                            <span className="product-fresh-badge">

                                {product.badge}

                            </span>

                        )}


                        {/* TITLE */}

                        <h1 className="product-detail-title">

                            {productName}

                        </h1>


                        {/* SELLER */}

                        <div className="product-seller">

                            <span>
                                Sold by
                            </span>

                            <strong>
                                {productSeller}
                            </strong>


                            {sellerVerified && (

                                <span className="seller-verified">

                                    ✓ Verified Seller

                                </span>

                            )}

                        </div>


                        {/* DESCRIPTION */}

                        <p className="product-detail-description">

                            {description}

                        </p>


                        {/* CATEGORY */}

                        <div className="product-category-info">

                            <span>
                                Category:
                            </span>

                            <strong>
                                {productCategory}
                            </strong>


                            {productSubcategory && (

                                <>

                                    <span>
                                        /
                                    </span>

                                    <strong>
                                        {productSubcategory}
                                    </strong>

                                </>

                            )}

                        </div>


                        {/* VARIANTS */}

                        <ProductVariants

                            variants={
                                variants
                            }

                            selectedVariant={
                                selectedVariant
                            }

                            onVariantChange={
                                handleVariantChange
                            }

                        />


                        {/* RATING */}

                        <div className="product-detail-rating-row">

                            <ProductRating

                                rating={
                                    productRating
                                }

                                reviewCount={
                                    productReviewCount
                                }

                            />

                        </div>


                        <div className="product-section-line" />


                        {/* PRICE */}

                        <div className="product-final-price">

                            <strong>

                                ₹
                                {currentPrice.toFixed(
                                    2
                                )}

                            </strong>


                            {hasOldPrice && (

                                <del>

                                    ₹
                                    {oldPrice.toFixed(
                                        2
                                    )}

                                </del>

                            )}


                            {discount > 0 && (

                                <span>

                                    {discount}% OFF

                                </span>

                            )}

                        </div>


                        {/* DELIVERY */}

                        <div className="product-delivery-box">


                            <div className="delivery-card">

                                <div className="delivery-icon">
                                    🚚
                                </div>

                                <small>
                                    DELIVERY
                                </small>

                                <strong>
                                    {deliveryText}
                                </strong>

                                <span>
                                    Earliest:
                                    {" "}
                                    {earliestDelivery}
                                </span>

                                <span>
                                    Maximum:
                                    {" "}
                                    {maximumDelivery}
                                </span>

                            </div>


                            <div className="delivery-card">

                                <div className="delivery-icon">
                                    📦
                                </div>

                                <small>
                                    RETURN POLICY
                                </small>

                                <strong>
                                    {returnPolicy}
                                </strong>

                                <span>
                                    Check product eligibility
                                </span>

                            </div>

                        </div>


                        {/* DATES */}

                        {(manufacturingDate ||
                            bestBefore) && (

                            <div className="product-date-information">


                                {manufacturingDate && (

                                    <div className="product-date-card">

                                        <span className="product-date-icon">
                                            🏭
                                        </span>

                                        <div className="product-date-text">

                                            <small>
                                                Manufacturing Date
                                            </small>

                                            <strong>
                                                {manufacturingDate}
                                            </strong>

                                        </div>

                                    </div>

                                )}


                                {bestBefore && (

                                    <div className="product-date-card">

                                        <span className="product-date-icon">
                                            ⏳
                                        </span>

                                        <div className="product-date-text">

                                            <small>
                                                Best Before
                                            </small>

                                            <strong>
                                                {bestBefore}
                                            </strong>

                                        </div>

                                    </div>

                                )}

                            </div>

                        )}


                        {/* QUANTITY */}

                        <div className="product-quantity-area">

                            <ProductQuantity

                                quantity={
                                    quantity
                                }

                                min={1}

                                max={
                                    maximumAllowedQuantity ||
                                    1
                                }

                                onChange={
                                    handleQuantityChange
                                }

                            />

                        </div>


                        {/* STOCK */}

                        <div className="product-variant-stock">


                            {isVariantOutOfStock ? (

                                <span className="variant-stock-out">

                                    {variantName}
                                    {" - "}
                                    Out of Stock

                                </span>

                            ) : (

                                <span className="variant-stock-available">

                                    {variantName}
                                    {" - "}
                                    {currentVariantStock}
                                    {" "}
                                    available

                                </span>

                            )}


                            {!isVariantOutOfStock && (

                                <small>

                                    Maximum{" "}
                                    {maximumAllowedQuantity}
                                    {" "}
                                    per order

                                </small>

                            )}

                        </div>


                        {/* =================================================
                            BUY AREA
                        ================================================= */}

                        <div className="product-buy-area">


                            {/* ADD TO BASKET */}

                            <button
                                type="button"
                                className="product-basket-button"
                                onClick={
                                    isInCart
                                        ? handleGoToCart
                                        : handleAddToBasket
                                }
                                disabled={
                                    isVariantOutOfStock
                                }
                            >

                                🛍{" "}

                                {isVariantOutOfStock

                                    ? "OUT OF STOCK"

                                    : isInCart

                                    ? "GO TO CART"

                                    : "ADD TO BASKET"}

                            </button>


                            {/* BUY NOW */}

                            <button
                                type="button"
                                className="product-buynow-button"
                                onClick={
                                    handleBuyNow
                                }
                                disabled={
                                    isVariantOutOfStock
                                }
                            >

                                ⚡{" "}

                                {isVariantOutOfStock
                                    ? "OUT OF STOCK"
                                    : "BUY NOW"}

                            </button>


                            {/* WISHLIST */}

                            <button
                                type="button"
                                className={`product-heart-button ${
                                    productIsWishlisted
                                        ? "active"
                                        : ""
                                }`}
                                onClick={
                                    handleWishlist
                                }
                                aria-label={
                                    productIsWishlisted
                                        ? "Remove from wishlist"
                                        : "Add to wishlist"
                                }
                            >

                                {productIsWishlisted
                                    ? "♥"
                                    : "♡"}

                            </button>

                        </div>


                        {/* BENEFITS */}

                        <div className="product-benefits">


                            <div>

                                <span>
                                    ●
                                </span>

                                <strong>
                                    {stockText}
                                </strong>


                                {!isVariantOutOfStock && (

                                    <em>
                                        {" "}
                                        - Available now
                                    </em>

                                )}

                            </div>


                            {freeShipping && (

                                <div>

                                    <span>
                                        🚚
                                    </span>

                                    Free Delivery

                                </div>

                            )}


                            {benefits
                                .slice(0, 3)
                                .map(
                                    (
                                        benefit,
                                        index
                                    ) => (

                                        <div
                                            key={index}
                                        >

                                            <span>
                                                ◆
                                            </span>

                                            {benefit}

                                        </div>

                                    )
                                )}

                        </div>

                    </div>

                </section>


                {/* =================================================
                    TABS
                ================================================= */}

                <section className="product-tabs-wrapper">

                    <ProductTabs
                        product={
                            product
                        }
                    />

                </section>


                {/* =================================================
                    RELATED PRODUCTS
                ================================================= */}

                {relatedProducts.length >
                    0 && (

                    <section className="product-related-wrapper">

                        <RelatedProducts

                            products={
                                relatedProducts
                            }

                            currentProductId={
                                product.id
                            }

                            limit={8}

                        />

                    </section>

                )}

            </main>


            <Footer />

        </>

    );

};


export default Product;