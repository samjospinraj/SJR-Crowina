import {
    useEffect,
    useState,
    useRef,
} from "react";

import {
    Link,
    useNavigate,
} from "react-router-dom";

import {
    useAuth,
} from "../../contexts/AuthContext";

import {
    useCart,
} from "../../contexts/CartContext";

import {
    useWishlist,
} from "../../contexts/WishlistContext";

import {
    useSeller,
} from "../../contexts/seller/SellerContext";

import {
    getOrdersByEmail,
    getGuestProfile,
} from "../../utils/checkout/checkoutStorage";

import "bootstrap-icons/font/bootstrap-icons.css";

import "../../styles/home/Home.css";


/*
=====================================================
HEADER
=====================================================
*/

const Header = () => {

    const navigate = useNavigate();


    /* =================================================
       AUTH
    ================================================= */

    const {
        user,
        isLoggedIn,
        logout,
    } = useAuth();

    const {
        isAdmin,
        isSuperAdmin,
    } = useSeller();

    const canOpenAdminDashboard = isAdmin || isSuperAdmin;


    /* =================================================
       CART
    ================================================= */

    const {
        cartCount,
    } = useCart();


    /* =================================================
       WISHLIST
    ================================================= */

    const {
        wishlistCount,
    } = useWishlist();


    /* =================================================
       ORDER COUNT
    ================================================= */

    const [
        orderCount,
        setOrderCount,
    ] = useState(0);


    /* =================================================
       MOBILE MENU
    ================================================= */

    const [
        menuOpen,
        setMenuOpen,
    ] = useState(false);


    /* =================================================
       USER DROPDOWN (DESKTOP)
    ================================================= */

    const [
        userMenuOpen,
        setUserMenuOpen,
    ] = useState(false);

    const userMenuRef = useRef(null);


    /* =================================================
       LOAD ORDER COUNT
    ================================================= */

    useEffect(() => {

        const loadOrderCount = () => {

            try {

                let email = "";


                /* =====================================
                   LOGGED-IN USER
                ===================================== */

                if (
                    isLoggedIn &&
                    user?.email
                ) {

                    email =
                        String(
                            user.email
                        )
                            .trim()
                            .toLowerCase();
                }


                /* =====================================
                   GUEST USER
                ===================================== */

                if (!email) {

                    const guest =
                        getGuestProfile();


                    if (
                        guest?.email
                    ) {

                        email =
                            String(
                                guest.email
                            )
                                .trim()
                                .toLowerCase();
                    }
                }


                /* =====================================
                   NO USER / NO GUEST
                ===================================== */

                if (!email) {

                    setOrderCount(0);

                    return;
                }


                /* =====================================
                   GET ORDERS
                ===================================== */

                const customerOrders =
                    getOrdersByEmail(
                        email
                    );


                if (
                    Array.isArray(
                        customerOrders
                    )
                ) {

                    setOrderCount(
                        customerOrders.length
                    );

                } else {

                    setOrderCount(0);

                }

            } catch (error) {

                console.error(
                    "Header: Failed to load order count",
                    error
                );

                setOrderCount(0);
            }
        };


        loadOrderCount();


        /* =============================================
           CUSTOM ORDER UPDATE EVENT
           
           Useful when order is created/updated
           in the SAME browser tab.
        ============================================= */

        const handleOrderUpdate = () => {

            loadOrderCount();

        };


        window.addEventListener(
            "ordersUpdated",
            handleOrderUpdate
        );


        /* =============================================
           STORAGE EVENT
           
           Useful when another browser tab updates
           localStorage.
        ============================================= */

        const handleStorageChange = (
            event
        ) => {

            if (
                event.key === "orders" ||
                event.key ===
                "sjr_crownia_guest_customer"
            ) {

                loadOrderCount();

            }
        };


        window.addEventListener(
            "storage",
            handleStorageChange
        );


        return () => {

            window.removeEventListener(
                "ordersUpdated",
                handleOrderUpdate
            );

            window.removeEventListener(
                "storage",
                handleStorageChange
            );

        };

    }, [
        isLoggedIn,
        user?.email,
    ]);


    /* =================================================
       CLOSE USER DROPDOWN ON OUTSIDE CLICK / ESCAPE
    ================================================= */

    useEffect(() => {

        if (!userMenuOpen) {

            return;

        }


        const handleClickOutside = (
            event
        ) => {

            if (
                userMenuRef.current &&
                !userMenuRef.current.contains(
                    event.target
                )
            ) {

                setUserMenuOpen(false);

            }

        };


        const handleEscape = (
            event
        ) => {

            if (
                event.key === "Escape"
            ) {

                setUserMenuOpen(false);

            }

        };


        document.addEventListener(
            "mousedown",
            handleClickOutside
        );

        document.addEventListener(
            "keydown",
            handleEscape
        );


        return () => {

            document.removeEventListener(
                "mousedown",
                handleClickOutside
            );

            document.removeEventListener(
                "keydown",
                handleEscape
            );

        };

    }, [
        userMenuOpen,
    ]);


    /* =================================================
       CLOSE MOBILE MENU
    ================================================= */

    const closeMenu = () => {

        setMenuOpen(false);

    };


    /* =================================================
       CLOSE USER DROPDOWN
    ================================================= */

    const closeUserMenu = () => {

        setUserMenuOpen(false);

    };


    /* =================================================
       LOGOUT
    ================================================= */

    const handleLogout = () => {

        logout();

        setOrderCount(0);

        closeMenu();

        closeUserMenu();

        navigate(
            "/",
            {
                replace: true,
            }
        );

    };


    /* =================================================
       DISPLAY NAME
    ================================================= */

    const displayName =
        user?.name ||
        user?.fullName ||
        user?.email ||
        "My Account";


    /* =================================================
       RENDER
    ================================================= */

    return (
        <>

            {/* =================================================
                DESKTOP HEADER
            ================================================= */}

            <header className="main-header">


                {/* =================================================
                    MOBILE MENU BUTTON
                ================================================= */}

                <button
                    type="button"
                    className="mobile-menu-button"
                    onClick={() =>
                        setMenuOpen(true)
                    }
                    aria-label="Open menu"
                    aria-expanded={menuOpen}
                >

                    <i className="bi bi-list"></i>

                </button>


                {/* =================================================
                    LOGO
                ================================================= */}

                <Link
                    to="/"
                    className="header-logo"
                    onClick={closeMenu}
                >

                    <img
                        src="/images/sjr-crownia.png"
                        alt="SJR CROWNIA"
                    />

                    <span>
                        SJR CROWNIA
                    </span>

                </Link>


                {/* =================================================
                    SEARCH
                ================================================= */}

                <div className="header-search">

                    <input
                        type="text"
                        placeholder="Search products..."
                        aria-label="Search products"
                    />

                    <button
                        type="button"
                        aria-label="Search"
                    >

                        <i className="bi bi-search"></i>

                    </button>

                </div>


                {/* =================================================
                    HEADER ACTIONS
                ================================================= */}

                <div className="header-actions">


                    {/* =================================================
                        SELLER DASHBOARD
                    ================================================= */}

                    <Link
                        to="/seller/dashboard"
                        className="header-action header-action-seller"
                        aria-label="Become a Seller"
                    >

                        <i className="bi bi-shop"></i>

                        <span className="header-action-seller-label">
                            Become a Seller
                        </span>

                    </Link>

                    {canOpenAdminDashboard && (
                        <Link
                            to="/admin"
                            className="header-action header-action-seller header-action-admin"
                            aria-label="Open admin dashboard"
                            title="Admin dashboard"
                        >
                            <i className="bi bi-shield-lock"></i>
                            <span className="header-action-seller-label">
                                Admin
                            </span>
                        </Link>
                    )}


                    {/* =================================================
                        NOTIFICATIONS
                    ================================================= */}

                    <Link
                        to="/notifications"
                        className="header-action"
                        aria-label="Notifications"
                    >

                        <i className="bi bi-bell"></i>

                    </Link>


                    {/* =================================================
                        MY ORDERS
                    ================================================= */}

                    <Link
                        to="/orders"
                        className="header-action"
                        aria-label={
                            `My Orders ${orderCount} orders`
                        }
                    >

                        <i className="bi bi-bag-check"></i>


                        {orderCount > 0 && (

                            <span className="count">

                                {orderCount > 99
                                    ? "99+"
                                    : orderCount}

                            </span>

                        )}

                    </Link>


                    {/* =================================================
                        WISHLIST
                    ================================================= */}

                    <Link
                        to="/wishlist"
                        className="header-action"
                        aria-label={
                            isLoggedIn
                                ? `Wishlist ${wishlistCount} products`
                                : "Wishlist"
                        }
                    >

                        <i className="bi bi-heart"></i>


                        {isLoggedIn &&
                            wishlistCount > 0 && (

                                <span className="count">

                                    {wishlistCount > 99
                                        ? "99+"
                                        : wishlistCount}

                                </span>

                            )}

                    </Link>


                    {/* =================================================
                        CART
                    ================================================= */}

                    <Link
                        to="/cart"
                        className="header-action"
                        aria-label={
                            `Cart ${cartCount} products`
                        }
                    >

                        <i className="bi bi-cart3"></i>


                        {cartCount > 0 && (

                            <span className="count">

                                {cartCount > 99
                                    ? "99+"
                                    : cartCount}

                            </span>

                        )}

                    </Link>


                    {/* =================================================
                        LOGIN / USER
                    ================================================= */}

                    {/* =================================================
    LOGIN / USER MENU
================================================= */}

                    {!isLoggedIn ? (

                        <Link
                            to="/login"
                            className="login-button"
                            onClick={closeMenu}
                        >

                            <i className="bi bi-person"></i>

                            <span>
                                Login
                            </span>

                        </Link>

                    ) : (

                        <div
                            className={`header-user ${userMenuOpen ? "open" : ""
                                }`}
                            ref={userMenuRef}
                        >

                            {/* =========================================
            USER BUTTON
        ========================================= */}

                            <button
                                type="button"
                                className="header-user-button"
                                onClick={() =>
                                    setUserMenuOpen(
                                        (open) => !open
                                    )
                                }
                                aria-haspopup="true"
                                aria-expanded={userMenuOpen}
                            >

                                <i className="bi bi-person-circle"></i>

                                <span>
                                    {displayName}
                                </span>

                                <i
                                    className={`bi ${userMenuOpen
                                        ? "bi-chevron-up"
                                        : "bi-chevron-down"
                                        } header-user-caret`}
                                ></i>

                            </button>


                            {/* =========================================
            USER DROPDOWN
        ========================================= */}

                            <div
                                className="user-dropdown"
                                role="menu"
                            >

                                {/* =====================================
                PROFILE
            ===================================== */}

                                <Link
                                    to="/profile"
                                    className="user-dropdown-item"
                                    role="menuitem"
                                    onClick={closeUserMenu}
                                >

                                    <i className="bi bi-person-circle"></i>

                                    <span>
                                        My Profile
                                    </span>

                                </Link>


                                {/* =====================================
                WALLET
            ===================================== */}

                                <Link
                                    to="/wallet"
                                    className="user-dropdown-item"
                                    role="menuitem"
                                    onClick={closeUserMenu}
                                >

                                    <i className="bi bi-wallet2"></i>

                                    <span>
                                        My Wallet
                                    </span>

                                </Link>


                                {/* =====================================
                TRANSACTIONS
            ===================================== */}

                                <Link
                                    to="/transactions"
                                    className="user-dropdown-item"
                                    role="menuitem"
                                    onClick={closeUserMenu}
                                >

                                    <i className="bi bi-arrow-left-right"></i>

                                    <span>
                                        Transactions
                                    </span>

                                </Link>


                                {/* =====================================
                ORDERS
            ===================================== */}

                                <Link
                                    to="/orders"
                                    className="user-dropdown-item"
                                    role="menuitem"
                                    onClick={closeUserMenu}
                                >

                                    <i className="bi bi-bag-check"></i>

                                    <span>
                                        My Orders
                                    </span>

                                </Link>


                                {/* =====================================
                SJR COINS
            ===================================== */}

                                <Link
                                    to="/coins"
                                    className="user-dropdown-item"
                                    role="menuitem"
                                    onClick={closeUserMenu}
                                >

                                    <i className="bi bi-coin"></i>

                                    <span>
                                        My SJR Coins
                                    </span>

                                </Link>


                                {/* =====================================
                GIFT CARDS
            ===================================== */}

                                <Link
                                    to="/gift-cards"
                                    className="user-dropdown-item"
                                    role="menuitem"
                                    onClick={closeUserMenu}
                                >

                                    <i className="bi bi-gift"></i>

                                    <span>
                                        Gift Cards
                                    </span>

                                </Link>


                                {/* =====================================
                DIVIDER
            ===================================== */}

                                <div
                                    className="user-dropdown-divider"
                                />


                                {/* =====================================
                LOGOUT
            ===================================== */}

                                <button
                                    type="button"
                                    className="user-dropdown-item user-dropdown-logout"
                                    role="menuitem"
                                    onClick={handleLogout}
                                >

                                    <i className="bi bi-box-arrow-right"></i>

                                    <span>
                                        Logout
                                    </span>

                                </button>

                            </div>

                        </div>

                    )}

                </div>

            </header>


            {/* =================================================
                MOBILE OVERLAY
            ================================================= */}

            <div
                className={`mobile-overlay ${menuOpen
                    ? "show"
                    : ""
                    }`}
                onClick={closeMenu}
                aria-hidden={!menuOpen}
            />


            {/* =================================================
                MOBILE MENU
            ================================================= */}

            <aside
                className={`mobile-menu ${menuOpen
                    ? "open"
                    : ""
                    }`}
                aria-hidden={!menuOpen}
            >

                {/* =================================================
                    MOBILE MENU HEADER
                ================================================= */}

                <div className="mobile-menu-header">

                    <Link
                        to="/"
                        onClick={closeMenu}
                        className="mobile-menu-logo"
                    >

                        <img
                            src="/images/sjr-crownia.png"
                            alt="SJR CROWNIA"
                        />

                        <strong>
                            SJR CROWNIA
                        </strong>

                    </Link>


                    <button
                        type="button"
                        className="mobile-close"
                        onClick={closeMenu}
                        aria-label="Close menu"
                    >

                        <i className="bi bi-x-lg"></i>

                    </button>

                </div>


                {/* =================================================
                    MOBILE USER
                ================================================= */}

                {isLoggedIn && (

                    <div className="mobile-user">

                        <div className="mobile-user-icon">

                            <i className="bi bi-person-circle"></i>

                        </div>


                        <div className="mobile-user-info">

                            <strong>
                                {displayName}
                            </strong>


                            {user?.email && (

                                <span>
                                    {user.email}
                                </span>

                            )}

                        </div>

                    </div>

                )}


                {/* =================================================
                    MOBILE NAVIGATION
                ================================================= */}

                <nav className="mobile-navigation">


                    {/* HOME */}

                    <Link
                        to="/"
                        onClick={closeMenu}
                    >

                        <i className="bi bi-house-door"></i>

                        <span>
                            Home
                        </span>

                    </Link>


                    {/* MY ORDERS */}

                    <Link
                        to="/orders"
                        onClick={closeMenu}
                    >

                        <i className="bi bi-bag-check"></i>

                        <span>
                            My Orders
                        </span>


                        {orderCount > 0 && (

                            <span className="mobile-nav-count">

                                {orderCount > 99
                                    ? "99+"
                                    : orderCount}

                            </span>

                        )}

                    </Link>


                    {/* CATEGORY */}

                    <Link
                        to="/category"
                        onClick={closeMenu}
                    >

                        <i className="bi bi-grid"></i>

                        <span>
                            All Categories
                        </span>

                    </Link>


                    {/* SELLER DASHBOARD */}

                    <Link
                        to="/seller/dashboard"
                        className="mobile-nav-seller"
                        onClick={closeMenu}
                    >

                        <span className="mobile-nav-seller-icon">

                            <i className="bi bi-shop"></i>

                        </span>


                        <span className="mobile-nav-seller-text">

                            <strong>
                                Become a Seller
                            </strong>

                            <small>
                                Start selling on SJR Crownia
                            </small>

                        </span>


                        <i className="bi bi-chevron-right mobile-nav-seller-arrow"></i>

                    </Link>

                    {canOpenAdminDashboard && (
                        <Link
                            to="/admin"
                            className="mobile-nav-seller mobile-nav-admin"
                            onClick={closeMenu}
                        >
                            <span className="mobile-nav-seller-icon">
                                <i className="bi bi-shield-lock"></i>
                            </span>
                            <span className="mobile-nav-seller-text">
                                <strong>Admin dashboard</strong>
                                <small>Manage your marketplace</small>
                            </span>
                            <i className="bi bi-chevron-right mobile-nav-seller-arrow"></i>
                        </Link>
                    )}


                    {/* WISHLIST */}

                    <Link
                        to="/wishlist"
                        onClick={closeMenu}
                    >

                        <i className="bi bi-heart"></i>

                        <span>
                            Wishlist
                        </span>


                        {isLoggedIn &&
                            wishlistCount > 0 && (

                                <span className="mobile-nav-count">

                                    {wishlistCount > 99
                                        ? "99+"
                                        : wishlistCount}

                                </span>

                            )}

                    </Link>


                    {/* CART */}

                    <Link
                        to="/cart"
                        onClick={closeMenu}
                    >

                        <i className="bi bi-cart3"></i>

                        <span>
                            Cart
                        </span>


                        {cartCount > 0 && (

                            <span className="mobile-nav-count">

                                {cartCount > 99
                                    ? "99+"
                                    : cartCount}

                            </span>

                        )}

                    </Link>


                    {/* =================================================
    LOGIN / USER MENU
================================================= */}

                    {!isLoggedIn ? (

                        <Link
                            to="/login"
                            onClick={closeMenu}
                        >

                            <i className="bi bi-person"></i>

                            <span>
                                Login
                            </span>

                        </Link>

                    ) : (

                        <>

                            {/* =========================================
            MY PROFILE
        ========================================= */}

                            <Link
                                to="/profile"
                                onClick={closeMenu}
                            >

                                <i className="bi bi-person-circle"></i>

                                <span>
                                    My Profile
                                </span>

                            </Link>


                            {/* =========================================
            MY WALLET
        ========================================= */}

                            <Link
                                to="/wallet"
                                onClick={closeMenu}
                            >

                                <i className="bi bi-wallet2"></i>

                                <span>
                                    My Wallet
                                </span>

                            </Link>


                            {/* =========================================
            TRANSACTIONS
        ========================================= */}

                            <Link
                                to="/transactions"
                                onClick={closeMenu}
                            >

                                <i className="bi bi-arrow-left-right"></i>

                                <span>
                                    Transactions
                                </span>

                            </Link>


                            {/* =========================================
            MY ORDERS
        ========================================= */}

                            <Link
                                to="/orders"
                                onClick={closeMenu}
                            >

                                <i className="bi bi-bag-check"></i>

                                <span>
                                    My Orders
                                </span>

                                {orderCount > 0 && (

                                    <span className="mobile-nav-count">

                                        {orderCount > 99
                                            ? "99+"
                                            : orderCount}

                                    </span>

                                )}

                            </Link>


                            {/* =========================================
            MY SJR COINS
        ========================================= */}

                            <Link
                                to="/coins"
                                onClick={closeMenu}
                            >

                                <i className="bi bi-coin"></i>

                                <span>
                                    My SJR Coins
                                </span>

                            </Link>


                            {/* =========================================
            GIFT CARDS
        ========================================= */}

                            <Link
                                to="/gift-cards"
                                onClick={closeMenu}
                            >

                                <i className="bi bi-gift"></i>

                                <span>
                                    Gift Cards
                                </span>

                            </Link>


                            {/* =========================================
            LOGOUT
        ========================================= */}

                            <button
                                type="button"
                                className="mobile-logout"
                                onClick={handleLogout}
                            >

                                <i className="bi bi-box-arrow-right"></i>

                                <span>
                                    Logout
                                </span>

                            </button>

                        </>

                    )}

                </nav>

            </aside>

        </>
    );
};


export default Header;