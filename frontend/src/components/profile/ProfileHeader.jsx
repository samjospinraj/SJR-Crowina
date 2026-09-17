import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { getGuestProfile } from "../../utils/checkout/checkoutStorage";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/profile/ProfileHeader.css";

const USER_KEY = "user";
const DEFAULT_AVATAR = "/images/profile-avatar.png";

/* =====================================================
   HELPERS
===================================================== */

const getStoredUser = () => {
  try {
    const stored = localStorage.getItem(USER_KEY);

    if (
      !stored ||
      stored === "undefined" ||
      stored === "null"
    ) {
      return null;
    }

    const parsed = JSON.parse(stored);

    return parsed && typeof parsed === "object"
      ? parsed
      : null;
  } catch (error) {
    console.error(
      "Unable to read user profile:",
      error
    );

    return null;
  }
};

const getGuestData = () => {
  try {
    const guest = getGuestProfile();

    return guest && typeof guest === "object"
      ? guest
      : null;
  } catch (error) {
    console.error(
      "Unable to read guest profile:",
      error
    );

    return null;
  }
};

/* =====================================================
   COMPONENT
===================================================== */

const ProfileHeader = () => {
  const { user, isLoggedIn } = useAuth();

  const [storedUser, setStoredUser] = useState(
    getStoredUser
  );

  const [guestProfile, setGuestProfile] = useState(
    getGuestData
  );

  /* ===================================================
     LOAD PROFILE
  =================================================== */

  useEffect(() => {
    const loadProfile = () => {
      setStoredUser(getStoredUser());
      setGuestProfile(getGuestData());
    };

    loadProfile();

    window.addEventListener(
      "storage",
      loadProfile
    );

    window.addEventListener(
      "profileUpdated",
      loadProfile
    );

    return () => {
      window.removeEventListener(
        "storage",
        loadProfile
      );

      window.removeEventListener(
        "profileUpdated",
        loadProfile
      );
    };
  }, []);

  /* ===================================================
     PROFILE DATA
  =================================================== */

  const profile = useMemo(() => {
    if (isLoggedIn) {
      return {
        ...(user || {}),
        ...(storedUser || {}),
      };
    }

    return guestProfile || {};
  }, [
    user,
    storedUser,
    guestProfile,
    isLoggedIn,
  ]);

  /* ===================================================
     NAME
  =================================================== */

  const name =
    profile?.name ||
    profile?.fullName ||
    "Guest User";

  /* ===================================================
     EMAIL
  =================================================== */

  const email =
    profile?.email ||
    "guest@sjrcrownia.com";

  /* ===================================================
     IMAGE
  =================================================== */

  const image =
    profile?.image ||
    profile?.avatar ||
    profile?.profileImage ||
    DEFAULT_AVATAR;

  /* ===================================================
     MEMBER SINCE
  =================================================== */

  const memberSince = useMemo(() => {
    const createdAt = profile?.createdAt;

    if (!createdAt) {
      return "Recently";
    }

    const date = new Date(createdAt);

    if (Number.isNaN(date.getTime())) {
      return "Recently";
    }

    return date.toLocaleDateString(
      "en-IN",
      {
        month: "short",
        year: "numeric",
      }
    );
  }, [profile?.createdAt]);

  /* ===================================================
     RENDER
  =================================================== */

  return (
    <section className="profile-header-card">

      {/* =================================================
          COVER
      ================================================= */}

      <div className="profile-cover">

        <div className="cover-pattern"></div>

        <div className="cover-glow cover-glow-one"></div>

        <div className="cover-glow cover-glow-two"></div>

      </div>


      {/* =================================================
          HEADER CONTENT
      ================================================= */}

      <div className="profile-header-content">

        {/* =================================================
            AVATAR
        ================================================= */}

        <div className="profile-avatar-wrapper">

          <div className="avatar-ring">

            <img
              src={image}
              alt={`${name} profile`}
              className="profile-avatar"
              onError={(event) => {
                event.currentTarget.onerror = null;

                event.currentTarget.src =
                  DEFAULT_AVATAR;
              }}
            />

          </div>

          <span
            className="online-status"
            title="Active"
          ></span>

        </div>


        {/* =================================================
            USER INFORMATION
        ================================================= */}

        <div className="profile-user-info">

          <span className="profile-small-label">
            MY ACCOUNT
          </span>

          <h1>
            {name}
          </h1>

          <p className="profile-email">
            <i className="bi bi-envelope"></i>

            {email}
          </p>


          {/* =================================================
              STATUS
          ================================================= */}

          <div className="profile-status">

            <span
              className={`status-badge ${
                isLoggedIn
                  ? "registered"
                  : "guest"
              }`}
            >

              <i
                className={`bi ${
                  isLoggedIn
                    ? "bi-patch-check-fill"
                    : "bi-person-fill"
                }`}
              ></i>

              {isLoggedIn
                ? "Registered User"
                : "Guest User"}

            </span>


            <span className="member-since">

              <i className="bi bi-calendar-event"></i>

              Member since {memberSince}

            </span>

          </div>

        </div>


        {/* =================================================
            ACCOUNT TYPE ICON
        ================================================= */}

        <div className="profile-header-badge">

          <i
            className={`bi ${
              isLoggedIn
                ? "bi-shield-check"
                : "bi-person"
            }`}
          ></i>

        </div>

      </div>

    </section>
  );
};

export default ProfileHeader;