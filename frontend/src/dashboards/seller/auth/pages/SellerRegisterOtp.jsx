import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Link,
  useNavigate,
} from "react-router-dom";

import "bootstrap-icons/font/bootstrap-icons.css";

import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
} from "firebase/auth";

import {
  firebaseAuth,
} from "../../../../config/firebase";

import {
  useSeller,
} from "../../../../contexts/seller/SellerContext";

import "../../../../styles/seller/auth/SellerRegisterOtp.css";


/* =========================================================
   SJR CROWNIA
   SELLER REGISTRATION OTP

   VERIFICATION METHODS

   EMAIL
      ↓
   Backend OTP
      ↓
   POST /api/seller/verify-otp
      ↓
   POST /api/seller/register


   TELEGRAM
      ↓
   Backend Telegram OTP
      ↓
   POST /api/seller/verify-otp
      ↓
   POST /api/seller/register


   SMS
      ↓
   Firebase Phone Authentication
      ↓
   Firebase SMS OTP
      ↓
   Firebase confirms OTP
      ↓
   Firebase ID Token
      ↓
   POST /api/seller/verify-firebase-phone
      ↓
   POST /api/seller/register


   SECURITY

   sessionStorage MUST NOT contain:

   ❌ password
   ❌ confirmPassword
   ❌ OTP
   ❌ Firebase private key

   Firebase ID token is sent directly to backend.
========================================================= */


/* =========================================================
   CONSTANTS
========================================================= */

const SELLER_PENDING_REGISTRATION_KEY =
  "sjr_crownia_seller_pending_registration";


const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000";


const OTP_LENGTH = 6;


/*
   Backend OTP validity.

   Used only for Email / Telegram.
*/

const DEFAULT_OTP_VALIDITY_SECONDS =
  10 * 60;


/*
   Backend resend cooldown.

   Used only for Email / Telegram.
*/

const DEFAULT_RESEND_SECONDS =
  60;


/*
   Firebase SMS resend cooldown.

   Firebase also has its own abuse protection.
*/

const FIREBASE_SMS_RESEND_SECONDS =
  60;


/* =========================================================
   FIREBASE ERROR HELPER
========================================================= */

const getFirebaseErrorMessage = (
  error
) => {

  const code =
    error?.code || "";


  switch (code) {

    case "auth/invalid-verification-code":
      return "The verification code is incorrect. Please check and try again.";

    case "auth/code-expired":
      return "This verification code has expired. Please request a new code.";

    case "auth/too-many-requests":
      return "Too many attempts were made. Please wait a while before trying again.";

    case "auth/quota-exceeded":
      return "SMS verification limit has been reached. Please try again later.";

    case "auth/invalid-phone-number":
      return "The mobile number is invalid. Please check your registration details.";

    case "auth/missing-phone-number":
      return "Mobile number is missing.";

    case "auth/captcha-check-failed":
      return "Security verification failed. Please try again.";

    case "auth/network-request-failed":
      return "Network error. Please check your internet connection and try again.";

    case "auth/invalid-app-credential":
      return "Firebase security verification failed. Please try sending the code again.";

    case "auth/session-expired":
      return "The verification session has expired. Please request a new code.";

    default:
      return (
        error?.message ||
        "Unable to complete Firebase SMS verification."
      );

  }

};


/* =========================================================
   COMPONENT
========================================================= */

