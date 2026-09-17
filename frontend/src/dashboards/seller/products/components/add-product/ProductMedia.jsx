import React, { useRef, useState } from "react";
import "../../../../../styles/seller/ProductMedia.css";

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_GALLERY_IMAGES = 5;
const MAX_VIDEOS = 5;

const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5 MB
const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50 MB
const MAX_THUMBNAIL_SIZE = 5 * 1024 * 1024; // 5 MB

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
];

const ALLOWED_VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/ogg",
  "video/quicktime",
];

/* =========================================================
   COMPONENT
========================================================= */

const ProductMedia = ({
  data = {},
  errors = {},
  onMainImageChange,
  onAddGalleryImage,
  onRemoveGalleryImage,
  onAddVideo,
  onRemoveVideo,
}) => {
  /* =======================================================
     REFS
  ======================================================= */

  const mainImageInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const thumbnailInputRef = useRef(null);

  /* =======================================================
     STATE
  ======================================================= */

  const [mainImageUrl, setMainImageUrl] = useState(
    data?.mainImage?.source === "url"
      ? data?.mainImage?.url || ""
      : ""
  );

  const [galleryUrl, setGalleryUrl] = useState("");

  const [videoUrl, setVideoUrl] = useState("");

  const [videoTitle, setVideoTitle] = useState("");

  const [videoThumbnail, setVideoThumbnail] = useState("");

  const [videoThumbnailFile, setVideoThumbnailFile] =
    useState(null);

  const [mediaError, setMediaError] = useState("");

  const [previewImage, setPreviewImage] = useState(null);

  const [previewVideo, setPreviewVideo] = useState(null);

  /*
   * SAVE / EDIT STATE
   *
   * false = fields visible
   * true  = fields hidden / saved
   */
  const [isSaved, setIsSaved] = useState(false);

  /* =======================================================
     DATA
  ======================================================= */

  const galleryImages = Array.isArray(data?.galleryImages)
    ? data.galleryImages
    : [];

  const videos = Array.isArray(data?.videos)
    ? data.videos
    : [];

  const mainImage = data?.mainImage || null;

  /* =======================================================
     HELPERS
  ======================================================= */

  const createId = (prefix = "media") => {
    return `${prefix}-${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 10)}`;
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return "0 KB";

    const mb = bytes / (1024 * 1024);

    if (mb >= 1) {
      return `${mb.toFixed(2)} MB`;
    }

    return `${Math.ceil(bytes / 1024)} KB`;
  };

  const normalizeUrl = (value) => {
    return value.trim().replace(/\/+$/, "").toLowerCase();
  };

  const isValidUrl = (value) => {
    try {
      const url = new URL(value.trim());

      return (
        url.protocol === "http:" ||
        url.protocol === "https:"
      );
    } catch {
      return false;
    }
  };

  const showError = (message) => {
    setMediaError(message);
  };

  const clearError = () => {
    setMediaError("");
  };

  /*
   * IMPORTANT:
   * These helpers NEVER return an empty string.
   * They return null when no usable source exists.
   */
  const getImageSrc = (image) => {
    const source = image?.preview || image?.url || "";

    return source.trim() ? source.trim() : null;
  };

  const getVideoSrc = (video) => {
    const source = video?.preview || video?.url || "";

    return source.trim() ? source.trim() : null;
  };

  const getThumbnailSrc = (video) => {
    const source =
      video?.thumbnail ||
      video?.thumbnailUrl ||
      "";

    return source.trim() ? source.trim() : null;
  };

  /* =======================================================
     DUPLICATE IMAGE URL CHECK
  ======================================================= */

  const isDuplicateImageUrl = (url) => {
    const normalized = normalizeUrl(url);

    if (!normalized) return false;

    /* Main image */
    if (
      mainImage &&
      mainImage.source === "url" &&
      normalizeUrl(mainImage.url || "") === normalized
    ) {
      return true;
    }

    /* Gallery */
    return galleryImages.some((image) => {
      if (image?.source !== "url") return false;

      return (
        normalizeUrl(image?.url || "") === normalized
      );
    });
  };

  /* =======================================================
     DUPLICATE IMAGE FILE CHECK
  ======================================================= */

  const isDuplicateImageFile = (file) => {
    if (!file) return false;

    /* Main image */
    if (
      mainImage &&
      mainImage.source === "upload" &&
      mainImage.file
    ) {
      const existing = mainImage.file;

      if (
        existing.name === file.name &&
        existing.size === file.size &&
        existing.type === file.type
      ) {
        return true;
      }
    }

    /* Gallery */
    return galleryImages.some((image) => {
      if (
        image?.source !== "upload" ||
        !image?.file
      ) {
        return false;
      }

      const existing = image.file;

      return (
        existing.name === file.name &&
        existing.size === file.size &&
        existing.type === file.type
      );
    });
  };

  /* =======================================================
     DUPLICATE VIDEO URL CHECK
  ======================================================= */

  const isDuplicateVideoUrl = (url) => {
    const normalized = normalizeUrl(url);

    if (!normalized) return false;

    return videos.some((video) => {
      if (video?.source !== "url") return false;

      return (
        normalizeUrl(video?.url || "") === normalized
      );
    });
  };

  /* =======================================================
     DUPLICATE VIDEO FILE CHECK
  ======================================================= */

  const isDuplicateVideoFile = (file) => {
    if (!file) return false;

    return videos.some((video) => {
      if (
        video?.source !== "upload" ||
        !video?.file
      ) {
        return false;
      }

      const existing = video.file;

      return (
        existing.name === file.name &&
        existing.size === file.size &&
        existing.type === file.type
      );
    });
  };

  /* =======================================================
     MAIN IMAGE DUPLICATE AGAINST GALLERY
  ======================================================= */

  const isMainImageDuplicateInGallery = (url) => {
    const normalized = normalizeUrl(url);

    if (!normalized) return false;

    return galleryImages.some((image) => {
      const existingUrl =
        image?.url ||
        image?.preview ||
        "";

      if (!existingUrl) return false;

      return (
        normalizeUrl(existingUrl) === normalized
      );
    });
  };

  /* =======================================================
     GALLERY URL DUPLICATE MAIN IMAGE
  ======================================================= */

  const isGalleryUrlDuplicateMainImage = (url) => {
    if (!mainImage) return false;

    const normalized = normalizeUrl(url);

    if (!normalized) return false;

    const mainUrl =
      mainImage?.url ||
      mainImage?.preview ||
      "";

    if (!mainUrl) return false;

    return (
      normalizeUrl(mainUrl) === normalized
    );
  };

  /* =======================================================
     GALLERY FILE DUPLICATE MAIN IMAGE
  ======================================================= */

  const isGalleryFileDuplicateMainImage = (file) => {
    if (
      !file ||
      !mainImage ||
      mainImage.source !== "upload" ||
      !mainImage.file
    ) {
      return false;
    }

    const mainFile = mainImage.file;

    return (
      mainFile.name === file.name &&
      mainFile.size === file.size &&
      mainFile.type === file.type
    );
  };

  /* =======================================================
     SAVE MEDIA
  ======================================================= */

  const handleSaveMedia = () => {
    clearError();

    /*
     * Main image is required.
     */
    if (!mainImage) {
      showError(
        "Main product image is required before saving Product Media."
      );

      return;
    }

    /*
     * If URL exists but has not been accepted,
     * prevent saving.
     */
    if (
      mainImage?.source === "url" &&
      !mainImage?.url
    ) {
      showError(
        "Please provide a valid Main Image URL."
      );

      return;
    }

    setIsSaved(true);
  };

  /* =======================================================
     EDIT MEDIA
  ======================================================= */

  const handleEditMedia = () => {
    clearError();
    setIsSaved(false);
  };

  /* =======================================================
     MAIN IMAGE URL
  ======================================================= */

  const handleMainImageUrl = (event) => {
    const value = event.target.value;

    setMainImageUrl(value);

    if (!value.trim()) {
      clearError();
      onMainImageChange(null);
      return;
    }

    if (!isValidUrl(value)) {
      showError(
        "Please enter a valid image URL beginning with http:// or https://."
      );

      return;
    }

    if (isMainImageDuplicateInGallery(value)) {
      showError(
        "This image is already added to Gallery Images. Please use a different image."
      );

      return;
    }

    clearError();

    onMainImageChange({
      id: "main-image",
      type: "image",
      source: "url",
      url: value.trim(),
      preview: value.trim(),
      name: "Main Image",
    });
  };

  /* =======================================================
     MAIN IMAGE FILE
  ======================================================= */

  const handleMainImageFile = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    clearError();

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      showError(
        "Invalid main image format. Please use JPG, JPEG, PNG, WEBP or GIF."
      );

      event.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      showError(
        `Main image is too large. Maximum allowed size is 5 MB. Current size: ${formatFileSize(
          file.size
        )}.`
      );

      event.target.value = "";
      return;
    }

    if (isDuplicateImageFile(file)) {
      showError(
        "This image file has already been added. Please choose a different image."
      );

      event.target.value = "";
      return;
    }

    if (isGalleryFileDuplicateMainImage(file)) {
      showError(
        "This image is already present in Gallery Images. Please choose a different image."
      );

      event.target.value = "";
      return;
    }

    const previewUrl =
      URL.createObjectURL(file);

    onMainImageChange({
      id: "main-image",
      type: "image",
      source: "upload",
      file,
      url: "",
      preview: previewUrl,
      name: file.name,
      size: file.size,
      mimeType: file.type,
    });

    setMainImageUrl("");

    clearError();

    event.target.value = "";
  };

  /* =======================================================
     REMOVE MAIN IMAGE
  ======================================================= */

  const handleRemoveMainImage = () => {
    onMainImageChange(null);

    setMainImageUrl("");

    setIsSaved(false);

    clearError();

    if (mainImageInputRef.current) {
      mainImageInputRef.current.value = "";
    }
  };

  /* =======================================================
     GALLERY URL
  ======================================================= */

  const handleAddGalleryUrl = () => {
    clearError();

    if (
      galleryImages.length >=
      MAX_GALLERY_IMAGES
    ) {
      showError(
        "Maximum 5 gallery images are allowed."
      );

      return;
    }

    if (!galleryUrl.trim()) {
      showError(
        "Gallery image URL is required."
      );

      return;
    }

    if (!isValidUrl(galleryUrl)) {
      showError(
        "Please enter a valid gallery image URL beginning with http:// or https://."
      );

      return;
    }

    if (isDuplicateImageUrl(galleryUrl)) {
      showError(
        "This image URL has already been added. Duplicate images are not allowed."
      );

      return;
    }

    if (
      isGalleryUrlDuplicateMainImage(
        galleryUrl
      )
    ) {
      showError(
        "This image is already used as the Main Image. Please use a different image."
      );

      return;
    }

    const image = {
      id: createId("gallery"),
      type: "image",
      source: "url",
      url: galleryUrl.trim(),
      preview: galleryUrl.trim(),
      name: `Gallery Image ${
        galleryImages.length + 1
      }`,
    };

    onAddGalleryImage(image);

    setGalleryUrl("");

    setIsSaved(false);

    clearError();
  };

  /* =======================================================
     GALLERY FILE
  ======================================================= */

  const handleGalleryFile = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    clearError();

    if (
      galleryImages.length >=
      MAX_GALLERY_IMAGES
    ) {
      showError(
        "Maximum 5 gallery images are allowed."
      );

      event.target.value = "";
      return;
    }

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      showError(
        "Invalid gallery image format. Please use JPG, JPEG, PNG, WEBP or GIF."
      );

      event.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      showError(
        `Gallery image is too large. Maximum allowed size is 5 MB. Current size: ${formatFileSize(
          file.size
        )}.`
      );

      event.target.value = "";
      return;
    }

    if (isDuplicateImageFile(file)) {
      showError(
        "This image file has already been added. Duplicate images are not allowed."
      );

      event.target.value = "";
      return;
    }

    if (
      isGalleryFileDuplicateMainImage(file)
    ) {
      showError(
        "This image is already used as the Main Image. Please choose a different image."
      );

      event.target.value = "";
      return;
    }

    const previewUrl =
      URL.createObjectURL(file);

    const image = {
      id: createId("gallery"),
      type: "image",
      source: "upload",
      file,
      url: "",
      preview: previewUrl,
      name: file.name,
      size: file.size,
      mimeType: file.type,
    };

    onAddGalleryImage(image);

    setIsSaved(false);

    clearError();

    event.target.value = "";
  };

  /* =======================================================
     REMOVE GALLERY
  ======================================================= */

  const handleRemoveGallery = (id) => {
    onRemoveGalleryImage(id);

    if (previewImage?.id === id) {
      setPreviewImage(null);
    }

    setIsSaved(false);

    clearError();
  };

  /* =======================================================
     VIDEO URL
  ======================================================= */

  const handleAddVideoUrl = () => {
    clearError();

    if (videos.length >= MAX_VIDEOS) {
      showError(
        "Maximum 5 product videos are allowed."
      );

      return;
    }

    if (!videoUrl.trim()) {
      showError(
        "Product video URL is required."
      );

      return;
    }

    if (!isValidUrl(videoUrl)) {
      showError(
        "Please enter a valid video URL beginning with http:// or https://."
      );

      return;
    }

    if (isDuplicateVideoUrl(videoUrl)) {
      showError(
        "This video URL has already been added. Duplicate videos are not allowed."
      );

      return;
    }

    const video = {
      id: createId("video"),
      type: "video",
      source: "url",
      url: videoUrl.trim(),
      preview: videoUrl.trim(),
      title:
        videoTitle.trim() ||
        `Product Video ${
          videos.length + 1
        }`,
      thumbnail: videoThumbnail || "",
      thumbnailFile: videoThumbnailFile,
    };

    onAddVideo(video);

    setVideoUrl("");
    setVideoTitle("");
    setVideoThumbnail("");
    setVideoThumbnailFile(null);

    setIsSaved(false);

    clearError();
  };

  /* =======================================================
     VIDEO FILE
  ======================================================= */

  const handleVideoFile = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    clearError();

    if (videos.length >= MAX_VIDEOS) {
      showError(
        "Maximum 5 product videos are allowed."
      );

      event.target.value = "";
      return;
    }

    if (!ALLOWED_VIDEO_TYPES.includes(file.type)) {
      showError(
        "Invalid video format. Please use MP4, WEBM, OGG or MOV."
      );

      event.target.value = "";
      return;
    }

    if (file.size > MAX_VIDEO_SIZE) {
      showError(
        `Video is too large. Maximum allowed size is 50 MB. Current size: ${formatFileSize(
          file.size
        )}.`
      );

      event.target.value = "";
      return;
    }

    if (isDuplicateVideoFile(file)) {
      showError(
        "This video file has already been added. Duplicate videos are not allowed."
      );

      event.target.value = "";
      return;
    }

    const previewUrl =
      URL.createObjectURL(file);

    const video = {
      id: createId("video"),
      type: "video",
      source: "upload",
      file,
      url: "",
      preview: previewUrl,
      title:
        videoTitle.trim() || file.name,
      thumbnail: videoThumbnail || "",
      thumbnailFile: videoThumbnailFile,
      size: file.size,
      mimeType: file.type,
    };

    onAddVideo(video);

    setVideoUrl("");
    setVideoTitle("");
    setVideoThumbnail("");
    setVideoThumbnailFile(null);

    setIsSaved(false);

    clearError();

    event.target.value = "";
  };

  /* =======================================================
     THUMBNAIL FILE
  ======================================================= */

  const handleThumbnailFile = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    clearError();

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      showError(
        "Invalid thumbnail format. Please use JPG, JPEG, PNG, WEBP or GIF."
      );

      event.target.value = "";
      return;
    }

    if (file.size > MAX_THUMBNAIL_SIZE) {
      showError(
        `Thumbnail is too large. Maximum allowed size is 5 MB. Current size: ${formatFileSize(
          file.size
        )}.`
      );

      event.target.value = "";
      return;
    }

    const previewUrl =
      URL.createObjectURL(file);

    setVideoThumbnail(previewUrl);
    setVideoThumbnailFile(file);

    setIsSaved(false);

    clearError();

    event.target.value = "";
  };

  /* =======================================================
     PREVIEW
  ======================================================= */

  const openImagePreview = (image) => {
    if (!getImageSrc(image)) {
      showError(
        "This image does not have a valid preview source."
      );

      return;
    }

    setPreviewImage(image);
    setPreviewVideo(null);
  };

  const openVideoPreview = (video) => {
    if (!getVideoSrc(video)) {
      showError(
        "This video does not have a valid preview source."
      );

      return;
    }

    setPreviewVideo(video);
    setPreviewImage(null);
  };

  const closePreview = () => {
    setPreviewImage(null);
    setPreviewVideo(null);
  };

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <>
      <section className="product-form-section product-media-section">

        {/* =================================================
            HEADER
        ================================================== */}

        <div className="product-section-header">

          <div className="product-section-number">
            02
          </div>

          <div className="product-section-title">

            <div className="product-section-title-row">

              <i className="bi bi-images" />

              <h2>Product Media</h2>

            </div>

            <p>
              Add the main product image, gallery
              images and product videos.
            </p>

          </div>

          {/* SAVE / EDIT */}

          <div className="media-save-edit-area">

            {isSaved ? (
              <button
                type="button"
                className="media-edit-btn"
                onClick={handleEditMedia}
              >
                <i className="bi bi-pencil-square" />
                Edit
              </button>
            ) : (
              <button
                type="button"
                className="media-save-btn"
                onClick={handleSaveMedia}
              >
                <i className="bi bi-check2-circle" />
                Save
              </button>
            )}

          </div>

        </div>

        {/* =================================================
            SAVED SUMMARY
        ================================================== */}

        {isSaved && (
          <div className="media-saved-summary">

            <div className="media-saved-icon">
              <i className="bi bi-check-circle-fill" />
            </div>

            <div className="media-saved-content">

              <strong>
                Product Media Saved
              </strong>

              <span>
                {galleryImages.length} gallery image
                {galleryImages.length !== 1
                  ? "s"
                  : ""}{" "}
                •{" "}
                {videos.length} video
                {videos.length !== 1
                  ? "s"
                  : ""}
              </span>

            </div>

            <button
              type="button"
              className="media-summary-edit-btn"
              onClick={handleEditMedia}
            >
              <i className="bi bi-pencil" />
              Edit Media
            </button>

          </div>
        )}

        {/* =================================================
            BODY
        ================================================== */}

        {!isSaved && (
          <div className="product-section-body">

            {/* =================================================
                MEDIA ERROR
            ================================================== */}

            {mediaError && (
              <div className="media-error-box">

                <div className="media-error-icon">
                  <i className="bi bi-exclamation-triangle-fill" />
                </div>

                <div className="media-message-content">

                  <strong>
                    Automatic Validation
                  </strong>

                  <p>{mediaError}</p>

                </div>

                <button
                  type="button"
                  onClick={clearError}
                  aria-label="Close validation message"
                >
                  <i className="bi bi-x-lg" />
                </button>

              </div>
            )}

            {/* =================================================
                MAIN IMAGE
            ================================================== */}

            <div className="media-block main-image-block">

              <div className="media-block-header">

                <div>

                  <h3>

                    <i className="bi bi-image" />

                    Main Image

                    <span className="required-star">
                      *
                    </span>

                  </h3>

                  <p>
                    The primary image customers
                    will see for this product.
                  </p>

                </div>

                <span className="required-badge">
                  Required *
                </span>

              </div>

              <div className="main-image-layout">

                {/* PREVIEW */}

                <div
                  className={`main-image-preview ${
                    !mainImage
                      ? "preview-required"
                      : ""
                  }`}
                >

                  {getImageSrc(mainImage) ? (
                    <>

                      <img
                        src={getImageSrc(mainImage)}
                        alt="Main product"
                      />

                      <div className="media-preview-overlay">

                        <button
                          type="button"
                          onClick={() =>
                            openImagePreview(
                              mainImage
                            )
                          }
                          aria-label="Preview main image"
                        >
                          <i className="bi bi-eye" />
                        </button>

                        <button
                          type="button"
                          className="danger"
                          onClick={
                            handleRemoveMainImage
                          }
                          aria-label="Remove main image"
                        >
                          <i className="bi bi-trash3" />
                        </button>

                      </div>

                    </>
                  ) : (
                    <div className="empty-media-preview">

                      <i className="bi bi-image" />

                      <span>
                        Main Image Required
                      </span>

                      <small>
                        Recommended: 1000 × 1000px
                      </small>

                      <strong className="required-preview-text">
                        Please upload or enter an
                        image URL
                      </strong>

                    </div>
                  )}

                </div>

                {/* CONTROLS */}

                <div className="main-image-controls">

                  <div className="form-field">

                    <label>

                      Image URL

                      <span className="field-required">
                        *
                      </span>

                    </label>

                    <div className="media-input-wrapper">

                      <i className="bi bi-link-45deg" />

                      <input
                        type="url"
                        value={mainImageUrl}
                        placeholder="https://example.com/product.jpg"
                        data-field="media.mainImage"
                        onChange={
                          handleMainImageUrl
                        }
                      />

                    </div>

                    {!mainImage &&
                      !mainImageUrl && (
                        <span className="required-validation">

                          <i className="bi bi-exclamation-circle" />

                          Main product image is
                          required.

                        </span>
                      )}

                    {errors?.[
                      "media.mainImage"
                    ] && (
                      <span className="field-error">

                        <i className="bi bi-exclamation-circle" />

                        {
                          errors[
                            "media.mainImage"
                          ]
                        }

                      </span>
                    )}

                  </div>

                  <div className="upload-divider">
                    <span>OR</span>
                  </div>

                  <input
                    ref={mainImageInputRef}
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
                    hidden
                    onChange={
                      handleMainImageFile
                    }
                  />

                  <button
                    type="button"
                    className="upload-media-btn"
                    onClick={() =>
                      mainImageInputRef.current?.click()
                    }
                  >
                    <i className="bi bi-cloud-arrow-up" />

                    <span>
                      Upload Main Image
                    </span>
                  </button>

                  <div className="upload-info">

                    <i className="bi bi-info-circle" />

                    <span>
                      JPG, PNG, WEBP or GIF •
                      Maximum 5 MB
                    </span>

                  </div>

                  <div className="automatic-validation-note">

                    <i className="bi bi-shield-check" />

                    <span>
                      Automatic validation prevents
                      invalid and duplicate images.
                    </span>

                  </div>

                </div>

              </div>

            </div>

            {/* =================================================
                GALLERY
            ================================================== */}

            <div className="media-block">

              <div className="media-block-header">

                <div>

                  <h3>

                    <i className="bi bi-images" />

                    Gallery Images

                  </h3>

                  <p>
                    Add additional product images
                    for different views.
                  </p>

                </div>

                <div className="media-counter">

                  <strong>
                    {galleryImages.length}
                  </strong>

                  <span>
                    / {MAX_GALLERY_IMAGES}
                  </span>

                </div>

              </div>

              {/* GALLERY INPUT */}

              <div className="gallery-add-box">

                <div className="form-field">

                  <label>

                    Image URL

                    <span className="optional-label">
                      Optional
                    </span>

                  </label>

                  <div className="media-input-wrapper">

                    <i className="bi bi-link-45deg" />

                    <input
                      type="url"
                      value={galleryUrl}
                      placeholder="https://example.com/gallery-image.jpg"
                      onChange={(event) =>
                        setGalleryUrl(
                          event.target.value
                        )
                      }
                      disabled={
                        galleryImages.length >=
                        MAX_GALLERY_IMAGES
                      }
                    />

                  </div>

                </div>

                <div className="gallery-actions">

                  <button
                    type="button"
                    className="secondary-media-btn"
                    onClick={
                      handleAddGalleryUrl
                    }
                    disabled={
                      galleryImages.length >=
                      MAX_GALLERY_IMAGES
                    }
                  >
                    <i className="bi bi-plus-lg" />

                    Add URL
                  </button>

                  <input
                    ref={galleryInputRef}
                    type="file"
                    hidden
                    accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
                    onChange={
                      handleGalleryFile
                    }
                  />

                  <button
                    type="button"
                    className="upload-media-btn compact"
                    onClick={() =>
                      galleryInputRef.current?.click()
                    }
                    disabled={
                      galleryImages.length >=
                      MAX_GALLERY_IMAGES
                    }
                  >
                    <i className="bi bi-upload" />

                    Upload
                  </button>

                </div>

              </div>

              <div className="automatic-validation-note gallery-validation-note">

                <i className="bi bi-shield-check" />

                <span>
                  Duplicate image URLs and duplicate
                  uploaded image files are automatically
                  blocked.
                </span>

              </div>

              {/* GALLERY GRID */}

              {galleryImages.length > 0 ? (
                <div className="gallery-grid">

                  {galleryImages.map(
                    (image, index) => {

                      const imageSrc =
                        getImageSrc(image);

                      return (
                        <div
                          className="gallery-card"
                          key={image.id}
                        >

                          <div className="gallery-image">

                            {imageSrc ? (
                              <img
                                src={imageSrc}
                                alt={`Gallery ${
                                  index + 1
                                }`}
                              />
                            ) : (
                              <div className="empty-gallery-image">

                                <i className="bi bi-image" />

                                <span>
                                  No preview
                                </span>

                              </div>
                            )}

                            <span className="gallery-index">
                              {index + 1}
                            </span>

                            <div className="gallery-overlay">

                              {imageSrc && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openImagePreview(
                                      image
                                    )
                                  }
                                  aria-label="Preview gallery image"
                                >
                                  <i className="bi bi-eye" />
                                </button>
                              )}

                              <button
                                type="button"
                                className="danger"
                                onClick={() =>
                                  handleRemoveGallery(
                                    image.id
                                  )
                                }
                                aria-label="Remove gallery image"
                              >
                                <i className="bi bi-trash3" />
                              </button>

                            </div>

                          </div>

                          <div className="gallery-card-footer">

                            <span>
                              {image.source ===
                              "upload"
                                ? "Uploaded"
                                : "URL Image"}
                            </span>

                            {image.size && (
                              <small>
                                {formatFileSize(
                                  image.size
                                )}
                              </small>
                            )}

                          </div>

                        </div>
                      );
                    }
                  )}

                </div>
              ) : (
                <div className="empty-gallery">

                  <i className="bi bi-images" />

                  <strong>
                    No gallery images added
                  </strong>

                  <span>
                    Add up to 5 additional
                    product images.
                  </span>

                </div>
              )}

              {galleryImages.length >=
                MAX_GALLERY_IMAGES && (
                <div className="limit-message">

                  <i className="bi bi-check-circle-fill" />

                  Maximum of 5 gallery images
                  reached.

                </div>
              )}

            </div>

            {/* =================================================
                VIDEOS
            ================================================== */}

            <div className="media-block">

              <div className="media-block-header">

                <div>

                  <h3>

                    <i className="bi bi-camera-video" />

                    Product Videos

                  </h3>

                  <p>
                    Add product demonstration,
                    review or promotional videos.
                  </p>

                </div>

                <div className="media-counter video-counter">

                  <strong>
                    {videos.length}
                  </strong>

                  <span>
                    / {MAX_VIDEOS}
                  </span>

                </div>

              </div>

              {/* VIDEO ADD FORM */}

              <div className="video-add-box">

                <div className="video-form-grid">

                  {/* URL */}

                  <div className="form-field video-url-field">

                    <label>

                      Video URL

                      <span className="optional-label">
                        Optional
                      </span>

                    </label>

                    <div className="media-input-wrapper">

                      <i className="bi bi-link-45deg" />

                      <input
                        type="url"
                        value={videoUrl}
                        placeholder="https://example.com/product-video.mp4"
                        onChange={(event) =>
                          setVideoUrl(
                            event.target.value
                          )
                        }
                        disabled={
                          videos.length >=
                          MAX_VIDEOS
                        }
                      />

                    </div>

                  </div>

                  {/* TITLE */}

                  <div className="form-field">

                    <label>

                      Video Title

                      <span className="optional-label">
                        Optional
                      </span>

                    </label>

                    <div className="media-input-wrapper">

                      <i className="bi bi-type" />

                      <input
                        type="text"
                        value={videoTitle}
                        placeholder="Product demonstration"
                        onChange={(event) =>
                          setVideoTitle(
                            event.target.value
                          )
                        }
                        disabled={
                          videos.length >=
                          MAX_VIDEOS
                        }
                      />

                    </div>

                  </div>

                </div>

                {/* THUMBNAIL */}

                <div className="video-thumbnail-row">

                  <div className="thumbnail-preview">

                    {videoThumbnail ? (
                      <img
                        src={videoThumbnail}
                        alt="Video thumbnail"
                      />
                    ) : (
                      <div>

                        <i className="bi bi-card-image" />

                        <span>
                          Thumbnail
                        </span>

                      </div>
                    )}

                  </div>

                  <div className="thumbnail-controls">

                    <label>

                      Video Thumbnail

                      <span className="optional-label">
                        Optional
                      </span>

                    </label>

                    <input
                      ref={thumbnailInputRef}
                      type="file"
                      hidden
                      accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
                      onChange={
                        handleThumbnailFile
                      }
                    />

                    <button
                      type="button"
                      className="secondary-media-btn"
                      onClick={() =>
                        thumbnailInputRef.current?.click()
                      }
                      disabled={
                        videos.length >=
                        MAX_VIDEOS
                      }
                    >
                      <i className="bi bi-image" />

                      Upload Thumbnail
                    </button>

                    <small>
                      Optional • Maximum 5 MB
                    </small>

                  </div>

                </div>

                {/* VIDEO ACTIONS */}

                <div className="video-upload-actions">

                  <input
                    ref={videoInputRef}
                    type="file"
                    hidden
                    accept="video/mp4,video/webm,video/ogg,video/quicktime"
                    onChange={
                      handleVideoFile
                    }
                  />

                  <button
                    type="button"
                    className="secondary-media-btn"
                    onClick={
                      handleAddVideoUrl
                    }
                    disabled={
                      videos.length >=
                      MAX_VIDEOS
                    }
                  >
                    <i className="bi bi-link-45deg" />

                    Add Video URL
                  </button>

                  <button
                    type="button"
                    className="upload-media-btn"
                    onClick={() =>
                      videoInputRef.current?.click()
                    }
                    disabled={
                      videos.length >=
                      MAX_VIDEOS
                    }
                  >
                    <i className="bi bi-cloud-arrow-up" />

                    Upload Video
                  </button>

                </div>

                <div className="upload-info">

                  <i className="bi bi-info-circle" />

                  <span>
                    MP4, WEBM, OGG or MOV •
                    Maximum 50 MB
                  </span>

                </div>

                <div className="automatic-validation-note">

                  <i className="bi bi-shield-check" />

                  <span>
                    Automatic validation prevents
                    duplicate video URLs and files.
                  </span>

                </div>

              </div>

              {/* VIDEO LIST */}

              {videos.length > 0 ? (
                <div className="video-list">

                  {videos.map(
                    (video, index) => {

                      const videoSrc =
                        getVideoSrc(video);

                      const thumbnailSrc =
                        getThumbnailSrc(video);

                      return (
                        <div
                          className="video-card"
                          key={video.id}
                        >

                          <div className="video-preview">

                            {videoSrc ? (
                              <video
                                src={videoSrc}
                                {...(thumbnailSrc
                                  ? {
                                      poster:
                                        thumbnailSrc,
                                    }
                                  : {})}
                                controls
                                preload="metadata"
                              />
                            ) : (
                              <div className="empty-video">

                                <i className="bi bi-camera-video" />

                                <span>
                                  No video preview
                                </span>

                              </div>
                            )}

                            <span className="video-number">
                              Video {index + 1}
                            </span>

                          </div>

                          <div className="video-card-content">

                            <div className="video-card-title">

                              <i className="bi bi-play-circle-fill" />

                              <strong>
                                {video.title ||
                                  `Product Video ${
                                    index + 1
                                  }`}
                              </strong>

                            </div>

                            <div className="video-meta">

                              <span>

                                <i className="bi bi-database" />

                                {video.source ===
                                "upload"
                                  ? "Uploaded File"
                                  : "Video URL"}

                              </span>

                              {video.size && (
                                <span>
                                  {formatFileSize(
                                    video.size
                                  )}
                                </span>
                              )}

                            </div>

                            <div className="video-card-actions">

                              {videoSrc && (
                                <button
                                  type="button"
                                  className="preview-btn"
                                  onClick={() =>
                                    openVideoPreview(
                                      video
                                    )
                                  }
                                >
                                  <i className="bi bi-eye" />

                                  Preview
                                </button>
                              )}

                              <button
                                type="button"
                                className="remove-btn"
                                onClick={() => {

                                  onRemoveVideo(
                                    video.id
                                  );

                                  setIsSaved(false);

                                  clearError();
                                }}
                              >
                                <i className="bi bi-trash3" />

                                Remove
                              </button>

                            </div>

                          </div>

                        </div>
                      );
                    }
                  )}

                </div>
              ) : (
                <div className="empty-gallery video-empty">

                  <i className="bi bi-camera-video" />

                  <strong>
                    No product videos added
                  </strong>

                  <span>
                    Add up to 5 videos for this
                    product.
                  </span>

                </div>
              )}

              {videos.length >= MAX_VIDEOS && (
                <div className="limit-message video-limit">

                  <i className="bi bi-check-circle-fill" />

                  Maximum of 5 product videos
                  reached.

                </div>
              )}

            </div>

            {/* =================================================
                GUIDELINES
            ================================================== */}

            <div className="media-guidelines">

              <div className="guideline-icon">
                <i className="bi bi-lightbulb" />
              </div>

              <div>

                <strong>
                  Product Media Guidelines
                </strong>

                <ul>

                  <li>
                    Main product image is required.
                  </li>

                  <li>
                    Use clear, high-quality
                    product images.
                  </li>

                  <li>
                    Main image should show the
                    complete product.
                  </li>

                  <li>
                    Gallery supports a maximum
                    of 5 images.
                  </li>

                  <li>
                    Product videos support a
                    maximum of 5 videos.
                  </li>

                  <li>
                    Duplicate images and videos
                    are automatically blocked.
                  </li>

                  <li>
                    Maximum image/thumbnail size:
                    5 MB.
                  </li>

                  <li>
                    Maximum video size:
                    50 MB.
                  </li>

                  <li>
                    Avoid copyrighted or
                    misleading media.
                  </li>

                </ul>

              </div>

            </div>

            {/* =================================================
                SAVE BUTTON
            ================================================== */}

            <div className="media-bottom-actions">

              <button
                type="button"
                className="media-save-btn large"
                onClick={handleSaveMedia}
              >
                <i className="bi bi-check2-circle" />

                Save Product Media
              </button>

            </div>

          </div>
        )}

      </section>

      {/* =====================================================
          IMAGE PREVIEW MODAL
      ====================================================== */}

      {previewImage &&
        getImageSrc(previewImage) && (
          <div
            className="media-preview-modal"
            onClick={closePreview}
          >

            <div
              className="media-preview-modal-content"
              onClick={(event) =>
                event.stopPropagation()
              }
            >

              <button
                type="button"
                className="media-modal-close"
                onClick={closePreview}
                aria-label="Close image preview"
              >
                <i className="bi bi-x-lg" />
              </button>

              <img
                src={getImageSrc(previewImage)}
                alt="Product preview"
              />

              <div className="media-modal-caption">

                <strong>
                  Image Preview
                </strong>

                <span>
                  {previewImage.name ||
                    "Product Image"}
                </span>

              </div>

            </div>

          </div>
        )}

      {/* =====================================================
          VIDEO PREVIEW MODAL
      ====================================================== */}

      {previewVideo &&
        getVideoSrc(previewVideo) && (
          <div
            className="media-preview-modal"
            onClick={closePreview}
          >

            <div
              className="media-preview-modal-content video-modal-content"
              onClick={(event) =>
                event.stopPropagation()
              }
            >

              <button
                type="button"
                className="media-modal-close"
                onClick={closePreview}
                aria-label="Close video preview"
              >
                <i className="bi bi-x-lg" />
              </button>

              <video
                src={getVideoSrc(previewVideo)}
                {...(getThumbnailSrc(
                  previewVideo
                )
                  ? {
                      poster:
                        getThumbnailSrc(
                          previewVideo
                        ),
                    }
                  : {})}
                controls
                autoPlay
              />

              <div className="media-modal-caption">

                <strong>
                  {previewVideo.title ||
                    "Product Video"}
                </strong>

                <span>
                  Video Preview
                </span>

              </div>

            </div>

          </div>
        )}
    </>
  );
};

export default ProductMedia;