import React, {
    useEffect,
    useMemo,
    useState,
} from "react";

import "bootstrap-icons/font/bootstrap-icons.css";

import {
    useNavigate,
    useSearchParams,
} from "react-router-dom";

import { useAuth } from "../../contexts/AuthContext";
import { useCart } from "../../contexts/CartContext";

/* =====================================================
   COMPONENTS
===================================================== */

import Header from "../../components/header/Header";
import Footer from "../../components/footer/Footer";

import CheckoutSteps from "../../components/checkout/CheckoutSteps";
import CheckoutCustomer from "../../components/checkout/CheckoutCustomer";
import CheckoutUserModal from "../../components/checkout/CheckoutUserModal";
import CheckoutGuestModal from "../../components/checkout/CheckoutGuestModal";
import DeliveryAddress from "../../components/checkout/DeliveryAddress";
import DeliveryOptions from "../../components/checkout/DeliveryOptions";
import PaymentMethod from "../../components/checkout/PaymentMethod";
import OrderReview from "../../components/checkout/OrderReview";
import CheckoutSummary from "../../components/checkout/CheckoutSummary";
import CheckoutMessageModal from "../../components/checkout/CheckoutMessageModal";

import ConfirmationModal from "../../components/common/ConfirmationModal";

/* =====================================================
   CHECKOUT STORAGE
===================================================== */

import {
    getGuestCheckoutData,
    saveGuestCheckoutData,
    saveOrder,
} from "../../utils/checkout/checkoutStorage";

/* =====================================================
   CHECKOUT UTILS
===================================================== */

import {
    generateOrderId,
} from "../../utils/checkout/checkoutUtils";

/* =====================================================
   CSS
===================================================== */

import "../../styles/checkout/Checkout.css";

/* =====================================================
   STORAGE KEYS
===================================================== */

const BUY_NOW_STORAGE_KEY =
    "checkout_buy_now_item";

/* =====================================================
   STEP CONSTANTS
===================================================== */

const STEPS = {
    CUSTOMER: "customer",
    ADDRESS: "delivery-address",
    DELIVERY: "delivery-options",
    PAYMENT: "payment",
    REVIEW: "review",
};

/* =====================================================
   HELPERS
===================================================== */

const toNumber = (value) => {
    const number = Number(value);

    return Number.isFinite(number)
        ? number
        : 0;
};

const getProductId = (product) =>
    product?.id ||
    product?._id ||
    product?.productId;

const getProductPrice = (product) =>
    toNumber(
        product?.price ??
        product?.sellingPrice ??
        product?.salePrice ??
        product?.finalPrice ??
        0
    );

const getProductQuantity = (product) => {
    const quantity =
        toNumber(product?.quantity);

    return quantity > 0
        ? quantity
        : 1;
};

/* =====================================================
   COMPONENT
===================================================== */

