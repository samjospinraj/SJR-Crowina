"use strict";

/* =========================================================
   SJR CROWNIA
   SOCKET PROVIDER (UNIFIED)

   FILE:
   src/providers/SocketProvider.jsx

   PURPOSE
   ---------------------------------------------------------
   • Connect authenticated user to Socket.IO
   • 🟢 Supports Seller, Admin, and Super Admin via `role` prop
   • 🟢 Reads the correct token based on role
   • 🟢 Dispatches to the correct Redux slice based on role
   • Handle reconnect, cross-tab, and same-tab token changes
   • Receive real-time category and product-unit events
   • Subscribe/Unsubscribe to specific category rooms
========================================================= */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useDispatch } from "react-redux";
import { io } from "socket.io-client";
import SellerContext from "../../contexts/seller/SellerContext";

/* =========================================================
   REDUX IMPORTS (ROLE-SPECIFIC)
========================================================= */

/* --- SELLER --- */
import {
  fetchCategories as fetchSellerCategories,
  socketCategoryCreated,
  socketCategoryUpdated,
  socketCategoryDeleted,
} from "../../redux/seller/categorySlice";
import { fetchProductUnits } from "../../redux/seller/slices/productSlice";

/* --- ADMIN --- */
// 🟢 FIX: fetchCategories for Admin is a thunk located in the store folder
import {
  fetchCategories as fetchAdminCategories,
} from "../../redux/admin/store/adminCategoryThunks";

/* --- SUPER ADMIN --- */
// 🟢 FIX: Corrected the path to match src/redux/slices/super_admin/
import {
  fetchCategories as fetchSuperAdminCategories,
  upsertCategory as upsertSuperAdminCategory,
} from "../../redux/super_admin/slices/superAdminCategorySlice";

/* =========================================================
   SOCKET CONFIG
========================================================= */

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";

const SOCKET_DEBUG =
  String(import.meta.env.VITE_SOCKET_DEBUG || "true").toLowerCase() ===
  "true";

/* =========================================================
   LOGGER
========================================================= */

const socketLog = (...args) => {
  if (!SOCKET_DEBUG) return;
  console.log("%c[SJR CROWNIA SOCKET]", "color:#d4af37;font-weight:700;", ...args);
};

const socketSuccess = (...args) => {
  if (!SOCKET_DEBUG) return;
  console.log("%c[SJR CROWNIA SOCKET] ✓", "color:#16a34a;font-weight:700;", ...args);
};

const socketWarn = (...args) => {
  if (!SOCKET_DEBUG) return;
  console.warn("%c[SJR CROWNIA SOCKET] ⚠", "color:#d97706;font-weight:700;", ...args);
};

const socketErrorLog = (...args) => {
  if (!SOCKET_DEBUG) return;
  console.error("%c[SJR CROWNIA SOCKET] ✕", "color:#dc2626;font-weight:700;", ...args);
};

/* =========================================================
   CONSTANTS & TOKEN HELPERS
========================================================= */

const CLEANUP_DELAY = 400;
const TOKEN_POLL_MS = 1000;

const SELLER_TOKEN_KEYS = ["sjr_crownia_seller_token", "sellerToken", "seller_token"];
const ADMIN_TOKEN_KEYS = ["sjr_crownia_admin_token", "adminToken", "admin_token"];
const MODERATOR_TOKEN_KEYS = ["sjr_crownia_moderator_token", "moderatorToken", "moderator_token"];
const SUPER_ADMIN_TOKEN_KEYS = ["sjr_crownia_super_admin_token", "superAdminToken", "super_admin_token"];

const getTokenKeys = (role) => {
  if (role === "admin") return ADMIN_TOKEN_KEYS;
  if (role === "moderator") return MODERATOR_TOKEN_KEYS;
  if (role === "super_admin") return SUPER_ADMIN_TOKEN_KEYS;
  return SELLER_TOKEN_KEYS;
};

