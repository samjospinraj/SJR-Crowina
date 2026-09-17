import { useMemo, useState } from "react";
import { products } from "../data/products/products";

export const useProduct = (productId) => {

    // =====================================================
    // STATE
    // =====================================================

    const [selectedVariant, setSelectedVariant] = useState(0);

    // =====================================================
    // FIND PRODUCT
    // =====================================================

    const product = useMemo(() => {
        return products.find(
            (item) => String(item.id) === String(productId)
        );
    }, [productId]);

    // =====================================================
    // DERIVED VALUES
    // =====================================================

    const productData = useMemo(() => {
        if (!product) {
            return { product: null };
        }

        // =====================================================
        // BASIC PRODUCT DATA
        // =====================================================

        const productName = product.name || "Unnamed Product";
        const productImage = product.image || "";
        const productImages =
            Array.isArray(product.images) && product.images.length > 0
                ? product.images.filter(Boolean)
                : productImage
                    ? [productImage]
                    : [];

        // =====================================================
        // STOCK & ORDER LIMITS
        // =====================================================

        const productStock = Math.max(0, Number(product.stack) || 0);
        const maximumProductOrder = Math.min(
            Number(product.maxOrderQuantity) || 10,
            10
        );

        // =====================================================
        // VARIANTS
        // =====================================================

        const variants =
            Array.isArray(product.variants) && product.variants.length > 0
                ? product.variants
                : [
                    {
                        name: "Standard",
                        price: Number(product.price) || 0,
                        oldPrice: Number(product.oldPrice) || 0,
                        stack: productStock,
                    },
                ];

        const safeSelectedVariant =
            selectedVariant >= 0 && selectedVariant < variants.length
                ? selectedVariant
                : 0;

        const currentVariant = variants[safeSelectedVariant] || variants[0];
        const variantName = currentVariant?.name || "Standard";

        // =====================================================
        // CURRENT VARIANT-SPECIFIC DATA
        // =====================================================

        const currentPrice =
            Number(currentVariant?.price) || Number(product.price) || 0;

        const variantStockValue = Number(currentVariant?.stack);
        const currentVariantStock = Number.isFinite(variantStockValue)
            ? Math.max(0, variantStockValue)
            : productStock;

        const maximumAllowedQuantity = Math.min(
            currentVariantStock,
            maximumProductOrder,
            10
        );

        const isVariantOutOfStock = currentVariantStock <= 0;

        // =====================================================
        // PRICE & DISCOUNT
        // =====================================================

        const productOldPrice =
            Number(currentVariant?.oldPrice) || Number(product.oldPrice) || 0;
        const hasOldPrice = productOldPrice > currentPrice;
        const oldPrice = hasOldPrice ? productOldPrice : 0;

        const discount =
            hasOldPrice && oldPrice > 0
                ? Math.round(((oldPrice - currentPrice) / oldPrice) * 100)
                : 0;

        // =====================================================
        // OTHER DERIVED TEXTS
        // =====================================================

        const stockText = isVariantOutOfStock
            ? "Out of Stock"
            : currentVariantStock > 10
                ? "In Stock"
                : `Only ${currentVariantStock} left`;

        const sellerInfo = product.sellerInfo || {};
        const sellerVerified = sellerInfo.verified === true;

        // =====================================================
        // RELATED PRODUCTS
        // =====================================================

        const relatedProducts = products.filter(
            (item) =>
                item.id !== product.id && item.category === product.category
        );

        return {
            product,
            productName,
            productImage,
            productImages,
            productCategory: product.category || "Other",
            productSubcategory: product.subcategory || "",
            productSeller: product.seller || product.sellerInfo?.name || "Unknown Seller",
            productRating: Number(product.rating) || 0,
            productReviewCount: Number(product.reviewCount) || (Array.isArray(product.reviews) ? product.reviews.length : 0),
            description: product.description || "Quality product from a trusted seller.",
            shipping: product.shipping || {},
            sellerInfo,
            sellerVerified, // <-- Add sellerVerified here
            benefits: Array.isArray(product.benefits) ? product.benefits : [],
            productVideo: product.video || product.productVideo || "",
            variants,
            safeSelectedVariant,
            currentVariant,
            variantName,
            currentPrice,
            currentVariantStock,
            maximumAllowedQuantity,
            isVariantOutOfStock,
            oldPrice,
            hasOldPrice,
            discount,
            stockText,
            relatedProducts,
        };
    }, [product, selectedVariant]);

    // =====================================================
    // HANDLERS
    // =====================================================

    const handleVariantChange = (index) => {
        if (
            index < 0 ||
            index >= (productData.variants?.length || 0)
        ) {
            return;
        }
        setSelectedVariant(index);
    };

    return {
        ...productData,
        handleVariantChange,
    };
};