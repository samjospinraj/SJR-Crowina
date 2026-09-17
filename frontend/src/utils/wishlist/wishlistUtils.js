const WISHLIST_KEY = "wishlist";


// =====================================================
// GET WISHLIST ITEMS
// =====================================================

export const getWishlistItems = () => {
    try {
        const storedWishlist =
            localStorage.getItem(WISHLIST_KEY);

        if (!storedWishlist) {
            return [];
        }

        const parsedWishlist =
            JSON.parse(storedWishlist);

        if (!Array.isArray(parsedWishlist)) {
            return [];
        }

        return parsedWishlist.filter(
            (item) => item && item.id
        );

    } catch (error) {

        console.error(
            "Error getting wishlist:",
            error
        );

        return [];
    }
};


// =====================================================
// SAVE WISHLIST
// =====================================================

export const saveWishlistItems = (items) => {
    try {

        const safeItems =
            Array.isArray(items)
                ? items.filter(
                      (item) =>
                          item &&
                          item.id
                  )
                : [];

        localStorage.setItem(
            WISHLIST_KEY,
            JSON.stringify(safeItems)
        );

        return true;

    } catch (error) {

        console.error(
            "Error saving wishlist:",
            error
        );

        return false;
    }
};


// =====================================================
// NORMALIZE VARIANT
// =====================================================

const normalizeVariant = (variant) => {
    return String(
        variant ?? ""
    )
        .trim()
        .toLowerCase();
};


// =====================================================
// CHECK SAME PRODUCT + VARIANT
// =====================================================

const isSameWishlistItem = (
    item,
    product
) => {

    if (!item || !product) {
        return false;
    }

    const sameId =
        String(item.id) ===
        String(product.id);

    const sameVariant =
        normalizeVariant(item.variant) ===
        normalizeVariant(product.variant);

    return sameId && sameVariant;
};


// =====================================================
// ADD TO WISHLIST
// =====================================================

export const addToWishlist = (product) => {

    if (!product || !product.id) {
        return getWishlistItems();
    }

    const wishlist =
        getWishlistItems();


    // -------------------------------------------------
    // CHECK EXISTING PRODUCT + VARIANT
    // -------------------------------------------------

    const alreadyExists =
        wishlist.some(
            (item) =>
                isSameWishlistItem(
                    item,
                    product
                )
        );


    if (alreadyExists) {
        return wishlist;
    }


    // -------------------------------------------------
    // ADD PRODUCT
    // -------------------------------------------------

    const updatedWishlist = [
        ...wishlist,
        {
            ...product,
        },
    ];


    saveWishlistItems(
        updatedWishlist
    );


    // -------------------------------------------------
    // NOTIFY UI
    // -------------------------------------------------

    if (
        typeof window !==
        "undefined"
    ) {

        window.dispatchEvent(
            new Event(
                "wishlistUpdated"
            )
        );

    }


    return updatedWishlist;
};


// =====================================================
// REMOVE FROM WISHLIST
// =====================================================

export const removeFromWishlist = (
    productId,
    variant = ""
) => {

    const wishlist =
        getWishlistItems();


    const normalizedVariant =
        normalizeVariant(
            variant
        );


    const updatedWishlist =
        wishlist.filter(
            (item) => {

                const sameId =
                    String(item.id) ===
                    String(productId);

                const itemVariant =
                    normalizeVariant(
                        item.variant
                    );


                // -------------------------------------------------
                // PRODUCT WITHOUT VARIANT
                // -------------------------------------------------

                if (
                    !normalizedVariant &&
                    !itemVariant
                ) {
                    return !sameId;
                }


                // -------------------------------------------------
                // PRODUCT WITH VARIANT
                // -------------------------------------------------

                if (sameId) {

                    return (
                        itemVariant !==
                        normalizedVariant
                    );

                }


                return true;
            }
        );


    saveWishlistItems(
        updatedWishlist
    );


    // -------------------------------------------------
    // NOTIFY UI
    // -------------------------------------------------

    if (
        typeof window !==
        "undefined"
    ) {

        window.dispatchEvent(
            new Event(
                "wishlistUpdated"
            )
        );

    }


    return updatedWishlist;
};


// =====================================================
// CHECK WISHLIST
// =====================================================

export const isInWishlist = (
    productId,
    variant = ""
) => {

    const wishlist =
        getWishlistItems();


    return wishlist.some(
        (item) => {

            const sameId =
                String(item.id) ===
                String(productId);

            const sameVariant =
                normalizeVariant(
                    item.variant
                ) ===
                normalizeVariant(
                    variant
                );

            return (
                sameId &&
                sameVariant
            );
        }
    );
};


// =====================================================
// TOGGLE WISHLIST
// =====================================================

export const toggleWishlist = (
    product
) => {

    if (!product || !product.id) {
        return getWishlistItems();
    }


    const exists =
        isInWishlist(
            product.id,
            product.variant
        );


    if (exists) {

        return removeFromWishlist(
            product.id,
            product.variant
        );

    }


    return addToWishlist(
        product
    );
};


// =====================================================
// CLEAR WISHLIST
// =====================================================

export const clearWishlist = () => {

    try {

        localStorage.removeItem(
            WISHLIST_KEY
        );


        if (
            typeof window !==
            "undefined"
        ) {

            window.dispatchEvent(
                new Event(
                    "wishlistUpdated"
                )
            );

        }


        return true;

    } catch (error) {

        console.error(
            "Error clearing wishlist:",
            error
        );

        return false;
    }
};


// =====================================================
// WISHLIST COUNT
// =====================================================

export const getWishlistCount = () => {

    return getWishlistItems().length;

};


// =====================================================
// GET WISHLIST ITEM
// =====================================================

export const getWishlistItem = (
    productId,
    variant = ""
) => {

    const wishlist =
        getWishlistItems();


    return (
        wishlist.find(
            (item) => {

                const sameId =
                    String(item.id) ===
                    String(productId);

                const sameVariant =
                    normalizeVariant(
                        item.variant
                    ) ===
                    normalizeVariant(
                        variant
                    );

                return (
                    sameId &&
                    sameVariant
                );
            }
        ) || null
    );

};