const getAuthChangedEvent = (role) => {
  if (role === "admin") return "sjr-crownia:admin-auth-changed";
  if (role === "moderator") return "sjr-crownia:moderator-auth-changed";
  if (role === "super_admin") return "sjr-crownia:super-admin-auth-changed";
  return "sjr-crownia:seller-auth-changed";
};

const looksLikeJwt = (value) => {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  const parts = trimmed.split(".");
  return parts.length === 3 && parts.every((p) => p.length > 0);
};

const base64UrlDecode = (input) => {
  try {
    const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
    const b64 = input.replace(/-/g, "+").replace(/_/g, "/") + pad;
    if (typeof atob === "function") return atob(b64);
    const buffer = globalThis.Buffer;
    return typeof buffer?.from === "function"
      ? buffer.from(b64, "base64").toString("binary")
      : null;
  } catch {
    return null;
  }
};

const decodeJwtPayload = (token) => {
  if (!looksLikeJwt(token)) return null;
  const payloadB64 = token.split(".")[1];
  const decoded = base64UrlDecode(payloadB64);
  if (!decoded) return null;
  try { return JSON.parse(decoded); } catch { return null; }
};

const describeTokenForLogs = (token) => {
  const payload = decodeJwtPayload(token);
  if (!payload) return { valid: false, reason: "not a JWT" };
  const now = Math.floor(Date.now() / 1000);
  return {
    valid: true,
    sub: payload.sub ?? null,
    role: payload.role ?? null,
    exp: payload.exp ?? null,
    expired: typeof payload.exp === "number" ? payload.exp <= now : null,
  };
};

const readTokenFromStorage = (role) => {
  if (typeof window === "undefined") return null;
  const keys = getTokenKeys(role);

  for (const key of keys) {
    const token = window.localStorage.getItem(key);
    if (typeof token === "string" && token.trim() && looksLikeJwt(token)) return token.trim();
  }
  for (const key of keys) {
    const token = window.sessionStorage.getItem(key);
    if (typeof token === "string" && token.trim() && looksLikeJwt(token)) return token.trim();
  }
  return null;
};

/* =========================================================
   TERMINAL CONNECT ERROR CLASSIFICATION
========================================================= */

const TERMINAL_ERROR_MATCHERS = [
  { state: "disabled", code: "ACCOUNT_DISABLED", patterns: [/account is disabled/i, /account suspended/i] },
  { state: "suspended", code: "ACCOUNT_SUSPENDED", patterns: [/account suspended/i] },
  { state: "not_found", code: "ACCOUNT_NOT_FOUND", patterns: [/account not found/i] },
  { state: "role_mismatch", code: "ROLE_MISMATCH", patterns: [/invalid role/i, /role required/i] },
  { state: "terminal_error", code: "SERVER_ERROR", patterns: [/socket authentication failed/i] },
  { state: "terminal_error", code: "SERVER_MISCONFIGURED", patterns: [/server misconfigured/i] },
];

const AUTH_ERROR_MATCHERS = [
  { state: "unauthenticated", code: "TOKEN_INVALID", patterns: [/authentication required/i, /invalid token/i, /jwt expired/i, /unauthori[sz]ed/i, /socket_unauthorized/i] },
];

const TERMINAL_CODE_SET = new Set(["ACCOUNT_DISABLED", "ACCOUNT_SUSPENDED", "ACCOUNT_NOT_FOUND", "ROLE_MISMATCH", "SERVER_ERROR", "SERVER_MISCONFIGURED", "SOCKET_UNAUTHORIZED"]);
const AUTH_CODE_SET = new Set(["TOKEN_INVALID", "TOKEN_MISSING"]);

