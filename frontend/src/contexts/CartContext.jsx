import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from "react";

const CartContext = createContext(null);

/* =========================================================
   LOAD CART
========================================================= */

const loadCart = () => {
    try {
        const savedCart = localStorage.getItem("cart");

        if (
            !savedCart ||
            savedCart === "undefined" ||
            savedCart === "null"
        ) {
            return [];
        }

        const parsedCart = JSON.parse(savedCart);

        if (!Array.isArray(parsedCart)) {
            return [];
        }

        return parsedCart.filter(
            (item) =>
                item &&
                item.id !== undefined &&
                item.id !== null
        );
    } catch (error) {
        console.error(
            "Cart loading error:",
            error
        );

        return [];
    }
};

/* =========================================================
   HOOK
========================================================= */

export const useCart = () => {
    const context = useContext(CartContext);

    if (!context) {
        throw new Error(
            "useCart must be used inside CartProvider"
        );
    }

    return context;
};

/* =========================================================
   PROVIDER
========================================================= */

export const CartProvider = ({ children }) => {

    /*
    IMPORTANT:

    Load localStorage immediately.

    localStorage
        ↓
    cartItems
        ↓
    cartCount
        ↓
    Header
    */

    const [cartItems, setCartItems] = useState(
        () => loadCart()
    );

    /* =====================================================
       SAVE CART TO LOCAL STORAGE
    ===================================================== */

    useEffect(() => {
        try {
            localStorage.setItem(
                "cart",
                JSON.stringify(cartItems)
            );
        } catch (error) {
            console.error(
                "Cart save error:",
                error
            );
        }
    }, [cartItems]);

    /* =====================================================
       ADD TO CART
    ===================================================== */

    const addToCart = useCallback(
        (
            product,
            quantity = 1,
            variant
        ) => {

            if (!product) {
                return {
                    success: false,
                    message: "Product is missing.",
                };
            }

            /*
            If variant is not supplied,
            create Standard variant.
            */

            const selectedVariant =
                variant || {
                    name: "Standard",
                    price:
                        Number(product.price) || 0,
                    oldPrice:
                        Number(product.oldPrice) || 0,
                    stack:
                        product.stack ?? 999,
                };

            const variantName =
                selectedVariant.name ||
                "Standard";

            const requestedQuantity =
                Math.max(
                    1,
                    Number(quantity) || 1
                );

            const stock = Math.max(
                0,
                Number(
                    selectedVariant.stack ??
                    product.stack ??
                    999
                )
            );

            const maxOrderQuantity =
                Math.max(
                    1,
                    Number(
                        product.maxOrderQuantity ??
                        10
                    )
                );

            const maxQuantity =
                Math.min(
                    stock,
                    maxOrderQuantity,
                    10
                );

            if (maxQuantity <= 0) {
                return {
                    success: false,
                    message:
                        `${variantName} is currently out of stock.`,
                };
            }

            let result = {
                success: false,
                message: "",
            };

            setCartItems((previousCart) => {

                /* =================================================
                   FIND EXISTING PRODUCT
                ================================================= */

                const existingIndex =
                    previousCart.findIndex(
                        (item) =>
                            String(item.id) ===
                                String(product.id) &&
                            String(
                                item.variant ||
                                    "Standard"
                            ) ===
                                String(
                                    variantName
                                )
                    );

                /* =================================================
                   EXISTING PRODUCT
                ================================================= */

                if (existingIndex !== -1) {

                    const updatedCart = [
                        ...previousCart,
                    ];

                    const existingItem =
                        updatedCart[
                            existingIndex
                        ];

                    const currentQuantity =
                        Number(
                            existingItem.quantity
                        ) || 0;

                    if (
                        currentQuantity >=
                        maxQuantity
                    ) {
                        result = {
                            success: false,
                            message:
                                `Maximum ${maxQuantity} ${variantName} allowed.`,
                        };

                        return previousCart;
                    }

                    const newQuantity =
                        Math.min(
                            currentQuantity +
                                requestedQuantity,
                            maxQuantity
                        );

                    updatedCart[
                        existingIndex
                    ] = {
                        ...existingItem,
                        quantity:
                            newQuantity,
                    };

                    result = {
                        success: true,
                        message:
                            "Product quantity updated.",
                    };

                    return updatedCart;
                }

                /* =================================================
                   NEW PRODUCT
                ================================================= */

                const newItem = {
                    id: product.id,

                    name:
                        product.name ||
                        "Unnamed Product",

                    image:
                        product.image || "",

                    images:
                        Array.isArray(
                            product.images
                        )
                            ? product.images
                            : product.image
                            ? [product.image]
                            : [],

                    category:
                        product.category ||
                        "",

                    subcategory:
                        product.subcategory ||
                        "",

                    seller:
                        product.seller ||
                        "",

                    variant:
                        variantName,

                    price:
                        Number(
                            selectedVariant.price ??
                            product.price
                        ) || 0,

                    oldPrice:
                        Number(
                            selectedVariant.oldPrice ??
                            product.oldPrice
                        ) || 0,

                    quantity:
                        Math.min(
                            requestedQuantity,
                            maxQuantity
                        ),

                    stack:
                        stock,

                    maxOrderQuantity:
                        maxOrderQuantity,

                    badge:
                        product.badge ||
                        "",

                    rating:
                        Number(
                            product.rating
                        ) || 0,

                    reviewCount:
                        Number(
                            product.reviewCount
                        ) || 0,

                    delivery:
                        product.shipping
                            ?.delivery ||
                        product.delivery ||
                        "Standard Delivery",

                    earliestDelivery:
                        product.shipping
                            ?.earliestDelivery ||
                        "1-2 days",

                    maximumDelivery:
                        product.shipping
                            ?.maximumDelivery ||
                        "3-5 days",

                    freeShipping:
                        product.shipping
                            ?.freeShipping ===
                            true ||
                        product.freeShipping ===
                            true,

                    manufacturingDate:
                        product.manufacturingDate ||
                        product.manufactureDate ||
                        "",

                    bestBefore:
                        product.bestBefore ||
                        "",
                };

                result = {
                    success: true,
                    message:
                        "Product added to cart.",
                };

                return [
                    ...previousCart,
                    newItem,
                ];
            });

            /*
            IMPORTANT:

            React state update is asynchronous.
            Therefore result can be returned
            before the state update finishes.

            But the state itself will update correctly.
            */

            return result;
        },
        []
    );

    /* =====================================================
       UPDATE QUANTITY
    ===================================================== */

    const updateQuantity = useCallback(
        (
            productId,
            variantName,
            quantity
        ) => {

            setCartItems(
                (previousCart) =>
                    previousCart.map(
                        (item) => {

                            const sameProduct =
                                String(
                                    item.id
                                ) ===
                                String(
                                    productId
                                );

                            const sameVariant =
                                String(
                                    item.variant ||
                                        "Standard"
                                ) ===
                                String(
                                    variantName ||
                                        "Standard"
                                );

                            if (
                                !sameProduct ||
                                !sameVariant
                            ) {
                                return item;
                            }

                            const stock =
                                Math.max(
                                    1,
                                    Number(
                                        item.stack
                                    ) || 1
                                );

                            const maxOrder =
                                Math.max(
                                    1,
                                    Number(
                                        item.maxOrderQuantity
                                    ) || 10
                                );

                            const maxQuantity =
                                Math.min(
                                    stock,
                                    maxOrder,
                                    10
                                );

                            const safeQuantity =
                                Math.max(
                                    1,
                                    Math.min(
                                        Number(
                                            quantity
                                        ) || 1,
                                        maxQuantity
                                    )
                                );

                            return {
                                ...item,
                                quantity:
                                    safeQuantity,
                            };
                        }
                    )
            );
        },
        []
    );

    /* =====================================================
       REMOVE FROM CART
    ===================================================== */

    const removeFromCart = useCallback(
        (
            productId,
            variantName
        ) => {

            setCartItems(
                (previousCart) =>
                    previousCart.filter(
                        (item) =>
                            !(
                                String(
                                    item.id
                                ) ===
                                    String(
                                        productId
                                    ) &&
                                String(
                                    item.variant ||
                                        "Standard"
                                ) ===
                                    String(
                                        variantName ||
                                            "Standard"
                                    )
                            )
                    )
            );
        },
        []
    );

    /* =====================================================
       CLEAR CART
    ===================================================== */

    const clearCart = useCallback(() => {

        setCartItems([]);

        localStorage.removeItem("cart");

    }, []);

    /* =====================================================
       GET CART ITEM
    ===================================================== */

    const getCartItem = useCallback(
        (
            productId,
            variantName
        ) => {

            return cartItems.find(
                (item) =>
                    String(item.id) ===
                        String(productId) &&
                    String(
                        item.variant ||
                            "Standard"
                    ) ===
                        String(
                            variantName ||
                                "Standard"
                        )
            );
        },
        [cartItems]
    );

    /* =====================================================
       PRODUCT COUNT

       Example:

       Milk × 3
       Cream × 2
       Butter × 5

       cartCount = 3
    ===================================================== */

    const cartCount = useMemo(() => {

        return cartItems.length;

    }, [cartItems]);

    /* =====================================================
       TOTAL QUANTITY

       Example:

       Milk × 3
       Cream × 2
       Butter × 5

       totalQuantity = 10
    ===================================================== */

    const totalQuantity = useMemo(() => {

        return cartItems.reduce(
            (total, item) =>
                total +
                (
                    Number(
                        item.quantity
                    ) || 0
                ),
            0
        );

    }, [cartItems]);

    /* =====================================================
       SUBTOTAL
    ===================================================== */

    const subtotal = useMemo(() => {

        return cartItems.reduce(
            (total, item) =>
                total +
                (
                    Number(
                        item.price
                    ) || 0
                ) *
                (
                    Number(
                        item.quantity
                    ) || 0
                ),
            0
        );

    }, [cartItems]);

    /* =====================================================
       CONTEXT VALUE
    ===================================================== */

    const value = useMemo(
        () => ({
            cartItems,

            cartCount,

            totalQuantity,

            subtotal,

            addToCart,

            updateQuantity,

            removeFromCart,

            clearCart,

            getCartItem,
        }),
        [
            cartItems,
            cartCount,
            totalQuantity,
            subtotal,

            addToCart,
            updateQuantity,
            removeFromCart,
            clearCart,
            getCartItem,
        ]
    );

    return (
        <CartContext.Provider
            value={value}
        >
            {children}
        </CartContext.Provider>
    );
};

export default CartContext;