const SellerRegisterOtp = () => {

  const navigate = useNavigate();


  /* =======================================================
     SELLER CONTEXT
  ======================================================= */

  const {
    seller,
    loading,
  } = useSeller();


  /* =======================================================
     PENDING REGISTRATION
  ======================================================= */

  const [
    pendingRegistration,
    setPendingRegistration,
  ] = useState(null);


  const [
    pageChecking,
    setPageChecking,
  ] = useState(true);


  /* =======================================================
     OTP
  ======================================================= */

  const [
    otp,
    setOtp,
  ] = useState("");


  /* =======================================================
     API STATES
  ======================================================= */

  const [
    verifying,
    setVerifying,
  ] = useState(false);


  const [
    sending,
    setSending,
  ] = useState(false);


  const [
    creatingAccount,
    setCreatingAccount,
  ] = useState(false);


  /* =======================================================
     UI STATES
  ======================================================= */

  const [
    otpError,
    setOtpError,
  ] = useState("");


  const [
    otpSuccess,
    setOtpSuccess,
  ] = useState("");


  const [
    registrationComplete,
    setRegistrationComplete,
  ] = useState(false);


  const [
    showRegistrationSummary,
    setShowRegistrationSummary,
  ] = useState(true);


  /* =======================================================
     FIREBASE SMS STATES
  ======================================================= */

  const [
    smsModalOpen,
    setSmsModalOpen,
  ] = useState(false);


  const [
    smsOtp,
    setSmsOtp,
  ] = useState("");


  const [
    smsVerifying,
    setSmsVerifying,
  ] = useState(false);


  const [
    smsError,
    setSmsError,
  ] = useState("");


  const [
    smsSuccess,
    setSmsSuccess,
  ] = useState("");


  const [
    smsResendSeconds,
    setSmsResendSeconds,
  ] = useState(0);


  /* =======================================================
     FIREBASE REFS
  ======================================================= */

  const recaptchaVerifierRef =
    useRef(null);


  const recaptchaContainerRef =
    useRef(null);


  const smsConfirmationResultRef =
    useRef(null);


  /* =======================================================
     OTP EXPIRY TIMER
  ======================================================= */

  const [
    otpSeconds,
    setOtpSeconds,
  ] = useState(
    DEFAULT_OTP_VALIDITY_SECONDS
  );


  /* =======================================================
     RESEND TIMER
  ======================================================= */

  const [
    resendSeconds,
    setResendSeconds,
  ] = useState(
    DEFAULT_RESEND_SECONDS
  );


  /* =======================================================
     RESPONSE HELPER
  ======================================================= */

  const parseResponse = async (
    response
  ) => {

    let data = null;


    try {

      data =
        await response.json();

    } catch {

      data = null;

    }


    if (!response.ok) {

      const apiError =
        new Error(
          data?.message ||
          data?.error ||
          "Something went wrong."
        );


      apiError.code =
        data?.code;

      apiError.field =
        data?.field;

      apiError.cooldownSeconds =
        data?.cooldownSeconds;

      apiError.otpExpiresAt =
        data?.otpExpiresAt;

      apiError.resendAllowedAt =
        data?.resendAllowedAt;


      throw apiError;

    }


    if (
      data?.success === false
    ) {

      const apiError =
        new Error(
          data?.message ||
          data?.error ||
          "Request was unsuccessful."
        );


      apiError.code =
        data?.code;

      apiError.field =
        data?.field;

      apiError.cooldownSeconds =
        data?.cooldownSeconds;

      apiError.otpExpiresAt =
        data?.otpExpiresAt;

      apiError.resendAllowedAt =
        data?.resendAllowedAt;


      throw apiError;

    }


    return data || {};

  };


  /* =======================================================
     CALCULATE SECONDS FROM DATE
  ======================================================= */

  const calculateSeconds = (
    dateValue,
    fallback
  ) => {

    if (!dateValue) {

      return fallback;

    }


    const target =
      new Date(
        dateValue
      ).getTime();


    if (
      Number.isNaN(target)
    ) {

      return fallback;

    }


    return Math.max(
      0,
      Math.ceil(
        (
          target -
          Date.now()
        ) / 1000
      )
    );

  };


  /* =======================================================
     UPDATE SESSION REGISTRATION
  ======================================================= */

  const updatePendingRegistration =
    useCallback(
      (updates) => {

        setPendingRegistration(
          previous => {

            if (!previous) {

              return previous;

            }


            const updated = {
              ...previous,
              ...updates,
            };


            sessionStorage.setItem(
              SELLER_PENDING_REGISTRATION_KEY,
              JSON.stringify(updated)
            );


            return updated;

          }
        );

      },
      []
    );


  /* =======================================================
     LOAD PENDING REGISTRATION
  ======================================================= */

  useEffect(() => {

    let cancelled = false;


    const loadPendingRegistration = () => {

      try {

        const saved =
          sessionStorage.getItem(
            SELLER_PENDING_REGISTRATION_KEY
          );


        /* =================================================
           NO REGISTRATION
        ================================================= */

        if (!saved) {

          navigate(
            "/seller/register",
            {
              replace: true,
            }
          );

          return;

        }


        const parsed =
          JSON.parse(saved);


        /* =================================================
           VALIDATION
        ================================================= */

        if (
          !parsed ||
          !parsed.registrationId ||
          !parsed.email ||
          !parsed.phone ||
          !parsed.verificationMethod
        ) {

          sessionStorage.removeItem(
            SELLER_PENDING_REGISTRATION_KEY
          );


          navigate(
            "/seller/register",
            {
              replace: true,
            }
          );

          return;

        }


        /* =================================================
           OTP EXPIRATION

           Only required for Email / Telegram.

           Firebase SMS has its own code expiration.
        ================================================= */

        if (
          parsed.verificationMethod !== "sms"
        ) {

          const calculatedOtpSeconds =
            calculateSeconds(
              parsed.otpExpiresAt,
              DEFAULT_OTP_VALIDITY_SECONDS
            );


          if (
            calculatedOtpSeconds <= 0 &&
            parsed.otpExpiresAt
          ) {

            sessionStorage.removeItem(
              SELLER_PENDING_REGISTRATION_KEY
            );


            navigate(
              "/seller/register",
              {
                replace: true,

                state: {
                  otpExpired: true,
                },

              }
            );

            return;

          }


          if (!cancelled) {

            setOtpSeconds(
              calculatedOtpSeconds
            );


            setResendSeconds(
              calculateSeconds(
                parsed.resendAllowedAt,
                DEFAULT_RESEND_SECONDS
              )
            );

          }

        }


        if (!cancelled) {

          setPendingRegistration(
            parsed
          );

        }

      } catch (
        storageError
      ) {

        console.error(
          "Seller pending registration error:",
          storageError
        );


        sessionStorage.removeItem(
          SELLER_PENDING_REGISTRATION_KEY
        );


        navigate(
          "/seller/register",
          {
            replace: true,
          }
        );

      } finally {

        if (!cancelled) {

          setPageChecking(false);

        }

      }

    };


    loadPendingRegistration();


    return () => {

      cancelled = true;

    };

  }, [
    navigate,
  ]);


  /* =======================================================
     ALREADY LOGGED IN
  ======================================================= */

  useEffect(() => {

    if (
      loading ||
      pageChecking
    ) {

      return;

    }


    if (seller) {

      navigate(
        "/seller/dashboard",
        {
          replace: true,
        }
      );

    }

  }, [
    seller,
    loading,
    pageChecking,
    navigate,
  ]);


  /* =======================================================
     OTP COUNTDOWN
  ======================================================= */

  useEffect(() => {

    if (
      pendingRegistration?.verificationMethod ===
      "sms"
    ) {

      return;

    }


    if (
      otpSeconds <= 0
    ) {

      return;

    }


    const timer =
      window.setInterval(() => {

        setOtpSeconds(
          previous =>
            previous > 0
              ? previous - 1
              : 0
        );

      }, 1000);


    return () => {

      window.clearInterval(
        timer
      );

    };

  }, [
    otpSeconds,
    pendingRegistration,
  ]);


  /* =======================================================
     RESEND COUNTDOWN
  ======================================================= */

  useEffect(() => {

    if (
      pendingRegistration?.verificationMethod ===
      "sms"
    ) {

      return;

    }


    if (
      resendSeconds <= 0
    ) {

      return;

    }


    const timer =
      window.setInterval(() => {

        setResendSeconds(
          previous =>
            previous > 0
              ? previous - 1
              : 0
        );

      }, 1000);


    return () => {

      window.clearInterval(
        timer
      );

    };

  }, [
    resendSeconds,
    pendingRegistration,
  ]);


  /* =======================================================
     FIREBASE SMS RESEND COUNTDOWN
  ======================================================= */

  useEffect(() => {

    if (
      smsResendSeconds <= 0
    ) {

      return;

    }


    const timer =
      window.setInterval(() => {

        setSmsResendSeconds(
          previous =>
            previous > 0
              ? previous - 1
              : 0
        );

      }, 1000);


    return () => {

      window.clearInterval(
        timer
      );

    };

  }, [
    smsResendSeconds,
  ]);


  /* =======================================================
     CLEANUP FIREBASE RECAPTCHA
  ======================================================= */

  useEffect(() => {

    return () => {

      try {

        if (
          recaptchaVerifierRef.current
        ) {

          recaptchaVerifierRef.current.clear();

        }

      } catch (
        error
      ) {

        console.warn(
          "Firebase reCAPTCHA cleanup error:",
          error
        );

      }


      recaptchaVerifierRef.current =
        null;


      smsConfirmationResultRef.current =
        null;

    };

  }, []);


  /* =======================================================
     FORMAT TIME
  ======================================================= */

  const formatTime = (
    totalSeconds
  ) => {

    const minutes =
      Math.floor(
        totalSeconds / 60
      );


    const seconds =
      totalSeconds % 60;


    return `${String(
      minutes
    ).padStart(
      2,
      "0"
    )}:${String(
      seconds
    ).padStart(
      2,
      "0"
    )}`;

  };


  /* =======================================================
     OTP EXPIRED
  ======================================================= */

  const otpExpired =
    pendingRegistration?.verificationMethod !==
      "sms" &&
    otpSeconds <= 0;


  /* =======================================================
     OTP TIMER PERCENTAGE
  ======================================================= */

  const otpTimerPercentage =
    Math.min(
      100,
      Math.max(
        0,
        (
          otpSeconds /
          DEFAULT_OTP_VALIDITY_SECONDS
        ) * 100
      )
    );


  /* =======================================================
     DESTINATION
  ======================================================= */

  const destination = useMemo(() => {

    if (
      !pendingRegistration
    ) {

      return "";

    }


    if (
      pendingRegistration.verificationMethod ===
      "email"
    ) {

      return pendingRegistration.email;

    }


    if (
      pendingRegistration.verificationMethod ===
      "telegram" &&
      pendingRegistration.telegramChatId
    ) {

      return `Telegram Chat ID ${pendingRegistration.telegramChatId}`;

    }


    if (
      pendingRegistration.phone
    ) {

      return `+91 ${pendingRegistration.phone}`;

    }


    return "";

  }, [
    pendingRegistration,
  ]);


  /* =======================================================
     VERIFICATION LABEL
  ======================================================= */

  const verificationLabel = useMemo(() => {

    const labels = {

      email: "Email",

      sms: "SMS",

      telegram: "Telegram",

    };


    return (
      labels[
        pendingRegistration?.verificationMethod
      ] ||
      "Verification"
    );

  }, [
    pendingRegistration,
  ]);


  /* =======================================================
     VERIFICATION ICON
  ======================================================= */

  const verificationIcon = useMemo(() => {

    const icons = {

      email:
        "bi bi-envelope-fill",

      sms:
        "bi bi-chat-left-text-fill",

      telegram:
        "bi bi-telegram",

    };


    return (
      icons[
        pendingRegistration?.verificationMethod
      ] ||
      "bi bi-shield-check"
    );

  }, [
    pendingRegistration,
  ]);


  /* =======================================================
     MASK PHONE
  ======================================================= */

  const maskedPhone = useMemo(() => {

    const phone =
      String(
        pendingRegistration?.phone ||
        ""
      );


    if (
      phone.length < 4
    ) {

      return `+91 ${phone}`;

    }


    return `+91 ••••••${phone.slice(-4)}`;

  }, [
    pendingRegistration,
  ]);


  /* =======================================================
     OTP CHANGE
  ======================================================= */

  const handleOtpChange = (
    event
  ) => {

    const value =
      event.target.value
        .replace(
          /[^0-9]/g,
          ""
        )
        .slice(
          0,
          OTP_LENGTH
        );


    setOtp(value);

    setOtpError("");

    setOtpSuccess("");

  };


  /* =======================================================
     CREATE SELLER ACCOUNT
  ======================================================= */

  const createSellerAccount =
    async () => {

      if (
        !pendingRegistration
      ) {

        return;

      }


      try {

        setCreatingAccount(true);

        setOtpError("");


        /* =================================================
           ONLY REGISTRATION ID

           Backend retrieves verified registration.
        ================================================= */

        const response =
          await fetch(
            `${API_BASE_URL}/api/seller/register`,
            {

              method: "POST",

              headers: {

                "Content-Type":
                  "application/json",

                Accept:
                  "application/json",

              },

              credentials: "include",

              body:
                JSON.stringify({

                  registrationId:
                    pendingRegistration.registrationId,

                }),

            }
          );


        const data =
          await parseResponse(
            response
          );


        setRegistrationComplete(
          true
        );


        setOtpSuccess(
          data?.message ||
          "Seller account created successfully."
        );


        sessionStorage.removeItem(
          SELLER_PENDING_REGISTRATION_KEY
        );


        window.setTimeout(() => {

          navigate(
            "/seller/login",
            {
              replace: true,

              state: {

                registered: true,

                email:
                  pendingRegistration.email,

              },

            }
          );

        }, 1500);

      } catch (
        registerError
      ) {

        console.error(
          "Seller account creation error:",
          registerError
        );


        setOtpError(
          registerError?.message ||
          "Verification succeeded, but the seller account could not be created."
        );

      } finally {

        setCreatingAccount(false);

      }

    };


  /* =======================================================
     VERIFY EMAIL / TELEGRAM OTP
  ======================================================= */

  const handleVerifyOtp =
    async () => {

      setOtpError("");

      setOtpSuccess("");


      if (
        !pendingRegistration
      ) {

        navigate(
          "/seller/register",
          {
            replace: true,
          }
        );

        return;

      }


      /*
         SMS does NOT use this handler.
      */

      if (
        pendingRegistration.verificationMethod ===
        "sms"
      ) {

        return;

      }


      if (
        otpExpired
      ) {

        setOtpError(
          "This verification code has expired. Please request a new code."
        );

        return;

      }


      if (
        otp.length !== OTP_LENGTH
      ) {

        setOtpError(
          "Please enter the 6-digit verification code."
        );

        return;

      }


      if (
        !pendingRegistration.registrationId
      ) {

        setOtpError(
          "Your registration session has expired. Please register again."
        );

        return;

      }


      if (
        !pendingRegistration.email
      ) {

        setOtpError(
          "Registration email is missing. Please register again."
        );

        return;

      }


      if (
        !pendingRegistration.phone
      ) {

        setOtpError(
          "Registration phone number is missing. Please register again."
        );

        return;

      }


      try {

        setVerifying(true);


        /* =================================================
           EMAIL / TELEGRAM BACKEND PAYLOAD
        ================================================= */

        const requestBody = {

          registrationId:
            pendingRegistration.registrationId,

          email:
            pendingRegistration.email,

          phone:
            pendingRegistration.phone,

          otp,

          verificationMethod:
            pendingRegistration.verificationMethod,

          ...(pendingRegistration.verificationMethod ===
            "telegram"
            ? {
              telegramChatId:
                pendingRegistration.telegramChatId,
            }
            : {}),

        };


        console.log(
          "VERIFY OTP REQUEST:",
          requestBody
        );


        const response =
          await fetch(
            `${API_BASE_URL}/api/seller/verify-otp`,
            {

              method: "POST",

              headers: {

                "Content-Type":
                  "application/json",

                Accept:
                  "application/json",

              },

              credentials: "include",

              body:
                JSON.stringify(
                  requestBody
                ),

            }
          );


        const data =
          await parseResponse(
            response
          );


        console.log(
          "VERIFY OTP RESPONSE:",
          data
        );


        setOtpSuccess(
          data?.message ||
          "OTP verified successfully."
        );


        /*
           OTP verified.

           Create seller.
        */

        await createSellerAccount();

      } catch (
        verifyError
      ) {

        console.error(
          "Seller OTP verification error:",
          verifyError
        );


        if (
          verifyError?.code ===
          "OTP_EXPIRED"
        ) {

          setOtpSeconds(0);

        }


        setOtpError(
          verifyError?.message ||
          "Unable to verify the verification code."
        );

      } finally {

        setVerifying(false);

      }

    };


  /* =======================================================
     CREATE FIREBASE RECAPTCHA
  ======================================================= */

  const createRecaptchaVerifier =
    useCallback(
      () => {

        if (
          recaptchaVerifierRef.current
        ) {

          return recaptchaVerifierRef.current;

        }


        if (
          !recaptchaContainerRef.current
        ) {

          throw new Error(
            "Firebase security verification could not be initialized."
          );

        }


        const verifier =
          new RecaptchaVerifier(
            firebaseAuth,
            recaptchaContainerRef.current,
            {

              size: "invisible",

              callback: () => {

                console.log(
                  "Firebase reCAPTCHA verified."
                );

              },

              "expired-callback": () => {

                console.warn(
                  "Firebase reCAPTCHA expired."
                );

              },

            }
          );


        recaptchaVerifierRef.current =
          verifier;


        return verifier;

      },
      []
    );


  /* =======================================================
     SEND FIREBASE SMS
  ======================================================= */

  const handleSendFirebaseSms =
    async () => {

      if (
        !pendingRegistration
      ) {

        return;

      }


      if (
        pendingRegistration.verificationMethod !==
        "sms"
      ) {

        return;

      }


      if (
        sending ||
        smsVerifying ||
        creatingAccount
      ) {

        return;

      }


      try {

        setSending(true);

        setOtpError("");

        setSmsError("");

        setSmsSuccess("");


        const phone =
          String(
            pendingRegistration.phone ||
            ""
          ).replace(
            /\D/g,
            ""
          );


        if (
          !/^[6-9]\d{9}$/.test(phone)
        ) {

          throw new Error(
            "The registered Indian mobile number is invalid."
          );

        }


        const appVerifier =
          createRecaptchaVerifier();


        const confirmationResult =
          await signInWithPhoneNumber(
            firebaseAuth,
            `+91${phone}`,
            appVerifier
          );


        smsConfirmationResultRef.current =
          confirmationResult;


        setSmsOtp("");

        setSmsError("");

        setSmsSuccess(
          `A verification code has been sent to ${maskedPhone}.`
        );


        setSmsResendSeconds(
          FIREBASE_SMS_RESEND_SECONDS
        );


        setSmsModalOpen(
          true
        );

      } catch (
        error
      ) {

        console.error(
          "Firebase SMS send error:",
          error
        );


        setSmsError(
          getFirebaseErrorMessage(
            error
          )
        );


        /*
           If reCAPTCHA failed,
           clear it so a new one can be created.
        */

        if (
          error?.code ===
            "auth/captcha-check-failed" ||
          error?.code ===
            "auth/invalid-app-credential"
        ) {

          try {

            recaptchaVerifierRef.current?.clear();

          } catch {

            // Ignore cleanup error.

          }


          recaptchaVerifierRef.current =
            null;

        }

      } finally {

        setSending(false);

      }

    };


  /* =======================================================
     VERIFY FIREBASE SMS OTP
  ======================================================= */

  const handleVerifyFirebaseSms =
    async () => {

      setSmsError("");

      setSmsSuccess("");


      if (
        !pendingRegistration
      ) {

        return;

      }


      if (
        !pendingRegistration.registrationId
      ) {

        setSmsError(
          "Your registration session has expired. Please register again."
        );

        return;

      }


      if (
        smsOtp.length !== OTP_LENGTH
      ) {

        setSmsError(
          "Please enter the 6-digit verification code."
        );

        return;

      }


      const confirmationResult =
        smsConfirmationResultRef.current;


      if (
        !confirmationResult
      ) {

        setSmsError(
          "Your SMS verification session has expired. Please request a new code."
        );

        return;

      }


      let firebaseVerificationSucceeded =
        false;


      try {

        setSmsVerifying(true);


        /* =================================================
           STEP 1

           Firebase verifies SMS OTP.
        ================================================= */

        const credential =
          await confirmationResult.confirm(
            smsOtp
          );


        if (
          !credential?.user
        ) {

          throw new Error(
            "Firebase could not verify the mobile number."
          );

        }


        firebaseVerificationSucceeded =
          true;


        /* =================================================
           STEP 2

           Get Firebase ID token.
        ================================================= */

        const firebaseIdToken =
          await credential.user.getIdToken(
            true
          );


        if (
          !firebaseIdToken
        ) {

          throw new Error(
            "Firebase did not return an authentication token."
          );

        }


        console.log(
          "Firebase phone verification successful."
        );


        /* =================================================
           STEP 3

           Send ID TOKEN to backend.

           NEVER send the OTP.
        ================================================= */

        const response =
          await fetch(
            `${API_BASE_URL}/api/seller/verify-firebase-phone`,
            {

              method: "POST",

              headers: {

                "Content-Type":
                  "application/json",

                Accept:
                  "application/json",

              },

              credentials: "include",

              body:
                JSON.stringify({

                  registrationId:
                    pendingRegistration.registrationId,

                  firebaseIdToken,

                }),

            }
          );


        const data =
          await parseResponse(
            response
          );


        console.log(
          "FIREBASE PHONE VERIFICATION RESPONSE:",
          data
        );


        /* =================================================
           STEP 4

           Mark registration as Firebase verified
           in sessionStorage.

           No OTP is stored.
        ================================================= */

        updatePendingRegistration({

          firebasePhoneVerified:
            true,

          firebasePhoneVerifiedAt:
            new Date().toISOString(),

        });


        setSmsSuccess(
          data?.message ||
          "Mobile number verified successfully."
        );


        setOtpSuccess(
          data?.message ||
          "Mobile number verified successfully."
        );


        /*
           Firebase is used only for phone verification.

           Sign the temporary Firebase user out
           after backend verification.
        */

        await signOut(
          firebaseAuth
        ).catch(
          signOutError => {

            console.warn(
              "Firebase sign-out warning:",
              signOutError
            );

          }
        );


        smsConfirmationResultRef.current =
          null;


        /*
           SMS verification is complete.

           Create the seller account using
           the existing registration flow.
        */

        setSmsModalOpen(
          false
        );


        await createSellerAccount();

      } catch (
        error
      ) {

        console.error(
          "Firebase SMS verification error:",
          error
        );


        /*
           Invalid OTP should NOT destroy
           the Firebase confirmation session.

           User can enter the code again.
        */

        if (
          error?.code ===
          "auth/invalid-verification-code"
        ) {

          setSmsError(
            "The verification code is incorrect. Please check the code and try again."
          );

        } else {

          setSmsError(
            getFirebaseErrorMessage(
              error
            )
          );

        }

      } finally {

        /*
           If Firebase verification succeeded,
           sign out even if backend registration
           later failed.
        */

        if (
          firebaseVerificationSucceeded
        ) {

          await signOut(
            firebaseAuth
          ).catch(
            () => {}
          );

        }


        setSmsVerifying(false);

      }

    };


  /* =======================================================
     RESEND FIREBASE SMS
  ======================================================= */

  const handleResendFirebaseSms =
    async () => {

      if (
        smsResendSeconds > 0 ||
        sending ||
        smsVerifying ||
        creatingAccount
      ) {

        return;

      }


      if (
        !pendingRegistration
      ) {

        return;

      }


      try {

        setSending(true);

        setSmsError("");

        setSmsSuccess("");


        const phone =
          String(
            pendingRegistration.phone ||
            ""
          ).replace(
            /\D/g,
            ""
          );


        if (
          !/^[6-9]\d{9}$/.test(phone)
        ) {

          throw new Error(
            "The registered mobile number is invalid."
          );

        }


        /*
           Reuse current Firebase reCAPTCHA
           if available.
        */

        const appVerifier =
          createRecaptchaVerifier();


        const confirmationResult =
          await signInWithPhoneNumber(
            firebaseAuth,
            `+91${phone}`,
            appVerifier
          );


        smsConfirmationResultRef.current =
          confirmationResult;


        setSmsOtp("");

        setSmsResendSeconds(
          FIREBASE_SMS_RESEND_SECONDS
        );


        setSmsSuccess(
          `A new verification code has been sent to ${maskedPhone}.`
        );

      } catch (
        error
      ) {

        console.error(
          "Firebase SMS resend error:",
          error
        );


        setSmsError(
          getFirebaseErrorMessage(
            error
          )
        );


        if (
          error?.code ===
            "auth/captcha-check-failed" ||
          error?.code ===
            "auth/invalid-app-credential"
        ) {

          try {

            recaptchaVerifierRef.current?.clear();

          } catch {

            // Ignore cleanup error.

          }


          recaptchaVerifierRef.current =
            null;

        }

      } finally {

        setSending(false);

      }

    };


  /* =======================================================
     CLOSE SMS MODAL
  ======================================================= */

  const handleCloseSmsModal = () => {

    if (
      smsVerifying ||
      creatingAccount
    ) {

      return;

    }


    setSmsModalOpen(
      false
    );


    setSmsOtp("");

    setSmsError("");

    setSmsSuccess("");


    smsConfirmationResultRef.current =
      null;


    /*
       Sign out temporary Firebase session.
    */

    signOut(
      firebaseAuth
    ).catch(
      () => {}
    );

  };


  /* =======================================================
     RESEND EMAIL / TELEGRAM OTP
  ======================================================= */

  const handleResendOtp =
    async () => {

      /*
         SMS uses Firebase resend instead.
      */

      if (
        pendingRegistration?.verificationMethod ===
        "sms"
      ) {

        return;

      }


      if (
        resendSeconds > 0 ||
        sending ||
        verifying ||
        creatingAccount ||
        registrationComplete
      ) {

        return;

      }


      if (
        !pendingRegistration
      ) {

        navigate(
          "/seller/register",
          {
            replace: true,
          }
        );

        return;

      }


      try {

        setSending(true);

        setOtpError("");

        setOtpSuccess("");


        const requestBody = {

          registrationId:
            pendingRegistration.registrationId,

          email:
            pendingRegistration.email,

          phone:
            pendingRegistration.phone,

          verificationMethod:
            pendingRegistration.verificationMethod,

        };


        console.log(
          "RESEND OTP REQUEST:",
          requestBody
        );


        const response =
          await fetch(
            `${API_BASE_URL}/api/seller/resend-otp`,
            {

              method: "POST",

              headers: {

                "Content-Type":
                  "application/json",

                Accept:
                  "application/json",

              },

              credentials: "include",

              body:
                JSON.stringify(
                  requestBody
                ),

            }
          );


        const data =
          await parseResponse(
            response
          );


        console.log(
          "RESEND OTP RESPONSE:",
          data
        );


        const otpSentAt =
          data?.otpSentAt ||
          new Date().toISOString();


        const otpExpiresAt =
          data?.otpExpiresAt ||
          new Date(
            Date.now() +
            DEFAULT_OTP_VALIDITY_SECONDS *
            1000
          ).toISOString();


        const resendAllowedAt =
          data?.resendAllowedAt ||
          new Date(
            Date.now() +
            DEFAULT_RESEND_SECONDS *
            1000
          ).toISOString();


        updatePendingRegistration({

          otpSentAt,

          otpExpiresAt,

          resendAllowedAt,

        });


        setOtp("");


        setOtpSeconds(
          calculateSeconds(
            otpExpiresAt,
            DEFAULT_OTP_VALIDITY_SECONDS
          )
        );


        setResendSeconds(
          calculateSeconds(
            resendAllowedAt,
            DEFAULT_RESEND_SECONDS
          )
        );


        setOtpSuccess(
          data?.message ||
          `A new verification code was sent to ${destination}.`
        );

      } catch (
        resendError
      ) {

        console.error(
          "Seller OTP resend error:",
          resendError
        );


        if (
          resendError?.cooldownSeconds !==
          undefined
        ) {

          setResendSeconds(
            Math.max(
              0,
              Number(
                resendError.cooldownSeconds
              )
            )
          );

        } else if (
          resendError?.resendAllowedAt
        ) {

          setResendSeconds(
            calculateSeconds(
              resendError.resendAllowedAt,
              DEFAULT_RESEND_SECONDS
            )
          );

        }


        if (
          resendError?.otpExpiresAt
        ) {

          setOtpSeconds(
            calculateSeconds(
              resendError.otpExpiresAt,
              DEFAULT_OTP_VALIDITY_SECONDS
            )
          );

        }


        setOtpError(
          resendError?.message ||
          "Unable to resend verification code."
        );

      } finally {

        setSending(false);

      }

    };


  /* =======================================================
     CHANGE REGISTRATION DETAILS
  ======================================================= */

  const handleChangeDetails = () => {

    if (
      verifying ||
      sending ||
      creatingAccount ||
      smsVerifying
    ) {

      return;

    }


    handleCloseSmsModal();


    sessionStorage.removeItem(
      SELLER_PENDING_REGISTRATION_KEY
    );


    navigate(
      "/seller/register",
      {
        replace: true,
      }
    );

  };


  /* =======================================================
     OTP KEYBOARD
  ======================================================= */

  const handleOtpKeyDown = (
    event
  ) => {

    if (
      event.key === "Enter"
    ) {

      event.preventDefault();


      if (
        otp.length === OTP_LENGTH &&
        !isBusy &&
        !registrationComplete &&
        !otpExpired
      ) {

        handleVerifyOtp();

      }

    }

  };


  /* =======================================================
     SMS OTP KEYBOARD
  ======================================================= */

  const handleSmsOtpKeyDown = (
    event
  ) => {

    if (
      event.key === "Enter"
    ) {

      event.preventDefault();


      if (
        smsOtp.length === OTP_LENGTH &&
        !smsVerifying &&
        !creatingAccount
      ) {

        handleVerifyFirebaseSms();

      }

    }

  };


  /* =======================================================
     SMS OTP CHANGE
  ======================================================= */

  const handleSmsOtpChange = (
    event
  ) => {

    const value =
      event.target.value
        .replace(
          /[^0-9]/g,
          ""
        )
        .slice(
          0,
          OTP_LENGTH
        );


    setSmsOtp(value);

    setSmsError("");

  };


  /* =======================================================
     BUSY
  ======================================================= */

  const isBusy =
    verifying ||
    sending ||
    creatingAccount ||
    smsVerifying;


  /* =======================================================
     SMS PAGE
  ======================================================= */

  if (
    pageChecking ||
    !pendingRegistration
  ) {

    return (

      <main className="seller-register-otp-loading">

        <div className="seller-register-otp-loading-card">

          <div className="seller-register-otp-loading-logo">

            <i className="bi bi-crown-fill" />

          </div>


          <span className="seller-register-otp-loading-spinner" />


          <strong>
            Preparing verification
          </strong>


          <span>
            Securely loading your registration...
          </span>

        </div>

      </main>

    );

  }


  /* =======================================================
     PAGE
  ======================================================= */

  return (

    <main className="seller-register-otp-page">


      {/* =================================================
          BACKGROUND
      ================================================= */}

      <div className="seller-register-otp-background">

        <div className="seller-register-otp-orb otp-orb-one" />

        <div className="seller-register-otp-orb otp-orb-two" />

        <div className="seller-register-otp-grid" />

      </div>


      {/* =================================================
          MAIN CONTAINER
      ================================================= */}

      <section className="seller-register-otp-container">


        {/* =================================================
            BRAND
        ================================================= */}

        <header className="seller-register-otp-brand">

          <div className="seller-register-otp-brand-icon">

            <i className="bi bi-crown-fill" />

          </div>


          <div>

            <strong>
              SJR CROWNIA
            </strong>

            <span>
              SELLER PORTAL
            </span>

          </div>

        </header>


        {/* =================================================
            PROGRESS
        ================================================= */}

        <div
          className="seller-register-otp-progress"
          aria-label="Seller registration progress"
        >

          <div className="seller-register-otp-step completed">

            <span>
              <i className="bi bi-check-lg" />
            </span>

            <small>
              Account
            </small>

          </div>


          <div className="seller-register-otp-line completed" />


          <div className="seller-register-otp-step active">

            <span>
              02
            </span>

            <small>
              Verification
            </small>

          </div>


          <div className="seller-register-otp-line" />


          <div className="seller-register-otp-step">

            <span>
              03
            </span>

            <small>
              Complete
            </small>

          </div>

        </div>


        {/* =================================================
            HEADER
        ================================================= */}

        <div className="seller-register-otp-header">

          <div className="seller-register-otp-shield">

            <i className="bi bi-shield-lock-fill" />

            <span className="seller-register-otp-shield-pulse" />

          </div>


          <span className="seller-register-otp-eyebrow">
            VERIFY YOUR ACCOUNT
          </span>


          <h1>
            Enter Verification Code
          </h1>


          <p>

            We've sent a secure 6-digit verification
            code via{" "}

            <strong>
              {verificationLabel}
            </strong>

          </p>


          <div className="seller-register-otp-destination">

            <span className="seller-register-otp-destination-icon">

              <i
                className={
                  verificationIcon
                }
              />

            </span>


            <div>

              <small>
                Code sent to
              </small>

              <strong>
                {destination}
              </strong>

            </div>

          </div>

        </div>


        {/* =================================================
            ALERTS
        ================================================= */}

        {otpError && (

          <div
            className="seller-register-otp-alert error"
            role="alert"
          >

            <i className="bi bi-exclamation-triangle-fill" />


            <span>
              {otpError}
            </span>


            <button
              type="button"
              onClick={() =>
                setOtpError("")
              }
              aria-label="Close error"
            >

              <i className="bi bi-x-lg" />

            </button>

          </div>

        )}


        {otpSuccess && (

          <div
            className="seller-register-otp-alert success"
            role="status"
          >

            <i className="bi bi-check-circle-fill" />


            <span>
              {otpSuccess}
            </span>

          </div>

        )}


        {/* =================================================
            SMS START BUTTON
        ================================================= */}

        {pendingRegistration.verificationMethod ===
          "sms" && (

          <div className="seller-register-otp-card">

            <div className="seller-register-otp-card-top">

              <div>

                <span>
                  FIREBASE SMS SECURITY
                </span>

                <strong>
                  Verify your mobile number
                </strong>

              </div>


              <div className="seller-register-otp-count">

                <i className="bi bi-phone-fill" />

              </div>

            </div>


            <div className="seller-register-sms-intro">

              <div className="seller-register-sms-intro-icon">

                <i className="bi bi-shield-check" />

              </div>


              <div>

                <strong>
                  Secure SMS verification
                </strong>

                <span>
                  Firebase will send a verification
                  code to your registered mobile number.
                </span>

              </div>

            </div>


            <div className="seller-register-sms-number">

              <span>
                Registered mobile
              </span>

              <strong>
                {maskedPhone}
              </strong>

            </div>


            <button
              type="button"
              className="seller-register-otp-verify-button"
              onClick={handleSendFirebaseSms}
              disabled={
                isBusy ||
                registrationComplete
              }
            >

              {sending ? (

                <>

                  <span className="seller-register-otp-spinner" />

                  Sending SMS...

                </>

              ) : (

                <>

                  <i className="bi bi-chat-left-text-fill" />

                  Send SMS Verification Code

                  <i className="bi bi-arrow-right" />

                </>

              )}

            </button>


            {smsError && (

              <div
                className="seller-register-otp-alert error"
                role="alert"
              >

                <i className="bi bi-exclamation-triangle-fill" />

                <span>
                  {smsError}
                </span>

              </div>

            )}

          </div>

        )}


        {/* =================================================
            EMAIL / TELEGRAM OTP CARD
        ================================================= */}

        {pendingRegistration.verificationMethod !==
          "sms" && (

          <div className="seller-register-otp-card">


            {/* =================================================
                CARD TOP
            ================================================= */}

            <div className="seller-register-otp-card-top">

              <div>

                <span>
                  SECURITY CHECK
                </span>

                <strong>
                  Verification code
                </strong>

              </div>


              <div className="seller-register-otp-count">

                <strong>
                  {otp.length}
                </strong>

                <span>
                  / {OTP_LENGTH}
                </span>

              </div>

            </div>


            {/* =================================================
                OTP TIMER
            ================================================= */}

            <div
              className={`
                seller-register-otp-timer
                ${otpExpired ? "expired" : ""}
              `}
            >

              <div className="seller-register-otp-timer-icon">

                <i
                  className={
                    otpExpired
                      ? "bi bi-exclamation-circle-fill"
                      : "bi bi-clock-fill"
                  }
                />

              </div>


              <div className="seller-register-otp-timer-content">

                <div>

                  <span>
                    Code expires in
                  </span>

                  <strong>
                    {formatTime(
                      otpSeconds
                    )}
                  </strong>

                </div>


                <div className="seller-register-otp-timer-track">

                  <span
                    style={{
                      width: `${otpTimerPercentage}%`,
                    }}
                  />

                </div>

              </div>

            </div>


            {/* =================================================
                EXPIRED MESSAGE
            ================================================= */}

            {otpExpired && (

              <div className="seller-register-otp-expired">

                <i className="bi bi-clock-history" />

                <span>
                  This verification code has expired.
                  Please request a new code.
                </span>

              </div>

            )}


            {/* =================================================
                OTP LABEL
            ================================================= */}

            <label
              htmlFor="seller-register-otp"
              className="seller-register-otp-label"
            >

              Enter the code from your{" "}

              {pendingRegistration.verificationMethod ===
                "email"
                ? "email"
                : "Telegram message"}

            </label>


            {/* =================================================
                OTP INPUT
            ================================================= */}

            <div
              className={`
                seller-register-otp-input-shell
                ${otpError ? "has-error" : ""}
                ${
                  otp.length === OTP_LENGTH &&
                  !otpError &&
                  !otpExpired
                    ? "has-success"
                    : ""
                }
              `}
            >

              <i className="bi bi-key-fill" />


              <input
                id="seller-register-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={OTP_LENGTH}
                value={otp}
                onChange={handleOtpChange}
                onKeyDown={handleOtpKeyDown}
                placeholder="000000"
                disabled={
                  isBusy ||
                  registrationComplete ||
                  otpExpired
                }
                autoFocus
                aria-label="6 digit verification code"
              />


              {otp.length === OTP_LENGTH &&
                !otpError &&
                !otpExpired && (

                <i
                  className="
                    bi
                    bi-check-circle-fill
                    otp-input-success
                  "
                />

              )}

            </div>


            {/* =================================================
                VISUAL DIGITS
            ================================================= */}

            <div className="seller-register-otp-digits">

              {Array.from({
                length: OTP_LENGTH,
              }).map(
                (_, index) => (

                  <div
                    key={index}
                    className={`
                      ${otp[index] ? "filled" : ""}
                      ${
                        otpError
                          ? "error"
                          : ""
                      }
                    `}
                  >

                    {otp[index] || ""}

                  </div>

                )
              )}

            </div>


            {/* =================================================
                VERIFY BUTTON
            ================================================= */}

            <button
              type="button"
              className="seller-register-otp-verify-button"
              onClick={handleVerifyOtp}
              disabled={
                isBusy ||
                otp.length !== OTP_LENGTH ||
                registrationComplete ||
                otpExpired
              }
            >

              {verifying ? (

                <>

                  <span className="seller-register-otp-spinner" />

                  Verifying Code...

                </>

              ) : creatingAccount ? (

                <>

                  <span className="seller-register-otp-spinner" />

                  Creating Seller Account...

                </>

              ) : registrationComplete ? (

                <>

                  <i className="bi bi-check-circle-fill" />

                  Account Created

                </>

              ) : otpExpired ? (

                <>

                  <i className="bi bi-clock-history" />

                  Code Expired

                </>

              ) : (

                <>

                  Verify & Create Account

                  <i className="bi bi-arrow-right" />

                </>

              )}

            </button>


            {/* =================================================
                RESEND
            ================================================= */}

            <div className="seller-register-otp-resend">

              <div>

                <span>
                  Didn't receive the code?
                </span>

                <small>
                  Check your spam or promotions folder.
                </small>

              </div>


              <button
                type="button"
                onClick={handleResendOtp}
                disabled={
                  resendSeconds > 0 ||
                  isBusy ||
                  registrationComplete
                }
              >

                {sending
                  ? "Sending..."
                  : resendSeconds > 0
                    ? `Resend in ${resendSeconds}s`
                    : "Resend Code"
                }

              </button>

            </div>

          </div>

        )}


        {/* =================================================
            REGISTRATION SUMMARY
        ================================================= */}

        <div className="seller-register-otp-summary">

          <button
            type="button"
            className="seller-register-otp-summary-header"
            onClick={() =>
              setShowRegistrationSummary(
                previous =>
                  !previous
              )
            }
          >

            <span>

              <i className="bi bi-person-vcard-fill" />

              Registration Details

            </span>


            <i
              className={
                showRegistrationSummary
                  ? "bi bi-chevron-up"
                  : "bi bi-chevron-down"
              }
            />

          </button>


          {showRegistrationSummary && (

            <div className="seller-register-otp-summary-body">

              <div>

                <span>
                  Registration ID
                </span>

                <strong>
                  #{pendingRegistration.registrationId}
                </strong>

              </div>


              <div>

                <span>
                  Email
                </span>

                <strong>
                  {pendingRegistration.email}
                </strong>

              </div>


              <div>

                <span>
                  Mobile
                </span>

                <strong>

                  <i className="bi bi-phone-fill" />

                  +91 {pendingRegistration.phone}

                </strong>

              </div>


              <div>

                <span>
                  Verification
                </span>

                <strong>

                  <i
                    className={
                      verificationIcon
                    }
                  />

                  {verificationLabel}

                </strong>

              </div>


              {pendingRegistration.verificationMethod ===
                "telegram" &&
                pendingRegistration.telegramChatId && (

                <div>

                  <span>
                    Telegram Chat ID
                  </span>

                  <strong>

                    <i className="bi bi-hash" />

                    {pendingRegistration.telegramChatId}

                  </strong>

                </div>

              )}


              <div>

                <span>
                  Status
                </span>

                <strong className="verification-status">

                  <i
                    className={
                      pendingRegistration.firebasePhoneVerified
                        ? "bi bi-check-circle-fill"
                        : "bi bi-shield-check"
                    }
                  />

                  {pendingRegistration.firebasePhoneVerified
                    ? "Mobile verified"
                    : otpExpired
                      ? "Code expired"
                      : "Pending verification"
                  }

                </strong>

              </div>

            </div>

          )}

        </div>


        {/* =================================================
            SECURITY
        ================================================= */}

        <div className="seller-register-otp-security">

          <div className="seller-register-otp-security-icon">

            <i className="bi bi-shield-check" />

          </div>


          <div>

            <strong>
              Your verification is protected
            </strong>


            <span>
              Never share your OTP with anyone.
              SJR CROWNIA staff will never ask for
              your verification code.
            </span>

          </div>

        </div>


        {/* =================================================
            ACTIONS
        ================================================= */}

        <div className="seller-register-otp-actions">

          <button
            type="button"
            className="seller-register-otp-change"
            onClick={handleChangeDetails}
            disabled={isBusy}
          >

            <i className="bi bi-arrow-left" />

            Change registration details

          </button>


          <Link
            to="/seller/login"
            className="seller-register-otp-login"
          >

            Already have an account?

            <strong>
              Sign In
            </strong>

          </Link>

        </div>


        {/* =================================================
            FOOTER
        ================================================= */}

        <footer className="seller-register-otp-footer">

          <span>
            © {new Date().getFullYear()} SJR CROWNIA
          </span>


          <span>

            <i className="bi bi-lock-fill" />

            Secure Seller Registration

          </span>

        </footer>


      </section>


      {/* ===================================================
          FIREBASE RECAPTCHA CONTAINER
      =================================================== */}

      <div
        ref={recaptchaContainerRef}
        id="seller-register-recaptcha"
        className="seller-register-recaptcha"
        aria-hidden="true"
      />


      {/* ===================================================
          FIREBASE SMS MODAL
      =================================================== */}

      {smsModalOpen && (

        <div
          className="seller-register-sms-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="seller-register-sms-modal-title"
        >

          <div className="seller-register-sms-modal">


            {/* =================================================
                MODAL HEADER
            ================================================= */}

            <div className="seller-register-sms-modal-header">

              <div className="seller-register-sms-modal-icon">

                <i className="bi bi-phone-fill" />

                <span />

              </div>


              <button
                type="button"
                className="seller-register-sms-modal-close"
                onClick={handleCloseSmsModal}
                disabled={
                  smsVerifying ||
                  creatingAccount
                }
                aria-label="Close SMS verification"
              >

                <i className="bi bi-x-lg" />

              </button>

            </div>


            {/* =================================================
                MODAL TITLE
            ================================================= */}

            <div className="seller-register-sms-modal-title">

              <span>
                FIREBASE SECURE VERIFICATION
              </span>


              <h2 id="seller-register-sms-modal-title">
                Verify your mobile number
              </h2>


              <p>
                Enter the 6-digit code sent to
              </p>


              <strong>
                {maskedPhone}
              </strong>

            </div>


            {/* =================================================
                SUCCESS
            ================================================= */}

            {smsSuccess && (

              <div
                className="seller-register-sms-modal-alert success"
                role="status"
              >

                <i className="bi bi-check-circle-fill" />

                <span>
                  {smsSuccess}
                </span>

              </div>

            )}


            {/* =================================================
                ERROR
            ================================================= */}

            {smsError && (

              <div
                className="seller-register-sms-modal-alert error"
                role="alert"
              >

                <i className="bi bi-exclamation-triangle-fill" />

                <span>
                  {smsError}
                </span>

              </div>

            )}


            {/* =================================================
                OTP BOXES
            ================================================= */}

            <div className="seller-register-sms-otp-section">

              <label htmlFor="seller-register-firebase-otp">
                Verification code
              </label>


              <div className="seller-register-sms-otp-input-wrapper">

                <i className="bi bi-shield-lock-fill" />


                <input
                  id="seller-register-firebase-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={OTP_LENGTH}
                  value={smsOtp}
                  onChange={handleSmsOtpChange}
                  onKeyDown={handleSmsOtpKeyDown}
                  placeholder="000000"
                  autoFocus
                  disabled={
                    smsVerifying ||
                    creatingAccount
                  }
                  aria-label="Firebase 6 digit verification code"
                />

              </div>


              <div className="seller-register-sms-otp-digits">

                {Array.from({
                  length: OTP_LENGTH,
                }).map(
                  (_, index) => (

                    <span
                      key={index}
                      className={`
                        ${
                          smsOtp[index]
                            ? "filled"
                            : ""
                        }
                        ${
                          smsError
                            ? "error"
                            : ""
                        }
                      `}
                    >

                      {smsOtp[index] || ""}

                    </span>

                  )
                )}

              </div>

            </div>


            {/* =================================================
                VERIFY BUTTON
            ================================================= */}

            <button
              type="button"
              className="seller-register-sms-verify-button"
              onClick={handleVerifyFirebaseSms}
              disabled={
                smsOtp.length !== OTP_LENGTH ||
                smsVerifying ||
                creatingAccount
              }
            >

              {smsVerifying ? (

                <>

                  <span className="seller-register-otp-spinner" />

                  Verifying mobile...

                </>

              ) : (

                <>

                  <i className="bi bi-shield-check" />

                  Verify Mobile Number

                  <i className="bi bi-arrow-right" />

                </>

              )}

            </button>


            {/* =================================================
                RESEND
            ================================================= */}

            <div className="seller-register-sms-resend">

              <span>
                Didn't receive the SMS?
              </span>


              <button
                type="button"
                onClick={handleResendFirebaseSms}
                disabled={
                  smsResendSeconds > 0 ||
                  sending ||
                  smsVerifying ||
                  creatingAccount
                }
              >

                {sending
                  ? "Sending..."
                  : smsResendSeconds > 0
                    ? `Resend in ${smsResendSeconds}s`
                    : "Resend code"
                }

              </button>

            </div>


            {/* =================================================
                SECURITY NOTE
            ================================================= */}

            <div className="seller-register-sms-security">

              <i className="bi bi-shield-lock-fill" />


              <span>
                Your verification is handled securely
                by Firebase. Never share this code with
                anyone.
              </span>

            </div>


          </div>

        </div>

      )}

    </main>

  );

};


export default SellerRegisterOtp;