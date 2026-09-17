import React, {
  useCallback,
  useMemo,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";

import "bootstrap-icons/font/bootstrap-icons.css";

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

import {
  createInitialProduct,
  createEmptyVariant,
  createEmptySpecification,
  createEmptyNutrition,
  createEmptyUsageStep,
} from "../../../utils/seller/productHelpers";

import { validateProduct } from "../../../utils/seller/productValidation";

import "../../../styles/seller/AddProduct.css";

const AddProduct = () => {
  const navigate = useNavigate();

  /* =====================================================
      PRODUCT
  ===================================================== */

  const [product, setProduct] = useState(
    () => createInitialProduct()
  );

  /* =====================================================
      SAVE / EDIT
  ===================================================== */

  const [isEditing, setIsEditing] =
    useState(true);

  const [isSaved, setIsSaved] =
    useState(false);

  /* =====================================================
      VALIDATION
  ===================================================== */

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] =
    useState(false);

  const [validationModal, setValidationModal] =
    useState({
      open: false,
      title: "Product Validation Error",
      messages: [],
    });

  const [successModal, setSuccessModal] =
    useState({
      open: false,
      title: "Product Saved Successfully",
      message: "",
    });

  /* =====================================================
      PRODUCT TYPE
  ===================================================== */

  const productType = useMemo(
    () =>
      product?.basic?.productType ||
      "General Product",
    [product]
  );

  /* =====================================================
      REQUIRED FIELDS
  ===================================================== */

  const requiredFields = [
    "Product Name",
    "Product Type",
    "Brand",
    "Category",
    "Price",
    "Stock",
    "Main Image",
  ];

  /* =====================================================
      MODALS
  ===================================================== */

  const closeValidationModal =
    useCallback(() => {
      setValidationModal((prev) => ({
        ...prev,
        open: false,
      }));
    }, []);

  const handleEditFields = useCallback(() => {
    setIsEditing(true);
    setIsSaved(false);
    closeValidationModal();
  }, [closeValidationModal]);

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

  const openSuccessModal = (message) => {
    setSuccessModal({
      open: true,
      title: "Product Saved Successfully",
      message,
    });
  };

  const closeSuccessModal = () => {
    setSuccessModal({
      open: false,
      title: "",
      message: "",
    });
  };

  /* =====================================================
      COMMON UPDATE
  ===================================================== */

  const updateProductField =
    useCallback((section, field, value) => {
      setProduct((prev) => ({
        ...prev,
        [section]: {
          ...(prev[section] || {}),
          [field]: value,
        },
      }));

      setErrors((prev) => {
        const next = { ...prev };
        delete next[`${section}.${field}`];
        return next;
      });
    }, []);

  const markTouched = (field) => {
    setTouched((prev) => ({
      ...prev,
      [field]: true,
    }));
  };

  /* =====================================================
      MEDIA
  ===================================================== */

  const updateMainImage = (image) => {
    setProduct((prev) => ({
      ...prev,
      media: {
        ...prev.media,
        mainImage: image,
      },
    }));
  };

  const addGalleryImage = (image) => {
    setProduct((prev) => {
      const list =
        prev.media.galleryImages || [];

      if (list.length >= 5) {
        openValidationModal(
          "Maximum 5 gallery images allowed."
        );
        return prev;
      }

      return {
        ...prev,
        media: {
          ...prev.media,
          galleryImages: [...list, image],
        },
      };
    });
  };

  const removeGalleryImage = (id) => {
    setProduct((prev) => ({
      ...prev,
      media: {
        ...prev.media,
        galleryImages:
          prev.media.galleryImages.filter(
            (img) => img.id !== id
          ),
      },
    }));
  };

  const addProductVideo = (video) => {
    setProduct((prev) => {
      const list = prev.media.videos || [];

      if (list.length >= 5) {
        openValidationModal(
          "Maximum 5 videos allowed."
        );
        return prev;
      }

      return {
        ...prev,
        media: {
          ...prev.media,
          videos: [...list, video],
        },
      };
    });
  };

  const removeProductVideo = (id) => {
    setProduct((prev) => ({
      ...prev,
      media: {
        ...prev.media,
        videos: prev.media.videos.filter(
          (v) => v.id !== id
        ),
      },
    }));
  };

  /* =====================================================
      VARIANTS
  ===================================================== */

  const addVariant = () => {
    setProduct((prev) => ({
      ...prev,
      variants: [
        ...prev.variants,
        createEmptyVariant(),
      ],
    }));
  };

  const removeVariant = (id) => {
    setProduct((prev) => ({
      ...prev,
      variants: prev.variants.filter(
        (v) => v.id !== id
      ),
    }));
  };

  const updateVariant = (
    id,
    field,
    value
  ) => {
    setProduct((prev) => ({
      ...prev,
      variants: prev.variants.map((v) =>
        v.id === id
          ? { ...v, [field]: value }
          : v
      ),
    }));
  };

  const updateVariantAttribute = (
    variantId,
    index,
    field,
    value
  ) => {
    setProduct((prev) => ({
      ...prev,
      variants: prev.variants.map((v) => {
        if (v.id !== variantId) return v;

        const attrs = [...v.attributes];

        attrs[index] = {
          ...attrs[index],
          [field]: value,
        };

        return {
          ...v,
          attributes: attrs,
        };
      }),
    }));
  };

  /* =====================================================
      SPECIFICATIONS
  ===================================================== */

  const addSpecification = (type) => {
    setProduct((prev) => ({
      ...prev,
      specifications: {
        ...prev.specifications,
        [type]: [
          ...(prev.specifications[type] || []),
          createEmptySpecification(),
        ],
      },
    }));
  };

  const removeSpecification = (
    type,
    id
  ) => {
    setProduct((prev) => ({
      ...prev,
      specifications: {
        ...prev.specifications,
        [type]:
          prev.specifications[type].filter(
            (s) => s.id !== id
          ),
      },
    }));
  };

  const updateSpecification = (
    type,
    id,
    field,
    value
  ) => {
    setProduct((prev) => ({
      ...prev,
      specifications: {
        ...prev.specifications,
        [type]:
          prev.specifications[type].map((s) =>
            s.id === id
              ? { ...s, [field]: value }
              : s
          ),
      },
    }));
  };

  /* =====================================================
      NUTRITION
  ===================================================== */

  const addNutrition = () => {
    setProduct((prev) => ({
      ...prev,
      nutrition: {
        ...prev.nutrition,
        nutritionValues: [
          ...prev.nutrition.nutritionValues,
          createEmptyNutrition(),
        ],
      },
    }));
  };

  const removeNutrition = (id) => {
    setProduct((prev) => ({
      ...prev,
      nutrition: {
        ...prev.nutrition,
        nutritionValues:
          prev.nutrition.nutritionValues.filter(
            (n) => n.id !== id
          ),
      },
    }));
  };

  const updateNutrition = (
    id,
    field,
    value
  ) => {
    setProduct((prev) => ({
      ...prev,
      nutrition: {
        ...prev.nutrition,
        nutritionValues:
          prev.nutrition.nutritionValues.map(
            (n) =>
              n.id === id
                ? { ...n, [field]: value }
                : n
          ),
      },
    }));
  };

  /* =====================================================
      USAGE STEPS
  ===================================================== */

  const addUsageStep = () => {
    setProduct((prev) => ({
      ...prev,
      details: {
        ...prev.details,
        usageSteps: [
          ...prev.details.usageSteps,
          createEmptyUsageStep(),
        ],
      },
    }));
  };

  const removeUsageStep = (id) => {
    setProduct((prev) => ({
      ...prev,
      details: {
        ...prev.details,
        usageSteps:
          prev.details.usageSteps.filter(
            (s) => s.id !== id
          ),
      },
    }));
  };

  const updateUsageStep = (id, value) => {
    setProduct((prev) => ({
      ...prev,
      details: {
        ...prev.details,
        usageSteps:
          prev.details.usageSteps.map((s) =>
            s.id === id
              ? { ...s, value }
              : s
          ),
      },
    }));
  };

  /* =====================================================
      VALIDATION
  ===================================================== */

  const focusFirstError = (errs) => {
    const first = Object.keys(errs)[0];

    if (!first) return;

    setTimeout(() => {
      const el = document.querySelector(
        `[data-field="${first}"]`
      );

      if (!el) return;

      el.focus();

      el.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 200);
  };

  const runValidation = () =>
    validateProduct(product);

  /* =====================================================
      SAVE PRODUCT
  ===================================================== */

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (submitting) return;

    setSubmitting(true);

    try {
      const result = runValidation();

      if (!result.isValid) {
        setErrors(result.errors);

        openValidationModal(result.messages);

        focusFirstError(result.errors);

        setSubmitting(false);
        return;
      }

      console.log("PRODUCT :", product);

      setIsEditing(false);
      setIsSaved(true);

      openSuccessModal(
        "Product information saved successfully."
      );
    } catch (err) {
      openValidationModal(
        "Unable to save product."
      );
    }

    setSubmitting(false);
  };

  /* =====================================================
      CANCEL
  ===================================================== */

  const handleCancel = () => {
    if (submitting) return;

    navigate("/seller/products");
  };

  /* =========================================================
   JSX
========================================================= */

  return (
    <div className="add-product-page">

      {/* =====================================================
          PAGE HEADER
      ====================================================== */}

      <ProductFormHeader
        product={product}
        mode="add"
      />

      {/* =====================================================
          PRODUCT FORM
      ====================================================== */}

      <form
        className="add-product-form"
        onSubmit={handleSubmit}
        noValidate
      >

        {/* ===================================================
            1. BASIC INFORMATION
        ==================================================== */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <BasicInformation
            data={product?.basic || {}}
            errors={errors}
            touched={touched}
            isEditing={isEditing}
            onChange={updateProductField}
            onBlur={markTouched}
          />
        </div>


        {/* ===================================================
            2. PRODUCT MEDIA
        ==================================================== */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <ProductMedia
            data={product?.media || {}}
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


        {/* ===================================================
            3. PRODUCT DETAILS
        ==================================================== */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <ProductDetailsForm
            data={product?.details || {}}
            errors={errors}
            isEditing={isEditing}
            onChange={updateProductField}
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


        {/* ===================================================
            4. PRODUCT VARIANTS
        ==================================================== */}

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
            onRemove={removeVariant}
            onChange={updateVariant}
            onAttributeChange={
              updateVariantAttribute
            }
          />
        </div>


        {/* ===================================================
            5. PRODUCT SPECIFICATIONS
        ==================================================== */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <ProductSpecifications
            specifications={
              product?.specifications || {}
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


        {/* ===================================================
            6. NUTRITION
        ==================================================== */}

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
            productType={productType}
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


        {/* ===================================================
            7. SELLER INFORMATION
        ==================================================== */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <SellerInformation
            data={
              product?.sellerInformation || {}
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


        {/* ===================================================
            8. SHIPPING & DELIVERY
        ==================================================== */}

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
        {/* ===================================================
            9. CANCEL & RETURN
        ==================================================== */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <CancelReturn
            data={
              product?.cancelReturn || {}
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


        {/* ===================================================
            10. OFFERS / COUPONS / COINS
        ==================================================== */}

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
              product?.rewardCoins || {}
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


        {/* ===================================================
            11. WARRANTY / COMPLIANCE
        ==================================================== */}

        <div
          className={
            isSaved && !isEditing
              ? "product-section-hidden"
              : ""
          }
        >
          <WarrantyCompliance
            warranty={
              product?.warrantyDetails || {}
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


        {/* ===================================================
            12. PRODUCT SEO
        ==================================================== */}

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


        {/* ===================================================
            FORM ACTIONS
        ==================================================== */}

        <div className="add-product-actions">

          {/* =================================================
              CANCEL
          ================================================== */}

          <button
            type="button"
            className="cancel-product-btn"
            onClick={handleCancel}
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


          {/* =================================================
              SAVE
          ================================================== */}

          {isEditing && (
            <button
              type="submit"
              className="submit-product-btn"
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <span
                    className="product-spinner"
                    aria-hidden="true"
                  />

                  <span>
                    Validating...
                  </span>
                </>
              ) : (
                <>
                  <i
                    className="bi bi-check-lg"
                    aria-hidden="true"
                  />

                  <span>
                    Save Product
                  </span>
                </>
              )}
            </button>
          )}


          {/* =================================================
              EDIT
          ================================================== */}

          {!isEditing && isSaved && (
            <button
              type="button"
              className="edit-product-btn"
              onClick={handleEditFields}
              disabled={submitting}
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


      {/* =====================================================
          VALIDATION MODAL
      ====================================================== */}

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


      {/* =====================================================
          SUCCESS MODAL
      ====================================================== */}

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

export default AddProduct;