import React from "react";
import { Outlet, useNavigate } from "react-router-dom";

import { useAuth } from "../contexts/AuthContext";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../styles/auth/ProtectedRoute.css";


const ProtectedRoute = () => {

    const navigate = useNavigate();

    const {
        isLoggedIn,
        isLoading,
    } = useAuth();


    /*
    =====================================================
    AUTH LOADING
    =====================================================
    */

    if (isLoading) {
        return (
            <div className="protected-loading">
                <div className="protected-loading-spinner"></div>

                <span>
                    Checking login...
                </span>
            </div>
        );
    }


    /*
    =====================================================
    NOT LOGGED IN
    =====================================================
    */

    if (!isLoggedIn) {

        const handleClose = () => {
            navigate("/");
        };


        const handleLogin = () => {
            navigate("/login");
        };


        return (

            <div
                className="login-modal-overlay"
                onClick={handleClose}
            >

                <div
                    className="login-modal"
                    onClick={(event) =>
                        event.stopPropagation()
                    }
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="login-modal-title"
                >

                    {/* =================================
                        CLOSE
                    ================================= */}

                    <button
                        type="button"
                        className="login-modal-close"
                        onClick={handleClose}
                        aria-label="Close login message"
                    >

                        <i className="bi bi-x-lg"></i>

                    </button>


                    {/* =================================
                        ICON
                    ================================= */}

                    <div className="login-modal-icon">

                        <i className="bi bi-person-lock"></i>

                    </div>


                    {/* =================================
                        MESSAGE
                    ================================= */}

                    <div className="login-modal-content">

                        <span className="login-modal-label">
                            ACCOUNT ACCESS
                        </span>

                        <h2 id="login-modal-title">
                            Login Required
                        </h2>

                        <p>
                            Please login to your SJR
                            CROWNIA account to continue.
                        </p>

                    </div>


                    {/* =================================
                        ACTIONS
                    ================================= */}

                    <div className="login-modal-actions">

                        <button
                            type="button"
                            className="login-modal-cancel"
                            onClick={handleClose}
                        >

                            <i className="bi bi-house-door"></i>

                            <span>
                                Go Home
                            </span>

                        </button>


                        <button
                            type="button"
                            className="login-modal-login"
                            onClick={handleLogin}
                        >

                            <i className="bi bi-box-arrow-in-right"></i>

                            <span>
                                Login
                            </span>

                        </button>

                    </div>

                </div>

            </div>

        );
    }


    /*
    =====================================================
    LOGGED IN
    =====================================================
    */

    return <Outlet />;
};


export default ProtectedRoute;