const Checkout = () => {

    const navigate = useNavigate();

    const [searchParams] =
        useSearchParams();

    /* =================================================
       AUTH
    ================================================= */

    const {
        isLoggedIn,
        user,
    } = useAuth();

    /* =================================================
       CART
    ================================================= */

    const {
        cartItems,
        clearCart,
        removeFromCart,
    } = useCart();

    /* =================================================
       STEP
    ================================================= */

    const [
        currentStep,
        setCurrentStep,
    ] = useState(STEPS.CUSTOMER);

    /* =================================================
       BUY NOW
    ================================================= */

    const isBuyNowCheckout =
        searchParams.get("type") === "buy-now";

    const [
        buyNowItem,
        setBuyNowItem,
    ] = useState(null);

    /* =================================================
       CUSTOMER
    ================================================= */

    const [
        customer,
        setCustomer,
    ] = useState(null);

    /* =================================================
       ADDRESS
    ================================================= */

    const [
        address,
        setAddress,
    ] = useState(null);

    /* =================================================
       DELIVERY
    ================================================= */

    const [
        delivery,
        setDelivery,
    ] = useState(null);

    /* =================================================
       PAYMENT
    ================================================= */

    const [
        payment,
        setPayment,
    ] = useState(null);

    /* =================================================
       MODALS
    ================================================= */

    const [
        showUserModal,
        setShowUserModal,
    ] = useState(false);

    const [
        showGuestModal,
        setShowGuestModal,
    ] = useState(false);

    const [
        showRemoveConfirm,
        setShowRemoveConfirm,
    ] = useState(false);

    const [
        itemToRemove,
        setItemToRemove,
    ] = useState(null);

    /* =================================================
       MESSAGE MODAL
    ================================================= */

    const [
        messageModal,
        setMessageModal,
    ] = useState({
        open: false,
        type: "info",
        title: "",
        message: "",
        primaryText: "OK",
        secondaryText: "",
        showHomeButton: false,
        onPrimary: null,
    });

    const closeMessageModal = () => {
        setMessageModal((previous) => ({
            ...previous,
            open: false,
            onPrimary: null,
        }));
    };

    const showMessage = ({
        type = "info",
        title = "Checkout",
        message = "",
        primaryText = "OK",
        secondaryText = "",
        showHomeButton = false,
        onPrimary = null,
    }) => {
        setMessageModal({
            open: true,
            type,
            title,
            message,
            primaryText,
            secondaryText,
            showHomeButton,
            onPrimary,
        });
    };

    /* =================================================
       COUPON
    ================================================= */

    const [
        couponCode,
        setCouponCode,
    ] = useState("");

    const [
        couponDiscount,
        setCouponDiscount,
    ] = useState(0);

    /* =================================================
       ORDER LOADING
    ================================================= */

    const [
        placingOrder,
        setPlacingOrder,
    ] = useState(false);

    /* =================================================
       LOAD BUY NOW
    ================================================= */

    useEffect(() => {

        if (!isBuyNowCheckout) {
            setBuyNowItem(null);
            return;
        }

        try {

            const saved =
                localStorage.getItem(
                    BUY_NOW_STORAGE_KEY
                );

            if (!saved) {
                setBuyNowItem(null);
                return;
            }

            const parsed =
                JSON.parse(saved);

            if (
                parsed &&
                typeof parsed === "object"
            ) {
                setBuyNowItem(parsed);
            } else {
                setBuyNowItem(null);
            }

        } catch (error) {

            console.error(
                "Buy Now Load Error:",
                error
            );

            setBuyNowItem(null);
        }

    }, [isBuyNowCheckout]);

    /* =================================================
       LOAD GUEST PROFILE
    ================================================= */

    useEffect(() => {

        if (isLoggedIn) {
            return;
        }

        if (customer) {
            return;
        }

        try {

            const guest =
                getGuestCheckoutData();

            if (
                guest &&
                guest.type === "guest" &&
                guest.verified === true
            ) {

                const guestCustomer = {
                    ...guest,
                    type: "guest",
                    verified: true,
                };

                setCustomer(
                    guestCustomer
                );

                setCurrentStep(
                    STEPS.ADDRESS
                );
            }

        } catch (error) {

            console.error(
                "Guest Profile Load Error:",
                error
            );
        }

    }, [
        isLoggedIn,
        customer,
    ]);

    /* =================================================
       LOAD LOGGED-IN USER
    ================================================= */

    useEffect(() => {

        if (!isLoggedIn) {
            return;
        }

        if (customer?.verified) {
            return;
        }

        if (!user) {
            return;
        }

        /*
         * We don't automatically mark the user
         * as checkout verified here.
         *
         * CheckoutUserModal will perform
         * the required verification.
         */

    }, [
        isLoggedIn,
        user,
        customer,
    ]);

    /* =================================================
       PRODUCTS
    ================================================= */

    const itemsToDisplay = useMemo(() => {

        if (isBuyNowCheckout) {

            return buyNowItem
                ? [buyNowItem]
                : [];
        }

        return Array.isArray(cartItems)
            ? cartItems
            : [];

    }, [
        isBuyNowCheckout,
        buyNowItem,
        cartItems,
    ]);

    /* =================================================
       SUBTOTAL
    ================================================= */

    const subtotal = useMemo(() => {

        return itemsToDisplay.reduce(
            (
                totalValue,
                item
            ) => {

                const price =
                    getProductPrice(item);

                const quantity =
                    getProductQuantity(item);

                return (
                    totalValue +
                    price * quantity
                );
            },
            0
        );

    }, [itemsToDisplay]);

    /* =================================================
       DELIVERY CHARGE
    ================================================= */

    const deliveryCharge = useMemo(() => {

        return Math.max(
            0,
            toNumber(
                delivery?.price
            )
        );

    }, [delivery]);

    /* =================================================
       DELIVERY DISCOUNT
    ================================================= */

    const discount = useMemo(() => {

        return Math.max(
            0,
            toNumber(
                delivery?.discount
            )
        );

    }, [delivery]);

    /* =================================================
       TOTAL
    ================================================= */

    const total = useMemo(() => {

        return Math.max(
            0,
            subtotal +
            deliveryCharge -
            discount -
            couponDiscount
        );

    }, [
        subtotal,
        deliveryCharge,
        discount,
        couponDiscount,
    ]);

    /* =================================================
       EMPTY CHECKOUT
    ================================================= */

    const isEmptyCheckout =
        itemsToDisplay.length === 0;

    /* =================================================
       START CHECKOUT
    ================================================= */

    const handleStartCheckout = () => {

        if (placingOrder) {
            return;
        }

        if (isEmptyCheckout) {

            showMessage({
                type: "warning",
                title: "Your Cart Is Empty",
                message:
                    "Please add at least one product before checkout.",
                primaryText: "Go to Cart",
                onPrimary: () => {
                    closeMessageModal();
                    navigate("/cart");
                },
            });

            return;
        }

        /* =================================================
           LOGGED-IN USER
        ================================================= */

        if (isLoggedIn) {

            if (customer?.verified) {

                setCurrentStep(
                    STEPS.ADDRESS
                );

            } else {

                setShowUserModal(true);
            }

            return;
        }

        /* =================================================
           GUEST USER
        ================================================= */

        if (customer?.verified) {

            setCurrentStep(
                STEPS.ADDRESS
            );

        } else {

            setShowGuestModal(true);
        }
    };

    /* =================================================
       REMOVE PRODUCT
    ================================================= */

    const handleInitiateRemove = (
        productId,
        variant = "Standard"
    ) => {

        const item =
            itemsToDisplay.find(
                (product) => {

                    const id =
                        getProductId(product);

                    const productVariant =
                        product?.variant ||
                        product?.size ||
                        "Standard";

                    return (
                        String(id) ===
                        String(productId) &&
                        String(productVariant) ===
                        String(variant)
                    );
                }
            );

        if (!item) {
            return;
        }

        setItemToRemove(item);
        setShowRemoveConfirm(true);
    };

    const handleConfirmRemove = () => {

        if (!itemToRemove) {
            return;
        }

        if (isBuyNowCheckout) {

            localStorage.removeItem(
                BUY_NOW_STORAGE_KEY
            );

            setBuyNowItem(null);

        } else {

            const id =
                getProductId(itemToRemove);

            const variant =
                itemToRemove?.variant ||
                itemToRemove?.size;

            removeFromCart(
                id,
                variant
            );
        }

        setShowRemoveConfirm(false);
        setItemToRemove(null);
    };

    const handleCancelRemove = () => {

        setShowRemoveConfirm(false);
        setItemToRemove(null);
    };

    /* =================================================
       COUPON
    ================================================= */

    const handleApplyCoupon = () => {

        const code =
            couponCode
                .trim()
                .toUpperCase();

        if (!code) {

            showMessage({
                type: "warning",
                title: "Coupon Required",
                message:
                    "Please enter a coupon code.",
            });

            return;
        }

        if (code === "DISCOUNT10") {

            const amount =
                Math.round(
                    subtotal * 0.10
                );

            setCouponDiscount(amount);

            showMessage({
                type: "success",
                title: "Coupon Applied",
                message:
                    `₹${amount} discount applied successfully.`,
            });

            return;
        }

        setCouponDiscount(0);

        showMessage({
            type: "error",
            title: "Invalid Coupon",
            message:
                "Coupon code is invalid or expired.",
        });
    };

    /* =================================================
       USER VERIFIED
    ================================================= */

    const handleUserVerified = (
        data
    ) => {

        if (!data) {
            return;
        }

        const verifiedUser = {
            ...data,
            type: "user",
            verified: true,
        };

        setCustomer(
            verifiedUser
        );

        setShowUserModal(false);

        setCurrentStep(
            STEPS.ADDRESS
        );
    };

    /* =================================================
       GUEST VERIFIED
    ================================================= */

    const handleGuestVerified = (
        data
    ) => {

        if (!data) {
            return;
        }

        const guestCustomer = {
            ...data,
            type: "guest",
            verified: true,
        };

        /*
         * IMPORTANT:
         * Save through checkoutStorage.
         *
         * This creates:
         * sjr_crownia_guest_checkout
         */

        const savedGuest =
            saveGuestCheckoutData(
                guestCustomer
            );

        if (!savedGuest) {

            showMessage({
                type: "error",
                title: "Verification Error",
                message:
                    "Unable to save guest verification. Please try again.",
            });

            return;
        }

        setCustomer(
            savedGuest
        );

        setShowGuestModal(false);

        setCurrentStep(
            STEPS.ADDRESS
        );
    };

    /* =================================================
       ADDRESS
    ================================================= */

    const handleAddressContinue = (
        data
    ) => {

        if (!data) {

            showMessage({
                type: "warning",
                title: "Address Required",
                message:
                    "Please select a delivery address.",
            });

            return;
        }

        setAddress(data);

        setCustomer(
            (previous) => ({
                ...(previous || {}),
                deliveryAddress:
                    data,
            })
        );

        setCurrentStep(
            STEPS.DELIVERY
        );
    };

    /* =================================================
       DELIVERY
    ================================================= */

    const handleDeliveryContinue = (
        data
    ) => {

        if (!data) {

            showMessage({
                type: "warning",
                title: "Delivery Method",
                message:
                    "Please select a delivery option.",
            });

            return;
        }

        setDelivery(data);

        setCurrentStep(
            STEPS.PAYMENT
        );
    };

    /* =================================================
       PAYMENT
    ================================================= */

    const handlePaymentContinue = (
        data
    ) => {

        if (!data) {

            showMessage({
                type: "warning",
                title: "Payment Method",
                message:
                    "Please choose a payment method.",
            });

            return;
        }

        setPayment(data);

        setCurrentStep(
            STEPS.REVIEW
        );
    };

    /* =================================================
       EDIT STEPS
    ================================================= */

    const handleEditAddress = () => {

        if (!placingOrder) {

            setCurrentStep(
                STEPS.ADDRESS
            );
        }
    };

    const handleEditDelivery = () => {

        if (!placingOrder) {

            setCurrentStep(
                STEPS.DELIVERY
            );
        }
    };

    const handleEditPayment = () => {

        if (!placingOrder) {

            setCurrentStep(
                STEPS.PAYMENT
            );
        }
    };

    /* =================================================
       PLACE ORDER
    ================================================= */

    const handlePlaceOrder = async () => {

        if (placingOrder) {
            return;
        }

        /* =================================================
           VALIDATION
        ================================================= */

        if (!customer?.verified) {

            showMessage({
                type: "warning",
                title: "Customer Verification Required",
                message:
                    "Please complete customer verification before placing your order.",
            });

            return;
        }

        if (!address) {

            showMessage({
                type: "warning",
                title: "Address Required",
                message:
                    "Please select a delivery address.",
            });

            return;
        }

        if (!delivery) {

            showMessage({
                type: "warning",
                title: "Delivery Required",
                message:
                    "Please select a delivery method.",
            });

            return;
        }

        if (!payment) {

            showMessage({
                type: "warning",
                title: "Payment Required",
                message:
                    "Please select a payment method.",
            });

            return;
        }

        if (isEmptyCheckout) {

            showMessage({
                type: "warning",
                title: "No Products",
                message:
                    "Your checkout does not contain any products.",
            });

            return;
        }

        try {

            setPlacingOrder(true);

            const orderId =
                generateOrderId();

            /* =================================================
               ORDER OBJECT
            ================================================= */

            const order = {

                id: orderId,

                orderId,

                customer: {
                    ...customer,
                },

                deliveryAddress: {
                    ...address,
                },

                deliveryMethod: {
                    ...delivery,
                },

                paymentMethod: {
                    ...payment,
                },

                items: [
                    ...itemsToDisplay,
                ],

                pricing: {

                    subtotal,

                    deliveryCharge,

                    discount,

                    couponDiscount,

                    total,
                },

                checkoutType:
                    isBuyNowCheckout
                        ? "buy-now"
                        : "cart",

                status: "Placed",

                paymentStatus:
                    payment?.id === "cod"
                        ? "Pending"
                        : "Paid",

                createdAt:
                    new Date().toISOString(),

                updatedAt:
                    new Date().toISOString(),
            };

            /* =================================================
               SAVE ORDER
            ================================================= */

            const savedOrder =
                saveOrder(order);

            if (!savedOrder) {

                throw new Error(
                    "Order could not be saved."
                );
            }

            /* =================================================
               CLEAR BUY NOW
            ================================================= */

            if (isBuyNowCheckout) {

                localStorage.removeItem(
                    BUY_NOW_STORAGE_KEY
                );

                setBuyNowItem(null);
            }

            /* =================================================
               CLEAR CART
            ================================================= */

            if (!isBuyNowCheckout) {

                clearCart();
            }

            /* =================================================
               NAVIGATE
            ================================================= */

            navigate(
                `/order-success/${orderId}`,
                {
                    replace: true,
                    state: {
                        order: savedOrder,
                    },
                }
            );

        } catch (error) {

            console.error(
                "Place Order Error:",
                error
            );

            showMessage({
                type: "error",
                title: "Order Failed",
                message:
                    "Unable to place your order. Please try again.",
            });

        } finally {

            setPlacingOrder(false);
        }
    };

    /* =================================================
       RENDER
    ================================================= */

    return (
        <>
            <Header />

            <div className="checkout-page">

                <div className="checkout-container">

                    {/* =================================================
                       HEADER
                    ================================================= */}

                    <header className="checkout-header">

                        <div className="checkout-header-content">

                            <span className="checkout-header-label">

                                <i className="bi bi-shield-lock-fill" />

                                SECURE CHECKOUT

                            </span>

                            <h1>
                                Checkout
                            </h1>

                            <p>
                                Complete your order securely
                                and review everything before
                                placing it.
                            </p>

                        </div>

                        <div
                            className="checkout-header-icon"
                            aria-hidden="true"
                        >
                            <i className="bi bi-cart-check-fill" />
                        </div>

                    </header>

                    {/* =================================================
                       EMPTY CHECKOUT
                    ================================================= */}

                    {isEmptyCheckout ? (

                        <section className="checkout-empty">

                            <div className="checkout-empty-icon">

                                <i className="bi bi-cart-x" />

                            </div>

                            <span className="checkout-empty-label">
                                CHECKOUT
                            </span>

                            <h2>
                                Your Checkout Is Empty
                            </h2>

                            <p>
                                There are no products
                                available for checkout.
                            </p>

                            <div className="checkout-empty-actions">

                                <button
                                    type="button"
                                    className="checkout-home-button"
                                    onClick={() =>
                                        navigate("/")
                                    }
                                >
                                    <i className="bi bi-house" />

                                    Back to Home

                                </button>

                                <button
                                    type="button"
                                    className="checkout-cart-button"
                                    onClick={() =>
                                        navigate("/cart")
                                    }
                                >
                                    <i className="bi bi-cart3" />

                                    View Cart

                                </button>

                            </div>

                        </section>

                    ) : (

                        <div className="checkout-layout">

                            {/* =================================================
                               LEFT
                            ================================================= */}

                            <main className="checkout-main">

                                <CheckoutSteps
                                    currentStep={
                                        currentStep
                                    }
                                />

                                {/* =================================================
                                   CUSTOMER STEP
                                ================================================= */}

                                {currentStep ===
                                    STEPS.CUSTOMER && (

                                    <section className="checkout-start-card">

                                        <div className="checkout-start-icon">

                                            <i className="bi bi-person-check-fill" />

                                        </div>

                                        <span className="checkout-start-label">
                                            STEP 1
                                        </span>

                                        <h2>
                                            Ready to Checkout?
                                        </h2>

                                        <p>
                                            Verify your customer
                                            information to continue
                                            with your order.
                                        </p>

                                        <button
                                            type="button"
                                            disabled={
                                                placingOrder
                                            }
                                            onClick={
                                                handleStartCheckout
                                            }
                                        >
                                            Continue to Checkout

                                            <i className="bi bi-arrow-right" />

                                        </button>

                                    </section>
                                )}

                                {/* =================================================
                                   CUSTOMER
                                ================================================= */}

                                {customer &&
                                    currentStep !==
                                        STEPS.CUSTOMER && (

                                    <CheckoutCustomer
                                        customer={
                                            customer
                                        }
                                    />
                                )}

                                {/* =================================================
                                   ADDRESS
                                ================================================= */}

                                {currentStep ===
                                    STEPS.ADDRESS && (

                                    <DeliveryAddress
                                        customer={
                                            customer
                                        }
                                        onContinue={
                                            handleAddressContinue
                                        }
                                        onBack={() =>
                                            setCurrentStep(
                                                STEPS.CUSTOMER
                                            )
                                        }
                                    />
                                )}

                                {/* =================================================
                                   DELIVERY
                                ================================================= */}

                                {currentStep ===
                                    STEPS.DELIVERY && (

                                    <DeliveryOptions
                                        address={
                                            address
                                        }
                                        customer={
                                            customer
                                        }
                                        onContinue={
                                            handleDeliveryContinue
                                        }
                                        onBack={() =>
                                            setCurrentStep(
                                                STEPS.ADDRESS
                                            )
                                        }
                                    />
                                )}

                                {/* =================================================
                                   PAYMENT
                                ================================================= */}

                                {currentStep ===
                                    STEPS.PAYMENT && (

                                    <PaymentMethod
                                        selectedPayment={
                                            payment?.id ||
                                            ""
                                        }
                                        onContinue={
                                            handlePaymentContinue
                                        }
                                        onBack={() =>
                                            setCurrentStep(
                                                STEPS.DELIVERY
                                            )
                                        }
                                        loading={
                                            placingOrder
                                        }
                                    />
                                )}

                                {/* =================================================
                                   REVIEW
                                ================================================= */}

                                {currentStep ===
                                    STEPS.REVIEW && (

                                    <OrderReview
                                        customer={
                                            customer
                                        }
                                        address={
                                            address
                                        }
                                        delivery={
                                            delivery
                                        }
                                        payment={
                                            payment
                                        }
                                        products={
                                            itemsToDisplay
                                        }
                                        subtotal={
                                            subtotal
                                        }
                                        deliveryCharge={
                                            deliveryCharge
                                        }
                                        discount={
                                            discount
                                        }
                                        couponDiscount={
                                            couponDiscount
                                        }
                                        total={
                                            total
                                        }
                                        onEditAddress={
                                            handleEditAddress
                                        }
                                        onEditDelivery={
                                            handleEditDelivery
                                        }
                                        onEditPayment={
                                            handleEditPayment
                                        }
                                        onPlaceOrder={
                                            handlePlaceOrder
                                        }
                                        placingOrder={
                                            placingOrder
                                        }
                                    />
                                )}

                            </main>

                            {/* =================================================
                               RIGHT SIDEBAR
                            ================================================= */}

                            <aside className="checkout-sidebar">

                                <div className="checkout-sidebar-sticky">

                                    <CheckoutSummary
                                        products={
                                            itemsToDisplay
                                        }
                                        deliveryCharge={
                                            deliveryCharge
                                        }
                                        discount={
                                            discount
                                        }
                                        couponCode={
                                            couponCode
                                        }
                                        couponDiscount={
                                            couponDiscount
                                        }
                                        onCouponChange={
                                            setCouponCode
                                        }
                                        onApplyCoupon={
                                            handleApplyCoupon
                                        }
                                        onRemoveItem={
                                            handleInitiateRemove
                                        }
                                    />

                                </div>

                            </aside>

                        </div>
                    )}

                </div>

                {/* =================================================
                   USER MODAL
                ================================================= */}

                {showUserModal && (

                    <CheckoutUserModal
                        user={user}
                        onVerified={
                            handleUserVerified
                        }
                        onClose={() =>
                            setShowUserModal(false)
                        }
                    />

                )}

                {/* =================================================
                   GUEST MODAL
                ================================================= */}

                {showGuestModal && (

                    <CheckoutGuestModal
                        onVerified={
                            handleGuestVerified
                        }
                        onClose={() =>
                            setShowGuestModal(false)
                        }
                    />

                )}

                {/* =================================================
                   REMOVE CONFIRMATION
                ================================================= */}

                <ConfirmationModal
                    isOpen={
                        showRemoveConfirm
                    }
                    onClose={
                        handleCancelRemove
                    }
                    onConfirm={
                        handleConfirmRemove
                    }
                    title="Remove Item"
                    message={`Are you sure you want to remove "${
                        itemToRemove?.name ||
                        itemToRemove?.productName ||
                        "this item"
                    }" from your checkout?`}
                    confirmText="Remove"
                    cancelText="Cancel"
                />

                {/* =================================================
                   MESSAGE MODAL
                ================================================= */}

                <CheckoutMessageModal
                    isOpen={
                        messageModal.open
                    }
                    type={
                        messageModal.type
                    }
                    title={
                        messageModal.title
                    }
                    message={
                        messageModal.message
                    }
                    primaryText={
                        messageModal.primaryText
                    }
                    secondaryText={
                        messageModal.secondaryText
                    }
                    showHomeButton={
                        messageModal.showHomeButton
                    }
                    onPrimary={
                        messageModal.onPrimary ||
                        closeMessageModal
                    }
                    onClose={
                        closeMessageModal
                    }
                    onHome={() => {
                        closeMessageModal();
                        navigate("/");
                    }}
                />

            </div>

            <Footer />
        </>
    );
};

export default Checkout;