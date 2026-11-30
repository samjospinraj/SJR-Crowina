/* =========================================================
   src/pages/seller/product/hooks/useProductForm.js
   Fast autosave + safe deep-merge + cross-tab sync.
   ---------------------------------------------------------
   FIXES IN THIS REVISION
   ---------------------------------------------------------
   • Draft is read ONCE at mount (shared by `form` and
     `savedAt`), avoiding a second localStorage parse.
   • `saveNow` returns the saved form payload on success.
========================================================= */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  makeInitialProductState,
  migrateDraft,
  setPath,
} from "../components/utils/productInitialState";

const DRAFT_KEY = "sjr:crownia:add-product:draft:v3";
const LEGACY_KEYS = [
  "sjr:crownia:add-product:draft:v2",
  "sjr:crownia:add-product:draft:v1",
];

const SAVE_DELAY = 1200;
const SAVED_TO_IDLE_DELAY = 1600;
const SCHEMA_VERSION = 3;

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

const idle = (fn) => {
  if (typeof window === "undefined") return;
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(fn, { timeout: 500 });
  } else {
    window.setTimeout(fn, 0);
  }
};

const safeGetItem = (key) => {
  try {
    return typeof window !== "undefined"
      ? window.localStorage.getItem(key)
      : null;
  } catch { return null; }
};

const safeSetItem = (key, value) => {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(key, value);
      return true;
    }
  } catch { /* quota / private */ }
  return false;
};

const safeRemoveItem = (key) => {
  try {
    if (typeof window !== "undefined") window.localStorage.removeItem(key);
  } catch { /* ignore */ }
};

const deepMerge = (base, override) => {
  if (override === undefined) return base;
  if (Array.isArray(base) || Array.isArray(override)) {
    return Array.isArray(override) ? override : base;
  }
  if (isPlainObject(base) && isPlainObject(override)) {
    const out = { ...base };
    for (const key of Object.keys(override)) {
      if (FORBIDDEN_KEYS.has(key)) continue;
      out[key] = deepMerge(base[key], override[key]);
    }
    return out;
  }
  if (override === null || override === undefined) return base;
  return override;
};

const readDraft = () => {
  const raw = safeGetItem(DRAFT_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.data) {
        return {
          version: parsed.version ?? SCHEMA_VERSION,
          savedAt: parsed.savedAt ?? null,
          sellerId: parsed.sellerId ?? null,
          data: parsed.data,
        };
      }
    } catch { /* fall through */ }
  }

  for (const key of LEGACY_KEYS) {
    const legacy = safeGetItem(key);
    if (!legacy) continue;
    try {
      const parsed = JSON.parse(legacy);
      if (parsed && typeof parsed === "object" && parsed.data) {
        const migrated = migrateDraft(parsed.data);
        const stamped = {
          version: SCHEMA_VERSION,
          savedAt: parsed.savedAt ?? null,
          sellerId: parsed.sellerId ?? null,
          data: migrated,
        };
        safeSetItem(DRAFT_KEY, JSON.stringify(stamped));
        return stamped;
      }
    } catch { /* ignore */ }
  }

  return null;
};

const writeDraft = (form, sellerId) => {
  const stamp = Date.now();
  const payload = {
    version: SCHEMA_VERSION,
    savedAt: stamp,
    sellerId:
      typeof sellerId === "string" && sellerId.length > 0
        ? sellerId
        : null,
    data: form,
  };
  const ok = safeSetItem(DRAFT_KEY, JSON.stringify(payload));
  return ok ? stamp : null;
};

/* ✅ FIX: parse once and share with both initializers */
const readInitialDraft = (sellerId) => {
  const draft = readDraft();
  if (!draft) return { data: null, savedAt: null };

  if (sellerId && draft.sellerId && draft.sellerId !== sellerId) {
    return { data: null, savedAt: null };
  }

  return { data: draft.data, savedAt: draft.savedAt };
};

const buildInitialForm = (draftData) => {
  const base = makeInitialProductState();
  if (!draftData) return base;
  return deepMerge(base, draftData);
};

