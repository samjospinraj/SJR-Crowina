import React, { useEffect, useState } from "react";

import { useAuth } from "../../contexts/AuthContext";
import { getGuestProfile } from "../../utils/checkout/checkoutStorage";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/profile/PersonalInfo.css";

const USER_KEY = "user";
const GUEST_KEY = "sjr_crownia_guest_profile";

const DEFAULT_AVATAR = "/images/profile-avatar.png";

const NAME_MAX_LENGTH = 50;
const PHONE_LENGTH = 10;
const IMAGE_MAX_SIZE = 2 * 1024 * 1024;

/* =========================================================
   HELPERS
========================================================= */

const safeParse = (value) => {
    try {
        if (!value || value === "undefined" || value === "null") {
            return null;
        }

        return JSON.parse(value);
    } catch {
        return null;
    }
};

/* =========================================================
   COMPONENT
========================================================= */

const PersonalInfo = () => {
    const { user, isLoggedIn } = useAuth();

    const [editing, setEditing] = useState(false);

    const [form, setForm] = useState({
        name: "",
        email: "",
        phone: "",
        image: "",
    });

    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const [saveSuccess, setSaveSuccess] = useState(false);
    const [imageError, setImageError] = useState("");

    /* =====================================================
       LOAD PROFILE
    ===================================================== */

    const loadProfile = () => {
        let profile = {};

        if (isLoggedIn) {
            const storedUser = safeParse(
                localStorage.getItem(USER_KEY)
            );

            profile = storedUser || user || {};
        } else {
            const storedGuest = safeParse(
                localStorage.getItem(GUEST_KEY)
            );

            profile =
                storedGuest ||
                getGuestProfile() ||
                {};
        }

        setForm({
            name:
                profile?.name ||
                profile?.fullName ||
                "",

            email:
                profile?.email ||
                "",

            phone:
                profile?.phone ||
                "",

            image:
                profile?.image ||
                "",
        });

        setErrors({});
        setImageError("");
    };

    /* =====================================================
       LOAD PROFILE
    ===================================================== */

    useEffect(() => {
        loadProfile();
    }, [user, isLoggedIn]);

    /* =====================================================
       NAME VALIDATION
    ===================================================== */

    const validateName = (name) => {
        const value = String(name || "").trim();

        if (!value) {
            return "Full name is required.";
        }

        if (value.length < 2) {
            return "Name must contain at least 2 characters.";
        }

        if (value.length > NAME_MAX_LENGTH) {
            return `Name cannot exceed ${NAME_MAX_LENGTH} characters.`;
        }

        if (!/^[A-Za-zÀ-ÿ.'\-\s]+$/.test(value)) {
            return "Name can contain only letters, spaces, . ' and -.";
        }

        return "";
    };

    /* =====================================================
       PHONE VALIDATION
    ===================================================== */

    const validatePhone = (phone) => {
        const value = String(phone || "").trim();

        if (!value) {
            return "Phone number is required.";
        }

        if (!/^[6-9]\d{9}$/.test(value)) {
            return "Enter a valid 10 digit Indian mobile number.";
        }

        return "";
    };

    /* =====================================================
       FORM VALIDATION
    ===================================================== */

    const validateForm = () => {
        const newErrors = {};

        const nameError = validateName(form.name);
        const phoneError = validatePhone(form.phone);

        if (nameError) {
            newErrors.name = nameError;
        }

        if (phoneError) {
            newErrors.phone = phoneError;
        }

        setErrors(newErrors);

        return Object.keys(newErrors).length === 0;
    };

    /* =====================================================
       INPUT CHANGE
    ===================================================== */

    const handleChange = (e) => {
        const { name, value } = e.target;

        if (name === "name") {
            if (value.length > NAME_MAX_LENGTH) {
                return;
            }

            setForm((prev) => ({
                ...prev,
                name: value,
            }));

            if (errors.name) {
                setErrors((prev) => ({
                    ...prev,
                    name: "",
                }));
            }

            return;
        }

        if (name === "phone") {
            if (!/^\d*$/.test(value)) {
                return;
            }

            if (value.length > PHONE_LENGTH) {
                return;
            }

            setForm((prev) => ({
                ...prev,
                phone: value,
            }));

            if (errors.phone) {
                setErrors((prev) => ({
                    ...prev,
                    phone: "",
                }));
            }
        }
    };

    /* =====================================================
       IMAGE UPLOAD
    ===================================================== */

    const handleImage = (e) => {
        const file = e.target.files?.[0];

        if (!file) {
            return;
        }

        setImageError("");

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
        ];

        if (!allowedTypes.includes(file.type)) {
            setImageError(
                "Only JPG, PNG or WEBP images are allowed."
            );

            e.target.value = "";
            return;
        }

        if (file.size > IMAGE_MAX_SIZE) {
            setImageError(
                "Image size must be less than 2MB."
            );

            e.target.value = "";
            return;
        }

        const reader = new FileReader();

        reader.onloadend = () => {
            setForm((prev) => ({
                ...prev,
                image: reader.result,
            }));
        };

        reader.readAsDataURL(file);
    };

    /* =====================================================
       SAVE PROFILE
    ===================================================== */

    const handleSave = () => {
        if (saving) {
            return;
        }

        if (!validateForm()) {
            return;
        }

        setSaving(true);

        setTimeout(() => {
            try {
                const key = isLoggedIn
                    ? USER_KEY
                    : GUEST_KEY;

                const oldData =
                    safeParse(
                        localStorage.getItem(key)
                    ) || {};

                const cleanName = form.name.trim();
                const cleanPhone = form.phone.trim();
                const cleanEmail = form.email.trim();

                const updatedData = {
                    ...oldData,

                    name: cleanName,
                    fullName: cleanName,
                    email: cleanEmail,
                    phone: cleanPhone,
                    image: form.image || "",

                    updatedAt:
                        new Date().toISOString(),
                };

                localStorage.setItem(
                    key,
                    JSON.stringify(updatedData)
                );

                window.dispatchEvent(
                    new Event("profileUpdated")
                );

                setSaving(false);
                setSaveSuccess(true);
                setEditing(false);

                setTimeout(() => {
                    setSaveSuccess(false);
                    loadProfile();
                }, 1200);
            } catch (error) {
                console.error(
                    "Failed to save profile:",
                    error
                );

                setSaving(false);

                setErrors({
                    general:
                        "Unable to save profile. Please try again.",
                });
            }
        }, 350);
    };

    /* =====================================================
       CANCEL
    ===================================================== */

    const handleCancel = () => {
        if (saving) {
            return;
        }

        setEditing(false);
        setErrors({});
        setImageError("");

        loadProfile();
    };

    /* =====================================================
       EDIT
    ===================================================== */

    const handleEdit = () => {
        setErrors({});
        setImageError("");
        setEditing(true);
    };

    /* =====================================================
       RENDER
    ===================================================== */

    return (
        <section
            className={`personal-card ${
                saveSuccess
                    ? "profile-save-success"
                    : ""
            }`}
        >

            {/* GENERAL ERROR */}

            {errors.general && (
                <div className="general-error">
                    <i className="bi bi-exclamation-triangle-fill"></i>

                    <span>{errors.general}</span>
                </div>
            )}

            {/* PROFILE HEADER */}

            <div className="personal-top">

                <div className="profile-photo-wrapper">

                    <div className="profile-photo">

                        <img
                            src={
                                form.image ||
                                DEFAULT_AVATAR
                            }
                            alt="Profile"
                            onError={(e) => {
                                e.currentTarget.src =
                                    DEFAULT_AVATAR;
                            }}
                        />

                        {editing && (
                            <label
                                className="photo-upload"
                                title="Change profile photo"
                            >
                                <i className="bi bi-camera-fill"></i>

                                <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    hidden
                                    onChange={handleImage}
                                />
                            </label>
                        )}

                    </div>

                </div>

                <div className="profile-basic">

                    <span className="profile-tag">
                        PERSONAL PROFILE
                    </span>

                    <h2>
                        {form.name || "Customer"}
                    </h2>

                    <p>
                        {form.email ||
                            "No email available"}
                    </p>

                    <span className="account-badge">
                        <i className="bi bi-patch-check-fill"></i>

                        {isLoggedIn
                            ? "Registered User"
                            : "Guest User"}
                    </span>

                </div>

                {!editing && (
                    <button
                        type="button"
                        className="edit-profile-btn"
                        onClick={handleEdit}
                    >
                        <i className="bi bi-pencil-square"></i>
                        <span>Edit Profile</span>
                    </button>
                )}

            </div>

            <div className="personal-divider"></div>

            {/* INFORMATION GRID */}

            <div className="personal-grid">

                {/* NAME */}

                <div
                    className={`field ${
                        errors.name
                            ? "field-error"
                            : ""
                    }`}
                >

                    <div className="field-label-row">

                        <label htmlFor="profile-name">
                            Full Name
                        </label>

                        {editing && (
                            <span className="character-count">
                                {form.name.length}/
                                {NAME_MAX_LENGTH}
                            </span>
                        )}

                    </div>

                    <div className="input-box">

                        <span className="input-icon">
                            <i className="bi bi-person-fill"></i>
                        </span>

                        <input
                            id="profile-name"
                            type="text"
                            name="name"
                            value={form.name}
                            onChange={handleChange}
                            disabled={!editing}
                            maxLength={NAME_MAX_LENGTH}
                            placeholder="Enter your full name"
                            autoComplete="name"
                        />

                    </div>

                    {errors.name && (
                        <small className="error-message">
                            <i className="bi bi-exclamation-circle-fill"></i>
                            {errors.name}
                        </small>
                    )}

                </div>

                {/* EMAIL */}

                <div className="field">

                    <label htmlFor="profile-email">
                        Email Address
                    </label>

                    <div className="input-box disabled">

                        <span className="input-icon">
                            <i className="bi bi-envelope-fill"></i>
                        </span>

                        <input
                            id="profile-email"
                            type="email"
                            value={form.email}
                            disabled
                            placeholder="No email available"
                        />

                        <span className="input-lock">
                            <i className="bi bi-lock-fill"></i>
                        </span>

                    </div>

                    <small className="field-note">
                        <i className="bi bi-info-circle"></i>
                        Email cannot be changed here.
                    </small>

                </div>

                {/* PHONE */}

                <div
                    className={`field ${
                        errors.phone
                            ? "field-error"
                            : ""
                    }`}
                >

                    <div className="field-label-row">

                        <label htmlFor="profile-phone">
                            Phone Number
                        </label>

                        {editing && (
                            <span className="character-count">
                                {form.phone.length}/
                                {PHONE_LENGTH}
                            </span>
                        )}

                    </div>

                    <div className="input-box">

                        <span className="input-icon">
                            <i className="bi bi-telephone-fill"></i>
                        </span>

                        <span className="country-code">
                            +91
                        </span>

                        <input
                            id="profile-phone"
                            type="tel"
                            name="phone"
                            value={form.phone}
                            onChange={handleChange}
                            disabled={!editing}
                            maxLength={PHONE_LENGTH}
                            inputMode="numeric"
                            placeholder="10 digit mobile number"
                            autoComplete="tel"
                        />

                    </div>

                    {errors.phone && (
                        <small className="error-message">
                            <i className="bi bi-exclamation-circle-fill"></i>
                            {errors.phone}
                        </small>
                    )}

                </div>

                {/* ACCOUNT */}

                <div className="field">

                    <label htmlFor="profile-account">
                        Account Type
                    </label>

                    <div className="input-box disabled">

                        <span className="input-icon">
                            <i className="bi bi-shield-check"></i>
                        </span>

                        <input
                            id="profile-account"
                            value={
                                isLoggedIn
                                    ? "Registered User"
                                    : "Guest User"
                            }
                            disabled
                        />

                        <span className="input-lock">
                            <i className="bi bi-lock-fill"></i>
                        </span>

                    </div>

                </div>

            </div>

            {/* IMAGE ERROR */}

            {imageError && (
                <div className="image-error">
                    <i className="bi bi-exclamation-circle-fill"></i>

                    <span>{imageError}</span>
                </div>
            )}

            {/* IMAGE NOTE */}

            {editing && (
                <div className="image-note">
                    <i className="bi bi-image"></i>

                    <span>
                        Profile image: JPG, PNG or WEBP ·
                        Maximum 2MB
                    </span>
                </div>
            )}

            {/* GUEST WARNING */}

            {!isLoggedIn && (
                <div className="guest-warning">

                    <div className="guest-warning-icon">
                        <i className="bi bi-info-circle-fill"></i>
                    </div>

                    <div>
                        <strong>Guest Profile</strong>

                        <span>
                            Guest profile data is stored only
                            on this browser.
                        </span>
                    </div>

                </div>
            )}

            {/* SUCCESS */}

            {saveSuccess && (
                <div className="profile-success">
                    <i className="bi bi-check-circle-fill"></i>

                    <span>
                        Profile updated successfully.
                    </span>
                </div>
            )}

            {/* ACTIONS */}

            {editing && (
                <div className="personal-actions">

                    <button
                        type="button"
                        className="cancel-btn"
                        onClick={handleCancel}
                        disabled={saving}
                    >
                        <i className="bi bi-x-lg"></i>
                        Cancel
                    </button>

                    <button
                        type="button"
                        className="save-btn"
                        onClick={handleSave}
                        disabled={saving}
                    >
                        {saving ? (
                            <>
                                <span className="save-spinner"></span>
                                Saving...
                            </>
                        ) : (
                            <>
                                <i className="bi bi-check-lg"></i>
                                Save Changes
                            </>
                        )}
                    </button>

                </div>
            )}

        </section>
    );
};

export default PersonalInfo;