
"use strict";

import React, {
  useEffect,
  useMemo,
} from "react";

import {
  NavLink,
  useLocation,
} from "react-router-dom";

import {
  useSeller,
} from "../../contexts/seller/SellerContext";

/* =========================================================
   CONSTANTS
========================================================= */

const DESKTOP_BREAKPOINT = 1024;

/* =========================================================
   NAVIGATION ITEMS
========================================================= */

const navigationItems = [
  {
    section: "Overview",
    items: [
      {
        label: "Home",
        path: "/seller",
        icon: "bi-house",
        end: true,
      },
      {
        label: "Dashboard",
        path: "/seller/dashboard",
        icon: "bi-grid-1x2",
      },
    ],
  },

  {
    section: "Store Management",
    items: [
      {
        label: "Products",
        path: "/seller/products",
        icon: "bi-box-seam",
      },
      {
        label: "Categories",
        path: "/seller/categories",
        icon: "bi-diagram-3",
      },
      {
        label: "Inventory",
        path: "/seller/inventory",
        icon: "bi-stack",
      },
      {
        label: "Orders",
        path: "/seller/orders",
        icon: "bi-bag-check",
      },
      {
        label: "Customers",
        path: "/seller/customers",
        icon: "bi-people",
      },
    ],
  },

  {
    section: "Operations",
    items: [
      {
        label: "Delivery",
        path: "/seller/delivery",
        icon: "bi-truck",
      },
      {
        label: "Staff",
        path: "/seller/staff",
        icon: "bi-person-badge",
      },
      {
        label: "Chat",
        path: "/seller/chat",
        icon: "bi-chat-dots",
      },
      {
        label: "Reviews",
        path: "/seller/reviews",
        icon: "bi-star",
      },
      {
        label: "Notifications",
        path: "/seller/notifications",
        icon: "bi-bell",
      },
    ],
  },

  {
    section: "Business",
    items: [
      {
        label: "Payments",
        path: "/seller/payments",
        icon: "bi-credit-card",
      },
      {
        label: "Offers",
        path: "/seller/offers",
        icon: "bi-percent",
      },
      {
        label: "Analytics",
        path: "/seller/analytics",
        icon: "bi-bar-chart",
      },
      {
        label: "Reports",
        path: "/seller/reports",
        icon: "bi-file-earmark-bar-graph",
      },
    ],
  },

  {
    section: "Account",
    items: [
      {
        label: "Support",
        path: "/seller/support",
        icon: "bi-headset",
      },
      {
        label: "Profile",
        path: "/seller/profile",
        icon: "bi-person",
      },
      {
        label: "Store Settings",
        path: "/seller/settings",
        icon: "bi-gear",
      },
      {
        label: "Security",
        path: "/seller/security",
        icon: "bi-shield-check",
      },
    ],
  },
];

/* =========================================================
   SELLER SIDEBAR
========================================================= */

