import React, { useEffect, useMemo, useState } from "react";

import "../../../styles/product/ProductImages.css";

const ProductImages = ({
    product = null,
    images = [],
    mainImage = "",
    productName = "",
}) => {

    /* =====================================================
       BUILD IMAGE LIST
    ===================================================== */

    const imageList = useMemo(() => {

        const currentProduct = product || {};

        let productImages = [];

        /* Product images */
        if (
            Array.isArray(currentProduct.images) &&
            currentProduct.images.length > 0
        ) {
            productImages = currentProduct.images;
        }

        /* Props images */
        else if (
            Array.isArray(images) &&
            images.length > 0
        ) {
            productImages = images;
        }

        /* Product main image */
        else if (
            typeof currentProduct.image === "string" &&
            currentProduct.image.trim() !== ""
        ) {
            productImages = [
                currentProduct.image,
            ];
        }

        /* Main image prop */
        else if (
            typeof mainImage === "string" &&
            mainImage.trim() !== ""
        ) {
            productImages = [
                mainImage,
            ];
        }

        /* =================================================
           CLEAN IMAGE LIST
        ================================================= */

        return productImages.filter(
            (image) =>
                typeof image === "string" &&
                image.trim() !== ""
        );

    }, [product, images, mainImage]);


    /* =====================================================
       ACTIVE IMAGE
    ===================================================== */

    const [activeImage, setActiveImage] =
        useState(null);


    /* =====================================================
       SET DEFAULT IMAGE
    ===================================================== */

    useEffect(() => {

        if (imageList.length > 0) {

            setActiveImage(
                imageList[0]
            );

        } else {

            setActiveImage(null);

        }

    }, [imageList]);


    /* =====================================================
       PRODUCT NAME
    ===================================================== */

    const currentProductName =
        product?.name ||
        productName ||
        "Product";


    /* =====================================================
       PRODUCT NOT AVAILABLE
    ===================================================== */

    if (
        !product &&
        imageList.length === 0 &&
        !mainImage
    ) {

        return (
            <div className="product-images-loading">

                Loading product...

            </div>
        );

    }


    /* =====================================================
       NO IMAGE
    ===================================================== */

    if (imageList.length === 0) {

        return (
            <div className="product-images-empty">

                <div className="product-image-placeholder">

                    <span>
                        🖼️
                    </span>

                    <p>
                        No product image available
                    </p>

                </div>

            </div>
        );

    }


    /* =====================================================
       CHANGE IMAGE
    ===================================================== */

    const handleImageChange = (
        image
    ) => {

        if (
            typeof image === "string" &&
            image.trim() !== ""
        ) {

            setActiveImage(image);

        }

    };


    /* =====================================================
       SAFE ACTIVE IMAGE
    ===================================================== */

    const safeActiveImage =
        activeImage &&
        typeof activeImage === "string" &&
        activeImage.trim() !== ""
            ? activeImage
            : imageList[0] || null;


    /* =====================================================
       RENDER
    ===================================================== */

    return (
        <div className="product-images">

            {/* =================================================
                MAIN IMAGE
            ================================================= */}

            <div className="product-main-media">

                {safeActiveImage ? (

                    <img
                        src={safeActiveImage}
                        alt={currentProductName}
                        className="product-main-image"
                    />

                ) : (

                    <div className="product-image-placeholder">

                        <span>
                            🖼️
                        </span>

                        <p>
                            No product image available
                        </p>

                    </div>

                )}

            </div>


            {/* =================================================
                IMAGE THUMBNAILS
            ================================================= */}

            {imageList.length > 1 && (

                <div className="product-media-thumbnails">

                    {imageList.map(
                        (image, index) => {

                            const isActive =
                                safeActiveImage ===
                                image;

                            return (

                                <button
                                    key={`${image}-${index}`}
                                    type="button"
                                    className={`media-thumbnail ${
                                        isActive
                                            ? "active"
                                            : ""
                                    }`}
                                    onClick={() =>
                                        handleImageChange(
                                            image
                                        )
                                    }
                                    aria-label={`View ${currentProductName} image ${index + 1}`}
                                >

                                    {/* Never render img with empty src */}

                                    {image ? (

                                        <img
                                            src={image}
                                            alt={`${currentProductName} ${index + 1}`}
                                        />

                                    ) : (

                                        <span>
                                            🖼️
                                        </span>

                                    )}

                                </button>

                            );

                        }
                    )}

                </div>

            )}


            {/* =================================================
                IMAGE COUNT
            ================================================= */}

            <div className="media-count">

                <span>

                    {imageList.length}{" "}

                    {imageList.length === 1
                        ? "Image"
                        : "Images"}

                </span>

            </div>

        </div>
    );
};

export default ProductImages;