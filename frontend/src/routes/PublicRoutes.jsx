import React from "react";
import { Routes, Route } from "react-router-dom";

/* ---------- PUBLIC ---------- */
import Home from "../pages/public/Home";
import Product from "../pages/public/Product";
import Category from "../pages/public/Category";

/* ---------- CART ---------- */
import Cart from "../pages/cart/Cart";

/* ---------- AUTH ---------- */
import Login from "../pages/auth/Login";
import Register from "../pages/auth/Register";
import VerifyOTP from "../pages/auth/VerifyOTP";
import ForgotPassword from "../pages/auth/ForgotPassword";
import ResetPassword from "../pages/auth/ResetPassword";

/* ---------- CHECKOUT ---------- */
import Checkout from "../pages/checkout/Checkout";
import OrderSuccess from "../pages/checkout/OrderSuccess";

/* ---------- USER ---------- */
import UserDashboard from "../dashboards/user/UserDashboard";
import Wishlist from "../pages/wishlist/Wishlist";
import Profile from "../pages/profile/Profile";
import Wallet from "../pages/wallet/Wallet";
import Transactions from "../pages/wallet/Transactions";
import Coins from "../pages/coins/Coins";
import GiftCards from "../pages/giftcard/GiftCards";
import Notifications from "../pages/notifications/Notifications";
import Orders from "../pages/orders/Orders";
import OrderDetails from "../pages/orders/OrderDetails";
import TrackingPage from "../pages/orders/TrackingPage";

/* ---------- PROTECTED ---------- */
import ProtectedOTP from "../components/auth/ProtectedOTP";
import ProtectedRoute from "./ProtectedRoute";

/* ---------- ERROR ---------- */
import NotFound from "../pages/errors/NotFound";

const PublicRoutes = () => {
  return (
    <Routes>
      {/* ================= PUBLIC ================= */}

      <Route path="/" element={<Home />} />
      <Route path="/product/:productId" element={<Product />} />
      <Route path="/category" element={<Category />} />
      <Route path="/category/:categoryName" element={<Category />} />
      <Route path="/cart" element={<Cart />} />

      {/* ================= AUTH ================= */}

      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route
        path="/verify-otp"
        element={
          <ProtectedOTP>
            <VerifyOTP />
          </ProtectedOTP>
        }
      />

      {/* ================= PROTECTED USER ================= */}

      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<UserDashboard />} />

        <Route path="/wishlist" element={<Wishlist />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/wallet" element={<Wallet />} />
        <Route path="/transactions" element={<Transactions />} />
        <Route path="/coins" element={<Coins />} />
        <Route path="/gift-cards" element={<GiftCards />} />
        <Route path="/notifications" element={<Notifications />} />

        <Route
          path="/orders/:orderNumber/tracking"
          element={<TrackingPage />}
        />
      </Route>

      {/* ================= CHECKOUT ================= */}

      <Route path="/checkout" element={<Checkout />} />
      <Route
        path="/order-success/:orderId"
        element={<OrderSuccess />}
      />

      <Route path="/orders" element={<Orders />} />
      <Route path="/orders/:orderId" element={<OrderDetails />} />

      {/* ================= 404 ================= */}

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

export default PublicRoutes;