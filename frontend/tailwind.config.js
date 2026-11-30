/* =========================================================
   SJR CROWNIA
   TAILWIND CSS CONFIG
   FILE: tailwind.config.js

   STACK
   ---------------------------------------------------------
   • Tailwind CSS v4 (>= 4.1 recommended for text-wrap utilities)
   • Vite with @tailwindcss/vite
   • Light mode only
   • Theme tokens live in src/index.css @theme { ... }
   • This file holds only what @theme cannot express:
       - content globs
       - safelist
       - plugins
       - aspect-ratio names
       - container behavior
       - transition timing names

   IMPORTANT — v4 AUTHORITY ORDER
   ---------------------------------------------------------
   In Tailwind v4, tokens defined inside @theme { ... } in
   CSS TAKE PRECEDENCE over the same tokens defined here in
   `theme.extend`.

   That means if you define --font-sans in index.css AND
   fontFamily.sans here, the CSS value wins. Do not define
   the same token in both places.

   This config intentionally does NOT duplicate:
     • colors          (incl. --color-seller-*)
     • spacing
     • radii
     • shadows
     • animations / keyframes
     • breakpoints
   Those all live in src/index.css @theme { ... }.
========================================================= */

/* ---------------------------------------------------------
   OPTIONAL PLUGINS
   ---------------------------------------------------------
   Loaded defensively so a missing devDependency doesn't
   break the build.

   Run one of:
       npm i -D @tailwindcss/forms @tailwindcss/typography
   or (v4 native — preferred):
       @plugin "@tailwindcss/forms";
       @plugin "@tailwindcss/typography";
   inside src/index.css.

   Do NOT do both — pick one path.
--------------------------------------------------------- */

let formsPlugin = null;
let typographyPlugin = null;

try {
  const mod = await import("@tailwindcss/forms");
  formsPlugin = mod?.default || mod;
} catch {
  /* not installed — skip */
}

try {
  const mod = await import("@tailwindcss/typography");
  typographyPlugin = mod?.default || mod;
} catch {
  /* not installed — skip */
}

/* ---------------------------------------------------------
   no-scrollbar utility
   ---------------------------------------------------------
   Small inline plugin (avoids adding another dependency).
   Used by the Super Admin sidebar <nav> and any horizontal
   scroller in dashboards.
--------------------------------------------------------- */

const noScrollbarPlugin = ({ addUtilities }) => {
  addUtilities({
    ".no-scrollbar": {
      "-ms-overflow-style": "none",
      "scrollbar-width": "none",
      "&::-webkit-scrollbar": { display: "none" },
    },
    ".scrollbar-thin": {
      "scrollbar-width": "thin",
    },
  });
};

/* =========================================================
   CONFIG
========================================================= */

