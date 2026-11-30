import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../../styles/seller/SellerProductDetails.css";
import {
  deleteProduct,
  fetchProduct,
} from "../../../redux/seller/slices/productSlice";
import {
  fetchSellerProfile,
  selectProfileFetchLoading,
  selectSellerProfile,
} from "../../../redux/seller/slices/sellerProfileSlice";

/* ================================================================
   CONSTANTS
================================================================ */

const PLACEHOLDER_IMAGE =
  "/images/product-placeholder.png";

/* ================================================================
   LABEL FORMATTER
================================================================ */

const formatLabel = (key) => {
  if (key === null || key === undefined) {
    return "";
  }

  return String(key)
    .replace(/([A-Z])/g, " $1")
    .replace(/[-_]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

/* ================================================================
   VALUE FORMATTER
================================================================ */

const formatPrimitiveValue = (value) => {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (typeof value === "number") {
    return value.toLocaleString("en-IN");
  }

  return String(value);
};

/* ================================================================
   DETAIL VALUE OBJECT
================================================================ */

const DetailValueObject = ({ value }) => {
  if (
    value === null ||
    value === undefined ||
    typeof value !== "object"
  ) {
    return (
      <span className="detail-value-text">
        {formatPrimitiveValue(value)}
      </span>
    );
  }

  const entries = Object.entries(value);

  if (!entries.length) {
    return (
      <span className="detail-value-empty">
        -
      </span>
    );
  }

  return (
    <div className="detail-value-object">

      {entries.map(([key, nestedValue]) => (
        <div
          className="detail-value-object-row"
          key={key}
        >

          <span className="detail-value-object-label">
            {formatLabel(key)}
          </span>

          <div className="detail-value-object-value">
            <DetailValue value={nestedValue} />
          </div>

        </div>
      ))}

    </div>
  );
};

/* ================================================================
   DETAIL VALUE
================================================================ */

const DetailValue = ({ value }) => {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return (
      <span className="detail-value-empty">
        -
      </span>
    );
  }

  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return (
      <span className="detail-value-text">
        {formatPrimitiveValue(value)}
      </span>
    );
  }

  if (Array.isArray(value)) {
    if (!value.length) {
      return (
        <span className="detail-value-empty">
          -
        </span>
      );
    }

    return (
      <div className="detail-value-list">

        {value.map((item, index) => (
          <div
            className="detail-value-list-item"
            key={index}
          >

            {item !== null &&
              typeof item === "object" ? (
              <DetailValueObject value={item} />
            ) : (
              <span>
                {formatPrimitiveValue(item)}
              </span>
            )}

          </div>
        ))}

      </div>
    );
  }

  if (typeof value === "object") {
    return (
      <DetailValueObject value={value} />
    );
  }

  return (
    <span className="detail-value-text">
      {String(value)}
    </span>
  );
};

/* ================================================================
   PRODUCT STATUS
================================================================ */

const getProductStatus = (product) => {
  const status = String(product?.status || "").toUpperCase();
  const knownStatuses = {
    DRAFT: "Draft",
    PENDING: "Pending Review",
    INACTIVE: "Inactive",
    REJECTED: "Needs Changes",
  };
  if (knownStatuses[status]) return knownStatuses[status];

  const stock = Number(
    product?.stock ?? product?.stack ?? 0
  );

  if (status !== "ACTIVE" && status) {
    return "Inactive";
  }

  if (stock <= 0) {
    return "Out of Stock";
  }

  if (stock <= 10) {
    return "Low Stock";
  }

  return "Active";
};

/* ================================================================
   STATUS CLASS
================================================================ */

const getStatusClass = (status) => {
  switch (status) {
    case "Active":
      return "status-active";
    case "Draft":
    case "Inactive":
      return "status-low";
    case "Pending Review":
      return "status-low";
    case "Needs Changes":
      return "status-out";

    case "Low Stock":
      return "status-low";

    case "Out of Stock":
      return "status-out";

    default:
      return "";
  }
};

/* ================================================================
   IMAGE NORMALIZER
================================================================ */

const getImages = (product) => {
  const images = [];

  const addImage = (image) => {
    if (!image) {
      return;
    }

    if (typeof image === "string") {
      if (!images.includes(image)) {
        images.push(image);
      }

      return;
    }

    if (typeof image === "object") {
      const imageUrl =
        image.url ||
        image.src ||
        image.image ||
        image.path ||
        "";

      if (
        imageUrl &&
        typeof imageUrl === "string" &&
        !images.includes(imageUrl)
      ) {
        images.push(imageUrl);
      }
    }
  };

  addImage(product?.image);

  if (Array.isArray(product?.images)) {
    product.images.forEach(addImage);
  }

  if (Array.isArray(product?.galleryImages)) {
    product.galleryImages.forEach(addImage);
  }

  if (Array.isArray(product?.gallery)) {
    product.gallery.forEach(addImage);
  }

  return images;
};

/* ================================================================
   VIDEO NORMALIZER
================================================================ */

const getVideos = (product) => {
  const rawVideos =
    product?.videos ??
    product?.video ??
    [];

  if (!rawVideos) {
    return [];
  }

  const source = Array.isArray(rawVideos)
    ? rawVideos
    : [rawVideos];

  return source
    .map((item) => {
      if (typeof item === "string") {
        return {
          url: item,
          thumbnail: "",
          title: "Product Video",
        };
      }

      if (item && typeof item === "object") {
        return {
          url:
            item.url ||
            item.src ||
            item.videoUrl ||
            item.path ||
            "",
          thumbnail:
            item.thumbnail ||
            item.poster ||
            item.thumbnailUrl ||
            "",
          title:
            item.title ||
            "Product Video",
        };
      }

      return null;
    })
    .filter(
      (item) => item && item.url
    );
};

/* ================================================================
   YOUTUBE
================================================================ */

const isYouTubeUrl = (url) => {
  if (!url) {
    return false;
  }

  return (
    url.includes("youtube.com") ||
    url.includes("youtu.be")
  );
};

/* ================================================================
   VIMEO
================================================================ */

const isVimeoUrl = (url) => {
  if (!url) {
    return false;
  }

  return url.includes("vimeo.com");
};

/* ================================================================
   YOUTUBE EMBED
================================================================ */

const getYouTubeEmbedUrl = (url) => {
  try {
    if (url.includes("youtu.be/")) {
      const videoId = url
        .split("youtu.be/")[1]
        .split("?")[0]
        .split("&")[0];

      return `https://www.youtube.com/embed/${videoId}`;
    }

    const parsedUrl = new URL(url);

    const videoId =
      parsedUrl.searchParams.get("v");

    if (videoId) {
      return `https://www.youtube.com/embed/${videoId}`;
    }

    return url;
  } catch {
    return url;
  }
};

/* ================================================================
   VIMEO EMBED
================================================================ */

