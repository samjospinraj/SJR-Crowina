import defaultTheme from "tailwindcss/defaultTheme";

/**
 * SJR CROWNIA
 * Tailwind CSS v4
 *
 * IMPORTANT:
 * - Main theme configuration lives in src/index.css
 * - index.css contains @theme
 * - Vite uses @tailwindcss/vite
 * - Light mode only
 * - No darkMode configuration
 * - No duplicated colors
 * - No duplicated animations
 * - No duplicated breakpoints
 */

/** @type {import('tailwindcss').Config} */

export default {

  /* =========================================================
     CONTENT
     ---------------------------------------------------------
     Tailwind v4 automatically detects source files in most
     Vite projects. Keeping content here is harmless for
     compatibility with tooling that still reads the config.
  ========================================================= */

  content: [
    "./index.html",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],


  /* =========================================================
     DARK MODE
     ---------------------------------------------------------
     SJR CROWNIA is LIGHT MODE ONLY.

     Do NOT add:

       darkMode: "class"

     Do NOT use dark: classes for the seller UI.
  ========================================================= */


  /* =========================================================
     THEME
     ---------------------------------------------------------
     Main colors, breakpoints, shadows, animations, fonts,
     radii and z-index values are defined in:

       src/index.css

     inside:

       @theme { ... }
  ========================================================= */

  theme: {

    extend: {

      /*
       * Keep the default Tailwind font stack available.
       *
       * Your SJR CROWNIA seller font is defined in index.css:
       *
       * --font-sans:
       *   Inter, ui-sans-serif, system-ui, ...
       */

      fontFamily: {
        sans: [
          "Inter",
          ...defaultTheme.fontFamily.sans,
        ],

        mono: [
          ...defaultTheme.fontFamily.mono,
        ],
      },

    },
  },


  /* =========================================================
     PLUGINS
  ========================================================= */

  plugins: [],
};