import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../../contexts/AuthContext";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/profile/SecuritySettings.css";

const USER_KEY = "user";
const PASSWORD_KEY = "sjr_crownia_password";

const getStoredUser = () => {
  try {
    const stored = localStorage.getItem(USER_KEY);

    if (!stored || stored === "undefined" || stored === "null") {
      return null;
    }

    return JSON.parse(stored);
  } catch (error) {
    console.error("Unable to read stored user:", error);
    return null;
  }
};

const getStoredPassword = () => {
  try {
    return localStorage.getItem(PASSWORD_KEY) || "";
  } catch (error) {
    console.error("Unable to read password:", error);
    return "";
  }
};

const SecuritySettings = () => {
  const navigate = useNavigate();
  const { user, isLoggedIn, logout } = useAuth();

  const [storedUser, setStoredUser] = useState(getStoredUser);

  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const [passwordErrors, setPasswordErrors] = useState({});

  const [verificationStep, setVerificationStep] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [generatedCode, setGeneratedCode] = useState("");
  const [verificationError, setVerificationError] = useState("");

  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  /* =====================================================
     LOAD USER
  ===================================================== */

  useEffect(() => {
    const refreshUser = () => {
      setStoredUser(getStoredUser());
    };

    refreshUser();

    window.addEventListener("storage", refreshUser);
    window.addEventListener("profileUpdated", refreshUser);

    return () => {
      window.removeEventListener("storage", refreshUser);
      window.removeEventListener("profileUpdated", refreshUser);
    };
  }, []);

  /* =====================================================
     PROFILE
  ===================================================== */

  const profile = {
    ...(storedUser || {}),
    ...(user || {}),
  };

  const name =
    profile.name ||
    profile.fullName ||
    "Guest User";

  const email =
    profile.email ||
    "Guest account";

  /* =====================================================
     PASSWORD CHANGE
  ===================================================== */

  const handlePasswordChange = (event) => {
    const { name, value } = event.target;

    setPasswordForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    if (passwordErrors[name]) {
      setPasswordErrors((previous) => ({
        ...previous,
        [name]: "",
      }));
    }

    setVerificationError("");
  };

  /* =====================================================
     VALIDATE PASSWORD
  ===================================================== */

  const validatePassword = () => {
    const errors = {};

    const current = passwordForm.currentPassword.trim();
    const next = passwordForm.newPassword;
    const confirm = passwordForm.confirmPassword;

    if (!current) {
      errors.currentPassword =
        "Current password is required.";
    }

    if (!next) {
      errors.newPassword =
        "New password is required.";
    } else if (next.length < 8) {
      errors.newPassword =
        "Password must contain at least 8 characters.";
    } else if (next.length > 64) {
      errors.newPassword =
        "Password cannot exceed 64 characters.";
    } else if (!/[A-Z]/.test(next)) {
      errors.newPassword =
        "Password must contain at least one uppercase letter.";
    } else if (!/[a-z]/.test(next)) {
      errors.newPassword =
        "Password must contain at least one lowercase letter.";
    } else if (!/[0-9]/.test(next)) {
      errors.newPassword =
        "Password must contain at least one number.";
    } else if (!/[!@#$%^&*(),.?":{}|<>_\-+=/\\[\];']/.test(next)) {
      errors.newPassword =
        "Password must contain at least one special character.";
    }

    if (current && next && current === next) {
      errors.newPassword =
        "New password must be different from current password.";
    }

    if (!confirm) {
      errors.confirmPassword =
        "Please confirm your new password.";
    } else if (next !== confirm) {
      errors.confirmPassword =
        "Passwords do not match.";
    }

    setPasswordErrors(errors);

    return Object.keys(errors).length === 0;
  };

  /* =====================================================
     RESET PASSWORD MODAL
  ===================================================== */

  const resetPasswordModal = () => {
    setPasswordForm({
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    });

    setPasswordErrors({});
    setVerificationStep(false);
    setVerificationCode("");
    setGeneratedCode("");
    setVerificationError("");
    setPasswordSuccess(false);

    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  };

  /* =====================================================
     OPEN PASSWORD MODAL
  ===================================================== */

  const handleChangePassword = () => {
    if (!isLoggedIn) {
      navigate("/login");
      return;
    }

    resetPasswordModal();
    setShowPasswordModal(true);
  };

  /* =====================================================
     CLOSE PASSWORD MODAL
  ===================================================== */

  const closePasswordModal = () => {
    if (savingPassword) return;

    setShowPasswordModal(false);
    resetPasswordModal();
  };

  /* =====================================================
     SUBMIT PASSWORD
  ===================================================== */

  const handlePasswordSubmit = (event) => {
    event.preventDefault();

    if (savingPassword) return;

    if (!validatePassword()) return;

    const storedPassword = getStoredPassword();

    /*
      Demo/localStorage authentication.
      Real applications should verify
      passwords through the backend.
    */

    if (
      storedPassword &&
      passwordForm.currentPassword !== storedPassword
    ) {
      setPasswordErrors({
        currentPassword:
          "Current password is incorrect.",
      });

      return;
    }

    const code = String(
      Math.floor(100000 + Math.random() * 900000)
    );

    setGeneratedCode(code);
    setVerificationStep(true);
    setVerificationCode("");
    setVerificationError("");

    console.info(
      "SJR CROWNIA verification code:",
      code
    );
  };

  /* =====================================================
     VERIFY CODE
  ===================================================== */

  const handleVerification = () => {
    if (savingPassword) return;

    const code = verificationCode.trim();

    if (!code) {
      setVerificationError(
        "Enter the verification code."
      );
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setVerificationError(
        "Verification code must contain 6 digits."
      );
      return;
    }

    if (code !== generatedCode) {
      setVerificationError(
        "Invalid verification code."
      );
      return;
    }

    setSavingPassword(true);

    setTimeout(() => {
      try {
        localStorage.setItem(
          PASSWORD_KEY,
          passwordForm.newPassword
        );

        setSavingPassword(false);
        setPasswordSuccess(true);
      } catch (error) {
        console.error(error);

        setSavingPassword(false);

        setVerificationError(
          "Unable to save password. Please try again."
        );
      }
    }, 700);
  };

  /* =====================================================
     LOGOUT
  ===================================================== */

  const handleLogout = () => {
    logout();

    setShowLogoutModal(false);

    navigate("/", {
      replace: true,
    });
  };

  /* =====================================================
     RENDER
  ===================================================== */

  return (
    <div className="security-settings">

      {/* =================================================
          SECURITY CARD
      ================================================= */}

      <section className="security-card">

        <div className="security-header">

          <div className="security-header-content">

            <span className="security-label">
              ACCOUNT SECURITY
            </span>

            <h2>
              Security Settings
            </h2>

            <p>
              Manage your login, password and
              account security settings.
            </p>

          </div>

          <div className="security-header-icon">
            <i className="bi bi-shield-lock-fill"></i>
          </div>

        </div>

        <div className="security-list">

          {/* EMAIL */}

          <div className="security-item">

            <div className="security-item-left">

              <div className="security-circle">
                <i className="bi bi-envelope-fill"></i>
              </div>

              <div className="security-item-info">

                <strong>
                  Email Address
                </strong>

                <span>
                  {email}
                </span>

              </div>

            </div>

            {isLoggedIn ? (
              <span className="verified-badge">
                <i className="bi bi-check-circle-fill"></i>
                Verified
              </span>
            ) : (
              <span className="guest-badge">
                <i className="bi bi-person-fill"></i>
                Guest
              </span>
            )}

          </div>

          {/* ACCOUNT */}

          <div className="security-item">

            <div className="security-item-left">

              <div className="security-circle">
                <i className="bi bi-person-fill"></i>
              </div>

              <div className="security-item-info">

                <strong>
                  Account Name
                </strong>

                <span>
                  {name}
                </span>

              </div>

            </div>

          </div>

          {/* PASSWORD */}

          <div className="security-item">

            <div className="security-item-left">

              <div className="security-circle">
                <i className="bi bi-key-fill"></i>
              </div>

              <div className="security-item-info">

                <strong>
                  Password
                </strong>

                <span>
                  {isLoggedIn
                    ? "Your password is protected."
                    : "Login to manage your password."}
                </span>

              </div>

            </div>

            <button
              type="button"
              className="security-btn primary"
              onClick={handleChangePassword}
            >
              <i
                className={
                  isLoggedIn
                    ? "bi bi-pencil-square"
                    : "bi bi-box-arrow-in-right"
                }
              ></i>

              {isLoggedIn ? "Change" : "Login"}
            </button>

          </div>

        </div>

      </section>

      {/* =================================================
          SESSION
      ================================================= */}

      <section className="security-card">

        <div className="security-header session-header">

          <div className="security-header-content">

            <span className="security-label">
              SESSION
            </span>

            <h2>
              Login Session
            </h2>

            <p>
              Manage the current browser session.
            </p>

          </div>

        </div>

        <div className="session-box">

          <div className="session-info">

            <div className="session-icon">
              <i className="bi bi-laptop"></i>
            </div>

            <div>

              <strong>
                Current Device
              </strong>

              <span>
                {isLoggedIn
                  ? "You are currently logged in on this browser."
                  : "You are browsing as a guest."}
              </span>

            </div>

          </div>

          {isLoggedIn ? (
            <button
              type="button"
              className="security-btn logout"
              onClick={() =>
                setShowLogoutModal(true)
              }
            >
              <i className="bi bi-box-arrow-right"></i>
              Logout
            </button>
          ) : (
            <button
              type="button"
              className="security-btn primary"
              onClick={() => navigate("/login")}
            >
              <i className="bi bi-box-arrow-in-right"></i>
              Login
            </button>
          )}

        </div>

      </section>

      {/* =================================================
          GUEST
      ================================================= */}

      {!isLoggedIn && (
        <section className="security-card guest-security-card">

          <div className="guest-security-icon">
            <i className="bi bi-shield-check"></i>
          </div>

          <div className="guest-security-content">

            <span className="security-label">
              GUEST ACCOUNT
            </span>

            <h2>
              Create a Secure Account
            </h2>

            <p>
              Register your account to securely
              manage your profile, orders,
              addresses and wishlist across devices.
            </p>

            <div className="guest-benefits">

              <div>
                <i className="bi bi-check-circle-fill"></i>
                <span>Save your profile</span>
              </div>

              <div>
                <i className="bi bi-check-circle-fill"></i>
                <span>Access orders anywhere</span>
              </div>

              <div>
                <i className="bi bi-check-circle-fill"></i>
                <span>Manage your password</span>
              </div>

            </div>

            <button
              type="button"
              className="security-btn register"
              onClick={() => navigate("/register")}
            >
              <i className="bi bi-person-plus-fill"></i>
              Create Account
            </button>

          </div>

        </section>
      )}

      {/* =================================================
          DANGER ZONE
      ================================================= */}

      {isLoggedIn && (
        <section className="danger-zone">

          <div className="danger-content">

            <div className="danger-icon">
              <i className="bi bi-exclamation-triangle-fill"></i>
            </div>

            <div>

              <span className="danger-label">
                DANGER ZONE
              </span>

              <h3>
                Delete Account
              </h3>

              <p>
                Permanently delete your account
                and all associated saved data.
              </p>

            </div>

          </div>

          <button
            type="button"
            className="delete-btn"
            disabled
          >
            <i className="bi bi-trash3-fill"></i>
            Delete Account
          </button>

        </section>
      )}

      {/* =================================================
          PASSWORD MODAL
      ================================================= */}

      {showPasswordModal && (
        <div className="password-modal">

          <div
            className="password-overlay"
            onClick={() => {
              if (!savingPassword) {
                closePasswordModal();
              }
            }}
          />

          <div className="password-dialog">

            {!passwordSuccess ? (
              !verificationStep ? (

                <form onSubmit={handlePasswordSubmit}>

                  <div className="password-dialog-header">

                    <div className="password-dialog-icon">
                      <i className="bi bi-key-fill"></i>
                    </div>

                    <button
                      type="button"
                      className="password-close"
                      onClick={closePasswordModal}
                    >
                      <i className="bi bi-x-lg"></i>
                    </button>

                  </div>

                  <span className="modal-label">
                    ACCOUNT SECURITY
                  </span>

                  <h3>
                    Change Password
                  </h3>

                  <p>
                    Enter your current password
                    and create a new secure password.
                  </p>

                  {/* CURRENT */}

                  <div
                    className={`password-field ${
                      passwordErrors.currentPassword
                        ? "has-error"
                        : ""
                    }`}
                  >

                    <label>
                      Current Password
                    </label>

                    <div className="password-input">

                      <i className="bi bi-lock-fill"></i>

                      <input
                        type={
                          showCurrentPassword
                            ? "text"
                            : "password"
                        }
                        name="currentPassword"
                        value={
                          passwordForm.currentPassword
                        }
                        onChange={handlePasswordChange}
                        autoComplete="current-password"
                        placeholder="Enter current password"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setShowCurrentPassword(
                            (value) => !value
                          )
                        }
                      >
                        <i
                          className={
                            showCurrentPassword
                              ? "bi bi-eye-slash"
                              : "bi bi-eye"
                          }
                        ></i>
                      </button>

                    </div>

                    {passwordErrors.currentPassword && (
                      <small className="field-error">
                        <i className="bi bi-exclamation-circle"></i>
                        {passwordErrors.currentPassword}
                      </small>
                    )}

                  </div>

                  {/* NEW */}

                  <div
                    className={`password-field ${
                      passwordErrors.newPassword
                        ? "has-error"
                        : ""
                    }`}
                  >

                    <label>
                      New Password
                    </label>

                    <div className="password-input">

                      <i className="bi bi-shield-lock-fill"></i>

                      <input
                        type={
                          showNewPassword
                            ? "text"
                            : "password"
                        }
                        name="newPassword"
                        value={
                          passwordForm.newPassword
                        }
                        onChange={handlePasswordChange}
                        autoComplete="new-password"
                        placeholder="Create new password"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setShowNewPassword(
                            (value) => !value
                          )
                        }
                      >
                        <i
                          className={
                            showNewPassword
                              ? "bi bi-eye-slash"
                              : "bi bi-eye"
                          }
                        ></i>
                      </button>

                    </div>

                    {passwordErrors.newPassword && (
                      <small className="field-error">
                        <i className="bi bi-exclamation-circle"></i>
                        {passwordErrors.newPassword}
                      </small>
                    )}

                  </div>

                  {/* CONFIRM */}

                  <div
                    className={`password-field ${
                      passwordErrors.confirmPassword
                        ? "has-error"
                        : ""
                    }`}
                  >

                    <label>
                      Confirm New Password
                    </label>

                    <div className="password-input">

                      <i className="bi bi-check2-circle"></i>

                      <input
                        type={
                          showConfirmPassword
                            ? "text"
                            : "password"
                        }
                        name="confirmPassword"
                        value={
                          passwordForm.confirmPassword
                        }
                        onChange={handlePasswordChange}
                        autoComplete="new-password"
                        placeholder="Confirm new password"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setShowConfirmPassword(
                            (value) => !value
                          )
                        }
                      >
                        <i
                          className={
                            showConfirmPassword
                              ? "bi bi-eye-slash"
                              : "bi bi-eye"
                          }
                        ></i>
                      </button>

                    </div>

                    {passwordErrors.confirmPassword && (
                      <small className="field-error">
                        <i className="bi bi-exclamation-circle"></i>
                        {passwordErrors.confirmPassword}
                      </small>
                    )}

                  </div>

                  <div className="password-rules">

                    <strong>
                      Password requirements
                    </strong>

                    <span>
                      <i className="bi bi-check2"></i>
                      At least 8 characters
                    </span>

                    <span>
                      <i className="bi bi-check2"></i>
                      Uppercase + lowercase
                    </span>

                    <span>
                      <i className="bi bi-check2"></i>
                      At least one number
                    </span>

                    <span>
                      <i className="bi bi-check2"></i>
                      At least one special character
                    </span>

                  </div>

                  <div className="password-actions">

                    <button
                      type="button"
                      className="password-cancel"
                      onClick={closePasswordModal}
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      className="password-submit"
                    >
                      <i className="bi bi-shield-check"></i>
                      Verify & Continue
                    </button>

                  </div>

                </form>

              ) : (

                /* VERIFICATION */

                <div className="verification-view">

                  <div className="verification-big-icon">
                    <i className="bi bi-shield-check"></i>
                  </div>

                  <span className="modal-label">
                    FINAL VERIFICATION
                  </span>

                  <h3>
                    Verify Your Account
                  </h3>

                  <p>
                    Enter the 6-digit verification
                    code sent to your registered
                    email address.
                  </p>

                  <div className="verification-email">
                    <i className="bi bi-envelope-fill"></i>
                    <span>{email}</span>
                  </div>

                  <div
                    className={`verification-code-field ${
                      verificationError
                        ? "has-error"
                        : ""
                    }`}
                  >
                    <input
                      type="text"
                      value={verificationCode}
                      onChange={(event) => {
                        const value =
                          event.target.value
                            .replace(/\D/g, "")
                            .slice(0, 6);

                        setVerificationCode(value);
                        setVerificationError("");
                      }}
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="000000"
                      autoFocus
                    />
                  </div>

                  {verificationError && (
                    <small className="field-error verification-error">
                      <i className="bi bi-exclamation-circle"></i>
                      {verificationError}
                    </small>
                  )}

                  <div className="demo-code">
                    <i className="bi bi-info-circle"></i>

                    <span>
                      Demo verification code:
                      <strong>{generatedCode}</strong>
                    </span>
                  </div>

                  <div className="password-actions">

                    <button
                      type="button"
                      className="password-cancel"
                      disabled={savingPassword}
                      onClick={() => {
                        setVerificationStep(false);
                        setVerificationCode("");
                        setVerificationError("");
                      }}
                    >
                      Back
                    </button>

                    <button
                      type="button"
                      className="password-submit"
                      onClick={handleVerification}
                      disabled={savingPassword}
                    >
                      {savingPassword ? (
                        <>
                          <span className="button-spinner"></span>
                          Saving...
                        </>
                      ) : (
                        <>
                          <i className="bi bi-check-circle-fill"></i>
                          Verify & Save
                        </>
                      )}
                    </button>

                  </div>

                </div>
              )

            ) : (

              /* SUCCESS */

              <div className="password-success">

                <div className="success-icon">
                  <i className="bi bi-check-lg"></i>
                </div>

                <span className="modal-label">
                  SUCCESS
                </span>

                <h3>
                  Password Changed
                </h3>

                <p>
                  Your password has been changed
                  successfully.
                </p>

                <button
                  type="button"
                  className="password-submit"
                  onClick={closePasswordModal}
                >
                  <i className="bi bi-check-lg"></i>
                  Done
                </button>

              </div>
            )}

          </div>

        </div>
      )}

      {/* =================================================
          LOGOUT MODAL
      ================================================= */}

      {showLogoutModal && (
        <div className="logout-modal">

          <div
            className="logout-overlay"
            onClick={() =>
              setShowLogoutModal(false)
            }
          />

          <div className="logout-dialog">

            <div className="logout-dialog-icon">
              <i className="bi bi-box-arrow-right"></i>
            </div>

            <span className="modal-label">
              CONFIRM ACTION
            </span>

            <h3>
              Logout Account?
            </h3>

            <p>
              Are you sure you want to logout
              from your SJR CROWNIA account?
            </p>

            <div className="logout-actions">

              <button
                type="button"
                className="cancel-modal-btn"
                onClick={() =>
                  setShowLogoutModal(false)
                }
              >
                Cancel
              </button>

              <button
                type="button"
                className="confirm-logout-btn"
                onClick={handleLogout}
              >
                <i className="bi bi-box-arrow-right"></i>
                Logout
              </button>

            </div>

          </div>

        </div>
      )}

    </div>
  );
};

export default SecuritySettings;