const getVimeoEmbedUrl = (url) => {
  try {
    const parts = url.split("vimeo.com/");

    if (parts[1]) {
      const videoId = parts[1]
        .split("?")[0]
        .split("/")[0];

      return `https://player.vimeo.com/video/${videoId}`;
    }

    return url;
  } catch {
    return url;
  }
};

/* ================================================================
   INFORMATION GRID
================================================================ */

const InformationGrid = ({ data }) => {
  if (!data || typeof data !== "object") {
    return null;
  }

  const entries = Object.entries(data);

  if (!entries.length) {
    return (
      <p className="empty-text">
        No information available.
      </p>
    );
  }

  return (
    <div className="information-grid">

      {entries.map(([key, value]) => (
        <div
          className="information-item"
          key={key}
        >

          <span>
            {formatLabel(key)}
          </span>

          <div className="information-value">
            <DetailValue value={value} />
          </div>

        </div>
      ))}

    </div>
  );
};

/* ================================================================
   DETAILS SECTION
================================================================ */

const DetailsSection = ({
  icon,
  title,
  description,
  children,
}) => {
  return (
    <section className="details-section">

      <div className="details-section-header">

        <div className="section-icon">
          <i className={`bi ${icon}`}></i>
        </div>

        <div>
          <h2>{title}</h2>

          {description && (
            <p>{description}</p>
          )}
        </div>

      </div>

      {children}

    </section>
  );
};

/* ================================================================
   SELLER PRODUCT DETAILS
================================================================ */

