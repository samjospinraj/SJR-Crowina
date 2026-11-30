"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER HEADER

   FILE:
   src/components/seller/layout/SellerHeader.jsx

   COMPANION:
   src/components/seller/layout/SellerSidebar.jsx

   BREAKPOINT CONTRACT (from src/index.css @theme)
   ---------------------------------------------------------
     2xs  320px
     xs   360px
     sm   375px
     smd  480px
     md   640px
     lg   768px   ← "tablet" territory
     xl   1024px  ← true desktop
     2xl  1280px
     3xl  1536px
     4xl  1920px
     5xl  2560px

   FIX IN THIS REVISION
   ---------------------------------------------------------
   • owner resolution now checks sellerName FIRST (profile
     source of truth), then falls back through a safe chain.
   • Rejects the corrupted "sa as" pattern (and other obvious
     single/double-char fragments) so partial data never
     leaks into the UI.
   • Never combines firstName + lastName unless BOTH have at
     least 2 characters and the result isn't the known bad
     value.
   • Falls back to storeName, then "Seller", as final
     options.

   RESPONSIBILITIES
   ---------------------------------------------------------
   • Sticky royal header for the seller portal
   • Mobile menu toggle (drives SellerSidebar)
   • Desktop search + mobile search overlay (Ctrl/⌘ + K)
   • Notifications / messages / profile shortcuts
   • Reads seller identity from SellerContext with safe
     fallbacks so the header never renders blank
   • Full keyboard + screen-reader support
   • Respects prefers-reduced-motion
========================================================= */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useNavigate } from "react-router-dom";

import { useSeller } from "../../contexts/seller/SellerContext";

/* =========================================================
   CONSTANTS
========================================================= */

const MOBILE_BREAKPOINT = 640;

const LOGO_SRC = "/images/sjr-crownia.png";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

/* =========================================================
   SAFE HELPERS
========================================================= */

const getSafeCount = (value, fallback = 0) => {
  const number = Number(value);
  if (Number.isFinite(number) && number > 0) return number;
  return fallback;
};

const safeString = (value, fallback = "") => {
  if (value === null || value === undefined) return fallback;
  const str = String(value).trim();
  return str || fallback;
};

const getInitial = (value) => {
  const str = safeString(value, "S");
  return str.charAt(0).toUpperCase();
};

/**
 * Picks the first non-empty trimmed string from the list.
 * Ignores whitespace-only values.
 */
const firstNonEmptyString = (...candidates) => {
  for (const c of candidates) {
    if (typeof c === "string") {
      const trimmed = c.trim();
      if (trimmed) return trimmed;
    }
  }
  return "";
};

/* =========================================================
   BRAND LOGO (with graceful fallback)
========================================================= */

const BrandLogo = ({ size = "md", animate = false }) => {
  const [failed, setFailed] = useState(false);

  const boxClass =
    size === "lg"
      ? "h-10 w-10 xl:h-11 xl:w-11"
      : "h-9 w-9";

  const padClass =
    size === "lg" ? "p-1 xl:p-1.5" : "p-1";

  return (
    <div
      className={`
        relative
        ${boxClass}
        flex
        shrink-0
        items-center
        justify-center
        overflow-hidden

        rounded-xl

        border
        border-seller-gold/45

        bg-gradient-to-br
        from-white
        via-seller-gold-50
        to-seller-gold-100

        shadow-[0_5px_16px_rgba(212,175,55,0.14)]

        transition-all
        duration-300

        ${animate ? "motion-safe:animate-seller-logo motion-reduce:animate-none" : ""}
      `}
    >
      <div
        aria-hidden="true"
        className="
          absolute
          inset-0
          rounded-xl

          bg-gradient-to-br
          from-seller-gold/10
          via-transparent
          to-seller-navy/5
        "
      />

      {failed ? (
        <span
          aria-hidden="true"
          className="
            relative

            text-[10px]
            font-black
            uppercase
            tracking-[0.05em]

            text-seller-gold-deep
          "
        >
          SJR
        </span>
      ) : (
        <img
          src={LOGO_SRC}
          alt=""
          loading="eager"
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
          className={`
            relative
            h-full
            w-full
            object-contain
            ${padClass}
          `}
        />
      )}
    </div>
  );
};

/* =========================================================
   SELLER HEADER
========================================================= */