export function useProductForm(opts = {}) {
  const {
    sellerId = null,
    persist = true,
    saveDelay = SAVE_DELAY,
  } = opts;

  /* ✅ Read draft exactly once at mount */
  const initialDraftRef = useRef(null);
  const initialDraftLoadedRef = useRef(false);

  if (!initialDraftLoadedRef.current) {
    initialDraftLoadedRef.current = true;
    initialDraftRef.current = persist
      ? readInitialDraft(sellerId)
      : { data: null, savedAt: null };
  }

  const [form, setForm] = useState(() => {
    if (!persist) return makeInitialProductState();
    return buildInitialForm(initialDraftRef.current.data);
  });

  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState(() => initialDraftRef.current.savedAt);
  const [savingState, setSavingState] = useState("idle");

  const timerRef = useRef(null);
  const idleTimerRef = useRef(null);
  const latestFormRef = useRef(form);
  const sellerIdRef = useRef(sellerId);
  const dirtyRef = useRef(dirty);
  const savingRef = useRef(false);
  const mountedRef = useRef(false);

  latestFormRef.current = form;
  sellerIdRef.current = sellerId;
  dirtyRef.current = dirty;

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      timerRef.current = null;
      idleTimerRef.current = null;
    },
    []
  );

  const scheduleIdle = useCallback(() => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      idleTimerRef.current = null;
      if (!mountedRef.current) return;
      setSavingState((prev) => (prev === "saved" ? "idle" : prev));
    }, SAVED_TO_IDLE_DELAY);
  }, []);

  const set = useCallback((path, value) => {
    setForm((prev) => setPath(prev, path, value));
    setDirty(true);
  }, []);

  const setMany = useCallback((entries) => {
    if (!Array.isArray(entries) || entries.length === 0) return;
    setForm((prev) => {
      let next = prev;
      for (const entry of entries) {
        if (!Array.isArray(entry) || entry.length !== 2) continue;
        const [p, v] = entry;
        next = setPath(next, p, v);
      }
      return next;
    });
    setDirty(true);
  }, []);

  /* ✅ FIX: return saved form payload on success */
  const saveNow = useCallback(() => {
    if (!persist) return null;

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (savingRef.current) return null;
    savingRef.current = true;

    try {
      if (mountedRef.current) setSavingState("saving");

      const formSnapshot = latestFormRef.current;
      const stamp = writeDraft(formSnapshot, sellerIdRef.current);

      if (stamp) {
        if (mountedRef.current) {
          setSavedAt(stamp);
          setDirty(false);
          setSavingState("saved");
          scheduleIdle();
        }
        return { savedAt: stamp, form: formSnapshot };
      }

      if (mountedRef.current) setSavingState("error");
      return null;
    } finally {
      savingRef.current = false;
    }
  }, [persist, scheduleIdle]);

  useEffect(() => {
    if (!persist) return undefined;
    if (!dirty) return undefined;
    if (typeof document !== "undefined" && document.hidden) return undefined;

    if (mountedRef.current) setSavingState("pending");

    if (timerRef.current) clearTimeout(timerRef.current);

    timerRef.current = setTimeout(() => {
      timerRef.current = null;

      idle(() => {
        if (!mountedRef.current) return;
        if (dirtyRef.current === false) return;
        if (savingRef.current) return;

        savingRef.current = true;

        try {
          setSavingState("saving");

          const stamp = writeDraft(
            latestFormRef.current,
            sellerIdRef.current
          );

          if (stamp && mountedRef.current) {
            setSavedAt(stamp);
            setDirty(false);
            setSavingState("saved");
            scheduleIdle();
          } else if (mountedRef.current) {
            setSavingState("error");
          }
        } finally {
          savingRef.current = false;
        }
      });
    }, saveDelay);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
    };
  }, [dirty, persist, saveDelay, scheduleIdle]);

  useEffect(() => {
    if (!persist) return undefined;
    if (typeof document === "undefined") return undefined;

    const onVisible = () => {
      if (document.hidden) return;
      if (!dirtyRef.current) return;
      saveNow();
    };

    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [persist, saveNow]);

  useEffect(() => {
    if (!persist) return undefined;
    if (typeof window === "undefined") return undefined;

    const handler = (event) => {
      if (!dirtyRef.current) return;
      try {
        writeDraft(latestFormRef.current, sellerIdRef.current);
      } catch { /* ignore */ }
      event.preventDefault();
      event.returnValue = "";
      return "";
    };

    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [persist]);

  useEffect(() => {
    if (!persist) return undefined;
    if (typeof window === "undefined") return undefined;

    const onStorage = (event) => {
      if (event.key !== DRAFT_KEY) return;
      if (!event.newValue) return;

      try {
        const parsed = JSON.parse(event.newValue);
        const currentSeller = sellerIdRef.current;
        if (
          currentSeller &&
          parsed?.sellerId &&
          parsed.sellerId !== currentSeller
        ) {
          return;
        }

        if (parsed?.savedAt && mountedRef.current) {
          setSavedAt(parsed.savedAt);
        }
      } catch { /* ignore malformed */ }
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [persist]);

  const clearDraft = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }

    safeRemoveItem(DRAFT_KEY);
    for (const key of LEGACY_KEYS) safeRemoveItem(key);

    if (mountedRef.current) {
      setSavedAt(null);
      setSavingState("idle");
    }
  }, []);

  const reset = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }

    safeRemoveItem(DRAFT_KEY);
    for (const key of LEGACY_KEYS) safeRemoveItem(key);

    setForm(makeInitialProductState());
    setDirty(false);
    setSavedAt(null);
    setSavingState("idle");
  }, []);

  const markClean = useCallback(() => {
    setDirty(false);
    setSavingState("saved");
    scheduleIdle();
  }, [scheduleIdle]);

  const hasDraft = useMemo(() => savedAt !== null, [savedAt]);
  const isSaving = savingState === "saving" || savingState === "pending";

  return {
    form,
    dirty,
    savedAt,
    savingState,
    isSaving,
    hasDraft,
    hasUnsavedChanges: dirty,
    set,
    setMany,
    saveDraft: saveNow,
    saveNow,
    reset,
    clearDraft,
    markClean,
  };
}

export default useProductForm;