const SellerProductDetails = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { id } = useParams();
  const sellerProfile = useSelector(selectSellerProfile);
  const sellerProfileLoading = useSelector(selectProfileFetchLoading);
  const sellerProfileFetchStarted = useRef(false);

  /* ============================================================
     STATES
  ============================================================ */

  const [requestState, setRequestState] = useState({
    productId: null,
    status: "loading",
    product: null,
    error: "",
  });
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [selectedImage, setSelectedImage] =
    useState(0);

  const [lightboxOpen, setLightboxOpen] =
    useState(false);

  const loading = requestState.productId !== id || requestState.status === "loading";
  const product = requestState.productId === id ? requestState.product : null;
  const loadError = requestState.productId === id ? requestState.error : "";

  useEffect(() => {
    if (sellerProfile || sellerProfileLoading || sellerProfileFetchStarted.current) return;
    sellerProfileFetchStarted.current = true;
    dispatch(fetchSellerProfile());
  }, [dispatch, sellerProfile, sellerProfileLoading]);

  useEffect(() => {
    if (!id) return undefined;

    let active = true;
    let hasLoadedProduct = false;
    let requestSequence = 0;

    const loadProduct = () => {
      const currentRequest = ++requestSequence;
      dispatch(fetchProduct(id))
        .unwrap()
        .then((response) => {
        if (!active || currentRequest !== requestSequence) return;
        const rawProduct =
          response?.data?.product ??
          response?.product ??
          response?.data ??
          response;

        if (
          !rawProduct ||
          typeof rawProduct !== "object" ||
          Array.isArray(rawProduct)
        ) {
          throw new Error("The product response was empty or invalid.");
        }

        const media = Array.isArray(rawProduct.media)
          ? rawProduct.media
          : [];
        const mainImage = media.find((item) => item.type === "MAIN_IMAGE");
        const galleryImages = media.filter(
          (item) => item.type === "GALLERY_IMAGE"
        );
        const videos = media.filter((item) => item.type === "VIDEO");
        const details = rawProduct.details || {};
        const nutrition = rawProduct.nutrition || {};
        const rawSeller =
          rawProduct.seller && typeof rawProduct.seller === "object"
            ? rawProduct.seller
            : {};

        const normalizedProduct = {
          ...rawProduct,
          id: rawProduct.id || rawProduct.productId || id,
          name:
            rawProduct.name ||
            rawProduct.basic?.productName ||
            "Unnamed Product",
          image: mainImage?.url || rawProduct.image || "",
          images: galleryImages,
          videos,
          stock:
            rawProduct.stockQuantity ??
            rawProduct.stock ??
            rawProduct.stack ??
            0,
          price: rawProduct.price ?? rawProduct.basic?.price ?? 0,
          oldPrice: rawProduct.oldPrice ?? rawProduct.basic?.oldPrice ?? 0,
          category:
            rawProduct.category?.name ||
            rawProduct.categoryName ||
            (typeof rawProduct.category === "string" ? rawProduct.category : "") ||
            "Uncategorized",
          subcategory:
            rawProduct.subcategory?.name ||
            rawProduct.subcategoryName ||
            (typeof rawProduct.subcategory === "string"
              ? rawProduct.subcategory
              : "") ||
            "No Subcategory",
          seller:
            rawProduct.sellerInformation?.storeName ||
            rawProduct.sellerInformation?.businessName ||
            rawProduct.sellerInfo?.storeName ||
            rawProduct.sellerInfo?.businessName ||
            rawSeller.storeName ||
            rawSeller.businessName ||
            rawSeller.sellerName ||
            rawSeller.name ||
            rawProduct.seller?.storeName ||
            rawProduct.seller?.name ||
            (typeof rawProduct.seller === "string" ? rawProduct.seller : "") ||
            "Your store",
          sellerInfo:
            rawProduct.sellerInfo ||
            rawProduct.sellerInformation ||
            (Object.keys(rawSeller).length ? rawSeller : null),
          productStatus: getProductStatus(rawProduct),
          rejectionReason:
            rawProduct.rejectionReason || rawProduct.rejection_reason || "",
          ingredients: details.ingredients || nutrition.ingredients || "",
          benefits: details.benefits || "",
          usage: details.usage || "",
          usageSteps: rawProduct.usageSteps || details.usageSteps || [],
          careInstructions: details.careInstructions || "",
          safety: details.safetyWarning || "",
          whatsInTheBox: details.whatsInTheBox || "",
          specifications: rawProduct.specifications || [],
          foodDetails: nutrition,
          nutrition,
          shipping: rawProduct.shipping || null,
          offer: rawProduct.offer || null,
          coupon: rawProduct.coupon || null,
          reward: rawProduct.reward || null,
          returnPolicy: rawProduct.returnPolicy || null,
          warranty: rawProduct.warranty || null,
          compliance: rawProduct.compliance || null,
        };
        setRequestState({
          productId: id,
          status: "ready",
          product: normalizedProduct,
          error: "",
        });
        if (!hasLoadedProduct) setSelectedImage(0);
        hasLoadedProduct = true;
      })
      .catch((error) => {
        if (!active || currentRequest !== requestSequence) return;
        setRequestState({
          productId: id,
          status: "error",
          product: null,
          error:
            typeof error === "string"
              ? error
              : error?.message || "Unable to load this product.",
        });
      });
    };

    const handleProductChanged = (event) => {
      const changedProductId = String(event.detail?.productId || "");
      if (
        changedProductId === String(id) &&
        event.detail?.action !== "deleted"
      ) {
        loadProduct();
      }
    };

    loadProduct();
    window.addEventListener("sjr:product-changed", handleProductChanged);

    return () => {
      active = false;
      window.removeEventListener("sjr:product-changed", handleProductChanged);
    };
  }, [dispatch, id]);

  const sellerInfo = product
    ? {
        ...(sellerProfile || {}),
        ...(typeof product.seller === "object" && product.seller !== null
          ? product.seller
          : {}),
        ...(product.sellerInformation || {}),
        ...(product.sellerInfo || {}),
      }
    : null;
  const sellerDisplayName =
    sellerInfo?.sellerName ||
    sellerInfo?.name ||
    sellerInfo?.fullName ||
    product?.seller ||
    "Your store";
  const sellerStoreName =
    sellerInfo?.businessName ||
    sellerInfo?.storeName ||
    product?.storeName ||
    "";
  const sellerAddress = [
    sellerInfo?.address,
    sellerInfo?.landmark,
    sellerInfo?.area,
    sellerInfo?.city,
    sellerInfo?.state,
    sellerInfo?.pincode,
    sellerInfo?.country,
  ]
    .filter((part) => String(part || "").trim())
    .join(", ");
  const sellerDetails = [
    { icon: "bi-shop", label: "Store name", value: sellerStoreName },
    { icon: "bi-person", label: "Seller", value: sellerDisplayName },
    { icon: "bi-telephone", label: "Phone", value: sellerInfo?.phone },
    { icon: "bi-whatsapp", label: "WhatsApp", value: sellerInfo?.whatsappNumber },
    { icon: "bi-envelope", label: "Email", value: sellerInfo?.email },
    { icon: "bi-geo-alt", label: "Business address", value: sellerAddress },
    { icon: "bi-card-text", label: "GST number", value: sellerInfo?.gstNumber },
    { icon: "bi-person-vcard", label: "PAN number", value: sellerInfo?.panNumber },
  ].filter((item) => String(item.value || "").trim());

  /* ============================================================
     PRODUCT NOT FOUND
  ============================================================ */

  if (loading || !product) {
    return (
      <div className="seller-product-details">

        <div className="product-details-not-found">

          <div className="not-found-icon">
            <i className={`bi ${loading ? "bi-arrow-repeat" : "bi-box-seam"}`}></i>
          </div>

          <h1>
            {loading ? "Loading product…" : "Product unavailable"}
          </h1>

          <p>
            {loading
              ? "Please wait while we fetch the latest product information."
              : loadError || "The product does not exist or may have been removed."}
          </p>

          <button
            type="button"
            onClick={() => navigate("/seller/products", { replace: true })}
          >
            <i className="bi bi-arrow-left" aria-hidden="true"></i>
            <span>Back to Products</span>
          </button>

        </div>

      </div>
    );
  }

  /* ============================================================
     NORMALIZED DATA
  ============================================================ */

  const productStatus =
    getProductStatus(product);

  const statusClass =
    getStatusClass(productStatus);

  const stock = Number(
    product.stock ??
    product.stack ??
    0
  );

  const price =
    Number(product.price) || 0;

  const oldPrice =
    Number(product.oldPrice) || 0;

  const rating =
    Number(product.rating) || 0;

  const reviewCount =
    Number(product.reviewCount) || 0;

  const discount =
    oldPrice > price
      ? Math.round(
        ((oldPrice - price) /
          oldPrice) *
        100
      )
      : Number(product.discount) || 0;

  const images = getImages(product);

  const videos = getVideos(product);

  const currentImage =
    images[selectedImage] ||
    PLACEHOLDER_IMAGE;

  /* ============================================================
     IMAGE NAVIGATION
  ============================================================ */

  const showPreviousImage = () => {
    if (!images.length) {
      return;
    }

    setSelectedImage((current) =>
      current === 0
        ? images.length - 1
        : current - 1
    );
  };

  const showNextImage = () => {
    if (!images.length) {
      return;
    }

    setSelectedImage((current) =>
      current === images.length - 1
        ? 0
        : current + 1
    );
  };

  /* ============================================================
     DELETE
  ============================================================ */

  const handleDelete = async () => {
    const confirmed =
      window.confirm(
        `Are you sure you want to delete "${product.name}"?`
      );

    if (!confirmed) {
      return;
    }

    setDeleting(true);
    setDeleteError("");
    try {
      await dispatch(deleteProduct(product.id)).unwrap();
      navigate("/seller/products", { replace: true });
    } catch (error) {
      setDeleteError(
        typeof error === "string"
          ? error
          : error?.message || "Unable to delete this product."
      );
      setDeleting(false);
    }
  };

  /* ============================================================
     RENDER
  ============================================================ */

  return (
    <div className="seller-product-details">

      {/* ======================================================
          TOP BAR
      ====================================================== */}

      <div className="product-details-topbar">

        <button
          type="button"
          className="product-back-button"
          onClick={() => navigate(-1)}
        >
          <i className="bi bi-arrow-left"></i>

          <span>
            Back to Products
          </span>
        </button>

        <div className="product-details-actions">

          <button
            type="button"
            className="details-edit-button"
            onClick={() =>
              navigate(
                `/seller/products/edit/${product.id}`
              )
            }
          >
            <i className="bi bi-pencil"></i>

            <span>
              Edit Product
            </span>
          </button>

          <button
            type="button"
            className="details-delete-button"
            onClick={handleDelete}
            disabled={deleting}
          >
            <i className={`bi ${deleting ? "bi-arrow-repeat" : "bi-trash3"}`}></i>

            <span>
              {deleting ? "Deleting…" : "Delete"}
            </span>
          </button>

        </div>

      </div>

      {deleteError && (
        <div className="product-details-error" role="alert">
          {deleteError}
        </div>
      )}

      {/* ======================================================
          HEADING
      ====================================================== */}

      <div className="product-details-heading">

        <div className="details-heading-content">

          <span className="details-eyebrow">
            SELLER PRODUCT DETAILS
          </span>

          <h1>
            {product.name}
          </h1>

          <p>
            Complete product information,
            inventory, pricing, seller,
            shipping and customer details.
          </p>

        </div>

        <span
          className={`detail-status ${statusClass}`}
        >
          <span className="status-dot"></span>

          {productStatus}
        </span>

      </div>

      {productStatus === "Needs Changes" && product.rejectionReason && (
        <div className="product-details-error" role="alert">
          <strong>Product rejected:</strong> {product.rejectionReason}
        </div>
      )}

      {/* ======================================================
          PRODUCT OVERVIEW
      ====================================================== */}

      <section className="product-details-overview">

        {/* ====================================================
            GALLERY
        ==================================================== */}

        <div className="product-gallery">

          <div className="main-product-image">

            <img
              src={currentImage}
              alt={product.name}
              onError={(event) => {
                event.currentTarget.src =
                  PLACEHOLDER_IMAGE;
              }}
            />

            {product.badge && (
              <span className="details-product-badge">
                {product.badge}
              </span>
            )}

            {images.length > 1 && (
              <>
                <button
                  type="button"
                  className="gallery-nav gallery-prev"
                  onClick={
                    showPreviousImage
                  }
                  aria-label="Previous image"
                >
                  <i className="bi bi-chevron-left"></i>
                </button>

                <button
                  type="button"
                  className="gallery-nav gallery-next"
                  onClick={
                    showNextImage
                  }
                  aria-label="Next image"
                >
                  <i className="bi bi-chevron-right"></i>
                </button>
              </>
            )}

            <button
              type="button"
              className="image-expand-button"
              onClick={() =>
                setLightboxOpen(true)
              }
              aria-label="View image"
            >
              <i className="bi bi-arrows-fullscreen"></i>
            </button>

            {images.length > 0 && (
              <div className="image-counter">
                {selectedImage + 1} /{" "}
                {images.length}
              </div>
            )}

          </div>

          {images.length > 1 && (
            <div className="product-thumbnail-list">

              {images.map(
                (image, index) => (
                  <button
                    type="button"
                    className={`product-thumbnail ${selectedImage === index
                      ? "active"
                      : ""
                      }`}
                    key={`${image}-${index}`}
                    onClick={() =>
                      setSelectedImage(index)
                    }
                  >
                    <img
                      src={image}
                      alt={`${product.name} ${index + 1
                        }`}
                      onError={(
                        event
                      ) => {
                        event.currentTarget.src =
                          PLACEHOLDER_IMAGE;
                      }}
                    />
                  </button>
                )
              )}

            </div>
          )}

          {discount > 0 && (
            <div className="details-discount">

              <i className="bi bi-tag-fill"></i>

              {discount}% OFF

            </div>
          )}

        </div>

        {/* ====================================================
            SUMMARY
        ==================================================== */}

        <div className="product-details-summary">

          <div className="details-category-row">

            <span className="details-category">
              {product.category ||
                "Uncategorized"}
            </span>

            <span className="details-subcategory">
              {product.subcategory ||
                "No Subcategory"}
            </span>

          </div>

          <h2>
            {product.name}
          </h2>

          <div className="details-product-id">

            Product ID:

            <strong>
              {product.id}
            </strong>

          </div>

          {/* SELLER */}

          <div className="details-seller">

            <div className="details-seller-icon">
              <i className="bi bi-shop"></i>
            </div>

            <div>

              <span>
                Sold by
              </span>

              <strong>
                {product.seller ||
                  product.sellerInfo?.name ||
                  "Unknown Seller"}
              </strong>

            </div>

          </div>

          {/* RATING */}

          <div className="details-rating">

            <div className="rating-box">

              <i className="bi bi-star-fill"></i>

              <strong>
                {rating.toFixed(1)}
              </strong>

            </div>

            <span>
              {reviewCount} Reviews
            </span>

          </div>

          {/* PRICE */}

          <div className="details-price-section">

            <div className="details-price">

              <strong>
                ₹
                {price.toLocaleString(
                  "en-IN"
                )}
              </strong>

              {oldPrice > price && (
                <del>
                  ₹
                  {oldPrice.toLocaleString(
                    "en-IN"
                  )}
                </del>
              )}

            </div>

            {discount > 0 && (
              <span className="details-save">

                Save ₹
                {(
                  oldPrice - price
                ).toLocaleString(
                  "en-IN"
                )}

              </span>
            )}

          </div>

          {/* STOCK */}

          <div className="details-stock-box">

            <div className="details-stock-icon">
              <i className="bi bi-box-seam"></i>
            </div>

            <div className="details-stock-content">

              <span>
                Current Stock
              </span>

              <strong>
                {stock} units
              </strong>

            </div>

            <div
              className={`details-stock-label ${statusClass}`}
            >
              {productStatus}
            </div>

          </div>

          {/* DATES */}

          <div className="details-date-grid">

            <div className="details-date-item">

              <span>
                <i className="bi bi-calendar3"></i>
                Manufacturing Date
              </span>

              <strong>
                {product.manufacturingDate ||
                  "-"}
              </strong>

            </div>

            <div className="details-date-item">

              <span>
                <i className="bi bi-calendar-check"></i>
                Best Before / Expiry
              </span>

              <strong>
                {product.bestBefore ||
                  product.expiryDate ||
                  product.expiry ||
                  "-"}
              </strong>

            </div>

          </div>

        </div>

      </section>

      {/* ======================================================
          BASIC INFORMATION
      ====================================================== */}

      <DetailsSection
        icon="bi-info-circle"
        title="Product Information"
        description="Basic product information and identification"
      >
        <div className="information-grid">

          <div className="information-item">
            <span>Product Name</span>
            <div className="information-value">
              <DetailValue
                value={product.name}
              />
            </div>
          </div>

          <div className="information-item">
            <span>Product ID</span>
            <div className="information-value">
              <DetailValue
                value={product.id}
              />
            </div>
          </div>

          <div className="information-item">
            <span>Product Type</span>
            <div className="information-value">
              <DetailValue
                value={product.productType}
              />
            </div>
          </div>

          <div className="information-item">
            <span>Category</span>
            <div className="information-value">
              <DetailValue
                value={product.category}
              />
            </div>
          </div>

          <div className="information-item">
            <span>Subcategory</span>
            <div className="information-value">
              <DetailValue
                value={product.subcategory}
              />
            </div>
          </div>

          <div className="information-item">
            <span>Brand</span>
            <div className="information-value">
              <DetailValue
                value={product.brand}
              />
            </div>
          </div>

          <div className="information-item">
            <span>SKU / Product Code</span>
            <div className="information-value">
              <DetailValue
                value={
                  product.sku ||
                  product.productCode
                }
              />
            </div>
          </div>

          <div className="information-item">
            <span>Seller</span>
            <div className="information-value">
              <DetailValue
                value={product.seller}
              />
            </div>
          </div>

          <div className="information-item">
            <span>Status</span>
            <div className="information-value">
              <DetailValue
                value={
                  product.productStatus ||
                  product.status ||
                  productStatus
                }
              />
            </div>
          </div>

          <div className="information-item">
            <span>Badge</span>
            <div className="information-value">
              <DetailValue
                value={product.badge}
              />
            </div>
          </div>

          <div className="information-item">
            <span>Unit</span>
            <div className="information-value">
              <DetailValue
                value={product.unit}
              />
            </div>
          </div>

          <div className="information-item">
            <span>Minimum Order Quantity</span>
            <div className="information-value">
              <DetailValue
                value={
                  product.minimumOrderQty ??
                  product.minOrderQty
                }
              />
            </div>
          </div>

        </div>
      </DetailsSection>

      {/* ======================================================
          PRICING & INVENTORY
      ====================================================== */}

      <DetailsSection
        icon="bi-clipboard-data"
        title="Pricing & Inventory"
        description="Current pricing, tax and stock information"
      >

        <div className="information-grid">

          <div className="information-item">
            <span>Selling Price</span>
            <div className="information-value">
              <DetailValue
                value={`₹${price.toLocaleString(
                  "en-IN"
                )}`}
              />
            </div>
          </div>

          <div className="information-item">
            <span>Old Price</span>
            <div className="information-value">
              <DetailValue
                value={
                  oldPrice
                    ? `₹${oldPrice.toLocaleString(
                      "en-IN"
                    )}`
                    : "-"
                }
              />
            </div>
          </div>

          <div className="information-item">
            <span>Discount</span>
            <div className="information-value">
              <DetailValue
                value={
                  discount
                    ? `${discount}%`
                    : "No Discount"
                }
              />
            </div>
          </div>

          <div className="information-item">
            <span>You Save</span>
            <div className="information-value">
              <DetailValue
                value={
                  oldPrice > price
                    ? `₹${(
                      oldPrice - price
                    ).toLocaleString(
                      "en-IN"
                    )}`
                    : "-"
                }
              />
            </div>
          </div>

          <div className="information-item">
            <span>GST / Tax</span>
            <div className="information-value">
              <DetailValue
                value={
                  product.gst ??
                  product.tax
                }
              />
            </div>
          </div>

          <div className="information-item">
            <span>Stock Quantity</span>
            <div className="information-value">
              <DetailValue
                value={stock}
              />
            </div>
          </div>

          <div className="information-item">
            <span>Low Stock Alert</span>
            <div className="information-value">
              <DetailValue
                value={
                  product.lowStockAlert
                }
              />
            </div>
          </div>

          <div className="information-item">
            <span>Stock Status</span>
            <div className="information-value">
              <span
                className={statusClass}
              >
                {productStatus}
              </span>
            </div>
          </div>

          <div className="information-item">
            <span>Manufacturing Date</span>
            <div className="information-value">
              <DetailValue
                value={
                  product.manufacturingDate
                }
              />
            </div>
          </div>

          <div className="information-item">
            <span>Best Before</span>
            <div className="information-value">
              <DetailValue
                value={
                  product.bestBefore
                }
              />
            </div>
          </div>

          <div className="information-item">
            <span>Return Until</span>
            <div className="information-value">
              <DetailValue
                value={
                  product.returnUntil
                }
              />
            </div>
          </div>

          <div className="information-item">
            <span>Warranty</span>
            <div className="information-value">
              <DetailValue
                value={
                  product.warranty
                }
              />
            </div>
          </div>

        </div>

      </DetailsSection>

      {/* ======================================================
          DESCRIPTION
      ====================================================== */}

      <DetailsSection
        icon="bi-file-text"
        title="Product Description"
        description="Complete product description and additional information"
      >

        <div className="description-content">

          {product.description ? (
            <p>
              {typeof product.description ===
                "object" ? (
                <DetailValue
                  value={
                    product.description
                  }
                />
              ) : (
                product.description
              )}
            </p>
          ) : (
            <p className="empty-text">
              No product description has
              been added.
            </p>
          )}

        </div>

        {product.subDescription && (
          <div className="description-subcontent">

            <h3>
              Sub Description
            </h3>

            <DetailValue
              value={
                product.subDescription
              }
            />

          </div>
        )}

      </DetailsSection>

      {/* ======================================================
          INGREDIENTS
      ====================================================== */}

      {product.ingredients !==
        undefined && (
          <DetailsSection
            icon="bi-list-check"
            title="Ingredients"
            description="Product ingredients"
          >
            <DetailValue
              value={
                product.ingredients
              }
            />
          </DetailsSection>
        )}

      {/* ======================================================
          BENEFITS
      ====================================================== */}

      {product.benefits !==
        undefined && (
          <DetailsSection
            icon="bi-award"
            title="Benefits"
            description="Key product benefits and features"
          >
            <DetailValue
              value={
                product.benefits
              }
            />
          </DetailsSection>
        )}

      {/* ======================================================
          USAGE
      ====================================================== */}

      {product.usage !==
        undefined && (
          <DetailsSection
            icon="bi-lightbulb"
            title="Usage"
            description="How to use or handle this product"
          >
            <DetailValue
              value={
                product.usage
              }
            />
          </DetailsSection>
        )}

      {/* ======================================================
          USAGE STEPS
      ====================================================== */}

      {product.usageSteps !==
        undefined && (
          <DetailsSection
            icon="bi-list-ol"
            title="Usage Steps"
            description="Step-by-step product usage instructions"
          >

            <div className="steps-list">

              {Array.isArray(
                product.usageSteps
              ) ? (
                product.usageSteps.map(
                  (step, index) => (
                    <div
                      className="step-item"
                      key={index}
                    >

                      <span className="step-number">
                        {index + 1}
                      </span>

                      <div>
                        <DetailValue
                          value={step}
                        />
                      </div>

                    </div>
                  )
                )
              ) : (
                <DetailValue
                  value={
                    product.usageSteps
                  }
                />
              )}

            </div>

          </DetailsSection>
        )}

      {/* ======================================================
          CARE INSTRUCTIONS
      ====================================================== */}

      {product.careInstructions !==
        undefined && (
          <DetailsSection
            icon="bi-heart"
            title="Care Instructions"
            description="Care and maintenance information"
          >
            <DetailValue
              value={
                product.careInstructions
              }
            />
          </DetailsSection>
        )}

      {/* ======================================================
          SAFETY
      ====================================================== */}

      {product.safety !==
        undefined ||
        product.warning !==
        undefined ? (
        <DetailsSection
          icon="bi-exclamation-triangle"
          title="Safety / Warning"
          description="Safety instructions and warnings"
        >

          <div className="information-grid">

            <div className="information-item">

              <span>
                Safety
              </span>

              <div className="information-value">
                <DetailValue
                  value={
                    product.safety
                  }
                />
              </div>

            </div>

            <div className="information-item">

              <span>
                Warning
              </span>

              <div className="information-value">
                <DetailValue
                  value={
                    product.warning
                  }
                />
              </div>

            </div>

          </div>

        </DetailsSection>
      ) : null}

      {/* ======================================================
          WHAT'S IN THE BOX
      ====================================================== */}

      {product.whatsInTheBox !==
        undefined && (
          <DetailsSection
            icon="bi-box"
            title="What's in the Box"
            description="Items included with this product"
          >
            <DetailValue
              value={
                product.whatsInTheBox
              }
            />
          </DetailsSection>
        )}

      {/* ======================================================
          VARIANTS
      ====================================================== */}

      {Array.isArray(
        product.variants
      ) &&
        product.variants.length > 0 && (
          <DetailsSection
            icon="bi-layers"
            title="Product Variants"
            description="Available sizes, colours and product options"
          >

            <div className="variants-grid">

              {product.variants.map(
                (variant, index) => {

                  const variantPrice =
                    Number(
                      variant.price
                    ) || 0;

                  const variantStock =
                    Number(
                      variant.stock ??
                      variant.stack ??
                      0
                    );

                  let variantStatus =
                    "Active";

                  if (
                    variantStock <=
                    0
                  ) {
                    variantStatus =
                      "Out of Stock";
                  } else if (
                    variantStock <=
                    10
                  ) {
                    variantStatus =
                      "Low Stock";
                  }

                  return (
                    <div
                      className="variant-card"
                      key={
                        variant.id ||
                        `${variant.name}-${index}`
                      }
                    >

                      <div className="variant-number">
                        {index + 1}
                      </div>

                      <div className="variant-content">

                        <h3>
                          {variant.name ||
                            "Variant"}
                        </h3>

                        <div className="variant-details">

                          <div>
                            <span>
                              SKU
                            </span>

                            <strong>
                              {variant.sku ||
                                "-"}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Price
                            </span>

                            <strong>
                              ₹
                              {variantPrice.toLocaleString(
                                "en-IN"
                              )}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Stock
                            </span>

                            <strong>
                              {
                                variantStock
                              }{" "}
                              units
                            </strong>
                          </div>

                          <div>
                            <span>
                              Color
                            </span>

                            <strong>
                              {variant.color ||
                                "-"}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Size
                            </span>

                            <strong>
                              {variant.size ||
                                "-"}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Material
                            </span>

                            <strong>
                              {variant.material ||
                                "-"}
                            </strong>
                          </div>

                          <div>
                            <span>
                              Weight
                            </span>

                            <strong>
                              {variant.weight ||
                                "-"}
                            </strong>
                          </div>

                        </div>

                        <span
                          className={`variant-status ${getStatusClass(
                            variantStatus
                          )}`}
                        >
                          {variantStatus}
                        </span>

                      </div>

                    </div>
                  );
                }
              )}

            </div>

          </DetailsSection>
        )}

      {/* ======================================================
          SPECIFICATIONS
      ====================================================== */}

      {product.specifications &&
        typeof product.specifications ===
        "object" && (
          <DetailsSection
            icon="bi-gear"
            title="Product Specifications"
            description="Technical and product specifications"
          >
            <InformationGrid
              data={
                product.specifications
              }
            />
          </DetailsSection>
        )}

      {/* ======================================================
          DYNAMIC SPECIFICATIONS
      ====================================================== */}

      {product.dynamicSpecifications &&
        typeof product.dynamicSpecifications ===
        "object" && (
          <DetailsSection
            icon="bi-sliders"
            title="Additional Specifications"
            description="Additional dynamic product specifications"
          >
            <InformationGrid
              data={
                product.dynamicSpecifications
              }
            />
          </DetailsSection>
        )}

      {/* ======================================================
          FOOD / DAIRY
      ====================================================== */}

      {(product.food ||
        product.foodDetails ||
        product.nutrition ||
        product.foodCategory ||
        product.vegNonVeg ||
        product.allergens ||
        product.servingSize ||
        product.netQuantity ||
        product.batchNumber ||
        product.fssaiLicense ||
        product.storageInstructions) && (

          <DetailsSection
            icon="bi-egg-fried"
            title="Food / Dairy / Nutrition"
            description="Food, dairy and nutritional information"
          >

            {product.food &&
              typeof product.food ===
              "object" && (
                <InformationGrid
                  data={
                    product.food
                  }
                />
              )}

            {product.foodDetails &&
              typeof product.foodDetails ===
              "object" && (
                <InformationGrid
                  data={
                    product.foodDetails
                  }
                />
              )}

            <div className="information-grid">

              <div className="information-item">
                <span>
                  Food Category
                </span>
                <div className="information-value">
                  <DetailValue
                    value={
                      product.foodCategory
                    }
                  />
                </div>
              </div>

              <div className="information-item">
                <span>
                  Veg / Non-Veg
                </span>
                <div className="information-value">
                  <DetailValue
                    value={
                      product.vegNonVeg
                    }
                  />
                </div>
              </div>

              <div className="information-item">
                <span>
                  Allergens
                </span>
                <div className="information-value">
                  <DetailValue
                    value={
                      product.allergens
                    }
                  />
                </div>
              </div>

              <div className="information-item">
                <span>
                  Serving Size
                </span>
                <div className="information-value">
                  <DetailValue
                    value={
                      product.servingSize
                    }
                  />
                </div>
              </div>

              <div className="information-item">
                <span>
                  Net Quantity
                </span>
                <div className="information-value">
                  <DetailValue
                    value={
                      product.netQuantity
                    }
                  />
                </div>
              </div>

              <div className="information-item">
                <span>
                  Batch Number
                </span>
                <div className="information-value">
                  <DetailValue
                    value={
                      product.batchNumber
                    }
                  />
                </div>
              </div>

              <div className="information-item">
                <span>
                  FSSAI License
                </span>
                <div className="information-value">
                  <DetailValue
                    value={
                      product.fssaiLicense
                    }
                  />
                </div>
              </div>

              <div className="information-item">
                <span>
                  Storage Instructions
                </span>
                <div className="information-value">
                  <DetailValue
                    value={
                      product.storageInstructions
                    }
                  />
                </div>
              </div>

            </div>

            {product.nutrition &&
              typeof product.nutrition ===
              "object" && (
                <>
                  <h3 className="subsection-title">
                    Nutrition
                  </h3>

                  <InformationGrid
                    data={
                      product.nutrition
                    }
                  />
                </>
              )}

          </DetailsSection>
        )}

      {/* ======================================================
          SELLER INFORMATION
      ====================================================== */}

      {(sellerDetails.length > 0 || product.seller) && (
        <DetailsSection
          icon="bi-shop"
          title="Seller Information"
          description="Store, contact and business details"
        >

          <div className="seller-profile-card">

            <div className="seller-profile-icon" aria-hidden="true">
              <i className="bi bi-shop-window"></i>
            </div>

            <div className="seller-profile-main">

              <div className="seller-profile-title">

                <div className="seller-profile-heading">
                  <h3>{sellerStoreName || sellerDisplayName}</h3>
                  {sellerStoreName && sellerDisplayName !== sellerStoreName && (
                    <p>{sellerDisplayName}</p>
                  )}
                </div>

                {sellerInfo?.verified && (
                    <span className="verified-badge">
                      <i className="bi bi-patch-check-fill"></i>
                      Verified Seller
                    </span>
                )}

              </div>

              <div className="seller-profile-grid" aria-label="Seller profile details">
                {sellerDetails.map(({ icon, label, value }) => (
                  <div className="seller-profile-detail" key={label}>
                    <span><i className={`bi ${icon}`} aria-hidden="true"></i>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>

            </div>

          </div>

        </DetailsSection>
      )}

      {/* ======================================================
          SHIPPING
      ====================================================== */}

      {product.shipping && (
        <DetailsSection
          icon="bi-truck"
          title="Shipping & Delivery"
          description="Delivery, shipping and COD information"
        >

          <InformationGrid
            data={
              product.shipping
            }
          />

        </DetailsSection>
      )}

      {/* ======================================================
          DELIVERY INFORMATION
      ====================================================== */}

      {product.delivery && (
        <DetailsSection
          icon="bi-box-seam"
          title="Delivery Information"
          description="Product delivery information"
        >

          <InformationGrid
            data={
              product.delivery
            }
          />

        </DetailsSection>
      )}

      {/* ======================================================
          OFFERS
      ====================================================== */}

      {product.offer &&
        typeof product.offer ===
        "object" && (
          <DetailsSection
            icon="bi-percent"
            title="Offers"
            description="Product offer information"
          >

            <InformationGrid
              data={
                product.offer
              }
            />

          </DetailsSection>
        )}

      {product.offers &&
        typeof product.offers ===
        "object" && (
          <DetailsSection
            icon="bi-percent"
            title="Offers"
            description="Product offers"
          >

            <InformationGrid
              data={
                product.offers
              }
            />

          </DetailsSection>
        )}

      {/* ======================================================
          COUPONS
      ====================================================== */}

      {product.coupon &&
        typeof product.coupon ===
        "object" && (
          <DetailsSection
            icon="bi-ticket-perforated"
            title="Coupons"
            description="Coupon and discount information"
          >

            <InformationGrid
              data={
                product.coupon
              }
            />

          </DetailsSection>
        )}

      {/* ======================================================
          REWARD COINS
      ====================================================== */}

      {product.coins &&
        typeof product.coins ===
        "object" && (
          <DetailsSection
            icon="bi-coin"
            title="Reward Coins"
            description="Reward coin information"
          >

            <InformationGrid
              data={
                product.coins
              }
            />

          </DetailsSection>
        )}

      {/* ======================================================
          CANCEL / RETURN / REFUND
      ====================================================== */}

      {(product.cancellation ||
        product.returnPolicy ||
        product.returns ||
        product.refund ||
        product.replacement) && (

          <DetailsSection
            icon="bi-arrow-return-left"
            title="Cancel • Return • Refund"
            description="Cancellation, return, refund and replacement policy"
          >

            {product.cancellation &&
              typeof product.cancellation ===
              "object" && (
                <>
                  <h3 className="subsection-title">
                    Cancellation
                  </h3>

                  <InformationGrid
                    data={
                      product.cancellation
                    }
                  />
                </>
              )}

            {product.returnPolicy &&
              typeof product.returnPolicy ===
              "object" && (
                <>
                  <h3 className="subsection-title">
                    Return Policy
                  </h3>

                  <InformationGrid
                    data={
                      product.returnPolicy
                    }
                  />
                </>
              )}

            {product.returns &&
              typeof product.returns ===
              "object" && (
                <>
                  <h3 className="subsection-title">
                    Returns
                  </h3>

                  <InformationGrid
                    data={
                      product.returns
                    }
                  />
                </>
              )}

            {product.refund &&
              typeof product.refund ===
              "object" && (
                <>
                  <h3 className="subsection-title">
                    Refund
                  </h3>

                  <InformationGrid
                    data={
                      product.refund
                    }
                  />
                </>
              )}

            {product.replacement &&
              typeof product.replacement ===
              "object" && (
                <>
                  <h3 className="subsection-title">
                    Replacement
                  </h3>

                  <InformationGrid
                    data={
                      product.replacement
                    }
                  />
                </>
              )}

          </DetailsSection>
        )}

      {/* ======================================================
          WARRANTY
      ====================================================== */}

      {product.warranty &&
        typeof product.warranty ===
        "object" && (
          <DetailsSection
            icon="bi-shield-check"
            title="Warranty & Compliance"
            description="Warranty, certifications and compliance information"
          >

            <InformationGrid
              data={
                product.warranty
              }
            />

          </DetailsSection>
        )}

      {/* ======================================================
          COMPLIANCE
      ====================================================== */}

      {product.compliance &&
        typeof product.compliance ===
        "object" && (
          <DetailsSection
            icon="bi-patch-check"
            title="Compliance & Certifications"
            description="Product certifications and compliance"
          >

            <InformationGrid
              data={
                product.compliance
              }
            />

          </DetailsSection>
        )}

      {/* ======================================================
          COUNTRY / MANUFACTURER
      ====================================================== */}

      {(product.countryOfOrigin ||
        product.manufacturer ||
        product.certifications ||
        product.bis ||
        product.isi ||
        product.ce ||
        product.rohs) && (

          <DetailsSection
            icon="bi-building-check"
            title="Manufacturer & Compliance"
            description="Manufacturer and regulatory information"
          >

            <div className="information-grid">

              <div className="information-item">
                <span>
                  Country of Origin
                </span>

                <div className="information-value">
                  <DetailValue
                    value={
                      product.countryOfOrigin
                    }
                  />
                </div>
              </div>

              <div className="information-item">
                <span>
                  Manufacturer
                </span>

                <div className="information-value">
                  <DetailValue
                    value={
                      product.manufacturer
                    }
                  />
                </div>
              </div>

              <div className="information-item">
                <span>
                  Certifications
                </span>

                <div className="information-value">
                  <DetailValue
                    value={
                      product.certifications
                    }
                  />
                </div>
              </div>

              <div className="information-item">
                <span>
                  BIS
                </span>

                <div className="information-value">
                  <DetailValue
                    value={
                      product.bis
                    }
                  />
                </div>
              </div>

              <div className="information-item">
                <span>
                  ISI
                </span>

                <div className="information-value">
                  <DetailValue
                    value={
                      product.isi
                    }
                  />
                </div>
              </div>

              <div className="information-item">
                <span>
                  CE
                </span>

                <div className="information-value">
                  <DetailValue
                    value={
                      product.ce
                    }
                  />
                </div>
              </div>

              <div className="information-item">
                <span>
                  RoHS
                </span>

                <div className="information-value">
                  <DetailValue
                    value={
                      product.rohs
                    }
                  />
                </div>
              </div>

            </div>

          </DetailsSection>
        )}

      {/* ======================================================
          PRODUCT VIDEOS
      ====================================================== */}

      {videos.length > 0 && (
        <DetailsSection
          icon="bi-play-btn"
          title="Product Videos"
          description="Product promotional and demonstration videos"
        >

          <div className="video-grid">

            {videos.map(
              (video, index) => {

                const youtube =
                  isYouTubeUrl(
                    video.url
                  );

                const vimeo =
                  isVimeoUrl(
                    video.url
                  );

                return (
                  <div
                    className="product-video-card"
                    key={`${video.url}-${index}`}
                  >

                    <div className="video-wrapper">

                      {youtube ? (
                        <iframe
                          src={getYouTubeEmbedUrl(
                            video.url
                          )}
                          title={
                            video.title
                          }
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                        />
                      ) : vimeo ? (
                        <iframe
                          src={getVimeoEmbedUrl(
                            video.url
                          )}
                          title={
                            video.title
                          }
                          allow="autoplay; fullscreen; picture-in-picture"
                          allowFullScreen
                        />
                      ) : (
                        <video
                          controls
                          preload="metadata"
                          poster={
                            video.thumbnail ||
                            undefined
                          }
                          playsInline
                        >
                          <source
                            src={
                              video.url
                            }
                            type="video/mp4"
                          />

                          Your browser does not
                          support video playback.
                        </video>
                      )}

                    </div>

                    <div className="video-info">

                      <span>
                        Video {index + 1}
                      </span>

                      <h3>
                        {video.title ||
                          product.name}
                      </h3>

                    </div>

                  </div>
                );
              }
            )}

          </div>

        </DetailsSection>
      )}

      {/* ======================================================
          TAGS
      ====================================================== */}

      {Array.isArray(
        product.tags
      ) &&
        product.tags.length > 0 && (
          <DetailsSection
            icon="bi-tags"
            title="Product Tags"
            description="Search and product tags"
          >

            <div className="tag-list">

              {product.tags.map(
                (tag, index) => (
                  <span
                    className="detail-tag"
                    key={index}
                  >
                    <i className="bi bi-tag"></i>
                    {typeof tag ===
                      "object" ? (
                      <DetailValue
                        value={tag}
                      />
                    ) : (
                      String(tag)
                    )}
                  </span>
                )
              )}

            </div>

          </DetailsSection>
        )}

      {/* ======================================================
          REVIEWS
      ====================================================== */}

      {Array.isArray(
        product.reviews
      ) && (
          <DetailsSection
            icon="bi-chat-left-text"
            title="Customer Reviews"
            description="Customer feedback and ratings"
          >

            <div className="review-summary">

              <strong>
                {rating.toFixed(1)}
              </strong>

              <span>
                <i className="bi bi-star-fill"></i>
              </span>

              <small>
                {reviewCount} reviews
              </small>

            </div>

            {product.reviews.length > 0 ? (

              <div className="reviews-list">

                {product.reviews.map(
                  (review, index) => {

                    const reviewRating =
                      Number(
                        review?.rating
                      ) || 0;

                    return (
                      <article
                        className="review-card"
                        key={
                          review.id ||
                          `${review.userName}-${index}`
                        }
                      >

                        <div className="review-user">

                          <div className="review-avatar">

                            {review.userImage ? (
                              <img
                                src={
                                  review.userImage
                                }
                                alt={
                                  review.userName ||
                                  "Customer"
                                }
                              />
                            ) : (
                              <span>
                                {review.userName
                                  ?.charAt(
                                    0
                                  )
                                  ?.toUpperCase() ||
                                  "U"}
                              </span>
                            )}

                          </div>

                          <div>

                            <h3>
                              {review.userName ||
                                "Anonymous User"}
                            </h3>

                            <span>
                              {review.date ||
                                "-"}
                            </span>

                          </div>

                        </div>

                        <div className="review-rating">

                          {Array.from(
                            {
                              length: 5,
                            },
                            (
                              _,
                              starIndex
                            ) => (
                              <i
                                key={
                                  starIndex
                                }
                                className={
                                  starIndex <
                                    reviewRating
                                    ? "bi bi-star-fill"
                                    : "bi bi-star"
                                }
                              />
                            )
                          )}

                          {review.verified && (
                            <span className="review-verified">
                              <i className="bi bi-patch-check-fill"></i>
                              Verified Purchase
                            </span>
                          )}

                        </div>

                        <h4>
                          {review.title ||
                            "Customer Review"}
                        </h4>

                        <p>
                          {review.comment ||
                            "No comment."}
                        </p>

                      </article>
                    );
                  }
                )}

              </div>

            ) : (

              <div className="empty-reviews">

                <i className="bi bi-chat-square-text"></i>

                <h3>
                  No Reviews Yet
                </h3>

                <p>
                  Customers have not submitted
                  any reviews for this product yet.
                </p>

              </div>

            )}

          </DetailsSection>
        )}

      {/* ======================================================
          RAW ADDITIONAL DATA
          Automatically catches future universal fields
      ====================================================== */}

      {product.additionalInformation &&
        typeof product.additionalInformation ===
        "object" && (
          <DetailsSection
            icon="bi-plus-square"
            title="Additional Information"
            description="Additional product information"
          >
            <InformationGrid
              data={
                product.additionalInformation
              }
            />
          </DetailsSection>
        )}

      {/* ======================================================
          BOTTOM ACTIONS
      ====================================================== */}

      <div className="product-details-bottom-actions">

        <button
          type="button"
          className="product-back-button"
          onClick={() => navigate("/seller/products", { replace: true })}
        >
          <i className="bi bi-arrow-left" aria-hidden="true"></i>
          <span>Back to Products</span>
        </button>

        <button
          type="button"
          className="bottom-edit-button"
          onClick={() =>
            navigate(
              `/seller/products/edit/${product.id}`
            )
          }
        >
          <i className="bi bi-pencil"></i>

          Edit Product
        </button>

      </div>

      {/* ======================================================
          IMAGE LIGHTBOX
      ====================================================== */}

      {lightboxOpen && (
        <div
          className="image-lightbox"
          onClick={() =>
            setLightboxOpen(false)
          }
        >

          <button
            type="button"
            className="lightbox-close"
            onClick={() =>
              setLightboxOpen(false)
            }
          >
            <i className="bi bi-x-lg"></i>
          </button>

          {images.length > 1 && (
            <button
              type="button"
              className="lightbox-arrow lightbox-left"
              onClick={(event) => {
                event.stopPropagation();
                showPreviousImage();
              }}
            >
              <i className="bi bi-chevron-left"></i>
            </button>
          )}

          <img
            src={currentImage}
            alt={product.name}
            onClick={(event) =>
              event.stopPropagation()
            }
            onError={(event) => {
              event.currentTarget.src =
                PLACEHOLDER_IMAGE;
            }}
          />

          {images.length > 1 && (
            <button
              type="button"
              className="lightbox-arrow lightbox-right"
              onClick={(event) => {
                event.stopPropagation();
                showNextImage();
              }}
            >
              <i className="bi bi-chevron-right"></i>
            </button>
          )}

        </div>
      )}

    </div>
  );
};

export default SellerProductDetails;