const SellerHeader = ({
  sidebarOpen = false,
  onMenuClick,
  onCloseSidebar,
}) => {
  const navigate = useNavigate();

  const { seller } = useSeller();

  /* =======================================================
     STATE
  ======================================================= */

  const [searchValue, setSearchValue] = useState("");

  const [searchOpen, setSearchOpen] = useState(false);

  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth < MOBILE_BREAKPOINT;
  });

  const [mounted, setMounted] = useState(false);

  /* =======================================================
     REFS
  ======================================================= */

  const desktopSearchInputRef = useRef(null);

  const mobileSearchInputRef = useRef(null);

  const mobileDialogRef = useRef(null);

  const previousActiveElementRef = useRef(null);

  const bodyOverflowRef = useRef("");

  /* =======================================================
     MOUNT FLAG
  ======================================================= */

  useEffect(() => {
    setMounted(true);
  }, []);

  /* =======================================================
     SELLER DATA
     ---------------------------------------------------------
     Priority for `owner`:
       1. seller.sellerName        ← profile source of truth
       2. seller.owner
       3. seller.name
       4. seller.fullName / full_name
       5. firstName + lastName  (only when BOTH look valid)
       6. firstName alone (only when valid)
       7. lastName alone (only when valid)
       8. storeName (fallback)
       9. "Seller" (final)

     Rejects obvious garbage:
       • Empty / whitespace-only strings
       • Fragments shorter than 2 chars
       • The literal "sa as" (known corrupted value)
  ======================================================= */

  const owner = useMemo(() => {
    /* 1. Preferred explicit fields (in order) */
    const explicit = firstNonEmptyString(
      seller?.sellerName,
      seller?.seller_name,
      seller?.owner,
      seller?.fullName,
      seller?.full_name,
      seller?.name
    );

    if (explicit) return explicit;

    /* 2. firstName + lastName fallback, with validity checks */
    const first =
      typeof seller?.firstName === "string"
        ? seller.firstName.trim()
        : typeof seller?.first_name === "string"
        ? seller.first_name.trim()
        : "";

    const last =
      typeof seller?.lastName === "string"
        ? seller.lastName.trim()
        : typeof seller?.last_name === "string"
        ? seller.last_name.trim()
        : "";

    /* Reject the specific corrupted values that arise from a
       bad split ("sa" / "as") or other very-short fragments. */
    const isSuspectFragment = (s) =>
      !s || s.length < 2 || s.toLowerCase() === "sa" || s.toLowerCase() === "as";

    const firstOk = !isSuspectFragment(first);
    const lastOk = !isSuspectFragment(last);

    if (firstOk && lastOk) {
      const combined = `${first} ${last}`.replace(/\s+/g, " ").trim();
      if (combined.toLowerCase() !== "sa as") return combined;
    }

    if (firstOk) return first;
    if (lastOk) return last;

    /* 3. storeName fallback */
    const store = firstNonEmptyString(
      seller?.storeName,
      seller?.store_name,
      seller?.businessName,
      seller?.business_name
    );
    if (store) return store;

    /* 4. Final */
    return "Seller";
  }, [seller]);

  const storeName = useMemo(() => {
    return (
      firstNonEmptyString(
        seller?.storeName,
        seller?.store_name,
        seller?.businessName,
        seller?.business_name
      ) || "SJR Fresh Dairy"
    );
  }, [seller]);

  const profileImage = useMemo(() => {
    return firstNonEmptyString(
      seller?.avatar,
      seller?.profileImage,
      seller?.profile_image,
      seller?.image,
      seller?.logo
    );
  }, [seller]);

  const verified = useMemo(() => {
    if (!seller) return true;
    const v = seller.verified ?? seller.isVerified ?? seller.is_verified;
    return v === undefined ? true : Boolean(v);
  }, [seller]);

  const notificationCount = useMemo(
    () =>
      getSafeCount(
        seller?.notificationCount ?? seller?.unreadNotifications,
        3
      ),
    [seller]
  );

  const messageCount = useMemo(
    () =>
      getSafeCount(
        seller?.messageCount ?? seller?.unreadMessages,
        2
      ),
    [seller]
  );

  const ownerInitial = useMemo(() => getInitial(owner), [owner]);

  /* =======================================================
     DEVICE DETECTION
  ======================================================= */

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const mediaQuery = window.matchMedia(
      `(max-width: ${MOBILE_BREAKPOINT - 1}px)`
    );

    const updateMobileState = (event) => {
      setIsMobile(event.matches);
    };

    setIsMobile(mediaQuery.matches);

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", updateMobileState);
    } else {
      mediaQuery.addListener(updateMobileState);
    }

    return () => {
      if (typeof mediaQuery.removeEventListener === "function") {
        mediaQuery.removeEventListener("change", updateMobileState);
      } else {
        mediaQuery.removeListener(updateMobileState);
      }
    };
  }, []);

  /* =======================================================
     OPEN SEARCH
  ======================================================= */

  const openSearch = useCallback(() => {
    if (typeof window === "undefined") return;

    if (isMobile) {
      previousActiveElementRef.current = document.activeElement;

      setSearchOpen(true);

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          mobileSearchInputRef.current?.focus();
        });
      });

      return;
    }

    window.requestAnimationFrame(() => {
      desktopSearchInputRef.current?.focus();
    });
  }, [isMobile]);

  /* =======================================================
     CLOSE SEARCH
  ======================================================= */

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchValue("");

    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        const previousElement = previousActiveElementRef.current;

        if (
          previousElement &&
          typeof previousElement.focus === "function" &&
          document.contains(previousElement)
        ) {
          previousElement.focus();
        }

        previousActiveElementRef.current = null;
      });
    }
  }, []);

  /* =======================================================
     CLEAR SEARCH
  ======================================================= */

  const clearSearch = useCallback(() => {
    setSearchValue("");

    if (typeof window === "undefined") return;

    window.requestAnimationFrame(() => {
      if (isMobile) {
        mobileSearchInputRef.current?.focus();
      } else {
        desktopSearchInputRef.current?.focus();
      }
    });
  }, [isMobile]);

  /* =======================================================
     SEARCH SUBMIT
  ======================================================= */

  const handleSearchSubmit = useCallback(
    (event) => {
      event.preventDefault();

      const query = searchValue.trim();

      if (!query) return;

      setSearchOpen(false);
      setSearchValue("");

      navigate(`/seller/search?q=${encodeURIComponent(query)}`);
    },
    [navigate, searchValue]
  );

  /* =======================================================
     KEYBOARD SHORTCUT (Ctrl/⌘ + K)
  ======================================================= */

  useEffect(() => {
    const handleKeyDown = (event) => {
      const isShortcut =
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k";

      if (!isShortcut) return;

      event.preventDefault();

      openSearch();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [openSearch]);

  /* =======================================================
     ESCAPE KEY
  ======================================================= */

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;

      if (searchOpen) {
        closeSearch();
        return;
      }

      desktopSearchInputRef.current?.blur();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [searchOpen, closeSearch]);

  /* =======================================================
     MOBILE BODY SCROLL LOCK
  ======================================================= */

  useEffect(() => {
    if (typeof document === "undefined") return undefined;

    if (searchOpen && isMobile) {
      bodyOverflowRef.current = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = bodyOverflowRef.current || "";
    }

    return () => {
      document.body.style.overflow = bodyOverflowRef.current || "";
    };
  }, [searchOpen, isMobile]);

  /* =======================================================
     MOBILE FOCUS TRAP
  ======================================================= */

  useEffect(() => {
    if (!searchOpen || !isMobile) return undefined;

    const handleTab = (event) => {
      if (event.key !== "Tab") return;

      const container = mobileDialogRef.current;
      if (!container) return;

      const focusable = Array.from(
        container.querySelectorAll(FOCUSABLE_SELECTOR)
      ).filter((el) => !el.hasAttribute("disabled"));

      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
        return;
      }

      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleTab);

    return () => {
      window.removeEventListener("keydown", handleTab);
    };
  }, [searchOpen, isMobile]);

  /* =======================================================
     CLOSE SEARCH AFTER RESIZE TO DESKTOP
  ======================================================= */

  useEffect(() => {
    if (!isMobile && searchOpen) {
      setSearchOpen(false);
    }
  }, [isMobile, searchOpen]);

  /* =======================================================
     MENU TOGGLE
  ======================================================= */

  const handleMenuToggle = useCallback(() => {
    if (sidebarOpen) {
      onCloseSidebar?.();
    } else {
      onMenuClick?.();
    }
  }, [sidebarOpen, onCloseSidebar, onMenuClick]);

  /* =======================================================
     PLATFORM SHORTCUT LABEL
  ======================================================= */

  const shortcutKey = useMemo(() => {
    if (
      typeof navigator !== "undefined" &&
      /Mac|iPhone|iPad|iPod/i.test(navigator.platform || "")
    ) {
      return "⌘";
    }
    return "Ctrl";
  }, []);

  /* =======================================================
     NAVIGATION HELPERS
  ======================================================= */

  const goToNotifications = useCallback(() => {
    navigate("/seller/notifications");
  }, [navigate]);

  const goToMessages = useCallback(() => {
    navigate("/seller/chat");
  }, [navigate]);

  const goToProfile = useCallback(() => {
    navigate("/seller/profile");
  }, [navigate]);

  const goToSellerHome = useCallback(() => {
    navigate("/seller");
  }, [navigate]);

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <>
      {/* =====================================================
          MAIN HEADER
      ===================================================== */}

      <header
        className="
          sticky
          top-0
          z-40
          w-full

          border-b
          border-seller-border

          bg-white/95

          shadow-[0_5px_24px_rgba(7,21,47,0.07)]

          backdrop-blur-2xl

          motion-safe:animate-seller-slide-down
          motion-reduce:animate-none
        "
      >
        {/* TOP ROYAL LINE */}
        <div
          aria-hidden="true"
          className="
            absolute
            inset-x-0
            top-0
            h-[2px]
            overflow-hidden

            bg-gradient-to-r
            from-transparent
            via-seller-gold
            to-transparent
          "
        >
          <div
            className="
              h-full
              w-1/3

              bg-gradient-to-r
              from-transparent
              via-white/80
              to-transparent

              motion-safe:animate-seller-image-shine
              motion-reduce:animate-none
            "
          />
        </div>

        {/* HEADER INNER */}
        <div
          className="
            relative
            mx-auto
            flex
            h-[64px]
            w-full
            max-w-[2200px]
            items-center

            gap-1.5
            px-2.5

            min-[360px]:gap-2
            min-[360px]:px-3

            min-[400px]:gap-2.5
            min-[400px]:px-4

            md:h-[68px]
            md:gap-3
            md:px-5

            xl:gap-3
            xl:px-8

            2xl:px-12

            3xl:px-16

            4xl:px-20

            5xl:px-24
          "
        >
          {/* =================================================
              LEFT BRAND AREA
          ================================================= */}

          <div
            className="
              flex
              min-w-0
              shrink-0
              items-center
              gap-2

              xl:gap-2.5
            "
          >
            {/* MENU BUTTON */}
            <button
              type="button"
              onClick={handleMenuToggle}
              aria-label={
                sidebarOpen
                  ? "Close seller navigation"
                  : "Open seller navigation"
              }
              aria-expanded={sidebarOpen}
              aria-controls="seller-sidebar"
              className="
                flex
                h-9
                w-9
                shrink-0
                items-center
                justify-center

                rounded-xl

                border
                border-seller-border

                bg-white

                text-seller-navy

                shadow-sm

                transition-all
                duration-200

                hover:border-seller-gold/60
                hover:bg-seller-gold-50
                hover:text-seller-gold-deep
                hover:shadow-seller-gold

                active:scale-95

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2

                xl:hidden

                motion-reduce:transition-none
                motion-reduce:active:scale-100
              "
            >
              <i
                className={
                  sidebarOpen
                    ? "bi bi-x-lg text-sm"
                    : "bi bi-list text-lg"
                }
                aria-hidden="true"
              />
            </button>

            {/* COMPACT BRAND (below xl) */}
            <button
              type="button"
              onClick={goToSellerHome}
              aria-label="Go to seller home"
              className="
                flex
                items-center
                gap-2

                rounded-xl

                px-0.5
                py-0.5

                transition-all
                duration-200

                active:scale-95

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2

                xl:hidden

                motion-reduce:transition-none
                motion-reduce:active:scale-100
              "
            >
              <BrandLogo size="md" animate />

              <div
                className="
                  hidden
                  min-w-0

                  min-[380px]:block
                "
              >
                <p
                  className="
                    m-0

                    text-[9px]
                    font-black
                    uppercase
                    tracking-[0.14em]
                    leading-none

                    text-seller-navy
                  "
                >
                  SJR
                </p>

                <p
                  className="
                    m-0
                    mt-0.5

                    text-[8px]
                    font-bold
                    uppercase
                    tracking-[0.12em]
                    leading-none

                    text-seller-gold-deep
                  "
                >
                  Seller
                </p>
              </div>
            </button>

            {/* FULL DESKTOP BRAND (xl+) */}
            <button
              type="button"
              onClick={goToSellerHome}
              aria-label="Go to seller home"
              className="
                group
                hidden
                items-center
                gap-2.5

                rounded-xl

                px-1.5
                py-1

                xl:flex

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2

                motion-reduce:transition-none
              "
            >
              <BrandLogo size="lg" />

              <div className="min-w-0">
                <div
                  className="
                    flex
                    items-center
                    gap-1.5
                  "
                >
                  <p
                    className="
                      m-0
                      truncate

                      text-xs
                      font-black
                      uppercase
                      tracking-[0.13em]

                      text-seller-navy
                    "
                  >
                    SJR CROWNIA
                  </p>

                  <span
                    className="
                      rounded-full

                      border
                      border-seller-gold/30

                      bg-seller-gold-50

                      px-1.5
                      py-0.5

                      text-[7px]
                      font-black
                      uppercase
                      tracking-[0.08em]

                      text-seller-gold-deep
                    "
                  >
                    Seller
                  </span>
                </div>

                <p
                  className="
                    m-0
                    mt-0.5

                    text-[12px]
                    font-semibold

                    text-seller-muted
                  "
                >
                  Seller Management Center
                </p>
              </div>
            </button>
          </div>

          {/* =================================================
              DESKTOP SEARCH (md+)
              Ctrl K chip only at xl+ (1024px+)
          ================================================= */}

          <form
            role="search"
            onSubmit={handleSearchSubmit}
            className="
              hidden
              min-w-0
              flex-1

              md:block
            "
          >
            <div
              className="
                relative
                mx-auto
                w-full

                md:max-w-[260px]

                lg:max-w-[320px]

                xl:max-w-[380px]

                2xl:max-w-[460px]

                3xl:max-w-[560px]

                4xl:max-w-[680px]
              "
            >
              <div
                aria-hidden="true"
                className="
                  pointer-events-none
                  absolute
                  left-3.5
                  top-1/2
                  z-10

                  flex
                  -translate-y-1/2
                  items-center
                  justify-center

                  text-seller-muted
                "
              >
                <i className="bi bi-search text-sm" />
              </div>

              <input
                ref={desktopSearchInputRef}
                type="search"
                value={searchValue}
                onChange={(event) => setSearchValue(event.target.value)}
                placeholder="Search products, orders..."
                aria-label="Search seller portal"
                autoComplete="off"
                spellCheck="false"
                enterKeyHint="search"
                className="
                  h-10
                  w-full

                  rounded-xl

                  border
                  border-seller-border

                  bg-seller-surface-soft

                  pl-10
                  pr-10

                  text-sm
                  text-seller-text

                  shadow-sm

                  outline-none

                  transition-all
                  duration-200

                  placeholder:text-seller-muted/65

                  hover:border-seller-border-medium
                  hover:bg-white

                  focus:border-seller-gold
                  focus:bg-white
                  focus:ring-4
                  focus:ring-seller-gold/10
                  focus:shadow-seller-gold

                  xl:pr-20

                  motion-reduce:transition-none
                "
              />

              {searchValue && (
                <button
                  type="button"
                  onClick={clearSearch}
                  aria-label="Clear search"
                  tabIndex={-1}
                  className="
                    absolute
                    right-2
                    top-1/2

                    flex
                    h-7
                    w-7
                    -translate-y-1/2
                    items-center
                    justify-center

                    rounded-lg

                    text-seller-muted

                    transition-all
                    duration-200

                    hover:bg-seller-gold-50
                    hover:text-seller-navy

                    active:scale-90

                    focus-visible:outline-none
                    focus-visible:ring-2
                    focus-visible:ring-seller-gold

                    xl:right-11

                    motion-reduce:transition-none
                    motion-reduce:active:scale-100
                  "
                >
                  <i className="bi bi-x text-base" aria-hidden="true" />
                </button>
              )}

              <span
                aria-hidden="true"
                className="
                  absolute
                  right-2
                  top-1/2

                  hidden
                  -translate-y-1/2
                  items-center

                  rounded-md

                  border
                  border-seller-border

                  bg-white

                  px-1.5
                  py-0.5

                  text-[9px]
                  font-bold

                  text-seller-muted

                  shadow-sm

                  xl:flex
                "
              >
                {shortcutKey} K
              </span>
            </div>
          </form>

          {/* FLEX SPACER */}
          <div className="min-w-0 flex-1" />

          {/* =================================================
              HEADER ACTIONS
          ================================================= */}

          <div
            className="
              flex
              shrink-0
              items-center

              gap-1

              min-[360px]:gap-1.5

              min-[400px]:gap-2
            "
          >
            {/* MOBILE SEARCH BUTTON */}
            <button
              type="button"
              onClick={openSearch}
              aria-label="Open search"
              aria-haspopup="dialog"
              className="
                flex
                h-9
                w-9
                shrink-0
                items-center
                justify-center

                rounded-xl

                border
                border-seller-border

                bg-white

                text-seller-navy

                shadow-sm

                transition-all
                duration-200

                hover:border-seller-gold/60
                hover:bg-seller-gold-50
                hover:text-seller-gold-deep
                hover:shadow-seller-gold

                active:scale-95

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2

                md:hidden

                motion-reduce:transition-none
                motion-reduce:active:scale-100
              "
            >
              <i className="bi bi-search text-sm" aria-hidden="true" />
            </button>

            {/* NOTIFICATIONS */}
            <button
              type="button"
              onClick={goToNotifications}
              aria-label={
                notificationCount > 0
                  ? `${notificationCount} unread notifications`
                  : "Notifications"
              }
              className="
                group
                relative

                flex
                h-9
                w-9
                shrink-0
                items-center
                justify-center

                rounded-xl

                border
                border-seller-border

                bg-white

                text-seller-navy

                shadow-sm

                transition-all
                duration-200

                hover:border-seller-gold/60
                hover:bg-seller-gold-50
                hover:text-seller-gold-deep
                hover:shadow-seller-gold

                active:scale-95

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2

                motion-reduce:transition-none
                motion-reduce:active:scale-100
              "
            >
              <i
                className="
                  bi
                  bi-bell
                  text-sm

                  transition-transform
                  duration-200

                  group-hover:scale-110

                  motion-reduce:transition-none
                "
                aria-hidden="true"
              />

              {notificationCount > 0 && (
                <span
                  className="
                    absolute
                    -right-1
                    -top-1

                    flex
                    min-h-[17px]
                    min-w-[17px]

                    items-center
                    justify-center

                    rounded-full

                    border-2
                    border-white

                    bg-seller-gold

                    px-1

                    text-[8px]
                    font-black
                    leading-none

                    text-seller-navy

                    shadow-seller-gold

                    motion-safe:animate-seller-badge-pop
                    motion-reduce:animate-none
                  "
                >
                  {notificationCount > 99 ? "99+" : notificationCount}
                </span>
              )}
            </button>

            {/* MESSAGES (md+) */}
            <button
              type="button"
              onClick={goToMessages}
              aria-label={
                messageCount > 0
                  ? `${messageCount} unread messages`
                  : "Messages"
              }
              className="
                group
                relative

                hidden
                h-9
                w-9
                shrink-0
                items-center
                justify-center

                rounded-xl

                border
                border-seller-border

                bg-white

                text-seller-navy

                shadow-sm

                transition-all
                duration-200

                hover:border-seller-gold/60
                hover:bg-seller-gold-50
                hover:text-seller-gold-deep
                hover:shadow-seller-gold

                active:scale-95

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2

                md:flex

                motion-reduce:transition-none
                motion-reduce:active:scale-100
              "
            >
              <i
                className="
                  bi
                  bi-chat-dots
                  text-sm

                  transition-transform
                  duration-200

                  group-hover:scale-110

                  motion-reduce:transition-none
                "
                aria-hidden="true"
              />

              {messageCount > 0 && (
                <span
                  className="
                    absolute
                    -right-1
                    -top-1

                    flex
                    min-h-[17px]
                    min-w-[17px]

                    items-center
                    justify-center

                    rounded-full

                    border-2
                    border-white

                    bg-seller-navy

                    px-1

                    text-[8px]
                    font-black
                    leading-none

                    text-white

                    shadow-sm

                    motion-safe:animate-seller-badge-pop
                    motion-reduce:animate-none
                  "
                >
                  {messageCount > 99 ? "99+" : messageCount}
                </span>
              )}
            </button>

            {/* PROFILE */}
            <button
              type="button"
              onClick={goToProfile}
              aria-label={`Open profile for ${owner}`}
              className="
                group
                ml-0.5

                flex
                min-w-0
                items-center
                gap-1.5

                rounded-xl

                p-1

                transition-all
                duration-200

                hover:bg-seller-gold-50

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-seller-gold
                focus-visible:ring-offset-2

                xl:gap-2

                motion-reduce:transition-none
              "
            >
              {/* AVATAR */}
              <div
                className="
                  relative
                  h-9
                  w-9
                  shrink-0

                  overflow-visible

                  rounded-full

                  transition-all
                  duration-300

                  xl:h-10
                  xl:w-10

                  motion-reduce:transition-none
                "
              >
                <div
                  className="
                    relative
                    h-full
                    w-full
                    overflow-hidden

                    rounded-full

                    border-2
                    border-seller-gold/50

                    bg-gradient-to-br
                    from-seller-navy
                    to-seller-navy-light

                    shadow-[0_5px_18px_rgba(7,29,73,0.16)]

                    transition-all
                    duration-300

                    group-hover:border-seller-gold
                    group-hover:shadow-seller-gold

                    motion-reduce:transition-none
                  "
                >
                  {profileImage && mounted ? (
                    <img
                      src={profileImage}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      onError={(event) => {
                        event.currentTarget.style.display = "none";
                      }}
                      className="
                        h-full
                        w-full
                        object-cover
                      "
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="
                        flex
                        h-full
                        w-full
                        items-center
                        justify-center

                        bg-gradient-to-br
                        from-seller-navy
                        to-seller-navy-light

                        text-xs
                        font-black

                        text-seller-gold
                      "
                    >
                      {ownerInitial}
                    </div>
                  )}
                </div>

                {verified && (
                  <span
                    className="
                      pointer-events-none
                      absolute
                      -bottom-0.5
                      -right-0.5

                      flex
                      h-3.5
                      w-3.5

                      items-center
                      justify-center

                      rounded-full

                      border-2
                      border-white

                      bg-seller-gold

                      shadow-sm
                    "
                    title="Verified seller"
                    aria-label="Verified seller"
                  >
                    <i
                      className="
                        bi
                        bi-check

                        text-[7px]
                        font-black                        text-seller-navy
                      "
                      aria-hidden="true"
                    />
                  </span>
                )}
              </div>

              {/* PROFILE INFO — xl+ only */}
              <div
                className="
                  hidden
                  min-w-0
                  max-w-[160px]

                  text-left

                  xl:block

                  2xl:max-w-[200px]

                  3xl:max-w-[220px]
                "
              >
                <div
                  className="
                    flex
                    min-w-0
                    items-center
                    gap-1
                  "
                >
                  <p
                    className="
                      m-0
                      min-w-0
                      truncate

                      text-xs
                      font-black

                      text-seller-text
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

                        text-[10px]

                        text-seller-gold-deep
                      "
                      aria-hidden="true"
                    />
                  )}
                </div>

                <p
                  className="
                    m-0
                    mt-0.5
                    truncate

                    text-[9px]
                    font-medium

                    text-seller-muted
                  "
                >
                  {storeName}
                </p>
              </div>

              {/* CHEVRON — xl+ only */}
              <i
                className="
                  bi
                  bi-chevron-down

                  hidden
                  text-[9px]
                  text-seller-muted

                  transition-all
                  duration-200

                  group-hover:translate-y-0.5
                  group-hover:text-seller-navy

                  xl:block

                  motion-reduce:transition-none
                "
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {/* BOTTOM GOLD ACCENT */}
        <div
          aria-hidden="true"
          className="
            h-px
            w-full

            bg-gradient-to-r
            from-transparent
            via-seller-gold/30
            to-transparent
          "
        />
      </header>

      {/* =====================================================
          MOBILE SEARCH OVERLAY
      ===================================================== */}

      {searchOpen && isMobile && (
        <div
          ref={mobileDialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Seller search"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeSearch();
            }
          }}
          className="
            fixed
            inset-0
            z-[100]

            flex
            items-start
            justify-center

            bg-seller-navy-deep/55

            px-2.5
            pt-2.5

            min-[360px]:px-3
            min-[360px]:pt-3

            min-[400px]:px-4
            min-[400px]:pt-4

            backdrop-blur-md

            motion-safe:animate-seller-fade-in
            motion-reduce:animate-none
          "
        >
          <div
            className="
              w-full
              max-w-[600px]

              overflow-hidden

              rounded-2xl

              border
              border-seller-gold/35

              bg-white

              shadow-seller-modal

              motion-safe:animate-seller-modal-in
              motion-reduce:animate-none
            "
          >
            {/* MOBILE SEARCH HEADER */}
            <div
              className="
                relative

                flex
                items-center
                gap-2

                border-b
                border-seller-border-light

                bg-gradient-to-r
                from-seller-cream
                via-white
                to-seller-gold-50

                px-3
                py-3

                min-[360px]:px-4
              "
            >
              <div
                aria-hidden="true"
                className="
                  absolute
                  inset-x-0
                  top-0
                  h-0.5

                  bg-gradient-to-r
                  from-transparent
                  via-seller-gold
                  to-transparent
                "
              />

              <div
                aria-hidden="true"
                className="
                  flex
                  h-9
                  w-9
                  shrink-0
                  items-center
                  justify-center

                  rounded-xl

                  border
                  border-seller-gold/25

                  bg-seller-gold-50

                  text-seller-gold-deep

                  shadow-sm
                "
              >
                <i className="bi bi-search" />
              </div>

              <div className="min-w-0 flex-1">
                <p
                  className="
                    m-0

                    text-xs
                    font-black

                    text-seller-navy
                  "
                >
                  Search Seller Portal
                </p>

                <p
                  className="
                    m-0
                    mt-0.5
                    truncate

                    text-[10px]

                    text-seller-muted
                  "
                >
                  Products, orders, customers and more
                </p>
              </div>

              <button
                type="button"
                onClick={closeSearch}
                aria-label="Close search"
                className="
                  flex
                  h-9
                  w-9
                  shrink-0

                  items-center
                  justify-center

                  rounded-xl

                  text-seller-muted

                  transition-all
                  duration-200

                  hover:bg-seller-surface-muted
                  hover:text-seller-navy

                  active:scale-95

                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-seller-gold

                  motion-reduce:transition-none
                  motion-reduce:active:scale-100
                "
              >
                <i className="bi bi-x-lg text-sm" aria-hidden="true" />
              </button>
            </div>

            {/* MOBILE SEARCH FORM */}
            <form
              role="search"
              onSubmit={handleSearchSubmit}
              className="
                p-3

                min-[360px]:p-4
              "
            >
              <div className="relative">
                <div
                  aria-hidden="true"
                  className="
                    pointer-events-none

                    absolute
                    left-4
                    top-1/2

                    -translate-y-1/2

                    text-seller-muted
                  "
                >
                  <i className="bi bi-search" />
                </div>

                <input
                  ref={mobileSearchInputRef}
                  type="search"
                  value={searchValue}
                  onChange={(event) => setSearchValue(event.target.value)}
                  placeholder="Search..."
                  aria-label="Search seller portal"
                  autoComplete="off"
                  spellCheck="false"
                  enterKeyHint="search"
                  className="
                    h-12
                    w-full

                    rounded-xl

                    border
                    border-seller-border

                    bg-seller-surface-soft

                    pl-11
                    pr-12

                    text-base
                    text-seller-text

                    outline-none

                    transition-all
                    duration-200

                    placeholder:text-seller-muted/65

                    focus:border-seller-gold
                    focus:bg-white
                    focus:ring-4
                    focus:ring-seller-gold/10
                    focus:shadow-seller-gold

                    motion-reduce:transition-none
                  "
                />

                {searchValue && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label="Clear search"
                    tabIndex={-1}
                    className="
                      absolute
                      right-2
                      top-1/2

                      flex
                      h-8
                      w-8

                      -translate-y-1/2

                      items-center
                      justify-center

                      rounded-lg

                      text-seller-muted

                      transition-all
                      duration-200

                      hover:bg-seller-gold-50
                      hover:text-seller-navy

                      active:scale-90

                      focus-visible:outline-none
                      focus-visible:ring-2
                      focus-visible:ring-seller-gold

                      motion-reduce:transition-none
                      motion-reduce:active:scale-100
                    "
                  >
                    <i className="bi bi-x" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* SEARCH BUTTONS */}
              <div
                className="
                  mt-3
                  grid
                  grid-cols-2
                  gap-2
                "
              >
                <button
                  type="button"
                  onClick={closeSearch}
                  className="
                    flex
                    min-h-[44px]
                    items-center
                    justify-center

                    rounded-xl

                    border
                    border-seller-border

                    bg-white

                    px-3

                    text-sm
                    font-bold

                    text-seller-text-secondary

                    transition-all
                    duration-200

                    hover:border-seller-border-medium
                    hover:bg-seller-surface-muted

                    active:scale-[0.98]

                    focus-visible:outline-none
                    focus-visible:ring-2
                    focus-visible:ring-seller-gold

                    motion-reduce:transition-none
                    motion-reduce:active:scale-100
                  "
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={!searchValue.trim()}
                  className="
                    relative
                    flex
                    min-h-[44px]
                    items-center
                    justify-center
                    gap-2

                    overflow-hidden

                    rounded-xl

                    border
                    border-seller-gold/45

                    bg-gradient-to-r
                    from-seller-gold
                    to-seller-gold-light

                    px-3

                    text-sm
                    font-black

                    text-seller-navy

                    shadow-seller-gold

                    transition-all
                    duration-200

                    hover:from-seller-gold-light
                    hover:to-seller-gold
                    hover:shadow-seller-gold-lg

                    active:scale-[0.98]

                    disabled:cursor-not-allowed
                    disabled:opacity-45
                    disabled:shadow-none

                    focus-visible:outline-none
                    focus-visible:ring-2
                    focus-visible:ring-seller-gold
                    focus-visible:ring-offset-2

                    motion-reduce:transition-none
                    motion-reduce:active:scale-100
                  "
                >
                  <span
                    aria-hidden="true"
                    className="
                      pointer-events-none
                      absolute
                      inset-y-0
                      left-0
                      w-1/3

                      -translate-x-[150%]

                      bg-gradient-to-r
                      from-transparent
                      via-white/45
                      to-transparent

                      motion-safe:animate-seller-button-shine
                      motion-reduce:animate-none
                    "
                  />

                  <i
                    className="bi bi-search relative"
                    aria-hidden="true"
                  />

                  <span className="relative">Search</span>
                </button>
              </div>
            </form>

            {/* MOBILE SEARCH FOOTER */}
            <div
              className="
                border-t
                border-seller-border-light

                bg-seller-surface-soft

                px-3
                py-2.5

                min-[360px]:px-4
              "
            >
              <div
                className="
                  flex
                  items-center
                  justify-center
                  gap-1.5

                  text-[9px]
                  font-semibold

                  text-seller-muted
                "
              >
                <i
                  className="
                    bi
                    bi-shield-check

                    text-seller-gold-deep
                  "
                  aria-hidden="true"
                />

                Secure Seller Search
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default SellerHeader;