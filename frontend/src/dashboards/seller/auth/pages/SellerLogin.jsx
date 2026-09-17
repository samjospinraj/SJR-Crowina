
import React, {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";

import "bootstrap-icons/font/bootstrap-icons.css";

import {
  useSeller,
} from "../../../../contexts/seller/SellerContext";

import "../../../../styles/seller/auth/SellerLogin.css";


/* =========================================================
   SJR CROWNIA
   SELLER LOGIN

   LOGIN FLOW

   Email + Password + Verification Method
              ↓
       POST /api/seller/login
              ↓
       Password Verified
              ↓
       OTP Sent / Firebase SMS
              ↓
       Save Pending Login
              ↓
       Navigate OTP Page
========================================================= */


/* =========================================================
   CONSTANTS
========================================================= */

const EMAIL_MAX_LENGTH = 150;

const PASSWORD_MIN_LENGTH = 6;

const PASSWORD_MAX_LENGTH = 100;

const PENDING_LOGIN_KEY =
  "sjr_crownia_seller_pending_login";

const LOGIN_API =
  "/api/seller/login";

const OTP_ROUTE =
  "/seller/login/verify-otp";

const DASHBOARD_ROUTE =
  "/seller/dashboard";

const REGISTER_ROUTE =
  "/seller/register";

const FORGOT_PASSWORD_ROUTE =
  "/seller/forgot-password";


/* =========================================================
   DEFAULT OTP SETTINGS
========================================================= */

const DEFAULT_MAX_ATTEMPTS = 5;

const DEFAULT_LOCK_MINUTES = 5;


/* =========================================================
   VERIFICATION METHODS
========================================================= */

const VERIFICATION_METHODS = [
  {
    value: "sms",
    label: "SMS",
    description: "Receive OTP on your phone",
    icon: "bi-phone-fill",
  },
  {
    value: "email",
    label: "Email",
    description: "Receive OTP by email",
    icon: "bi-envelope-fill",
  },
  {
    value: "telegram",
    label: "Telegram",
    description: "Receive OTP on Telegram",
    icon: "bi-telegram",
  },
];


/* =========================================================
   SUPPORTED VERIFICATION METHODS
========================================================= */

const SUPPORTED_VERIFICATION_METHODS = [
  "sms",
  "email",
  "telegram",
];


/* =========================================================
   EMAIL REGEX
========================================================= */

const EMAIL_REGEX =
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/;


/* =========================================================
   NORMALIZE VERIFICATION METHOD
========================================================= */

const normalizeVerificationMethod = (
  value
) => {

  return String(value || "")
    .trim()
    .toLowerCase();

};


/* =========================================================
   COMPONENT
========================================================= */

const SellerLogin = () => {

  const navigate =
    useNavigate();

  const location =
    useLocation();


  /* =======================================================
     SELLER CONTEXT
  ======================================================= */

  const {
    seller,
    loading,
  } = useSeller();


  /* =======================================================
     FORM DATA
  ======================================================= */

  const [
    formData,
    setFormData,
  ] = useState({

    email: "",

    password: "",

    verificationMethod: "sms",

    rememberMe: false,

  });


  /* =======================================================
     FIELD ERRORS
  ======================================================= */

  const [
    fieldErrors,
    setFieldErrors,
  ] = useState({

    email: "",

    password: "",

    verificationMethod: "",

  });


  /* =======================================================
     UI STATE
  ======================================================= */

  const [
    showPassword,
    setShowPassword,
  ] = useState(false);


  const [
    error,
    setError,
  ] = useState("");


  const [
    success,
    setSuccess,
  ] = useState("");


  const [
    submitting,
    setSubmitting,
  ] = useState(false);


  /* =======================================================
     BUSY STATE
  ======================================================= */

  const isBusy =
    loading ||
    submitting;


  /* =======================================================
     REDIRECT IF ALREADY AUTHENTICATED
  ======================================================= */

  useEffect(() => {

    if (loading) {
      return;
    }


    if (!seller) {
      return;
    }


    const from =
      location.state?.from;


    if (
      from?.pathname &&
      from.pathname !== "/seller/login"
    ) {

      const target =
        `${from.pathname}` +
        `${from.search || ""}` +
        `${from.hash || ""}`;


      navigate(
        target,
        {
          replace: true,
        }
      );

      return;
    }


    navigate(
      DASHBOARD_ROUTE,
      {
        replace: true,
      }
    );

  }, [
    seller,
    loading,
    location.state,
    navigate,
  ]);


  /* =======================================================
     VALIDATE EMAIL
  ======================================================= */

  const validateEmail =
    useCallback((email) => {

      const value =
        String(email || "").trim();


      if (!value) {

        return "Email address is required.";

      }


      if (
        value.length >
        EMAIL_MAX_LENGTH
      ) {

        return (
          `Email address cannot exceed ` +
          `${EMAIL_MAX_LENGTH} characters.`
        );

      }


      if (
        !EMAIL_REGEX.test(value)
      ) {

        return (
          "Please enter a valid email address."
        );

      }


      return "";

    }, []);


  /* =======================================================
     VALIDATE PASSWORD
  ======================================================= */

  const validatePassword =
    useCallback((password) => {

      /*
       * Do NOT trim passwords.
       * Spaces can technically be part of a password.
       */

      if (!password) {

        return "Password is required.";

      }


      if (
        password.length <
        PASSWORD_MIN_LENGTH
      ) {

        return (
          `Password must contain at least ` +
          `${PASSWORD_MIN_LENGTH} characters.`
        );

      }


      if (
        password.length >
        PASSWORD_MAX_LENGTH
      ) {

        return (
          `Password cannot exceed ` +
          `${PASSWORD_MAX_LENGTH} characters.`
        );

      }


      return "";

    }, []);


  /* =======================================================
     VALIDATE VERIFICATION METHOD
  ======================================================= */

  const validateVerificationMethod =
    useCallback((method) => {

      const value =
        normalizeVerificationMethod(
          method
        );


      if (!value) {

        return (
          "Verification method is required."
        );

      }


      if (
        !SUPPORTED_VERIFICATION_METHODS.includes(
          value
        )
      ) {

        return (
          "Please select a valid verification method."
        );

      }


      return "";

    }, []);


  /* =======================================================
     VALIDATE COMPLETE FORM
  ======================================================= */

  const validateForm =
    useCallback(() => {

      const emailError =
        validateEmail(
          formData.email
        );


      const passwordError =
        validatePassword(
          formData.password
        );


      const verificationMethodError =
        validateVerificationMethod(
          formData.verificationMethod
        );


      setFieldErrors({

        email:
          emailError,

        password:
          passwordError,

        verificationMethod:
          verificationMethodError,

      });


      return (
        !emailError &&
        !passwordError &&
        !verificationMethodError
      );

    }, [
      formData.email,
      formData.password,
      formData.verificationMethod,
      validateEmail,
      validatePassword,
      validateVerificationMethod,
    ]);


  /* =======================================================
     HANDLE INPUT CHANGE
  ======================================================= */

  const handleChange = (
    event
  ) => {

    const {
      name,
      value,
      type,
      checked,
    } = event.target;


    /*
     * Email:
     * Remove leading spaces while typing.
     *
     * Password:
     * Never trim.
     */

    const nextValue =
      name === "email"
        ? value.trimStart()
        : value;


    const finalValue =
      type === "checkbox"
        ? checked
        : nextValue;


    setFormData(
      previous => ({

        ...previous,

        [name]:
          finalValue,

      })
    );


    /*
     * Clear global messages when
     * user starts correcting the form.
     */

    if (error) {

      setError("");

    }


    if (success) {

      setSuccess("");

    }


    /* =====================================================
       EMAIL AUTOMATIC VALIDATION
    ===================================================== */

    if (
      name === "email"
    ) {

      setFieldErrors(
        previous => ({

          ...previous,

          email:
            nextValue
              ? validateEmail(
                  nextValue
                )
              : "",

        })
      );

      return;
    }


    /* =====================================================
       PASSWORD AUTOMATIC VALIDATION
    ===================================================== */

    if (
      name === "password"
    ) {

      setFieldErrors(
        previous => ({

          ...previous,

          password:
            nextValue
              ? validatePassword(
                  nextValue
                )
              : "",

        })
      );

      return;
    }


    /* =====================================================
       REMEMBER ME
    ===================================================== */

    if (
      name === "rememberMe"
    ) {

      return;
    }

  };


  /* =======================================================
     HANDLE BLUR
  ======================================================= */

  const handleBlur = (
    event
  ) => {

    const {
      name,
      value,
    } = event.target;


    /* =====================================================
       EMAIL BLUR VALIDATION
    ===================================================== */

    if (
      name === "email"
    ) {

      const normalizedEmail =
        value.trim();


      /*
       * Remove accidental trailing spaces
       * after the user leaves the field.
       */

      if (
        normalizedEmail !== value
      ) {

        setFormData(
          previous => ({

            ...previous,

            email:
              normalizedEmail,

          })
        );

      }


      setFieldErrors(
        previous => ({

          ...previous,

          email:
            validateEmail(
              normalizedEmail
            ),

        })
      );

      return;
    }


    /* =====================================================
       PASSWORD BLUR VALIDATION
    ===================================================== */

    if (
      name === "password"
    ) {

      setFieldErrors(
        previous => ({

          ...previous,

          password:
            validatePassword(
              value
            ),

        })
      );

    }

  };


  /* =======================================================
     HANDLE VERIFICATION METHOD
  ======================================================= */

  const handleVerificationMethodChange = (
    method
  ) => {

    if (isBusy) {
      return;
    }


    const normalizedMethod =
      normalizeVerificationMethod(
        method
      );


    if (
      !SUPPORTED_VERIFICATION_METHODS.includes(
        normalizedMethod
      )
    ) {

      setFieldErrors(
        previous => ({

          ...previous,

          verificationMethod:
            "Please select a valid verification method.",

        })
      );

      return;
    }


    setFormData(
      previous => ({

        ...previous,

        verificationMethod:
          normalizedMethod,

      })
    );


    setFieldErrors(
      previous => ({

        ...previous,

        verificationMethod:
          validateVerificationMethod(
            normalizedMethod
          ),

      })
    );


    setError("");

    setSuccess("");

  };


  /* =======================================================
     LOGIN SUBMIT
  ======================================================= */

  const handleSubmit =
    async (
      event
    ) => {

      event.preventDefault();


      /*
       * Prevent duplicate requests.
       */

      if (isBusy) {
        return;
      }


      setError("");

      setSuccess("");


      /* =====================================================
         VALIDATE FORM
      ===================================================== */

      const valid =
        validateForm();


      if (!valid) {

        setError(
          "Please correct the highlighted fields."
        );

        return;
      }


      /* =====================================================
         CLEAR OLD PENDING LOGIN
      ===================================================== */

      try {

        sessionStorage.removeItem(
          PENDING_LOGIN_KEY
        );

      } catch (
        storageError
      ) {

        console.warn(
          "Unable to clear previous pending login:",
          storageError
        );

      }


      try {

        setSubmitting(true);


        /* ===================================================
           NORMALIZE FORM VALUES
        =================================================== */

        const email =
          formData.email.trim();


        const password =
          formData.password;


        const verificationMethod =
          normalizeVerificationMethod(
            formData.verificationMethod
          );


        /* ===================================================
           REQUEST BODY
        =================================================== */

        const requestBody = {

          email,

          password,

          verificationMethod,

        };


        /*
         * Never log password.
         */

        console.log(
          "Seller login request:",
          {
            email,
            verificationMethod,
          }
        );


        /* ===================================================
           BACKEND LOGIN
        =================================================== */

        const response =
          await fetch(
            LOGIN_API,
            {

              method: "POST",

              headers: {

                "Content-Type":
                  "application/json",

                Accept:
                  "application/json",

              },

              /*
               * Required because backend uses req.session.
               */

              credentials:
                "include",

              body:
                JSON.stringify(
                  requestBody
                ),

            }
          );


        /* ===================================================
           PARSE RESPONSE
        =================================================== */

        let data = null;


        try {

          data =
            await response.json();

        } catch {

          data = null;

        }


        /* ===================================================
           HTTP ERROR
        =================================================== */

        if (!response.ok) {

          const backendError =
            new Error(
              data?.message ||
              "Unable to login."
            );


          backendError.code =
            data?.code;


          backendError.status =
            response.status;


          backendError.data =
            data;


          throw backendError;

        }


        /* ===================================================
           SUCCESS CHECK
        =================================================== */

        if (
          data?.success !== true
        ) {

          const backendError =
            new Error(
              data?.message ||
              "Unable to login."
            );


          backendError.code =
            data?.code;


          backendError.data =
            data;


          throw backendError;

        }


        /* ===================================================
           LOGIN ID
        =================================================== */

        if (
          !data.loginId
        ) {

          throw new Error(
            "Login session was not created by the server."
          );

        }


        /* ===================================================
           SELLER ID
        =================================================== */

        if (
          !data.sellerId
        ) {

          throw new Error(
            "Seller ID was not received from the server."
          );

        }


        /* ===================================================
           EMAIL
        =================================================== */

        if (
          !data.email
        ) {

          throw new Error(
            "Seller email was not received from the server."
          );

        }


        /* ===================================================
           SERVER VERIFICATION METHOD
        =================================================== */

        const serverVerificationMethod =
          normalizeVerificationMethod(
            data.verificationMethod ||
            verificationMethod
          );


        if (
          !SUPPORTED_VERIFICATION_METHODS.includes(
            serverVerificationMethod
          )
        ) {

          const methodError =
            new Error(
              "The server returned an invalid verification method."
            );


          methodError.code =
            "INVALID_VERIFICATION_METHOD";


          throw methodError;

        }


        /* ===================================================
           VERIFICATION METHOD MISMATCH
        =================================================== */

        if (
          data.verificationMethod &&
          serverVerificationMethod !==
            verificationMethod
        ) {

          const mismatchError =
            new Error(
              "The selected verification method does not match the seller account."
            );


          mismatchError.code =
            "VERIFICATION_METHOD_MISMATCH";


          throw mismatchError;

        }


        /* ===================================================
           SMS / FIREBASE VALIDATION
        =================================================== */

        if (
          serverVerificationMethod === "sms"
        ) {

          if (
            data.firebasePhoneAuth !== true
          ) {

            const firebaseError =
              new Error(
                "Firebase SMS authentication was not enabled by the server."
              );


            firebaseError.code =
              "FIREBASE_SMS_NOT_ENABLED";


            throw firebaseError;

          }


          if (
            !data.firebasePhoneNumber
          ) {

            const firebaseError =
              new Error(
                "Firebase phone number was not received from the server."
              );


            firebaseError.code =
              "FIREBASE_PHONE_NUMBER_MISSING";


            throw firebaseError;

          }

        }


        /* ===================================================
           CREATE PENDING LOGIN
        =================================================== */

        const pendingLogin = {

          loginId:
            data.loginId,

          sellerId:
            data.sellerId,

          email:
            data.email,

          verificationMethod:
            serverVerificationMethod,

          otpExpiresIn:
            data.otpExpiresIn ??
            null,

          otpExpiresAt:
            data.otpExpiresAt ??
            null,

          resendCooldown:
            data.resendCooldown ??
            null,

          resendAllowedAt:
            data.resendAllowedAt ??
            null,

          maxAttempts:
            data.maxAttempts ??
            DEFAULT_MAX_ATTEMPTS,

          lockMinutes:
            data.lockMinutes ??
            DEFAULT_LOCK_MINUTES,

          firebasePhoneAuth:
            data.firebasePhoneAuth === true,

          firebasePhoneNumber:
            data.firebasePhoneNumber ||
            "",

          firebaseResendOnClient:
            data.firebaseResendOnClient === true,

          rememberMe:
            Boolean(
              formData.rememberMe
            ),

          createdAt:
            new Date().toISOString(),

        };


        /* ===================================================
           SAVE SESSION STORAGE
        =================================================== */

        try {

          sessionStorage.setItem(

            PENDING_LOGIN_KEY,

            JSON.stringify(
              pendingLogin
            )

          );

        } catch (
          storageError
        ) {

          console.error(
            "Unable to save pending seller login:",
            storageError
          );


          throw new Error(
            "Unable to create the temporary login session. Please try again."
          );

        }


        /* ===================================================
           SUCCESS MESSAGE
        =================================================== */

        let successMessage =
          "Password verified.";


        if (
          serverVerificationMethod === "sms"
        ) {

          successMessage =
            "Password verified. Continue with SMS OTP verification.";

        }


        if (
          serverVerificationMethod === "email"
        ) {

          successMessage =
            "Password verified. OTP has been sent to your email.";

        }


        if (
          serverVerificationMethod === "telegram"
        ) {

          successMessage =
            "Password verified. OTP has been sent to your Telegram.";

        }


        setSuccess(
          successMessage
        );


        /* ===================================================
           NAVIGATE TO OTP
        =================================================== */

        navigate(
          OTP_ROUTE,
          {

            replace: true,

            state: {

              from:
                location.state?.from ||
                null,

            },

          }
        );

      } catch (
        loginError
      ) {

        console.error(
          "Seller login error:",
          loginError
        );


        /* ===================================================
           NETWORK ERROR
        =================================================== */

        if (
          loginError instanceof TypeError &&
          /fetch|network|failed/i.test(
            loginError.message
          )
        ) {

          setError(
            "Unable to connect to the server. Please check your connection and try again."
          );


          try {

            sessionStorage.removeItem(
              PENDING_LOGIN_KEY
            );

          } catch {

            // Ignore storage cleanup failure.
          }


          return;
        }


        /* ===================================================
           ERROR HANDLING
        =================================================== */

        switch (
          loginError?.code
        ) {

          case "SELLER_ACCOUNT_INACTIVE":

            setError(
              loginError.message ||
              "Your seller account is inactive."
            );

            break;


          case "OTP_SEND_FAILED":

            setError(
              "Password is correct, but we could not send the OTP. Please try again."
            );

            break;


          case "EMAIL_OTP_SEND_FAILED":

            setError(
              "Password is correct, but the email OTP could not be sent."
            );

            break;


          case "TELEGRAM_OTP_SEND_FAILED":

            setError(
              "Password is correct, but the Telegram OTP could not be sent."
            );

            break;


          case "SMS_OTP_SEND_FAILED":

            setError(
              "SMS OTP could not be started. Please try again."
            );

            break;


          case "INVALID_LOGIN":

            setError(
              "Invalid seller email or password."
            );

            break;


          case "INVALID_CREDENTIALS":

            setError(
              "Invalid seller email or password."
            );

            break;


          case "INVALID_VERIFICATION_METHOD":

            setError(
              "Please select a valid verification method."
            );

            break;


          case "VERIFICATION_METHOD_MISMATCH":

            setError(
              "The selected verification method does not match your seller account."
            );

            break;


          case "FIREBASE_SMS_NOT_ENABLED":

            setError(
              "SMS verification is not available for this seller account."
            );

            break;


          case "FIREBASE_PHONE_NUMBER_MISSING":

            setError(
              "Seller phone number is not available for SMS verification."
            );

            break;


          case "OTP_RATE_LIMITED":

            setError(
              loginError.message ||
              "Too many OTP requests. Please wait and try again."
            );

            break;


          case "TOO_MANY_REQUESTS":

            setError(
              "Too many login attempts. Please wait and try again."
            );

            break;


          case "SELLER_NOT_FOUND":

            setError(
              "Invalid seller email or password."
            );

            break;


          default:

            if (
              loginError?.status === 429
            ) {

              setError(
                "Too many login attempts. Please wait and try again."
              );

            } else if (
              loginError?.status === 401
            ) {

              setError(
                "Invalid seller email or password."
              );

            } else {

              setError(
                loginError?.message ||
                "Unable to login. Please try again."
              );

            }

        }


        /* ===================================================
           REMOVE PENDING LOGIN
        =================================================== */

        try {

          sessionStorage.removeItem(
            PENDING_LOGIN_KEY
          );

        } catch (
          storageError
        ) {

          console.warn(
            "Unable to clear pending login:",
            storageError
          );

        }

      } finally {

        setSubmitting(false);

      }

    };


  /* =======================================================
     FORGOT PASSWORD
  ======================================================= */

  const handleForgotPassword =
    () => {

      if (isBusy) {
        return;
      }


      navigate(
        FORGOT_PASSWORD_ROUTE
      );

    };


  /* =======================================================
     PASSWORD TOGGLE
  ======================================================= */

  const togglePassword =
    () => {

      if (isBusy) {
        return;
      }


      setShowPassword(
        previous =>
          !previous
      );

    };


  /* =======================================================
     PAGE
  ======================================================= */

  return (

    <main
      className="seller-login-page"
    >

      {/* =================================================
          BACKGROUND
      ================================================= */}

      <div
        className="seller-login-background"
        aria-hidden="true"
      >

        <div
          className="
            seller-login-circle
            seller-login-circle-one
          "
        />

        <div
          className="
            seller-login-circle
            seller-login-circle-two
          "
        />

        <div
          className="seller-login-pattern"
        />

      </div>


      {/* =================================================
          MAIN CONTAINER
      ================================================= */}

      <section
        className="seller-login-container"
        aria-label="Seller login"
      >

        {/* =================================================
            BRAND PANEL
        ================================================= */}

        <aside
          className="seller-login-brand-panel"
        >

          <div
            className="seller-login-brand-content"
          >

            <div
              className="seller-login-logo"
            >

              <div
                className="seller-login-logo-icon"
              >

                <i
                  className="bi bi-crown-fill"
                  aria-hidden="true"
                />

              </div>


              <div
                className="seller-login-logo-text"
              >

                <strong>
                  SJR
                </strong>

                <span>
                  CROWNIA
                </span>

              </div>

            </div>


            <div
              className="seller-login-brand-heading"
            >

              <span
                className="seller-login-eyebrow"
              >
                SELLER PORTAL
              </span>


              <h1>
                Grow Your
                <br />
                Business With Us.
              </h1>


              <p>
                Manage your products, categories,
                inventory and orders from one
                powerful seller dashboard.
              </p>

            </div>


            <div
              className="seller-login-features"
            >

              <div
                className="seller-login-feature"
              >

                <div
                  className="seller-login-feature-icon"
                >

                  <i
                    className="bi bi-box-seam-fill"
                    aria-hidden="true"
                  />

                </div>


                <div>

                  <strong>
                    Product Management
                  </strong>

                  <span>
                    Add and manage your products easily.
                  </span>

                </div>

              </div>


              <div
                className="seller-login-feature"
              >

                <div
                  className="seller-login-feature-icon"
                >

                  <i
                    className="bi bi-diagram-3-fill"
                    aria-hidden="true"
                  />

                </div>


                <div>

                  <strong>
                    Category System
                  </strong>

                  <span>
                    Organize your complete product hierarchy.
                  </span>

                </div>

              </div>


              <div
                className="seller-login-feature"
              >

                <div
                  className="seller-login-feature-icon"
                >

                  <i
                    className="bi bi-graph-up-arrow"
                    aria-hidden="true"
                  />

                </div>


                <div>

                  <strong>
                    Business Dashboard
                  </strong>

                  <span>
                    Track your seller activity in one place.
                  </span>

                </div>

              </div>

            </div>


            <div
              className="seller-login-brand-footer"
            >

              <span>
                © {new Date().getFullYear()} SJR CROWNIA
              </span>

              <span>
                Seller Portal
              </span>

            </div>

          </div>

        </aside>


        {/* =================================================
            FORM PANEL
        ================================================= */}

        <div
          className="seller-login-form-panel"
        >

          <div
            className="seller-login-form-wrapper"
          >

            {/* =================================================
                MOBILE BRAND
            ================================================= */}

            <div
              className="seller-login-mobile-brand"
            >

              <div
                className="seller-login-mobile-logo"
              >

                <i
                  className="bi bi-crown-fill"
                  aria-hidden="true"
                />

              </div>


              <div>

                <strong>
                  SJR CROWNIA
                </strong>

                <span>
                  SELLER PORTAL
                </span>

              </div>

            </div>


            {/* =================================================
                HEADER
            ================================================= */}

            <header
              className="seller-login-form-header"
            >

              <div
                className="seller-login-welcome-icon"
              >

                <i
                  className="bi bi-person-badge-fill"
                  aria-hidden="true"
                />

              </div>


              <div>

                <span>
                  WELCOME BACK
                </span>

                <h2>
                  Seller Login
                </h2>

                <p>
                  Sign in to access your seller dashboard.
                </p>

              </div>

            </header>


            {/* =================================================
                ERROR ALERT
            ================================================= */}

            {error && (

              <div
                className="
                  seller-login-alert
                  seller-login-alert-error
                "
                role="alert"
                aria-live="assertive"
              >

                <i
                  className="bi bi-exclamation-triangle-fill"
                  aria-hidden="true"
                />


                <span>
                  {error}
                </span>


                <button
                  type="button"
                  onClick={() =>
                    setError("")
                  }
                  aria-label="Close error message"
                >

                  <i
                    className="bi bi-x"
                    aria-hidden="true"
                  />

                </button>

              </div>

            )}


            {/* =================================================
                SUCCESS ALERT
            ================================================= */}

            {success && (

              <div
                className="
                  seller-login-alert
                  seller-login-alert-success
                "
                role="status"
                aria-live="polite"
              >

                <i
                  className="bi bi-check-circle-fill"
                  aria-hidden="true"
                />


                <span>
                  {success}
                </span>

              </div>

            )}


            {/* =================================================
                FORM
            ================================================= */}

            <form
              className="seller-login-form"
              onSubmit={handleSubmit}
              noValidate
            >

              {/* =================================================
                  EMAIL
              ================================================= */}

              <div
                className={`
                  seller-login-field
                  ${
                    fieldErrors.email
                      ? "has-error"
                      : ""
                  }
                `}
              >

                <div
                  className="seller-login-label-row"
                >

                  <label
                    htmlFor="seller-login-email"
                  >

                    Email Address

                    <span
                      className="required-mark"
                      aria-hidden="true"
                    >
                      *
                    </span>

                  </label>


                  <small>
                    Required (*)
                  </small>

                </div>


                <div
                  className="seller-login-input-wrapper"
                >

                  <i
                    className="bi bi-envelope-fill"
                    aria-hidden="true"
                  />


                  <input
                    id="seller-login-email"
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    placeholder="Enter your seller email"
                    autoComplete="email"
                    inputMode="email"
                    maxLength={EMAIL_MAX_LENGTH}
                    disabled={isBusy}
                    required
                    aria-required="true"
                    aria-invalid={
                      Boolean(
                        fieldErrors.email
                      )
                    }
                    aria-describedby={
                      fieldErrors.email
                        ? "seller-email-error"
                        : "seller-email-help"
                    }
                    spellCheck={false}
                  />

                </div>


                <div
                  id="seller-email-help"
                  className="seller-login-field-help"
                >

                  <span>
                    Enter a valid seller email address.
                  </span>

                  <span>
                    {formData.email.length}/
                    {EMAIL_MAX_LENGTH}
                  </span>

                </div>


                {fieldErrors.email && (

                  <div
                    id="seller-email-error"
                    className="seller-login-field-error"
                    role="alert"
                  >

                    <i
                      className="bi bi-exclamation-circle-fill"
                      aria-hidden="true"
                    />

                    <span>
                      {fieldErrors.email}
                    </span>

                  </div>

                )}

              </div>


              {/* =================================================
                  PASSWORD
              ================================================= */}

              <div
                className={`
                  seller-login-field
                  ${
                    fieldErrors.password
                      ? "has-error"
                      : ""
                  }
                `}
              >

                <div
                  className="seller-login-label-row"
                >

                  <label
                    htmlFor="seller-login-password"
                  >

                    Password

                    <span
                      className="required-mark"
                      aria-hidden="true"
                    >
                      *
                    </span>

                  </label>


                  <button
                    type="button"
                    className="seller-login-forgot-button"
                    onClick={
                      handleForgotPassword
                    }
                    disabled={isBusy}
                  >
                    Forgot Password?
                  </button>

                </div>


                <div
                  className="seller-login-input-wrapper"
                >

                  <i
                    className="bi bi-lock-fill"
                    aria-hidden="true"
                  />


                  <input
                    id="seller-login-password"
                    type={
                      showPassword
                        ? "text"
                        : "password"
                    }
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    minLength={PASSWORD_MIN_LENGTH}
                    maxLength={PASSWORD_MAX_LENGTH}
                    disabled={isBusy}
                    required
                    aria-required="true"
                    aria-invalid={
                      Boolean(
                        fieldErrors.password
                      )
                    }
                    aria-describedby={
                      fieldErrors.password
                        ? "seller-password-error"
                        : "seller-password-help"
                    }
                  />


                  <button
                    type="button"
                    className="seller-login-password-toggle"
                    onClick={togglePassword}
                    disabled={isBusy}
                    aria-label={
                      showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                  >

                    <i
                      className={
                        showPassword
                          ? "bi bi-eye-slash-fill"
                          : "bi bi-eye-fill"
                      }
                      aria-hidden="true"
                    />

                  </button>

                </div>


                <div
                  id="seller-password-help"
                  className="seller-login-field-help"
                >

                  <span>
                    Minimum {PASSWORD_MIN_LENGTH} characters
                  </span>

                  <span>
                    {formData.password.length}/
                    {PASSWORD_MAX_LENGTH}
                  </span>

                </div>


                {fieldErrors.password && (

                  <div
                    id="seller-password-error"
                    className="seller-login-field-error"
                    role="alert"
                  >

                    <i
                      className="bi bi-exclamation-circle-fill"
                      aria-hidden="true"
                    />

                    <span>
                      {fieldErrors.password}
                    </span>

                  </div>

                )}

              </div>


              {/* =================================================
                  VERIFICATION METHOD
              ================================================= */}

              <div
                className={`
                  seller-login-field
                  ${
                    fieldErrors.verificationMethod
                      ? "has-error"
                      : ""
                  }
                `}
              >

                <div
                  className="seller-login-label-row"
                >

                  <label
                    htmlFor="seller-login-verification"
                  >

                    Verification Method

                    <span
                      className="required-mark"
                      aria-hidden="true"
                    >
                      *
                    </span>

                  </label>


                  <small>
                    Required (*)
                  </small>

                </div>


                <div
                  id="seller-login-verification"
                  className="seller-login-verification-methods"
                  role="radiogroup"
                  aria-label="Verification method"
                  aria-required="true"
                  aria-invalid={
                    Boolean(
                      fieldErrors.verificationMethod
                    )
                  }
                >

                  {VERIFICATION_METHODS.map(
                    method => {

                      const selected =
                        formData.verificationMethod ===
                        method.value;


                      return (

                        <button
                          key={
                            method.value
                          }
                          type="button"
                          className={`
                            seller-login-verification-option
                            ${
                              selected
                                ? "active"
                                : ""
                            }
                          `}
                          onClick={() =>
                            handleVerificationMethodChange(
                              method.value
                            )
                          }
                          disabled={isBusy}
                          role="radio"
                          aria-checked={
                            selected
                          }
                          aria-label={
                            `${method.label}: ${method.description}`
                          }
                        >

                          <span
                            className="seller-login-verification-icon"
                          >

                            <i
                              className={`bi ${method.icon}`}
                              aria-hidden="true"
                            />

                          </span>


                          <span
                            className="seller-login-verification-content"
                          >

                            <strong>
                              {method.label}
                            </strong>

                            <small>
                              {method.description}
                            </small>

                          </span>


                          <span
                            className="seller-login-verification-check"
                            aria-hidden="true"
                          >

                            <i
                              className="bi bi-check-circle-fill"
                            />

                          </span>

                        </button>

                      );

                    }
                  )}

                </div>


                <div
                  className="seller-login-field-help"
                >

                  <span>
                    Select where you want to receive your login OTP.
                  </span>

                </div>


                {fieldErrors.verificationMethod && (

                  <div
                    className="seller-login-field-error"
                    role="alert"
                  >

                    <i
                      className="bi bi-exclamation-circle-fill"
                      aria-hidden="true"
                    />

                    <span>
                      {
                        fieldErrors
                          .verificationMethod
                      }
                    </span>

                  </div>

                )}

              </div>


              {/* =================================================
                  REMEMBER ME
              ================================================= */}

              <div
                className="seller-login-options"
              >

                <label
                  className="seller-login-checkbox"
                >

                  <input
                    type="checkbox"
                    name="rememberMe"
                    checked={
                      formData.rememberMe
                    }
                    onChange={handleChange}
                    disabled={isBusy}
                  />


                  <span
                    className="seller-login-checkbox-mark"
                    aria-hidden="true"
                  >

                    <i
                      className="bi bi-check"
                    />

                  </span>


                  <span>
                    Remember me
                  </span>

                </label>

              </div>


              {/* =================================================
                  SUBMIT BUTTON
              ================================================= */}

              <button
                type="submit"
                className="seller-login-submit"
                disabled={isBusy}
                aria-disabled={isBusy}
              >

                {isBusy ? (

                  <>

                    <span
                      className="seller-login-spinner"
                      aria-hidden="true"
                    />

                    <span>
                      Sending OTP...
                    </span>

                  </>

                ) : (

                  <>

                    <span>
                      Continue
                    </span>

                    <i
                      className="bi bi-arrow-right"
                      aria-hidden="true"
                    />

                  </>

                )}

              </button>

            </form>


            {/* =================================================
                REGISTER
            ================================================= */}

            <div
              className="seller-login-register"
            >

              <span>
                Don't have a seller account?
              </span>


              <Link
                to={REGISTER_ROUTE}
              >

                Create Seller Account

                <i
                  className="bi bi-arrow-up-right"
                  aria-hidden="true"
                />

              </Link>

            </div>


            {/* =================================================
                SECURITY
            ================================================= */}

            <div
              className="seller-login-security"
            >

              <div
                className="seller-login-security-icon"
              >

                <i
                  className="bi bi-shield-lock-fill"
                  aria-hidden="true"
                />

              </div>


              <div>

                <strong>
                  Secure Seller Access
                </strong>

                <span>
                  Password verification is followed by OTP verification.
                </span>

              </div>

            </div>


            {/* =================================================
                BACK TO STORE
            ================================================= */}

            <Link
              to="/"
              className="seller-login-home-link"
            >

              <i
                className="bi bi-arrow-left"
                aria-hidden="true"
              />

              Back to Store

            </Link>

          </div>

        </div>

      </section>

    </main>

  );

};


export default SellerLogin;
