/* =========================================================
   src/pages/seller/product/hooks/useProductMedia.js
   Main image • Gallery (5) • Videos (5) — leak-free.
   ---------------------------------------------------------
   FIXES IN THIS REVISION
   ---------------------------------------------------------
   • replaceGallery / replaceVideos preserve incoming item
     metadata (name / title / thumbnail / url) verbatim.
   • URL-based items carry their display name through
     `name` / `title` fields.
========================================================= */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { MEDIA_LIMITS } from "../components/utils/productValidation";
import { uid } from "../components/utils/productInitialState";

const NOTICE_TTL = 2800;

const IMAGE_TYPES = new Set([
  "image/jpeg", "image/jpg", "image/png",
  "image/webp", "image/avif", "image/gif",
]);

const VIDEO_TYPES = new Set([
  "video/mp4", "video/webm", "video/ogg", "video/quicktime",
]);

const assertPositiveNumber = (value, name) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new TypeError(
      `[useProductMedia] MEDIA_LIMITS.${name} must be a positive number.`
    );
  }
};

assertPositiveNumber(MEDIA_LIMITS?.imageMB, "imageMB");
assertPositiveNumber(MEDIA_LIMITS?.videoMB, "videoMB");
assertPositiveNumber(MEDIA_LIMITS?.gallery, "gallery");
assertPositiveNumber(MEDIA_LIMITS?.videos, "videos");

const IMAGE_MAX_BYTES = MEDIA_LIMITS.imageMB * 1024 * 1024;
const VIDEO_MAX_BYTES = MEDIA_LIMITS.videoMB * 1024 * 1024;
const GALLERY_MAX = MEDIA_LIMITS.gallery;
const VIDEOS_MAX = MEDIA_LIMITS.videos;

const makeEmptyMain = () => ({
  src: "", url: "", name: "", file: null, isFile: false,
});

const revokeBlob = (url) => {
  if (typeof url !== "string" || !url.startsWith("blob:")) return;
  try { URL.revokeObjectURL(url); } catch { /* ignore */ }
};

