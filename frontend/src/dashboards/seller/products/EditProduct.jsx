import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  useNavigate,
  useParams,
} from "react-router-dom";

import "bootstrap-icons/font/bootstrap-icons.css";

/* =========================================================
   FORM COMPONENTS
========================================================= */

import ProductFormHeader from "./components/add-product/ProductFormHeader";
import BasicInformation from "./components/add-product/BasicInformation";
import ProductMedia from "./components/add-product/ProductMedia";
import ProductDetailsForm from "./components/add-product/ProductDetailsForm";
import ProductVariants from "./components/add-product/ProductVariants";
import ProductSpecifications from "./components/add-product/ProductSpecifications";
import ProductNutrition from "./components/add-product/ProductNutrition";
import SellerInformation from "./components/add-product/SellerInformation";
import ShippingDelivery from "./components/add-product/ShippingDelivery";
import OffersCouponsCoins from "./components/add-product/OffersCouponsCoins";
import CancelReturn from "./components/add-product/CancelReturn";
import WarrantyCompliance from "./components/add-product/WarrantyCompliance";
import ProductSeo from "./components/add-product/ProductSeo";
import ValidationModal from "./components/add-product/ValidationModal";

/* =========================================================
   HELPERS
========================================================= */

import {
  createEmptyVariant,
  createEmptySpecification,
  createEmptyNutrition,
  createEmptyUsageStep,
} from "../../../utils/seller/productHelpers";

import { validateProduct } from "../../../utils/seller/productValidation";

/* =========================================================
   DATA
========================================================= */

import productsData from "../../../data/products/sellerproducts";

/* =========================================================
   STYLE
========================================================= */

import "../../../styles/seller/AddProduct.css";
import "../../../styles/seller/EditProduct.css";

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_GALLERY_IMAGES = 5;
const MAX_VIDEOS = 5;

/* =========================================================
   EDIT PRODUCT
========================================================= */