function classifyConnectError(message, serverCode) {
  const text = String(message || "").trim();
  const code = String(serverCode || "").trim();

  if (!text && !code) return { terminal: false, auth: false, state: "disconnected", code: null };

  if (AUTH_CODE_SET.has(code)) return { terminal: true, auth: true, state: "unauthenticated", code };
  if (TERMINAL_CODE_SET.has(code)) return { terminal: true, auth: false, state: codeToState(code), code };

  for (const rule of TERMINAL_ERROR_MATCHERS) {
    if (rule.patterns.some((re) => re.test(text))) return { terminal: true, auth: false, state: rule.state, code: rule.code };
  }
  for (const rule of AUTH_ERROR_MATCHERS) {
    if (rule.patterns.some((re) => re.test(text))) return { terminal: true, auth: true, state: rule.state, code: rule.code };
  }

  return { terminal: false, auth: false, state: "disconnected", code: null };
}

function codeToState(code) {
  switch (code) {
    case "ACCOUNT_DISABLED": return "disabled";
    case "ACCOUNT_SUSPENDED": return "suspended";
    case "ACCOUNT_NOT_FOUND": return "not_found";
    case "ROLE_MISMATCH": return "role_mismatch";
    case "TOKEN_INVALID":
    case "TOKEN_MISSING": return "unauthenticated";
    default: return "terminal_error";
  }
}

/* =========================================================
   PAYLOAD NORMALIZERS
========================================================= */

function unwrapCategory(payload) {
  if (!payload || typeof payload !== "object") return null;
  if (payload.category && typeof payload.category === "object") return payload.category;
  return payload;
}

function normalizeDeletedPayload(payload) {
  if (!payload || typeof payload !== "object") return payload;
  const id = payload.id ?? payload.deleted_id ?? (payload.category && payload.category.id) ?? null;
  return id ? { ...payload, id } : payload;
}

/* =========================================================
   SOCKET CONTEXT
========================================================= */

const SocketContext = createContext(null);

/* =========================================================
   SOCKET PROVIDER
========================================================= */