/** @type {import('tailwindcss').Config} */
export default {
  /* =========================================================
     CONTENT
     ---------------------------------------------------------
     v4 auto-detects sources under Vite, but listing them
     explicitly:
       • speeds up incremental rebuilds
       • makes the config self-documenting
       • is required if you ever move off the Vite plugin
  ========================================================= */

  content: [
    "./index.html",
    "./src/**/*.{js,jsx,ts,tsx,mdx,html,css}",
    // "./emails/**/*.{html,js,jsx,ts,tsx}",
    // "./docs/**/*.{md,mdx}",
  ],

  /* =========================================================
     DARK MODE
     ---------------------------------------------------------
     SJR CROWNIA is LIGHT MODE ONLY.
     Omit `darkMode` entirely — do NOT set `darkMode: false`.
  ========================================================= */

  /* =========================================================
     SAFELIST
     ---------------------------------------------------------
     Class names built dynamically (template literals or
     variables) are invisible to Tailwind's static scanner.
     List them here so they're always emitted.
  ========================================================= */

  safelist: [
    /* ---- Semantic tones used via `toneClasses[tone]` maps ---- */
    {
      pattern:
        /^(bg|text|border|ring|from|to|via|divide|outline|shadow|decoration|placeholder)-(emerald|rose|sky|amber|indigo|violet|fuchsia|slate|red|green|blue|yellow|purple|pink|teal|cyan|orange|lime|gray|neutral|stone|zinc)-(50|100|200|300|400|500|600|700|800|900|950)$/,
      variants: ["hover", "focus", "focus-visible", "active", "group-hover", "peer-focus"],
    },

    /* ---- Same tones with opacity modifiers ---- */
    {
      pattern:
        /^(bg|border|ring|from|to|via|text|placeholder)-(emerald|rose|sky|amber|indigo|violet|fuchsia|slate|red|green|blue|yellow|purple|pink|teal|cyan|orange|lime|gray|neutral|stone|zinc)-(50|100|200|300|400|500|600|700|800|900|950)\/(5|10|15|20|25|30|35|40|45|50|55|60|65|70|75|80|85|90|95)$/,
    },

    /* ---- Brand seller-* tones (SJR Crownia) ---- */
    {
      pattern:
        /^(bg|text|border|ring|from|to|via|divide|outline|shadow|decoration|placeholder)-(seller-gold|seller-navy|seller-emerald|seller-danger)-(50|100|200|300|400|500|600|700|800|900|950|deep|DEFAULT)$/,
      variants: ["hover", "focus", "focus-visible", "active", "group-hover", "peer-focus"],
    },

    /* ---- Brand seller-* with opacity ---- */
    {
      pattern:
        /^(bg|border|ring|from|to|via|text|placeholder)-(seller-gold|seller-navy|seller-emerald|seller-danger)-(50|100|200|300|400|500|600|700|800|900|950|deep|DEFAULT)\/(5|10|15|20|25|30|35|40|45|50|55|60|65|70|75|80|85|90|95)$/,
    },

    /* ---- White/black with arbitrary opacity (sidebar-heavy) ---- */
    {
      pattern: /^(bg|text|border|ring|divide|from|to|via)-(white|black)\/(5|6|8|10|12|14|15|20|25|30|40|50|60|70|75|80|90)$/,
      variants: ["hover", "focus", "focus-visible", "active", "group-hover"],
    },

    /* ---- Grid spans ---- */
    {
      pattern: /^col-span-(1|2|3|4|5|6|7|8|9|10|11|12)$/,
      variants: ["sm", "md", "lg", "xl", "2xl"],
    },
    {
      pattern: /^row-span-(1|2|3|4|5|6)$/,
      variants: ["sm", "md", "lg", "xl", "2xl"],
    },
    {
      pattern: /^(col|row)-(start|end)-(1|2|3|4|5|6|7|8|9|10|11|12|13)$/,
      variants: ["sm", "md", "lg", "xl", "2xl"],
    },

    /* ---- Transition widths (sidebar collapse) ---- */
    "transition-[width,transform]",
    "transition-[width]",
    "transition-[transform]",

    /* ---- Seller animations (must be in @theme OR here) ---- */
    // If the keyframes live in src/index.css @theme, these
    // are just for readability — remove if unused dynamically.
    "animate-seller-row-reveal",
    "animate-seller-logo-glow",
    "animate-seller-status-pulse",

    /* ---- Custom utilities from the inline plugin below ---- */
    "no-scrollbar",
    "scrollbar-thin",
  ],

  /* =========================================================
     THEME
     ---------------------------------------------------------
     Main tokens live in src/index.css @theme { ... }.
     Only add things here that @theme cannot express, or
     that you deliberately want to override @theme for
     (which is rare — avoid it).
  ========================================================= */

  theme: {
    extend: {
      /* -----------------------------------------------------
         FONT FAMILY
         -----------------------------------------------------
         ⚠️  Define fonts in @theme only. Do not uncomment:

             @theme {
               --font-sans: Inter, ui-sans-serif, system-ui, ...;
               --font-mono: "JetBrains Mono", ui-monospace, ...;
             }
      ----------------------------------------------------- */

      /* -----------------------------------------------------
         CONTAINER
         -----------------------------------------------------
         ⚠️  Keep `screens` in sync with @theme --breakpoint-*.
         Mismatch means `container` and `max-w-*` disagree.
      ----------------------------------------------------- */

      container: {
        center: true,
        padding: {
          DEFAULT: "1rem",
          sm: "1.5rem",
          lg: "2rem",
          xl: "2.5rem",
          "2xl": "3rem",
        },
        screens: {
          sm: "640px",
          md: "768px",
          lg: "1024px",
          xl: "1280px",
          "2xl": "1536px", // match Tailwind v4 default — was 1440px
        },
      },

      /* -----------------------------------------------------
         ASPECT RATIO
         -----------------------------------------------------
         Product images use specific ratios. If these are
         also defined as --aspect-* in @theme, REMOVE this
         block (CSS wins, but avoid drift).
      ----------------------------------------------------- */

      aspectRatio: {
        product: "4 / 5",
        banner: "16 / 6",
        thumbnail: "1 / 1",
      },

      /* -----------------------------------------------------
         TRANSITION TIMING
         -----------------------------------------------------
         Generates: ease-out-expo, ease-in-out-quart.
         ⚠️  Do NOT also define --ease-out-expo in @theme.
      ----------------------------------------------------- */

      transitionTimingFunction: {
        "out-expo": "cubic-bezier(0.16, 1, 0.3, 1)",
        "in-out-quart": "cubic-bezier(0.76, 0, 0.24, 1)",
      },

      /* -----------------------------------------------------
         BREAKPOINT GAP (optional)
         -----------------------------------------------------
         If a `2xs` (< 360px) style is needed, define it in
         @theme as `--breakpoint-2xs: 20rem;` — do NOT add
         here (v4 breakpoints are first-class in @theme).
      ----------------------------------------------------- */
    },
  },

  /* =========================================================
     FUTURE FLAGS
     ---------------------------------------------------------
     ⚠️  Removed `hoverOnlyWhenSupported` — it was removed
     in Tailwind v4. v4 always gates `hover:` behind
     @media (hover: hover). Leaving it here causes a
     silent no-op / warning.
  ========================================================= */

  /* =========================================================
     PLUGINS
     =========================================================
     • @tailwindcss/forms      → normalized form controls
     • @tailwindcss/typography → `prose` classes
     • no-scrollbar            → inline utility for the
                                 Super Admin sidebar
  ========================================================= */

  plugins: [
    formsPlugin,
    typographyPlugin,
    noScrollbarPlugin,
  ].filter(Boolean),
};