const EditProduct = () => {
  const navigate = useNavigate();

  const { id } = useParams();

  /* =======================================================
     PRODUCT
  ======================================================= */

  const [product, setProduct] = useState(null);

  const [loading, setLoading] = useState(true);

  const [productNotFound, setProductNotFound] =
    useState(false);

  /* =======================================================
     EDIT / SAVE
  ======================================================= */

  const [isEditing, setIsEditing] =
    useState(true);

  const [isSaved, setIsSaved] =
    useState(false);

  const [submitting, setSubmitting] =
    useState(false);

  /* =======================================================
     VALIDATION
  ======================================================= */

  const [errors, setErrors] =
    useState({});

  const [touched, setTouched] =
    useState({});

  const [validationModal, setValidationModal] =
    useState({
      open: false,
      title: "Product Validation Error",
      messages: [],
    });

  const [successModal, setSuccessModal] =
    useState({
      open: false,
      title: "Product Updated Successfully",
      message: "",
    });

  /* =======================================================
     REQUIRED FIELDS
  ======================================================= */

  const requiredFields = [
    "Product Name",
    "Product Type",
    "Brand",
    "Category",
    "Price",
    "Stock",
    "Main Image",
  ];

  /* =======================================================
     FIND PRODUCT
  ======================================================= */

  useEffect(() => {
    setLoading(true);

    const list = Array.isArray(productsData)
      ? productsData
      : [];

    const foundProduct = list.find(
      (item) => String(item?.id) === String(id)
    );

    if (!foundProduct) {
      setProductNotFound(true);
      setProduct(null);
      setLoading(false);
      return;
    }

    /*
      Deep clone the product.

      This prevents direct mutation of
      sellerproducts.js data.
    */

    const clonedProduct =
      typeof structuredClone === "function"
        ? structuredClone(foundProduct)
        : JSON.parse(
            JSON.stringify(foundProduct)
          );

    /*
      Make sure all sections exist.
    */

    const normalizedProduct = {
      ...clonedProduct,

      basic: {
        ...(clonedProduct.basic || {}),
      },

      media: {
        mainImage:
          clonedProduct.media?.mainImage ||
          null,

        galleryImages:
          Array.isArray(
            clonedProduct.media?.galleryImages
          )
            ? clonedProduct.media.galleryImages
            : [],

        videos:
          Array.isArray(
            clonedProduct.media?.videos
          )
            ? clonedProduct.media.videos
            : [],
      },

      details: {
        ...(clonedProduct.details || {}),

        ingredients:
          Array.isArray(
            clonedProduct.details?.ingredients
          )
            ? clonedProduct.details.ingredients
            : [],

        benefits:
          Array.isArray(
            clonedProduct.details?.benefits
          )
            ? clonedProduct.details.benefits
            : [],

        usageSteps:
          Array.isArray(
            clonedProduct.details?.usageSteps
          )
            ? clonedProduct.details.usageSteps
            : [],
      },

      variants:
        Array.isArray(clonedProduct.variants)
          ? clonedProduct.variants
          : [],

      specifications: {
        technical:
          Array.isArray(
            clonedProduct.specifications
              ?.technical
          )
            ? clonedProduct.specifications
                .technical
            : [],

        design:
          Array.isArray(
            clonedProduct.specifications
              ?.design
          )
            ? clonedProduct.specifications
                .design
            : [],

        performance:
          Array.isArray(
            clonedProduct.specifications
              ?.performance
          )
            ? clonedProduct.specifications
                .performance
            : [],

        additional:
          Array.isArray(
            clonedProduct.specifications
              ?.additional
          )
            ? clonedProduct.specifications
                .additional
            : [],
      },

      nutrition: {
        ...(clonedProduct.nutrition || {}),

        nutritionValues:
          Array.isArray(
            clonedProduct.nutrition
              ?.nutritionValues
          )
            ? clonedProduct.nutrition
                .nutritionValues
            : [],
      },

      sellerInformation: {
        ...(clonedProduct.sellerInformation ||
          {}),
      },

      shipping: {
        ...(clonedProduct.shipping || {}),
      },

      offers: {
        ...(clonedProduct.offers || {}),
      },

      coupons: {
        ...(clonedProduct.coupons || {}),
      },

      rewardCoins: {
        ...(clonedProduct.rewardCoins || {}),
      },

      cancelReturn: {
        ...(clonedProduct.cancelReturn || {}),
      },

      warrantyDetails: {
        ...(clonedProduct.warrantyDetails ||
          {}),
      },

      compliance: {
        ...(clonedProduct.compliance || {}),
      },

      seo: {
        ...(clonedProduct.seo || {}),
      },
    };

    setProduct(normalizedProduct);
    setProductNotFound(false);
    setLoading(false);
  }, [id]);

  /* =======================================================
     PRODUCT TYPE
  ======================================================= */

  const productType = useMemo(
    () =>
      product?.basic?.productType ||
      "General Product",
    [product]
  );

  /* =======================================================
     MODAL
  ======================================================= */

  const closeValidationModal =
    useCallback(() => {
      setValidationModal((previous) => ({
        ...previous,
        open: false,
      }));
    }, []);

  const openValidationModal =
    useCallback((messages) => {
      setValidationModal({
        open: true,
        title: "Product Validation Error",
        messages: Array.isArray(messages)
          ? messages
          : [messages],
      });
    }, []);

  const handleEditFields =
    useCallback(() => {
      setIsEditing(true);
      setIsSaved(false);
      closeValidationModal();
    }, [closeValidationModal]);

  const openSuccessModal = useCallback(
    (message) => {
      setSuccessModal({
        open: true,
        title: "Product Updated Successfully",
        message,
      });
    },
    []
  );

  const closeSuccessModal =
    useCallback(() => {
      setSuccessModal({
        open: false,
        title: "",
        message: "",
      });
    }, []);

  /* =======================================================
     COMMON FIELD UPDATE
  ======================================================= */

  const updateProductField =
    useCallback(
      (section, field, value) => {
        setProduct((previous) => ({
          ...previous,

          [section]: {
            ...(previous?.[section] || {}),
            [field]: value,
          },
        }));

        setErrors((previous) => {
          const next = {
            ...previous,
          };

          delete next[
            `${section}.${field}`
          ];

          return next;
        });
      },
      []
    );

  /* =======================================================
     TOUCH
  ======================================================= */

  const markTouched = useCallback(
    (field) => {
      setTouched((previous) => ({
        ...previous,
        [field]: true,
      }));
    },
    []
  );

  /* =======================================================
     MEDIA - MAIN IMAGE
  ======================================================= */

  const updateMainImage = useCallback(
    (image) => {
      setProduct((previous) => ({
        ...previous,

        media: {
          ...(previous?.media || {}),
          mainImage: image,
        },
      }));

      setErrors((previous) => {
        const next = {
          ...previous,
        };

        delete next["media.mainImage"];
        delete next["mainImage"];

        return next;
      });
    },
    []
  );

  /* =======================================================
     MEDIA - GALLERY
  ======================================================= */

  const addGalleryImage = useCallback(
    (image) => {
      setProduct((previous) => {
        const list =
          previous?.media?.galleryImages ||
          [];

        if (
          list.length >=
          MAX_GALLERY_IMAGES
        ) {
          openValidationModal(
            `Maximum ${MAX_GALLERY_IMAGES} gallery images allowed.`
          );

          return previous;
        }

        return {
          ...previous,

          media: {
            ...(previous.media || {}),

            galleryImages: [
              ...list,
              image,
            ],
          },
        };
      });
    },
    [openValidationModal]
  );

  const removeGalleryImage =
    useCallback((imageId) => {
      setProduct((previous) => ({
        ...previous,

        media: {
          ...(previous.media || {}),

          galleryImages: (
            previous.media
              ?.galleryImages || []
          ).filter(
            (image) =>
              image.id !== imageId
          ),
        },
      }));
    }, []);

  /* =======================================================
     MEDIA - VIDEOS
  ======================================================= */

  const addProductVideo = useCallback(
    (video) => {
      setProduct((previous) => {
        const list =
          previous?.media?.videos || [];

        if (
          list.length >= MAX_VIDEOS
        ) {
          openValidationModal(
            `Maximum ${MAX_VIDEOS} videos allowed.`
          );

          return previous;
        }

        return {
          ...previous,

          media: {
            ...(previous.media || {}),

            videos: [
              ...list,
              video,
            ],
          },
        };
      });
    },
    [openValidationModal]
  );

  const removeProductVideo =
    useCallback((videoId) => {
      setProduct((previous) => ({
        ...previous,

        media: {
          ...(previous.media || {}),

          videos: (
            previous.media?.videos ||
            []
          ).filter(
            (video) =>
              video.id !== videoId
          ),
        },
      }));
    }, []);

  /* =======================================================
     VARIANTS
  ======================================================= */

  const addVariant = useCallback(() => {
    setProduct((previous) => ({
      ...previous,

      variants: [
        ...(previous?.variants || []),
        createEmptyVariant(),
      ],
    }));
  }, []);

  const removeVariant = useCallback(
    (variantId) => {
      setProduct((previous) => ({
        ...previous,

        variants: (
          previous?.variants || []
        ).filter(
          (variant) =>
            variant.id !== variantId
        ),
      }));
    },
    []
  );

  const updateVariant = useCallback(
    (variantId, field, value) => {
      setProduct((previous) => ({
        ...previous,

        variants: (
          previous?.variants || []
        ).map((variant) =>
          variant.id === variantId
            ? {
                ...variant,
                [field]: value,
              }
            : variant
        ),
      }));
    },
    []
  );

  const updateVariantAttribute =
    useCallback(
      (
        variantId,
        index,
        field,
        value
      ) => {
        setProduct((previous) => ({
          ...previous,

          variants: (
            previous?.variants || []
          ).map((variant) => {
            if (
              variant.id !== variantId
            ) {
              return variant;
            }

            const attributes = [
              ...(variant.attributes ||
                []),
            ];

            attributes[index] = {
              ...(attributes[index] ||
                {}),
              [field]: value,
            };

            return {
              ...variant,
              attributes,
            };
          }),
        }));
      },
      []
    );

  /* =======================================================
     SPECIFICATIONS
  ======================================================= */

  const addSpecification =
    useCallback((type) => {
      setProduct((previous) => ({
        ...previous,

        specifications: {
          ...(previous?.specifications ||
            {}),

          [type]: [
            ...(previous?.specifications?.[
              type
            ] || []),
            createEmptySpecification(),
          ],
        },
      }));
    }, []);

  const removeSpecification =
    useCallback((type, specificationId) => {
      setProduct((previous) => ({
        ...previous,

        specifications: {
          ...(previous?.specifications ||
            {}),

          [type]: (
            previous?.specifications?.[
              type
            ] || []
          ).filter(
            (specification) =>
              specification.id !==
              specificationId
          ),
        },
      }));
    }, []);

  const updateSpecification =
    useCallback(
      (
        type,
        specificationId,
        field,
        value
      ) => {
        setProduct((previous) => ({
          ...previous,

          specifications: {
            ...(previous?.specifications ||
              {}),

            [type]: (
              previous?.specifications?.[
                type
              ] || []
            ).map((specification) =>
              specification.id ===
              specificationId
                ? {
                    ...specification,
                    [field]: value,
                  }
                : specification
            ),
          },
        }));
      },
      []
    );

  /* =======================================================
     NUTRITION
  ======================================================= */

  const addNutrition = useCallback(() => {
    setProduct((previous) => ({
      ...previous,

      nutrition: {
        ...(previous?.nutrition || {}),

        nutritionValues: [
          ...(previous?.nutrition
            ?.nutritionValues || []),
          createEmptyNutrition(),
        ],
      },
    }));
  }, []);

  const removeNutrition =
    useCallback((nutritionId) => {
      setProduct((previous) => ({
        ...previous,

        nutrition: {
          ...(previous?.nutrition || {}),

          nutritionValues: (
            previous?.nutrition
              ?.nutritionValues || []
          ).filter(
            (nutrition) =>
              nutrition.id !==
              nutritionId
          ),
        },
      }));
    }, []);

  const updateNutrition =
    useCallback(
      (nutritionId, field, value) => {
        setProduct((previous) => ({
          ...previous,

          nutrition: {
            ...(previous?.nutrition || {}),

            nutritionValues: (
              previous?.nutrition
                ?.nutritionValues || []
            ).map((nutrition) =>
              nutrition.id ===
              nutritionId
                ? {
                    ...nutrition,
                    [field]: value,
                  }
                : nutrition
            ),
          },
        }));
      },
      []
    );

  /* =======================================================
     USAGE STEPS
  ======================================================= */

  const addUsageStep =
    useCallback(() => {
      setProduct((previous) => ({
        ...previous,

        details: {
          ...(previous?.details || {}),

          usageSteps: [
            ...(previous?.details
              ?.usageSteps || []),
            createEmptyUsageStep(),
          ],
        },
      }));
    }, []);

  const removeUsageStep =
    useCallback((stepId) => {
      setProduct((previous) => ({
        ...previous,

        details: {
          ...(previous?.details || {}),

          usageSteps: (
            previous?.details
              ?.usageSteps || []
          ).filter(
            (step) =>
              step.id !== stepId
          ),
        },
      }));
    }, []);

  const updateUsageStep =
    useCallback(
      (stepId, value) => {
        setProduct((previous) => ({
          ...previous,

          details: {
            ...(previous?.details || {}),

            usageSteps: (
              previous?.details
                ?.usageSteps || []
            ).map((step) =>
              step.id === stepId
                ? {
                    ...step,
                    value,
                  }
                : step
            ),
          },
        }));
      },
      []
    );

  /* =======================================================
     FOCUS FIRST ERROR
  ======================================================= */

  const focusFirstError =
    useCallback((validationErrors) => {
      const first =
        Object.keys(
          validationErrors || {}
        )[0];

      if (!first) {
        return;
      }

      setTimeout(() => {
        const element =
          document.querySelector(
            `[data-field="${first}"]`
          );

        if (!element) {
          return;
        }

        element.focus?.();

        element.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }, 200);
    }, []);

  /* =======================================================
     VALIDATION
  ======================================================= */

  const runValidation =
    useCallback(() => {
      if (!product) {
        return {
          isValid: false,
          errors: {},
          messages: [
            "Product information is not available.",
          ],
        };
      }

      return validateProduct(product);
    }, [product]);

  /* =======================================================
     SAVE / UPDATE PRODUCT
  ======================================================= */

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (
      submitting ||
      !product
    ) {
      return;
    }

    setSubmitting(true);

    try {
      const result =
        runValidation();

      if (!result.isValid) {
        setErrors(
          result.errors || {}
        );

        openValidationModal(
          result.messages ||
            "Please correct the highlighted fields."
        );

        focusFirstError(
          result.errors || {}
        );

        setSubmitting(false);
        return;
      }

      /*
        At this point the complete updated
        product object is available.

        Replace this console.log with your
        backend API / localStorage update
        when your API is connected.
      */

      console.log(
        "UPDATED PRODUCT:",
        product
      );

      /*
        Keep the updated product in the
        current page state.
      */

      setIsEditing(false);
      setIsSaved(true);

      openSuccessModal(
        `${product?.basic?.productName || "Product"} has been updated successfully.`
      );
    } catch (error) {
      console.error(
        "EDIT PRODUCT ERROR:",
        error
      );

      openValidationModal(
        "Unable to update product. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  /* =======================================================
     CANCEL
  ======================================================= */

  const handleCancel = () => {
    if (submitting) {
      return;
    }

    /*
      Return to product details.
    */

    if (id) {
      navigate(
        `/seller/products/${id}`
      );
      return;
    }

    navigate("/seller/products");
  };

  /* =======================================================
     BACK TO DETAILS
  ======================================================= */

  const handleBackToDetails = () => {
    if (id) {
      navigate(
        `/seller/products/${id}`
      );
      return;
    }

    navigate("/seller/products");
  };

  /* =======================================================
     LOADING
  ======================================================= */

  if (loading) {
    return (
      <div className="edit-product-page edit-product-loading">

        <div className="edit-product-loader">

          <span className="product-spinner"></span>

          <h2>
            Loading Product
          </h2>

          <p>
            Please wait while we load the
            product information.
          </p>

        </div>

      </div>
    );
  }

  /* =======================================================
     NOT FOUND
  ======================================================= */

  if (
    productNotFound ||
    !product
  ) {
    return (
      <div className="edit-product-page edit-product-not-found">

        <div className="edit-product-not-found-card">

          <div className="edit-product-not-found-icon">
            <i className="bi bi-box-seam"></i>
          </div>

          <h2>
            Product Not Found
          </h2>

          <p>
            The product you are trying to
            edit could not be found.
          </p>

          <button
            type="button"
            onClick={() =>
              navigate(
                "/seller/products"
              )
            }
          >
            <i className="bi bi-arrow-left"></i>

            Back to Products
          </button>

        </div>

      </div>
    );
  }

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div className="add-product-page edit-product-page">

      {/* =================================================
          HEADER
      ================================================= */}

      <ProductFormHeader
        product={product}
        mode="edit"
      />

      {/* =================================================
          EDIT PRODUCT INFO BAR
      ================================================= */}

      <div className="edit-product-info-bar">

        <div className="edit-product-info-left">

          <div className="edit-product-info-icon">
            <i className="bi bi-pencil-square"></i>
          </div>

          <div>
            <span>
              EDITING PRODUCT
            </span>

            <strong>
              {product?.basic?.productName ||
                "Unnamed Product"}
            </strong>

            <small>
              Product ID: {product.id}
            </small>
          </div>

        </div>

        <button
          type="button"
          className="edit-product-back-btn"
          onClick={
            handleBackToDetails
          }
          disabled={submitting}
        >
          <i className="bi bi-arrow-left"></i>

          <span>
            Back to Details
          </span>
        </button>

      </div>

      {/* =================================================
          PRODUCT FORM
      ================================================= */}

      <form
        className="add-product-form edit-product-form"
        onSubmit={handleSubmit}
        noValidate
      >

        {/* =================================================
            1. BASIC INFORMATION
        ================================================= */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <BasicInformation
            data={
              product?.basic || {}
            }
            errors={errors}
            touched={touched}
            isEditing={isEditing}
            onChange={
              updateProductField
            }
            onBlur={markTouched}
          />
        </div>

        {/* =================================================
            2. PRODUCT MEDIA
        ================================================= */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <ProductMedia
            data={
              product?.media || {}
            }
            errors={errors}
            isEditing={isEditing}
            onMainImageChange={
              updateMainImage
            }
            onAddGalleryImage={
              addGalleryImage
            }
            onRemoveGalleryImage={
              removeGalleryImage
            }
            onAddVideo={
              addProductVideo
            }
            onRemoveVideo={
              removeProductVideo
            }
          />
        </div>

        {/* =================================================
            3. PRODUCT DETAILS
        ================================================= */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <ProductDetailsForm
            data={
              product?.details || {}
            }
            errors={errors}
            isEditing={isEditing}
            onChange={
              updateProductField
            }
            onAddUsageStep={
              addUsageStep
            }
            onRemoveUsageStep={
              removeUsageStep
            }
            onUpdateUsageStep={
              updateUsageStep
            }
          />
        </div>

        {/* =================================================
            4. VARIANTS
        ================================================= */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <ProductVariants
            variants={
              product?.variants || []
            }
            errors={errors}
            isEditing={isEditing}
            onAdd={addVariant}
            onRemove={
              removeVariant
            }
            onChange={
              updateVariant
            }
            onAttributeChange={
              updateVariantAttribute
            }
          />
        </div>

        {/* =================================================
            5. SPECIFICATIONS
        ================================================= */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <ProductSpecifications
            specifications={
              product?.specifications ||
              {}
            }
            errors={errors}
            isEditing={isEditing}
            onAdd={
              addSpecification
            }
            onRemove={
              removeSpecification
            }
            onChange={
              updateSpecification
            }
          />
        </div>

        {/* =================================================
            6. NUTRITION
        ================================================= */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <ProductNutrition
            data={
              product?.nutrition || {}
            }
            productType={
              productType
            }
            errors={errors}
            isEditing={isEditing}
            onChange={
              updateProductField
            }
            onAddNutrition={
              addNutrition
            }
            onRemoveNutrition={
              removeNutrition
            }
            onUpdateNutrition={
              updateNutrition
            }
          />
        </div>

        {/* =================================================
            7. SELLER INFORMATION
        ================================================= */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <SellerInformation
            data={
              product?.sellerInformation ||
              {}
            }
            errors={errors}
            touched={touched}
            isEditing={isEditing}
            onChange={
              updateProductField
            }
            onBlur={markTouched}
          />
        </div>

        {/* =================================================
            8. SHIPPING
        ================================================= */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <ShippingDelivery
            data={
              product?.shipping || {}
            }
            errors={errors}
            touched={touched}
            isEditing={isEditing}
            onChange={
              updateProductField
            }
            onBlur={markTouched}
          />
        </div>

        {/* =================================================
            9. CANCEL / RETURN
        ================================================= */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <CancelReturn
            data={
              product?.cancelReturn ||
              {}
            }
            errors={errors}
            touched={touched}
            isEditing={isEditing}
            onChange={
              updateProductField
            }
            onBlur={markTouched}
          />
        </div>

        {/* =================================================
            10. OFFERS / COUPONS / COINS
        ================================================= */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <OffersCouponsCoins
            offers={
              product?.offers || {}
            }
            coupons={
              product?.coupons || {}
            }
            rewardCoins={
              product?.rewardCoins ||
              {}
            }
            errors={errors}
            touched={touched}
            isEditing={isEditing}
            onChange={
              updateProductField
            }
            onBlur={markTouched}
          />
        </div>

        {/* =================================================
            11. WARRANTY / COMPLIANCE
        ================================================= */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <WarrantyCompliance
            warranty={
              product?.warrantyDetails ||
              {}
            }
            compliance={
              product?.compliance || {}
            }
            errors={errors}
            touched={touched}
            isEditing={isEditing}
            onChange={
              updateProductField
            }
            onBlur={markTouched}
          />
        </div>

        {/* =================================================
            12. SEO
        ================================================= */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <ProductSeo
            data={
              product?.seo || {}
            }
            errors={errors}
            touched={touched}
            isEditing={isEditing}
            onChange={
              updateProductField
            }
            onBlur={markTouched}
          />
        </div>

        {/* =================================================
            ACTIONS
        ================================================= */}

        <div className="add-product-actions edit-product-actions">

          {/* CANCEL */}

          <button
            type="button"
            className="cancel-product-btn"
            onClick={
              handleCancel
            }
            disabled={submitting}
          >
            <i
              className="bi bi-x-lg"
              aria-hidden="true"
            />

            <span>
              Cancel
            </span>
          </button>

          {/* SAVE */}

          {isEditing && (
            <button
              type="submit"
              className="submit-product-btn edit-submit-product-btn"
              disabled={
                submitting
              }
            >
              {submitting ? (
                <>
                  <span
                    className="product-spinner"
                    aria-hidden="true"
                  />

                  <span>
                    Updating...
                  </span>
                </>
              ) : (
                <>
                  <i
                    className="bi bi-cloud-check"
                    aria-hidden="true"
                  />

                  <span>
                    Update Product
                  </span>
                </>
              )}
            </button>
          )}

          {/* EDIT AGAIN */}

          {!isEditing &&
            isSaved && (
              <button
                type="button"
                className="edit-product-btn"
                onClick={
                  handleEditFields
                }
                disabled={
                  submitting
                }
              >
                <i
                  className="bi bi-pencil-square"
                  aria-hidden="true"
                />

                <span>
                  Edit Product
                </span>
              </button>
            )}

        </div>

      </form>

      {/* =================================================
          VALIDATION MODAL
      ================================================= */}

      <ValidationModal
        open={
          validationModal.open
        }
        title={
          validationModal.title
        }
        messages={
          validationModal.messages
        }
        requiredFields={
          requiredFields
        }
        onClose={
          closeValidationModal
        }
        onEdit={
          handleEditFields
        }
      />

      {/* =================================================
          SUCCESS MODAL
      ================================================= */}

      <ValidationModal
        open={
          successModal.open
        }
        title={
          successModal.title
        }
        messages={[
          successModal.message,
        ]}
        requiredFields={[]}
        onClose={
          closeSuccessModal
        }
      />

    </div>
  );
};

/* =========================================================
   EXPORT
========================================================= */

export default EditProduct;