export const SocketProvider = ({
  children,
  role = "seller", // 🟢 'seller' | 'admin' | 'super_admin'
  onAuthRejected = null,
  onTerminalError = null,
}) => {
  const dispatch = useDispatch();

  const sellerContext = useContext(SellerContext);
  const hasSellerContext = Boolean(sellerContext);
  const sellerContextToken = role === "seller" ? (sellerContext?.token ?? null) : null;
  const AUTH_CHANGED_EVENT = getAuthChangedEvent(role);

  const socketRef = useRef(null);
  const tokenRef = useRef(null);
  const connectionIdRef = useRef(0);
  const isMountedRef = useRef(false);
  const cleanupTimerRef = useRef(null);
  const tokenPollRef = useRef(null);
  const onAuthRejectedRef = useRef(onAuthRejected);
  const onTerminalErrorRef = useRef(onTerminalError);
  const authRejectedForTokenRef = useRef(null);
  const terminalTokenRef = useRef(null);

  useEffect(() => { onAuthRejectedRef.current = onAuthRejected; }, [onAuthRejected]);
  useEffect(() => { onTerminalErrorRef.current = onTerminalError; }, [onTerminalError]);

  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState(null);
  const [errorCode, setErrorCode] = useState(null);
  const [terminalError, setTerminalError] = useState(false);
  const [sessionState, setSessionState] = useState("disconnected");
  const [socketId, setSocketId] = useState(null);
  const [socketInstance, setSocketInstance] = useState(null);

  /* =======================================================
     DISCONNECT SOCKET
  ======================================================= */

  const disconnectSocket = useCallback(() => {
    connectionIdRef.current += 1;
    const socket = socketRef.current;
    socketLog("Disconnect requested.");

    if (socket) {
      socketLog("Disconnecting socket:", socket.id);
      socket.removeAllListeners();
      if (socket.io) {
        socket.io.removeAllListeners("reconnect_attempt");
        socket.io.removeAllListeners("reconnect");
        socket.io.removeAllListeners("reconnect_error");
        socket.io.removeAllListeners("reconnect_failed");
        socket.io.removeAllListeners("error");
      }
      socket.disconnect();
    }

    socketRef.current = null;
    tokenRef.current = null;
    setSocketInstance(null);
    setConnected(false);
    setConnecting(false);
    setSocketId(null);
    setError(null);
    setErrorCode(null);
    setTerminalError(false);
    setSessionState("disconnected");
    socketLog("Socket completely disconnected.");
  }, []);

  /* =======================================================
     CONNECT SOCKET
  ======================================================= */

  const connectSocket = useCallback(
    (explicitToken) => {
      const candidate = (typeof explicitToken === "string" && explicitToken.trim()) || sellerContextToken || null;
      let token = candidate;

      if (!token) token = readTokenFromStorage(role);

      if (!token) {
        socketWarn(`No ${role} token found. Socket will not connect.`);
        disconnectSocket();
        setSessionState("unauthenticated");
        return null;
      }

      if (!looksLikeJwt(token)) {
        socketErrorLog("Refusing to connect: token is not a JWT.");
        disconnectSocket();
        setSessionState("unauthenticated");
        return null;
      }

      if (terminalTokenRef.current && terminalTokenRef.current === token) {
        socketWarn("Token previously failed terminally.");
        return null;
      }

      if (authRejectedForTokenRef.current && authRejectedForTokenRef.current === token) {
        socketWarn("Token was rejected by server.");
        return null;
      }

      const tokenInfo = describeTokenForLogs(token);
      socketLog(`Trying to connect as ${role}...`, `URL: ${SOCKET_URL}`);

      if (tokenInfo.expired === true) {
        socketWarn("Token expired locally.");
        // 🟢 FIX: clear stale error state before refusing
        setError(null);
        setErrorCode(null);
        setTerminalError(false);
        setSessionState("unauthenticated");
        if (typeof onAuthRejectedRef.current === "function") {
          onAuthRejectedRef.current({ reason: "TOKEN_EXPIRED_LOCAL", tokenInfo });
        }
        return null;
      }

      if (socketRef.current && tokenRef.current === token) {
        const existingSocket = socketRef.current;
        if (existingSocket.connected) return existingSocket;
        if (existingSocket.active) return existingSocket;
      }

      if (socketRef.current) {
        socketLog("Removing previous socket.");
        const oldSocket = socketRef.current;
        oldSocket.removeAllListeners();
        if (oldSocket.io) {
          oldSocket.io.removeAllListeners("reconnect_attempt");
          oldSocket.io.removeAllListeners("reconnect");
          oldSocket.io.removeAllListeners("reconnect_error");
          oldSocket.io.removeAllListeners("reconnect_failed");
          oldSocket.io.removeAllListeners("error");
        }
        oldSocket.disconnect();
        socketRef.current = null;
      }

      connectionIdRef.current += 1;
      const connectionId = connectionIdRef.current;
      tokenRef.current = token;

      setConnecting(true);
      setConnected(false);
      setSocketId(null);
      setError(null);
      setErrorCode(null);
      setTerminalError(false);
      setSessionState("connecting");

      const socket = io(SOCKET_URL, {
        auth: { token },
        withCredentials: true,
        transports: ["websocket", "polling"],
        upgrade: true,
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 500,
        reconnectionDelayMax: 3000,
        randomizationFactor: 0.5,
        timeout: 8000,
        autoConnect: true,
      });

      socketRef.current = socket;
      setSocketInstance(socket);
      socketLog("Socket instance created.");

      /* ---- CONNECT ---- */
      socket.on("connect", () => {
        if (connectionId !== connectionIdRef.current) return;
        authRejectedForTokenRef.current = null;
        terminalTokenRef.current = null;
        setConnected(false);
        setConnecting(true);
        setError(null);
        setErrorCode(null);
        setTerminalError(false);
        setSessionState("connecting");
        setSocketId(socket.id || null);
        socketSuccess(`${role.toUpperCase()} SOCKET TRANSPORT CONNECTED`, { id: socket.id });
      });

      /* ---- DISCONNECT ---- */
      socket.on("disconnect", (reason) => {
        if (connectionId !== connectionIdRef.current) return;
        setConnected(false);
        setSocketId(null);
        socketWarn("SOCKET DISCONNECTED", `Reason: ${reason}`);
        setSessionState("disconnected");
      });

      /* ---- CONNECT ERROR ---- */
      socket.on("connect_error", (socketError) => {
        if (connectionId !== connectionIdRef.current) return;
        setConnected(false);
        setConnecting(false);
        setSocketId(null);

        const message = socketError?.message || "Socket connection failed.";
        const serverCode = socketError?.data?.code || socketError?.data?.message || null;
        const classification = classifyConnectError(message, serverCode);

        socketErrorLog("SOCKET CONNECTION ERROR", message, { serverCode, classification });
        setError(message);
        setErrorCode(classification.code || serverCode || "CONNECT_ERROR");

        if (classification.terminal) {
          terminalTokenRef.current = token;
          if (classification.auth) authRejectedForTokenRef.current = token;
          setTerminalError(true);
          setSessionState(classification.state);
          try { socket.io.opts.reconnection = false; socket.disconnect(); } catch { /* ignore */ }
          if (classification.auth && typeof onAuthRejectedRef.current === "function") {
            onAuthRejectedRef.current({ reason: classification.code, serverMessage: message, tokenInfo });
          }
          if (typeof onTerminalErrorRef.current === "function") {
            onTerminalErrorRef.current({ reason: classification.code, serverMessage: message, state: classification.state, tokenInfo });
          }
          return;
        }
        setSessionState("disconnected");
      });

      /* ---- CONNECT TIMEOUT ---- */
      socket.on("connect_timeout", () => {
        if (connectionId !== connectionIdRef.current) return;
        socketWarn("SOCKET CONNECT TIMEOUT");
        setConnecting(false);
        setError("Socket connection timed out.");
        setErrorCode("CONNECT_TIMEOUT");
        setSessionState("disconnected");
      });

      /* ---- SOCKET ERROR ---- */
      socket.on("error", (err) => {
        if (connectionId !== connectionIdRef.current) return;
        socketErrorLog("SOCKET ERROR", err);
        setError(err?.message || "Socket error occurred.");
        setErrorCode("SOCKET_ERROR");
      });

      /* ---- IDENTITY EVENTS ---- */
      socket.on("connected", (payload) => {
        if (connectionId !== connectionIdRef.current) return;
        const receivedRole = String(payload?.role || "").toLowerCase();
        if (receivedRole && receivedRole !== role) {
          const message = `Expected ${role} socket identity, received ${receivedRole}.`;
          socketErrorLog(`${role.toUpperCase()} SOCKET IDENTITY MISMATCH`, payload);
          // 🟢 FIX: mark token as terminal, set state, fire callbacks
          terminalTokenRef.current = token;
          authRejectedForTokenRef.current = token;
          setConnected(false);
          setConnecting(false);
          setSocketId(null);
          setError(message);
          setErrorCode("ROLE_MISMATCH");
          setTerminalError(true);
          setSessionState("role_mismatch");
          socket.io.opts.reconnection = false;
          socket.disconnect();
          if (typeof onAuthRejectedRef.current === "function") {
            onAuthRejectedRef.current({ reason: "ROLE_MISMATCH", serverMessage: message, tokenInfo });
          }
          if (typeof onTerminalErrorRef.current === "function") {
            onTerminalErrorRef.current({ reason: "ROLE_MISMATCH", serverMessage: message, state: "role_mismatch", tokenInfo });
          }
          return;
        }
        socketSuccess(`${role.toUpperCase()} SOCKET SERVER ACKNOWLEDGED`, payload);
      });

      socket.on("identity:joined", (payload) => {
        if (connectionId !== connectionIdRef.current) return;
        const receivedKind = String(payload?.kind || "").toLowerCase();
        if (receivedKind !== role) {
          const message = `Expected ${role} socket identity, received ${receivedKind || "unknown"}.`;
          socketErrorLog(`${role.toUpperCase()} SOCKET IDENTITY MISMATCH`, {
            expectedKind: role,
            receivedKind: receivedKind || null,
            payload,
          });
          // 🟢 FIX: mark token as terminal, set state, fire callbacks
          terminalTokenRef.current = token;
          authRejectedForTokenRef.current = token;
          setConnected(false);
          setConnecting(false);
          setSocketId(null);
          setError(message);
          setErrorCode("ROLE_MISMATCH");
          setTerminalError(true);
          setSessionState("role_mismatch");
          socket.io.opts.reconnection = false;
          socket.disconnect();
          if (typeof onAuthRejectedRef.current === "function") {
            onAuthRejectedRef.current({ reason: "ROLE_MISMATCH", serverMessage: message, tokenInfo });
          }
          if (typeof onTerminalErrorRef.current === "function") {
            onTerminalErrorRef.current({ reason: "ROLE_MISMATCH", serverMessage: message, state: "role_mismatch", tokenInfo });
          }
          return;
        }

        setConnected(true);
        setConnecting(false);
        setError(null);
        setErrorCode(null);
        setSessionState("connected");
        setSocketId(payload.socketId || socket.id || null);
        socketSuccess(`${role.toUpperCase()} SOCKET IDENTITY JOINED`, payload);
      });

      socket.on("identity:replaced", (payload) => {
        if (connectionId !== connectionIdRef.current) return;
        const message = "This socket was replaced by another connection for the same identity.";
        socketErrorLog(`${role.toUpperCase()} SOCKET IDENTITY REPLACED`, payload);
        // 🟢 FIX: prevent reconnect loop and notify parent
        terminalTokenRef.current = token;
        setConnected(false);
        setConnecting(false);
        setSocketId(null);
        setError(message);
        setErrorCode("IDENTITY_REPLACED");
        setTerminalError(true);
        setSessionState("disconnected");
        socket.io.opts.reconnection = false;
        socket.disconnect();
        if (typeof onTerminalErrorRef.current === "function") {
          onTerminalErrorRef.current({ reason: "IDENTITY_REPLACED", serverMessage: message, state: "disconnected", tokenInfo });
        }
      });

      /* ---- MANAGER-LEVEL EVENTS ---- */
      socket.io.on("error", (err) => {
        if (connectionId !== connectionIdRef.current) return;
        socketWarn("SOCKET MANAGER ERROR", err);
      });

      socket.io.on("reconnect_failed", () => {
        if (connectionId !== connectionIdRef.current) return;
        socketErrorLog("SOCKET RECONNECT FAILED");
        setConnecting(false);
        setError("Reconnection failed.");
        setErrorCode("RECONNECT_FAILED");
        setSessionState("disconnected");
        if (typeof onTerminalErrorRef.current === "function") {
          onTerminalErrorRef.current({ reason: "RECONNECT_FAILED", state: "disconnected" });
        }
      });

      /* ---- RECONNECT ---- */
      socket.io.on("reconnect", () => {
        if (connectionId !== connectionIdRef.current) return;
        setConnected(false);
        setConnecting(true);
        setError(null);
        setErrorCode(null);
        setTerminalError(false);
        setSessionState("connecting");
        setSocketId(socket.id || null);
        socketSuccess(`${role.toUpperCase()} SOCKET TRANSPORT RECONNECTED`, { id: socket.id });

        // 🟢 Resync based on role
        if (role === "seller") dispatch(fetchSellerCategories({ force: true }));
        else if (role === "admin") dispatch(fetchAdminCategories({ force: true }));
        else if (role === "super_admin") dispatch(fetchSuperAdminCategories());
        if (role !== "moderator") dispatch(fetchProductUnits({ role }));
      });

      /* ===================================================
         CATEGORY EVENT DISPATCHERS (ROLE-AWARE)
      =================================================== */

      const dispatchRefetch = (reason) => {
        socketLog(`Category refetch triggered by ${reason} for role ${role}.`);
        if (role === "seller") dispatch(fetchSellerCategories({ force: true }));
        else if (role === "admin") dispatch(fetchAdminCategories({ force: true }));
        else if (role === "super_admin") dispatch(fetchSuperAdminCategories());
      };

      const dispatchCreate = (rawPayload) => {
        const category = unwrapCategory(rawPayload);
        if (!category) return;
        if (role === "seller") dispatch(socketCategoryCreated(category));
        else if (role === "super_admin") dispatch(upsertSuperAdminCategory(category));
        dispatchRefetch("created");
      };

      const dispatchUpdate = (rawPayload) => {
        const category = unwrapCategory(rawPayload);
        if (!category) return;
        if (role === "seller") dispatch(socketCategoryUpdated(category));
        else if (role === "super_admin") dispatch(upsertSuperAdminCategory(category));
        dispatchRefetch("updated");
      };

      const dispatchDelete = (rawPayload) => {
        const normalized = normalizeDeletedPayload(rawPayload);
        if (role === "seller" && normalized && normalized.id) {
          dispatch(socketCategoryDeleted(normalized));
        }
        dispatchRefetch("deleted");
      };

      const refreshProductUnits = (event, payload) => {
        if (role === "moderator") return;
        socketSuccess(`PRODUCT UNIT ${event.toUpperCase()}`, payload);
        dispatch(fetchProductUnits({ role }));
      };

      socket.on("category:subscribed", (payload) => socketSuccess("SUBSCRIBED TO CATEGORY", payload));
      socket.on("category:unsubscribed", (payload) => socketSuccess("UNSUBSCRIBED FROM CATEGORY", payload));

      socket.on("category:created", (payload) => { socketSuccess("CATEGORY CREATED", payload); dispatchCreate(payload); });
      socket.on("category:updated", (payload) => { socketSuccess("CATEGORY UPDATED", payload); dispatchUpdate(payload); });
      socket.on("category:deleted", (payload) => { socketSuccess("CATEGORY DELETED", payload); dispatchDelete(payload); });
      socket.on("category:restored", (payload) => { socketSuccess("CATEGORY RESTORED", payload); dispatchRefetch("restored"); });
      socket.on("category:locked", (payload) => { socketSuccess("CATEGORY LOCKED", payload); dispatchUpdate(payload); });
      socket.on("category:unlocked", (payload) => { socketSuccess("CATEGORY UNLOCKED", payload); dispatchUpdate(payload); });
      socket.on("category:activated", (payload) => { socketSuccess("CATEGORY ACTIVATED", payload); dispatchUpdate(payload); });
      socket.on("category:deactivated", (payload) => { socketSuccess("CATEGORY DEACTIVATED", payload); dispatchRefetch("deactivated"); });
      socket.on("category:reordered", (payload) => { socketSuccess("CATEGORY REORDERED", payload); dispatchRefetch("reordered"); });
      socket.on("category:bulk_restored", (payload) => { socketSuccess("CATEGORY BULK RESTORED", payload); dispatchRefetch("bulk_restored"); });
      socket.on("category:hard_deleted", (payload) => { socketSuccess("CATEGORY HARD DELETED", payload); dispatchDelete(payload); });

      socket.on("unit:created", (payload) => refreshProductUnits("created", payload));
      socket.on("unit:updated", (payload) => refreshProductUnits("updated", payload));
      socket.on("unit:deleted", (payload) => refreshProductUnits("deleted", payload));
      socket.on("unit:reactivated", (payload) => refreshProductUnits("reactivated", payload));

      socket.on("product:changed", (payload) => {
        if (!payload || typeof payload.productId !== "string") return;
        socketLog("PRODUCT CHANGED", payload);
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("sjr:product-changed", { detail: payload })
          );
        }
      });

      return socket;
    },
    [dispatch, disconnectSocket, sellerContextToken, role]
  );

  /* =======================================================
     LIFECYCLE & TOKEN WATCHERS
  ======================================================= */

  useEffect(() => {
    isMountedRef.current = true;
    // 🟢 FIX: clear any stale cleanup timer from a previous mount
    if (cleanupTimerRef.current) {
      clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }

    const shouldConnect = (!hasSellerContext && role === "seller") || role !== "seller";
    const connectTimer = shouldConnect ? setTimeout(() => connectSocket(), 0) : null;

    return () => {
      if (connectTimer) clearTimeout(connectTimer);
      isMountedRef.current = false;
      cleanupTimerRef.current = setTimeout(() => {
        if (!isMountedRef.current) disconnectSocket();
      }, CLEANUP_DELAY);
    };
  }, [hasSellerContext, connectSocket, disconnectSocket, role]);

  useEffect(() => {
    if (!hasSellerContext && role === "seller") return;
    if (sellerContextToken || role === "seller") {
      const syncTimer = setTimeout(() => {
        if (!sellerContextToken) {
          disconnectSocket();
          return;
        }

        if (terminalTokenRef.current !== sellerContextToken) {
          terminalTokenRef.current = null;
          authRejectedForTokenRef.current = null;
        }
        connectSocket(sellerContextToken);
      }, 0);

      return () => clearTimeout(syncTimer);
    }

    return undefined;
  }, [sellerContextToken, hasSellerContext, connectSocket, disconnectSocket, role]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleAuthChange = () => {
      const token = readTokenFromStorage(role);
      if (!token) { disconnectSocket(); setSessionState("unauthenticated"); return; }
      terminalTokenRef.current = null;
      authRejectedForTokenRef.current = null;
      connectSocket(token);
    };
    window.addEventListener(AUTH_CHANGED_EVENT, handleAuthChange);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, handleAuthChange);
  }, [connectSocket, disconnectSocket, role, AUTH_CHANGED_EVENT]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let lastSeenToken = readTokenFromStorage(role);
    const tick = () => {
      if (!isMountedRef.current) return;
      const current = readTokenFromStorage(role);
      if (current === lastSeenToken) return;
      lastSeenToken = current;
      if (!current) { disconnectSocket(); setSessionState("unauthenticated"); return; }
      terminalTokenRef.current = null;
      authRejectedForTokenRef.current = null;
      connectSocket(current);
    };
    tokenPollRef.current = setInterval(tick, TOKEN_POLL_MS);
    return () => { if (tokenPollRef.current) clearInterval(tokenPollRef.current); };
  }, [connectSocket, disconnectSocket, role]);

  /* =======================================================
     EMIT & ROOM SUBSCRIPTIONS
  ======================================================= */

  const emit = useCallback((eventName, payload) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return false;
    socket.emit(eventName, payload);
    return true;
  }, []);

  const subscribeToCategory = useCallback((categoryId) => emit("category:subscribe", categoryId), [emit]);
  const unsubscribeFromCategory = useCallback((categoryId) => emit("category:unsubscribe", categoryId), [emit]);

  const contextValue = useMemo(
    () => ({
      socket: socketInstance,
      connected, connecting, error, errorCode, terminalError, sessionState, socketId,
      connect: connectSocket, disconnect: disconnectSocket,
      emit, subscribeToCategory, unsubscribeFromCategory,
    }),
    [socketInstance, connected, connecting, error, errorCode, terminalError, sessionState, socketId, connectSocket, disconnectSocket, emit, subscribeToCategory, unsubscribeFromCategory]
  );

  return (
    <SocketContext.Provider value={contextValue}>
      {children}
    </SocketContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) throw new Error("useSocket must be used inside SocketProvider.");
  return context;
};

export default SocketProvider;