const SellerSidebar = ({
  open = false,
  onClose,
}) => {
  const location = useLocation();

  const {
    seller,
    logoutSeller,
  } = useSeller();

  /* =======================================================
     SELLER DATA
  ======================================================= */

  const owner =
    seller?.owner ||
    seller?.name ||
    "Seller";

  const storeName =
    seller?.storeName ||
    "SJR Fresh Dairy";

  const profileImage =
    seller?.avatar ||
    seller?.profileImage ||
    seller?.image ||
    "";

  const verified =
    seller?.verified ?? true;

  const ownerInitial =
    owner?.trim()?.charAt(0)?.toUpperCase() ||
    "S";

  /* =======================================================
     ACTIVE ROUTE
  ======================================================= */

  const currentPath = useMemo(
    () => location.pathname,
    [location.pathname]
  );

  /* =======================================================
     CLOSE SIDEBAR ON ROUTE CHANGE
  ======================================================= */

  useEffect(() => {
    if (
      typeof onClose === "function" &&
      window.innerWidth < DESKTOP_BREAKPOINT
    ) {
      onClose();
    }
  }, [
    currentPath,
    location.search,
    onClose,
  ]);

  /* =======================================================
     ESCAPE KEY
  ======================================================= */

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };

    window.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [
    open,
    onClose,
  ]);

  /* =======================================================
     BODY SCROLL LOCK
  ======================================================= */

  useEffect(() => {
    if (
      typeof document === "undefined" ||
      typeof window === "undefined"
    ) {
      return undefined;
    }

    const shouldLock =
      open &&
      window.innerWidth < DESKTOP_BREAKPOINT;

    if (shouldLock) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  /* =======================================================
     LOGOUT
  ======================================================= */

  const handleLogout = async () => {
    try {
      await logoutSeller?.();
    } catch (error) {
      console.error(
        "SJR CROWNIA seller logout error:",
        error
      );
    }
  };

  /* =======================================================
     NAV LINK
  ======================================================= */

  const renderNavItem = (item) => {
    const isCurrentItem =
      currentPath === item.path;

    return (
      <NavLink
        key={item.path}
        to={item.path}
        end={item.end}
        onClick={() => {
          if (
            typeof window !== "undefined" &&
            window.innerWidth < DESKTOP_BREAKPOINT
          ) {
            onClose?.();
          }
        }}
        className={({ isActive }) => `
          group
          relative
          flex
          min-h-[46px]
          w-full
          items-center
          gap-3
          overflow-hidden

          rounded-xl

          px-3
          py-2.5

          text-sm
          font-semibold

          transition-all
          duration-200
          ease-out

          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-seller-gold/70
          focus-visible:ring-offset-0

          motion-reduce:transition-none

          ${
            isActive
              ? `
                bg-white/[0.105]
                text-white

                shadow-[0_8px_24px_rgba(0,0,0,0.10)]
              `
              : `
                text-white/65

                hover:bg-white/[0.065]
                hover:text-white
              `
          }
        `}
      >
        {/* =================================================
            ACTIVE BACKGROUND GLOW
        ================================================= */}

        <span
          aria-hidden="true"
          className={`
            pointer-events-none
            absolute
            inset-y-0
            right-0
            w-20

            bg-gradient-to-l
            from-seller-gold/[0.06]
            to-transparent

            transition-opacity
            duration-300

            ${
              isCurrentItem
                ? "opacity-100"
                : "opacity-0"
            }
          `}
        />

        {/* =================================================
            ACTIVE GOLD INDICATOR
        ================================================= */}

        <span
          aria-hidden="true"
          className={`
            absolute
            left-0
            top-1/2

            h-7
            w-[3px]

            -translate-y-1/2

            rounded-r-full

            bg-seller-gold

            shadow-[0_0_12px_rgba(212,175,55,0.65)]

            transition-all
            duration-300

            ${
              isCurrentItem
                ? "opacity-100"
                : "opacity-0"
            }
          `}
        />

        {/* =================================================
            ICON
        ================================================= */}

        <span
          className={`
            relative
            z-10

            flex
            h-9
            w-9
            shrink-0

            items-center
            justify-center

            rounded-lg

            transition-all
            duration-200

            ${
              isCurrentItem
                ? `
                  bg-seller-gold
                  text-seller-navy

                  shadow-seller-gold

                  scale-100
                `
                : `
                  bg-white/[0.055]
                  text-white/55

                  group-hover:bg-white/[0.10]
                  group-hover:text-seller-gold-light
                  group-hover:scale-[1.04]
                `
            }

            motion-reduce:transition-none
          `}
        >
          <i
            className={`
              bi
              ${item.icon}
              text-[1rem]

              transition-transform
              duration-200

              group-hover:scale-105

              motion-reduce:transition-none
            `}
            aria-hidden="true"
          />
        </span>

        {/* =================================================
            LABEL
        ================================================= */}

        <span
          className="
            relative
            z-10

            min-w-0
            flex-1
            truncate

            tracking-[-0.01em]
          "
        >
          {item.label}
        </span>

        {/* =================================================
            ARROW
        ================================================= */}

        <i
          className="
            bi
            bi-chevron-right

            relative
            z-10

            shrink-0

            text-[0.58rem]

            text-white/20

            transition-all
            duration-200

            group-hover:translate-x-0.5
            group-hover:text-white/45

            motion-reduce:transition-none
          "
          aria-hidden="true"
        />

        {/* =================================================
            HOVER SHINE
        ================================================= */}

        <span
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            inset-y-0
            -left-20
            w-16

            skew-x-[-18deg]

            bg-gradient-to-r
            from-transparent
            via-white/[0.08]
            to-transparent

            opacity-0

            transition-all
            duration-500

            group-hover:left-[110%]
            group-hover:opacity-100

            motion-reduce:hidden
          "
        />
      </NavLink>
    );
  };

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <>
      {/* =====================================================
          MOBILE BACKDROP
      ===================================================== */}

      <div
        aria-hidden={!open}
        onMouseDown={(event) => {
          if (
            event.target ===
            event.currentTarget
          ) {
            onClose?.();
          }
        }}
        className={`
          fixed
          inset-0
          z-40

          bg-seller-navy-deep/55

          backdrop-blur-[3px]

          transition-all
          duration-300

          lg:hidden

          ${
            open
              ? "pointer-events-auto opacity-100"
              : "pointer-events-none opacity-0"
          }

          motion-reduce:transition-none
        `}
      />

      {/* =====================================================
          SIDEBAR
      ===================================================== */}

      <aside
        id="seller-sidebar"
        aria-label="Seller navigation"
        aria-hidden={
          !open &&
          typeof window !== "undefined" &&
          window.innerWidth < DESKTOP_BREAKPOINT
        }
        className={`
          fixed
          inset-y-0
          left-0
          z-50

          flex
          w-[280px]
          max-w-[calc(100vw-14px)]
          flex-col

          overflow-hidden

          border-r
          border-white/[0.10]

          bg-seller-navy-deep

          text-white

          shadow-[18px_0_60px_rgba(7,21,47,0.28)]

          transition-transform
          duration-300
          ease-[cubic-bezier(.22,1,.36,1)]

          motion-reduce:transition-none

          ${
            open
              ? "translate-x-0"
              : "-translate-x-full"
          }

          lg:translate-x-0
          lg:shadow-[8px_0_35px_rgba(7,21,47,0.12)]
        `}
      >
        {/* ===================================================
            BACKGROUND DECORATION
        =================================================== */}

        <div
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            inset-0
            overflow-hidden
          "
        >
          <div
            className="
              absolute
              -right-20
              -top-20

              h-56
              w-56

              rounded-full

              bg-seller-gold/[0.08]

              blur-3xl

              motion-safe:animate-seller-bg-pulse
              motion-reduce:animate-none
            "
          />

          <div
            className="
              absolute
              -bottom-24
              -left-24

              h-64
              w-64

              rounded-full

              bg-seller-navy-light/[0.30]

              blur-3xl
            "
          />

          <div
            className="
              absolute
              inset-0

              bg-[linear-gradient(rgba(255,255,255,0.018)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.018)_1px,transparent_1px)]

              bg-[size:32px_32px]

              opacity-30
            "
          />
        </div>

        {/* ===================================================
            CONTENT LAYER
        =================================================== */}

        <div
          className="
            relative
            z-10

            flex
            min-h-0
            flex-1
            flex-col
          "
        >
          {/* =================================================
              BRAND HEADER
          ================================================= */}

          <div
            className="
              relative
              shrink-0

              border-b
              border-white/[0.09]

              px-3
              py-3.5

              min-[375px]:px-4
              min-[375px]:py-4

              sm:px-5
            "
          >
            <div
              className="
                relative
                flex
                items-center
                gap-3
              "
            >
              {/* Logo */}

              <div
                className="
                  relative
                  flex
                  h-11
                  w-11
                  shrink-0

                  items-center
                  justify-center
                  overflow-hidden

                  rounded-xl

                  border
                  border-seller-gold/45

                  bg-white

                  shadow-seller-gold

                  transition-transform
                  duration-300

                  hover:scale-[1.03]

                  motion-reduce:transition-none
                "
              >
                <img
                  src="/images/logo.png"
                  alt="SJR CROWNIA"
                  className="
                    h-full
                    w-full
                    object-contain
                    p-1.5
                  "
                  onError={(event) => {
                    event.currentTarget.style.display =
                      "none";

                    const fallback =
                      event.currentTarget
                        .nextElementSibling;

                    if (fallback) {
                      fallback.classList.remove(
                        "hidden"
                      );
                    }
                  }}
                />

                <span
                  className="
                    hidden

                    text-sm
                    font-black

                    text-seller-navy
                  "
                >
                  S
                </span>
              </div>

              {/* Brand */}

              <div
                className="
                  min-w-0
                  flex-1
                "
              >
                <p
                  className="
                    m-0
                    truncate

                    text-sm
                    font-black

                    tracking-[0.13em]

                    text-white
                  "
                >
                  SJR CROWNIA
                </p>

                <div
                  className="
                    mt-1

                    flex
                    items-center
                    gap-1.5
                  "
                >
                  <span
                    className="
                      h-1.5
                      w-1.5
                      shrink-0

                      rounded-full

                      bg-seller-gold

                      shadow-[0_0_8px_rgba(212,175,55,0.65)]

                      motion-safe:animate-seller-status-pulse
                      motion-reduce:animate-none
                    "
                  />

                  <p
                    className="
                      m-0
                      truncate

                      text-[9px]
                      font-bold
                      uppercase
                      tracking-[0.15em]

                      text-seller-gold-light/75
                    "
                  >
                    Seller Portal
                  </p>
                </div>
              </div>

              {/* Mobile close */}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close seller navigation"
                className="
                  flex
                  h-9
                  w-9
                  shrink-0

                  items-center
                  justify-center

                  rounded-xl

                  border
                  border-white/[0.10]

                  bg-white/[0.05]

                  text-white/65

                  transition-all
                  duration-200

                  hover:border-seller-gold/30
                  hover:bg-seller-gold/10
                  hover:text-seller-gold-light

                  active:scale-95

                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-seller-gold/70

                  lg:hidden

                  motion-reduce:transition-none
                  motion-reduce:active:scale-100
                "
              >
                <i
                  className="
                    bi
                    bi-x-lg
                    text-sm
                  "
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          {/* =================================================
              SELLER PROFILE
          ================================================= */}

          <div
            className="
              shrink-0

              border-b
              border-white/[0.09]

              p-3

              min-[375px]:p-4
            "
          >
            <div
              className="
                group
                relative

                flex
                items-center
                gap-3

                overflow-hidden

                rounded-2xl

                border
                border-white/[0.09]

                bg-white/[0.045]

                p-3

                transition-all
                duration-300

                hover:border-seller-gold/20
                hover:bg-white/[0.06]

                motion-reduce:transition-none
              "
            >
              <div
                aria-hidden="true"
                className="
                  pointer-events-none

                  absolute
                  -right-8
                  -top-8

                  h-20
                  w-20

                  rounded-full

                  bg-seller-gold/[0.07]

                  blur-2xl

                  transition-opacity
                  duration-300

                  group-hover:opacity-100
                "
              />

              {/* Avatar */}

              <div
                className="
                  relative
                  h-10
                  w-10
                  shrink-0

                  overflow-hidden

                  rounded-full

                  border-2
                  border-seller-gold/50

                  bg-white

                  shadow-[0_5px_16px_rgba(0,0,0,0.18)]

                  transition-all
                  duration-300

                  group-hover:border-seller-gold
                  group-hover:shadow-seller-gold

                  motion-reduce:transition-none
                "
              >
                {profileImage ? (
                  <img
                    src={profileImage}
                    alt=""
                    className="
                      h-full
                      w-full
                      object-cover
                    "
                  />
                ) : (
                  <div
                    className="
                      flex
                      h-full
                      w-full

                      items-center
                      justify-center

                      bg-gradient-to-br
                      from-seller-gold
                      to-seller-gold-light

                      text-sm
                      font-black

                      text-seller-navy
                    "
                  >
                    {ownerInitial}
                  </div>
                )}

                <span
                  className="
                    absolute
                    bottom-0
                    right-0

                    h-2.5
                    w-2.5

                    rounded-full

                    border-2
                    border-seller-navy-deep

                    bg-seller-success-500

                    motion-safe:animate-seller-status-pulse
                    motion-reduce:animate-none
                  "
                  title="Store online"
                />
              </div>

              {/* Seller information */}

              <div
                className="
                  relative

                  min-w-0
                  flex-1
                "
              >
                <div
                  className="
                    flex
                    min-w-0
                    items-center
                    gap-1.5
                  "
                >
                  <p
                    className="
                      m-0
                      min-w-0
                      truncate

                      text-xs
                      font-bold

                      text-white
                    "
                  >
                    {owner}
                  </p>

                  {verified && (
                    <i
                      className="
                        bi
                        bi-patch-check-fill
                        shrink-0

                        text-[11px]

                        text-seller-gold
                      "
                      title="Verified seller"
                      aria-label="Verified seller"
                    />
                  )}
                </div>

                <p
                  className="
                    m-0
                    mt-0.5
                    truncate

                    text-[10px]

                    text-white/45
                  "
                >
                  {storeName}
                </p>
              </div>

              {/* Profile arrow */}

              <i
                className="
                  bi
                  bi-chevron-right

                  shrink-0

                  text-[9px]

                  text-white/20

                  transition-all
                  duration-200

                  group-hover:translate-x-0.5
                  group-hover:text-seller-gold

                  motion-reduce:transition-none
                "
                aria-hidden="true"
              />
            </div>
          </div>

          {/* =================================================
              NAVIGATION
          ================================================= */}

          <nav
            aria-label="Seller portal sections"
            className="
              min-h-0
              flex-1

              overflow-y-auto
              overscroll-contain

              px-2.5
              py-4

              min-[375px]:px-3

              sm:py-5

              [scrollbar-width:thin]
              [scrollbar-color:rgba(212,175,55,.45)_transparent]
            "
          >
            {navigationItems.map(
              (section) => (
                <div
                  key={section.section}
                  className="
                    mb-5
                    last:mb-1
                  "
                >
                  {/* Section title */}

                  <div
                    className="
                      mb-2

                      flex
                      items-center
                      gap-2

                      px-3
                    "
                  >
                    <span
                      aria-hidden="true"
                      className="
                        h-px
                        w-4
                        shrink-0

                        bg-seller-gold/40
                      "
                    />

                    <span
                      className="
                        truncate

                        text-[9px]
                        font-black
                        uppercase
                        tracking-[0.18em]

                        text-seller-gold-light/55
                      "
                    >
                      {section.section}
                    </span>

                    <span
                      aria-hidden="true"
                      className="
                        h-px
                        min-w-0
                        flex-1

                        bg-white/[0.05]
                      "
                    />
                  </div>

                  {/* Section links */}

                  <div
                    className="
                      space-y-1
                    "
                  >
                    {section.items.map(
                      renderNavItem
                    )}
                  </div>
                </div>
              )
            )}
          </nav>

          {/* =================================================
              BOTTOM AREA
          ================================================= */}

          <div
            className="
              shrink-0

              border-t
              border-white/[0.09]

              p-3

              min-[375px]:p-4
            "
          >
            {/* Store status */}

            <div
              className="
                mb-3

                flex
                items-center
                justify-between

                rounded-xl

                border
                border-seller-gold/15

                bg-seller-gold/[0.055]

                px-3
                py-2.5
              "
            >
              <div
                className="
                  flex
                  min-w-0
                  items-center
                  gap-2
                "
              >
                <span
                  className="
                    h-2
                    w-2
                    shrink-0

                    rounded-full

                    bg-seller-success-500

                    shadow-[0_0_8px_rgba(34,197,94,0.45)]

                    motion-safe:animate-seller-status-pulse
                    motion-reduce:animate-none
                  "
                />

                <span
                  className="
                    truncate

                    text-[10px]
                    font-semibold

                    text-white/60
                  "
                >
                  Store Active
                </span>
              </div>

              <i
                className="
                  bi
                  bi-shop

                  shrink-0

                  text-xs

                  text-seller-gold
                "
                aria-hidden="true"
              />
            </div>

            {/* Logout */}

            <button
              type="button"
              onClick={handleLogout}
              className="
                group

                flex
                min-h-[44px]
                w-full

                items-center
                gap-3

                rounded-xl

                border
                border-white/[0.09]

                bg-white/[0.035]

                px-3
                py-2.5

                text-left

                text-sm
                font-semibold

                text-white/60

                transition-all
                duration-200

                hover:border-red-400/20
                hover:bg-red-400/[0.07]
                hover:text-red-300

                active:scale-[0.99]

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-red-300/50

                motion-reduce:transition-none
                motion-reduce:active:scale-100
              "
            >
              <span
                className="
                  flex
                  h-9
                  w-9
                  shrink-0

                  items-center
                  justify-center

                  rounded-lg

                  bg-white/[0.055]

                  text-white/55

                  transition-all
                  duration-200

                  group-hover:bg-red-400/10
                  group-hover:text-red-300

                  motion-reduce:transition-none
                "
              >
                <i
                  className="
                    bi
                    bi-box-arrow-right
                    text-base
                  "
                  aria-hidden="true"
                />
              </span>

              <span className="truncate">
                Logout
              </span>

              <i
                className="
                  bi
                  bi-arrow-right

                  ml-auto

                  text-xs

                  text-white/20

                  transition-all
                  duration-200

                  group-hover:translate-x-0.5
                  group-hover:text-red-300

                  motion-reduce:transition-none
                "
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};

export default SellerSidebar;