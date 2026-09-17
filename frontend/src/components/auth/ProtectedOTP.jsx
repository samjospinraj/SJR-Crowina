import React from "react";
import { Navigate, useLocation } from "react-router-dom";

const ProtectedOTP = ({ children }) => {
    const location = useLocation();

    const verificationType =
        location.state?.verificationType ||
        localStorage.getItem("verificationType");

    // =====================================================
    // REGISTER OTP
    // =====================================================

    if (verificationType === "register") {
        const pendingRegistration =
            localStorage.getItem(
                "pendingRegistration"
            );

        if (!pendingRegistration) {
            localStorage.removeItem(
                "verificationType"
            );

            return (
                <Navigate
                    to="/register"
                    replace
                />
            );
        }

        return children;
    }

    // =====================================================
    // LOGIN OTP
    // =====================================================

    if (verificationType === "login") {
        const pendingLogin =
            localStorage.getItem(
                "pendingLogin"
            );

        if (!pendingLogin) {
            localStorage.removeItem(
                "verificationType"
            );

            return (
                <Navigate
                    to="/login"
                    replace
                />
            );
        }

        return children;
    }

    // =====================================================
    // RESET PASSWORD OTP
    // =====================================================

    if (verificationType === "reset") {
        const resetEmail =
            sessionStorage.getItem(
                "resetEmail"
            );

        if (!resetEmail) {
            localStorage.removeItem(
                "verificationType"
            );

            return (
                <Navigate
                    to="/forgot-password"
                    replace
                />
            );
        }

        return children;
    }

    // =====================================================
    // INVALID DIRECT ACCESS
    // =====================================================

    return (
        <Navigate
            to="/login"
            replace
        />
    );
};

export default ProtectedOTP;