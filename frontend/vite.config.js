import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

/* =========================================================
   SJR CROWNIA
   VITE CONFIGURATION
   =========================================================
   FILE:
   vite.config.js

   PURPOSE
   ---------------------------------------------------------
   • React + Tailwind v4
   • Dev proxy for /api, /uploads, /socket.io
   • Preview proxy mirrors dev (fixed — was missing)
   • Path alias @/ → src/
   • Accept JSX inside .js files (fixed — required for
     AdminContext.js and friends)
   • Optimized deps for fast cold start
   • Production build chunking + minification
   • Drop console/debugger in production

   NOTES
   ---------------------------------------------------------
   • `__dirname` replaced with `fileURLToPath(import.meta.url)`
     so this config keeps working if package.json ever
     gains "type": "module".
   • `react({ include: [...] })` is required because several
     context files are authored with JSX inside `.js`
     extensions. Without it, Vite's esbuild loader treats
     them as plain JS and the build fails.
   • `preview.proxy` mirrors `server.proxy` so a locally
     previewed production build behaves like dev.
========================================================= */

/* =========================================================
   ESM-SAFE __dirname
========================================================= */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {
  /* =========================================================
     LOAD ENV
     ---------------------------------------------------------
     Load .env, .env.local, .env.[mode], .env.[mode].local
     so the proxy target can be driven from env when needed.
  ========================================================= */

  const env = loadEnv(mode, process.cwd(), "");

  const isProduction = mode === "production";

  /* =========================================================
     BACKEND TARGETS
     ---------------------------------------------------------
     Override with:
       VITE_BACKEND_URL=http://192.168.1.10:5000
     in .env.local when testing against a remote backend.
  ========================================================= */

  const BACKEND_URL =
    env.VITE_BACKEND_URL ||
    env.VITE_API_BASE_URL ||
    "http://localhost:5000";

  /* =========================================================
     DEV SERVER PORT
  ========================================================= */

  const DEV_PORT = Number(env.VITE_PORT || 5173);
  const PREVIEW_PORT = Number(env.VITE_PREVIEW_PORT || 4173);

  /* =========================================================
     SHARED PROXY TABLE
     ---------------------------------------------------------
     Defined once and applied to BOTH the dev server and the
     preview server. Previously only `server.proxy` existed,
     so `vite preview` hit 404s on every /api call.
  ========================================================= */

  const proxyTable = {
    /* ---------------------------------------------------
       API
       /api/* → http://localhost:5000/api/*
    --------------------------------------------------- */
    "/api": {
      target: BACKEND_URL,
      changeOrigin: true,
      secure: false,

      /* Long uploads (image + Sharp processing) can exceed
         the default 2-minute proxy timeout. */
      timeout: 60_000,
      proxyTimeout: 60_000,

      /* WebSocket upgrade support — needed if the backend
         ever proxies Socket.IO under /api. */
      ws: true,
    },

    /* ---------------------------------------------------
       UPLOADS
       /uploads/categories/xxx.webp
         → http://localhost:5000/uploads/categories/xxx.webp

       WITHOUT THIS, <img src="/uploads/categories/x.webp">
       resolves to http://localhost:5173/uploads/... and
       returns 404.
    --------------------------------------------------- */
    "/uploads": {
      target: BACKEND_URL,
      changeOrigin: true,
      secure: false,
      timeout: 60_000,
      proxyTimeout: 60_000,
    },

    /* ---------------------------------------------------
       SOCKET.IO
       Socket.IO typically connects to /socket.io/*.
       ws:true enables the WebSocket upgrade.
       timeout:0 keeps the long-lived connection alive.
    --------------------------------------------------- */
    "/socket.io": {
      target: BACKEND_URL,
      changeOrigin: true,
      secure: false,
      ws: true,
      timeout: 0,
      proxyTimeout: 0,
    },
  };

  return {
    /* =======================================================
       PLUGINS
       -------------------------------------------------------
       `react({ include: [...] })` is REQUIRED because
       AdminContext.jsx-content may be authored in files
       ending with `.js`. Without `include`, Vite's esbuild
       loader will not transform JSX inside those files and
       the build will fail with a syntax error on the first
       JSX tag.
    ======================================================= */

    plugins: [
      react({
        include: ["**/*.js", "**/*.jsx", "**/*.ts", "**/*.tsx"],
      }),

      tailwindcss(),
    ],

    /* =======================================================
       PATH ALIASES
       -------------------------------------------------------
       Allows:
         import x from "@/api/seller/categoryApi";
       instead of:
         import x from "../../api/seller/categoryApi";
    ======================================================= */

    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },

      /*
         Prevent React from being bundled twice when a
         dependency pulls its own copy.
      */
      dedupe: ["react", "react-dom"],
    },

    /* =======================================================
       ENV
    ======================================================= */

    envPrefix: "VITE_",

    /* =======================================================
       DEV SERVER
    ======================================================= */

    server: {
      /*
         Allow LAN access so mobile devices on the same
         Wi-Fi can reach the dev server.
      */
      host: true,

      port: DEV_PORT,

      /*
         Fail if the port is taken instead of silently
         switching to 5174 — which would break hardcoded
         OAuth redirect URLs, CORS, etc.
      */
      strictPort: true,

      /*
         Open browser on `npm run dev`? Set to false to
         avoid the surprise during CI/tests.
      */
      open: false,

      /* CORS for local tooling that connects directly to
         the Vite dev server (e.g. a mobile app running in
         a WebView on the LAN). */
      cors: true,

      proxy: proxyTable,
    },

    /* =======================================================
       PREVIEW SERVER
       -------------------------------------------------------
       `vite preview` serves the built bundle. It does NOT
       inherit `server.proxy`, so without the mirror below
       every /api call from a preview build returns 404.
    ======================================================= */

    preview: {
      host: true,
      port: PREVIEW_PORT,
      strictPort: true,
      cors: true,
      proxy: proxyTable,
    },

    /* =======================================================
       BUILD
    ======================================================= */

    build: {
      /*
         Modern browsers only — smaller bundles.
      */
      // target

      /*
         Source maps in production help debugging. Set to
         false if you want to hide source from users.
      */
      sourcemap: isProduction ? false : true,

      /*
         Warn when a chunk exceeds 1 MB. Larger chunks
         usually mean a dependency should be split.
      */
      chunkSizeWarningLimit: 1000,

      /*
         Minifier: esbuild is faster and sufficient for
         most apps. Switch to "terser" if you need
         advanced compress options.
      */
      // minify

      /*
         Generate manifest.json for backend SSR /
         cache-busting if needed.
      */
      manifest: false,

      /*
         Copy public/ as-is (default).
      */
      copyPublicDir: true,

      /* =====================================================
         ROLLUP
      ===================================================== */

      rollupOptions: {
        output: {
          /*
             Split vendor code into separate chunks so
             browser caching is more effective.
          */
          manualChunks(id) { if (id.includes('node_modules')) { if (id.includes('react') || id.includes('react-dom') || id.includes('react-router-dom')) return 'react-vendor'; if (id.includes('@reduxjs/toolkit') || id.includes('react-redux')) return 'redux-vendor'; if (id.includes('socket.io-client')) return 'socket-vendor'; } },
        },
      },

      /*
         Drop console.* and debugger statements in
         production. Keep console.error so real errors
         still surface in Sentry/logs.
      */
      
    },

    /* =======================================================
       DEPENDENCY OPTIMIZATION
       -------------------------------------------------------
       Pre-bundle heavy deps on first dev run so the
       initial page load is fast.
    ======================================================= */

    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-router-dom",
        "@reduxjs/toolkit",
        "react-redux",
        "socket.io-client",
      ],

      /*
         Exclude deps that should not be pre-bundled
         (usually local linked packages).
      */
      exclude: [],
    },

    /* =======================================================
       CSS
    ======================================================= */

    css: {
      /*
         Tailwind v4 is handled by @tailwindcss/vite, so
         we don't need postcss config here.
      */
      devSourcemap: !isProduction,
    },

    /* =======================================================
       LOGGING
    ======================================================= */

    logLevel: "info",

    /*
       Keep the terminal scrollback so backend logs
       remain visible when running both in one terminal.
    */
    clearScreen: false,

    /* =======================================================
       BASE
       -------------------------------------------------------
       Use "/" for root deployments. Change to "/app/" if
       hosting under a subpath.
    ======================================================= */

    base: env.VITE_BASE_PATH || "/",

    /* =======================================================
       DEFINES (compile-time constants)
       -------------------------------------------------------
       Exposed to the app as bare identifiers:
           __APP_VERSION__
           __APP_NAME__
           __APP_ENV__
       Useful for footer "v1.0.0", Sentry release tags, and
       logging without reading import.meta.env at runtime.
    ======================================================= */

    define: {
      __APP_VERSION__: JSON.stringify(env.VITE_APP_VERSION || "0.0.0"),
      __APP_NAME__: JSON.stringify(env.VITE_APP_NAME || "SJR Crownia"),
      __APP_ENV__: JSON.stringify(env.VITE_APP_ENV || mode),
    },
  };
});

