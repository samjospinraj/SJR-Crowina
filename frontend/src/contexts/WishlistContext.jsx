
import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from "react";

import { useAuth } from "./AuthContext";


/* =========================================================
   CONTEXT
========================================================= */

const WishlistContext =
    createContext(null);


/* =========================================================
   EVENTS
========================================================= */

const WISHLIST_UPDATED_EVENT =
    "wishlistUpdated";


/* =========================================================
   HOOK
========================================================= */

export const useWishlist = () => {

    const context =
        useContext(WishlistContext);

    if (!context) {

        throw new Error(
            "useWishlist must be used inside WishlistProvider"
        );

    }

    return context;
};


/* =========================================================
   PROVIDER
========================================================= */

export const WishlistProvider = ({
    children,
}) => {

    /*
    =========================================================
    AUTH
    =========================================================
    */

    const {
        isLoggedIn,
        user,
    } = useAuth();


    /*
    =========================================================
    STATE
    =========================================================
    */

    const [
        wishlistItems,
        setWishlistItems,
    ] = useState([]);

    const [
        isWishlistLoading,
        setIsWishlistLoading,
    ] = useState(true);


    /*
    =========================================================
    LOAD WISHLIST
    =========================================================
    */

    const loadWishlist =
        useCallback(() => {

            /*
            -----------------------------------------------
            NOT LOGGED IN
            -----------------------------------------------
            */

            if (!isLoggedIn) {

                setWishlistItems([]);

                setIsWishlistLoading(
                    false
                );

                return;
            }


            /*
            -----------------------------------------------
            LOGGED IN
            -----------------------------------------------
            */

            try {

                const savedWishlist =
                    localStorage.getItem(
                        "wishlist"
                    );


                if (
                    !savedWishlist ||
                    savedWishlist ===
                        "undefined" ||
                    savedWishlist ===
                        "null"
                ) {

                    setWishlistItems([]);

                    return;
                }


                const parsedWishlist =
                    JSON.parse(
                        savedWishlist
                    );


                if (
                    Array.isArray(
                        parsedWishlist
                    )
                ) {

                    setWishlistItems(
                        parsedWishlist.filter(
                            (item) =>
                                item &&
                                item.id
                        )
                    );

                } else {

                    setWishlistItems([]);

                }

            } catch (error) {

                console.error(
                    "Wishlist loading error:",
                    error
                );

                setWishlistItems([]);

            } finally {

                setIsWishlistLoading(
                    false
                );

            }

        }, [
            isLoggedIn,
        ]);


    /*
    =========================================================
    INITIAL / LOGIN CHANGE
    =========================================================
    */

    useEffect(() => {

        setIsWishlistLoading(
            true
        );

        loadWishlist();

    }, [
        loadWishlist,
        user,
    ]);


    /*
    =========================================================
    SAVE WISHLIST
    =========================================================
    */

    useEffect(() => {

        /*
        -----------------------------------------------
        DON'T SAVE WHEN LOGGED OUT
        -----------------------------------------------
        */

        if (!isLoggedIn) {

            return;

        }


        try {

            localStorage.setItem(
                "wishlist",
                JSON.stringify(
                    wishlistItems
                )
            );

        } catch (error) {

            console.error(
                "Wishlist save error:",
                error
            );

        }

    }, [
        wishlistItems,
        isLoggedIn,
    ]);


    /*
    =========================================================
    TOGGLE WISHLIST
    =========================================================
    */

    const toggleWishlist =
        useCallback(
            (product) => {

                /*
                -------------------------------------------
                LOGIN REQUIRED
                -------------------------------------------
                */

                if (!isLoggedIn) {

                    return false;

                }


                if (!product?.id) {

                    return false;

                }


                let newWishlist = [];


                setWishlistItems(
                    (previousItems) => {

                        const exists =
                            previousItems.some(
                                (item) =>
                                    String(
                                        item.id
                                    ) ===
                                    String(
                                        product.id
                                    )
                            );


                        /*
                        ---------------------------------
                        REMOVE
                        ---------------------------------
                        */

                        if (exists) {

                            newWishlist =
                                previousItems.filter(
                                    (item) =>
                                        String(
                                            item.id
                                        ) !==
                                        String(
                                            product.id
                                        )
                                );

                        }


                        /*
                        ---------------------------------
                        ADD
                        ---------------------------------
                        */

                        else {

                            const wishlistItem = {

                                id:
                                    product.id,

                                name:
                                    product.name ||
                                    "Product",

                                image:
                                    product.image ||
                                    "",

                                price:
                                    Number(
                                        product.price
                                    ) || 0,

                                oldPrice:
                                    Number(
                                        product.oldPrice
                                    ) || 0,

                                category:
                                    product.category ||
                                    "",

                                subcategory:
                                    product.subcategory ||
                                    "",

                                seller:
                                    product.seller ||
                                    "",

                                rating:
                                    Number(
                                        product.rating
                                    ) || 0,

                                reviewCount:
                                    Number(
                                        product.reviewCount
                                    ) || 0,

                                variant:
                                    product.variant ||
                                    "Standard",

                            };


                            newWishlist = [
                                ...previousItems,
                                wishlistItem,
                            ];

                        }


                        return newWishlist;

                    }
                );


                /*
                -------------------------------------------
                NOTIFY OTHER COMPONENTS
                -------------------------------------------
                */

                setTimeout(() => {

                    window.dispatchEvent(
                        new Event(
                            WISHLIST_UPDATED_EVENT
                        )
                    );

                }, 0);


                return true;

            },
            [
                isLoggedIn,
            ]
        );


    /*
    =========================================================
    IS WISHLISTED
    =========================================================
    */

    const isWishlisted =
        useCallback(
            (productId) => {

                if (!isLoggedIn) {

                    return false;

                }


                return wishlistItems.some(
                    (item) =>
                        String(
                            item.id
                        ) ===
                        String(
                            productId
                        )
                );

            },
            [
                wishlistItems,
                isLoggedIn,
            ]
        );


    /*
    =========================================================
    REMOVE FROM WISHLIST
    =========================================================
    */

    const removeFromWishlist =
        useCallback(
            (
                productId,
                variant = ""
            ) => {

                if (!isLoggedIn) {

                    return false;

                }


                setWishlistItems(
                    (previousItems) => {

                        return previousItems.filter(
                            (item) => {

                                const sameId =
                                    String(
                                        item.id
                                    ) ===
                                    String(
                                        productId
                                    );


                                const itemVariant =
                                    String(
                                        item.variant ||
                                        "Standard"
                                    )
                                        .trim()
                                        .toLowerCase();


                                const selectedVariant =
                                    String(
                                        variant ||
                                        "Standard"
                                    )
                                        .trim()
                                        .toLowerCase();


                                return !(
                                    sameId &&
                                    itemVariant ===
                                        selectedVariant
                                );

                            }
                        );

                    }
                );


                setTimeout(() => {

                    window.dispatchEvent(
                        new Event(
                            WISHLIST_UPDATED_EVENT
                        )
                    );

                }, 0);


                return true;

            },
            [
                isLoggedIn,
            ]
        );


    /*
    =========================================================
    CLEAR WISHLIST
    =========================================================
    */

    const clearWishlist =
        useCallback(() => {

            if (!isLoggedIn) {

                return;

            }


            setWishlistItems([]);


        }, [
            isLoggedIn,
        ]);


    /*
    =========================================================
    COUNT
    =========================================================
    */

    const wishlistCount =
        isLoggedIn
            ? wishlistItems.length
            : 0;


    /*
    =========================================================
    CONTEXT VALUE
    =========================================================
    */

    const value =
        useMemo(
            () => ({

                wishlistItems,

                wishlistCount,

                toggleWishlist,

                removeFromWishlist,

                clearWishlist,

                isWishlisted,

                isWishlistLoading,

                isLoggedIn,

            }),
            [
                wishlistItems,
                wishlistCount,
                toggleWishlist,
                removeFromWishlist,
                clearWishlist,
                isWishlisted,
                isWishlistLoading,
                isLoggedIn,
            ]
        );


    /*
    =========================================================
    PROVIDER
    =========================================================
    */

    return (

        <WishlistContext.Provider
            value={value}
        >

            {children}

        </WishlistContext.Provider>

    );

};