export function useProductMedia() {
  const [mainImage, setMainImage] = useState(makeEmptyMain);
  const [gallery, setGallery] = useState([]);
  const [videos, setVideos] = useState([]);
  const [notice, setNotice] = useState(null);

  const createdUrlsRef = useRef(new Set());
  const noticeTimerRef = useRef(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      createdUrlsRef.current.forEach(revokeBlob);
      createdUrlsRef.current.clear();
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
    };
  }, []);

  const releaseUrl = useCallback((url) => {
    if (typeof url !== "string" || !url.startsWith("blob:")) return;
    revokeBlob(url);
    createdUrlsRef.current.delete(url);
  }, []);

  const makeUrl = useCallback((file) => {
    try {
      const url = URL.createObjectURL(file);
      createdUrlsRef.current.add(url);
      return url;
    } catch { return null; }
  }, []);

  const flash = useCallback((text, tone = "error") => {
    if (!mountedRef.current) return;
    setNotice({ text, tone, at: Date.now() });
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      noticeTimerRef.current = null;
      if (!mountedRef.current) return;
      setNotice(null);
    }, NOTICE_TTL);
  }, []);

  const validImage = useCallback((file) => {
    if (!file || !IMAGE_TYPES.has(file.type)) {
      flash(`"${file?.name || "file"}" is not a supported image format`);
      return false;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      flash(`"${file.name}" exceeds ${MEDIA_LIMITS.imageMB}MB`);
      return false;
    }
    return true;
  }, [flash]);

  const validVideo = useCallback((file) => {
    if (!file || !VIDEO_TYPES.has(file.type)) {
      flash(`"${file?.name || "file"}" is not a supported video format`);
      return false;
    }
    if (file.size > VIDEO_MAX_BYTES) {
      flash(`"${file.name}" exceeds ${MEDIA_LIMITS.videoMB}MB`);
      return false;
    }
    return true;
  }, [flash]);

  /* ---------------- MAIN IMAGE ---------------- */

  const setMainFromUrl = useCallback((url) => {
    const clean = String(url || "").trim();
    setMainImage((prev) => {
      if (prev?.isFile && prev.src) releaseUrl(prev.src);
      return {
        src: clean, url: clean, name: "", file: null, isFile: false,
      };
    });
  }, [releaseUrl]);

  const setMainFromFile = useCallback((file) => {
    if (!file || !validImage(file)) return;
    const url = makeUrl(file);
    if (!url) { flash("Could not create a preview for that image"); return; }
    setMainImage((prev) => {
      if (prev?.isFile && prev.src && prev.src !== url) releaseUrl(prev.src);
      return {
        src: url, url: "", name: file.name, file, isFile: true,
      };
    });
  }, [validImage, makeUrl, flash, releaseUrl]);

  const clearMain = useCallback(() => {
    setMainImage((prev) => {
      if (prev?.isFile && prev.src) releaseUrl(prev.src);
      return makeEmptyMain();
    });
  }, [releaseUrl]);

  /* ---------------- GALLERY ---------------- */

  const addGalleryUrl = useCallback((url) => {
    const clean = String(url || "").trim();
    if (!clean) return;
    setGallery((prev) => {
      if (prev.some((g) => g.src === clean && !g.isFile)) return prev;
      if (prev.length >= GALLERY_MAX) {
        flash(`Maximum ${GALLERY_MAX} gallery images allowed`);
        return prev;
      }
      return [
        ...prev,
        { id: uid("gal"), src: clean, name: "", file: null, isFile: false },
      ];
    });
  }, [flash]);

  const addGalleryFiles = useCallback((files) => {
    const list = Array.from(files || []).filter(validImage);
    if (!list.length) return;
    setGallery((prev) => {
      const room = GALLERY_MAX - prev.length;
      if (room <= 0) {
        flash(`Maximum ${GALLERY_MAX} gallery images allowed`);
        return prev;
      }
      if (list.length > room) flash(`Only ${room} more image(s) can be added`);
      const next = [];
      for (const file of list.slice(0, room)) {
        const url = makeUrl(file);
        if (!url) continue;
        next.push({ id: uid("gal"), src: url, name: file.name, file, isFile: true });
      }
      return next.length ? [...prev, ...next] : prev;
    });
  }, [flash, makeUrl, validImage]);

  const removeGallery = useCallback((id) => {
    if (id === undefined || id === null) return;
    setGallery((prev) => {
      const item = prev.find((g) => g.id === id);
      if (item?.isFile && item.src) releaseUrl(item.src);
      return prev.filter((g) => g.id !== id);
    });
  }, [releaseUrl]);

  const clearGallery = useCallback(() => {
    setGallery((prev) => {
      prev.forEach((g) => { if (g?.isFile && g.src) releaseUrl(g.src); });
      return [];
    });
  }, [releaseUrl]);

  /* ✅ FIX: preserve incoming metadata (name) instead of dropping it */
  const replaceGallery = useCallback((next) => {
    const incoming = Array.isArray(next) ? next : [];
    setGallery((prev) => {
      let capped = incoming;
      if (incoming.length > GALLERY_MAX) {
        capped = incoming.slice(0, GALLERY_MAX);
        flash(`Maximum ${GALLERY_MAX} gallery images allowed`);
      }

      const seen = new Set();
      const deduped = [];
      for (const item of capped) {
        if (!item || typeof item !== "object") continue;
        const key = String(item.src || "");
        if (!key || seen.has(key)) continue;
        seen.add(key);

        /* ✅ Preserve incoming metadata, ensure id exists */
        deduped.push({
          id: item.id || uid("gal"),
          src: item.src,
          name: typeof item.name === "string" ? item.name : "",
          file: item.file ?? null,
          isFile: Boolean(item.isFile),
        });
      }

      const keep = new Set(
        deduped.filter((g) => g?.isFile && typeof g.src === "string")
          .map((g) => g.src)
      );

      prev.forEach((g) => {
        if (g?.isFile && g.src && !keep.has(g.src)) releaseUrl(g.src);
      });

      deduped.forEach((g) => {
        if (
          g?.isFile &&
          typeof g.src === "string" &&
          g.src.startsWith("blob:") &&
          !createdUrlsRef.current.has(g.src)
        ) {
          createdUrlsRef.current.add(g.src);
        }
      });

      return deduped;
    });
  }, [flash, releaseUrl]);

  /* ---------------- VIDEOS ---------------- */

  const addVideoFiles = useCallback((files) => {
    const list = Array.from(files || []).filter(validVideo);
    if (!list.length) return;
    setVideos((prev) => {
      const room = VIDEOS_MAX - prev.length;
      if (room <= 0) {
        flash(`Maximum ${VIDEOS_MAX} videos allowed`);
        return prev;
      }
      if (list.length > room) flash(`Only ${room} more video(s) can be added`);
      const next = [];
      for (const file of list.slice(0, room)) {
        const url = makeUrl(file);
        if (!url) continue;
        next.push({
          id: uid("vid"),
          src: url,
          url: "",
          thumbnail: "",
          title: file.name.replace(/\.[^.]+$/, ""),
          file,
          isFile: true,
        });
      }
      return next.length ? [...prev, ...next] : prev;
    });
  }, [flash, makeUrl, validVideo]);

  const addVideoUrl = useCallback((url) => {
    const clean = String(url || "").trim();
    if (!clean) return;
    setVideos((prev) => {
      if (prev.some((v) => v.url === clean && !v.isFile)) return prev;
      if (prev.length >= VIDEOS_MAX) {
        flash(`Maximum ${VIDEOS_MAX} videos allowed`);
        return prev;
      }
      return [
        ...prev,
        {
          id: uid("vid"),
          src: clean,
          url: clean,
          thumbnail: "",
          title: "",
          file: null,
          isFile: false,
        },
      ];
    });
  }, [flash]);

  const updateVideo = useCallback((id, key, value) => {
    if (id === undefined || id === null) return;
    if (typeof key !== "string" || !key) return;
    setVideos((prev) =>
      prev.map((v) => (v.id === id ? { ...v, [key]: value } : v))
    );
  }, []);

  const removeVideo = useCallback((id) => {
    if (id === undefined || id === null) return;
    setVideos((prev) => {
      const item = prev.find((v) => v.id === id);
      if (item?.isFile && item.src) releaseUrl(item.src);
      return prev.filter((v) => v.id !== id);
    });
  }, [releaseUrl]);

  const clearVideos = useCallback(() => {
    setVideos((prev) => {
      prev.forEach((v) => { if (v?.isFile && v.src) releaseUrl(v.src); });
      return [];
    });
  }, [releaseUrl]);

  /* ✅ FIX: preserve incoming metadata */
  const replaceVideos = useCallback((next) => {
    const incoming = Array.isArray(next) ? next : [];
    setVideos((prev) => {
      let capped = incoming;
      if (incoming.length > VIDEOS_MAX) {
        capped = incoming.slice(0, VIDEOS_MAX);
        flash(`Maximum ${VIDEOS_MAX} videos allowed`);
      }

      const seen = new Set();
      const deduped = [];
      for (const item of capped) {
        if (!item || typeof item !== "object") continue;
        const key = String(item.src || item.url || "");
        if (!key || seen.has(key)) continue;
        seen.add(key);

        deduped.push({
          id: item.id || uid("vid"),
          src: item.src || item.url || "",
          url: item.url || "",
          thumbnail:
            typeof item.thumbnail === "string" ? item.thumbnail : "",
          title: typeof item.title === "string" ? item.title : "",
          file: item.file ?? null,
          isFile: Boolean(item.isFile),
        });
      }

      const keep = new Set(
        deduped.filter((v) => v?.isFile && typeof v.src === "string")
          .map((v) => v.src)
      );

      prev.forEach((v) => {
        if (v?.isFile && v.src && !keep.has(v.src)) releaseUrl(v.src);
      });

      deduped.forEach((v) => {
        if (
          v?.isFile &&
          typeof v.src === "string" &&
          v.src.startsWith("blob:") &&
          !createdUrlsRef.current.has(v.src)
        ) {
          createdUrlsRef.current.add(v.src);
        }
      });

      return deduped;
    });
  }, [flash, releaseUrl]);

  const reset = useCallback(() => {
    setMainImage((prev) => {
      if (prev?.isFile && prev.src) releaseUrl(prev.src);
      return makeEmptyMain();
    });
    setGallery((prev) => {
      prev.forEach((g) => { if (g?.isFile && g.src) releaseUrl(g.src); });
      return [];
    });
    setVideos((prev) => {
      prev.forEach((v) => { if (v?.isFile && v.src) releaseUrl(v.src); });
      return [];
    });
    setNotice(null);
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
  }, [releaseUrl]);

  const counts = useMemo(
    () => ({
      gallery: gallery.length,
      galleryMax: GALLERY_MAX,
      videos: videos.length,
      videosMax: VIDEOS_MAX,
    }),
    [gallery.length, videos.length]
  );

  return {
    mainImage,
    setMainFromUrl,
    setMainFromFile,
    clearMain,
    gallery,
    addGalleryUrl,
    addGalleryFiles,
    removeGallery,
    replaceGallery,
    clearGallery,
    videos,
    addVideoUrl,
    addVideoFiles,
    updateVideo,
    removeVideo,
    replaceVideos,
    clearVideos,
    notice,
    flash,
    reset,
    counts,
  };
}

export default useProductMedia;