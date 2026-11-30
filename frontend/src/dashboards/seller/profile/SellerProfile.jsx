"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PROFILE PAGE

   FILE:
   src/dashboards/seller/profile/SellerProfile.jsx

   RESPONSIBILITIES
   ---------------------------------------------------------
   • Render the seller profile form (personal, contact,
     address, tax, images).
   • Load the current profile from Redux on mount.
   • Submit create / update, forwarding images as FormData.
   • ✅ Propagate the FRESH SELLER returned by the backend
     into SellerContext + auth Redux slice so the header,
     sidebar, and dashboard update the display name
     WITHOUT a page reload.
   • Handle 409 SELLER_STORE_NAME_TAKEN by highlighting the
     businessName input.
   • Render server-side field errors under the right input.
========================================================= */

import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";

import { useSeller } from "../../../contexts/seller/SellerContext";

import {
  createSellerProfile,
  fetchSellerProfile,
  selectProfileCreating,
  selectProfileFetchError,
  selectProfileFetchLoading,
  selectProfileUpdating,
  selectSellerProfile,
  selectSellerProfileComplete,
  selectSellerProfileExists,
  updateSellerProfile,
  /* ✅ NEW — extract the fresh seller captured by the slice */
  selectFreshSeller,
  /* ✅ NEW — clear the fresh seller after we consume it */
  acknowledgeFreshSeller,
} from "../../../redux/seller/slices/sellerProfileSlice";

/* ✅ NEW — push the fresh seller into the auth Redux slice */
import { applyFreshSeller } from "../../../redux/seller/slices/sellerAuthSlice";

/* =========================================================
   HELPERS
========================================================= */

const cx = (...values) => values.filter(Boolean).join(" ");

const resolveImageUrl = (value) => {
  const url = String(value || "").trim();
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/")) {
    const apiBase =
      import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
    return `${String(apiBase).replace(/\/+$/, "")}${url}`;
  }
  return "";
};

const blankProfile = {
  sellerName: "",
  businessName: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
  country: "India",
  landmark: "",
  area: "",
  alternatePhone: "",
  whatsappNumber: "",
  profileImage: "",
  logo: "",
  businessDetails: "",
  gstNumber: "",
  panNumber: "",
  googleMapUrl: "",
  latitude: "",
  longitude: "",
};

const fields = [
  {
    title: "Personal & business",
    description: "Help customers recognize you and your store.",
    items: [
      {
        name: "sellerName",
        label: "Your name",
        required: true,
        autoComplete: "name",
      },
      {
        name: "businessName",
        label: "Business or store name",
        required: true,
        autoComplete: "organization",
      },
      {
        name: "businessDetails",
        label: "About your business",
        type: "textarea",
        wide: true,
        maxLength: 2000,
        placeholder:
          "Tell customers what you sell and what makes your store special.",
      },
    ],
  },
  {
    title: "Contact details",
    description:
      "Your login phone and email are protected and cannot be changed here.",
    items: [
      {
        name: "alternatePhone",
        label: "Alternate phone",
        type: "tel",
        autoComplete: "tel",
      },
      {
        name: "whatsappNumber",
        label: "WhatsApp number",
        type: "tel",
        autoComplete: "tel",
      },
    ],
  },
  {
    title: "Business address",
    description: "Used for your store profile and customer discovery.",
    items: [
      {
        name: "address",
        label: "Street address",
        required: true,
        wide: true,
        autoComplete: "street-address",
      },
      { name: "area", label: "Area / neighborhood" },
      { name: "landmark", label: "Landmark" },
      {
        name: "city",
        label: "City",
        required: true,
        autoComplete: "address-level2",
      },
      {
        name: "state",
        label: "State / region",
        required: true,
        autoComplete: "address-level1",
      },
      {
        name: "pincode",
        label: "Postal code",
        required: true,
        autoComplete: "postal-code",
        maxLength: 10,
      },
      {
        name: "country",
        label: "Country",
        required: true,
        autoComplete: "country-name",
      },
      {
        name: "googleMapUrl",
        label: "Google Maps link",
        wide: true,
        placeholder: "https://maps.google.com/...",
      },
      {
        name: "latitude",
        label: "Latitude",
        type: "number",
        step: "any",
        placeholder: "Optional",
      },
      {
        name: "longitude",
        label: "Longitude",
        type: "number",
        step: "any",
        placeholder: "Optional",
      },
    ],
  },
  {
    title: "Tax information",
    description: "Optional business identifiers for your account.",
    items: [
      { name: "gstNumber", label: "GST number", maxLength: 30 },
      { name: "panNumber", label: "PAN number", maxLength: 20 },
    ],
  },
];

function normalizeProfile(profile) {
  return Object.fromEntries(
    Object.keys(blankProfile).map((key) => [
      key,
      profile?.[key] == null ? blankProfile[key] : String(profile[key]),
    ])
  );
}

/* =========================================================
   ICON
========================================================= */

function Icon({ name, className = "" }) {
  return (
    <i
      className={cx("bi", `bi-${name}`, className)}
      aria-hidden="true"
    />
  );
}

/* =========================================================
   FIELD  — with inline server-error support
========================================================= */

function ProfileField({ item, value, onChange, error }) {
  const id = `seller-profile-${item.name}`;
  const errorId = `${id}-error`;
  const hasError = Boolean(error);

  const baseInput =
    "min-h-11 w-full rounded-xl border bg-white px-3.5 py-2.5 text-xs text-slate-800 outline-none transition placeholder:text-slate-400";
  const stateClasses = hasError
    ? "border-rose-300 bg-rose-50/40 focus:border-rose-500 focus:ring-4 focus:ring-rose-100"
    : "border-slate-200 hover:border-slate-300 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-50";

  const common = {
    id,
    name: item.name,
    value,
    required: item.required,
    maxLength: item.maxLength,
    placeholder: item.placeholder || "",
    autoComplete: item.autoComplete,
    "aria-invalid": hasError || undefined,
    "aria-describedby": hasError ? errorId : undefined,
    onChange: (event) => onChange(item.name, event.target.value),
    className: cx(baseInput, stateClasses),
  };

  return (
    <div className={item.wide ? "sm:col-span-2" : ""}>
      <label
        htmlFor={id}
        className="mb-1.5 block text-[11px] font-bold text-slate-700"
      >
        {item.label}
        {item.required && (
          <span className="ml-1 text-rose-500" aria-hidden="true">
            *
          </span>
        )}
      </label>

      {item.type === "textarea" ? (
        <textarea
          {...common}
          rows={4}
          className={`${common.className} resize-y`}
        />
      ) : (
        <input
          {...common}
          type={item.type || "text"}
          step={item.step}
        />
      )}

      {hasError && (
        <p
          id={errorId}
          role="alert"
          className="mt-1.5 text-[10px] font-semibold text-rose-700"
        >
          {error}
        </p>
      )}
    </div>
  );
}

/* =========================================================
   IMAGE ASSET FIELD
========================================================= */

function ImageAssetField({
  name,
  label,
  value,
  file,
  preview,
  error,
  onUrlChange,
  onFileChange,
  onRemoveFile,
}) {
  const id = `seller-profile-${name}`;
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;

  return (
    <div
      className={cx(
        "rounded-2xl border p-3.5 sm:p-4",
        error
          ? "border-rose-200 bg-rose-50/40"
          : "border-slate-200 bg-slate-50/70"
      )}
    >
      <div className="flex items-start gap-3">
        <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-400">
          {preview ? (
            <img
              src={preview}
              alt={`${label} preview`}
              className="h-full w-full object-cover"
            />
          ) : (
            <Icon
              name={name === "logo" ? "shop" : "person"}
              className="text-lg"
            />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <label
            htmlFor={id}
            className="block text-[11px] font-extrabold text-slate-800"
          >
            {label}
          </label>
          <p
            id={helpId}
            className="mt-1 text-[9px] leading-4 text-slate-500"
          >
            Upload JPG, PNG, or WebP (max 5 MB, minimum 200 × 200 px), or
            paste an image URL.
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[9px] font-bold text-slate-700 transition hover:border-emerald-300 hover:text-emerald-800">
              <Icon name="upload" />
              {file ? "Choose another file" : "Upload image"}
              <input
                id={id}
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                aria-describedby={error ? errorId : helpId}
                className="sr-only"
                onChange={(event) => {
                  onFileChange(event.target.files?.[0] || null);
                  event.target.value = "";
                }}
              />
            </label>

            {file && (
              <button
                type="button"
                onClick={onRemoveFile}
                className="min-h-8 rounded-lg px-2 text-[9px] font-bold text-rose-600 transition hover:bg-rose-50"
              >
                Remove upload
              </button>
            )}
            {file && (
              <span className="max-w-full truncate text-[9px] text-slate-500">
                {file.name}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3">
        <label
          htmlFor={`${id}-url`}
          className="mb-1 block text-[9px] font-bold text-slate-600"
        >
          Or use an image URL
        </label>
        <input
          id={`${id}-url`}
          name={name}
          type="text"
          inputMode="url"
          value={value}
          onChange={(event) => onUrlChange(event.target.value)}
          placeholder="https://example.com/image.jpg"
          className={cx(
            "min-h-10 w-full rounded-xl border bg-white px-3 text-[11px] text-slate-800 outline-none transition placeholder:text-slate-400",
            error
              ? "border-rose-300 focus:border-rose-500 focus:ring-4 focus:ring-rose-100"
              : "border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-50"
          )}
        />
      </div>

      {file && (
        <p className="mt-2 text-[9px] font-semibold text-emerald-800">
          The selected file will be uploaded and used instead of the URL.
        </p>
      )}

      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-2 text-[10px] font-semibold text-rose-700"
        >
          {error}
        </p>
      )}
    </div>
  );
}

/* =========================================================
   FORM
========================================================= */

function SellerProfileForm({
  profile,
  exists,
  loginSeller,
  onSubmit,
  saving,
  complete,
  mutationError,
  fieldErrors,
  storeNameConflict,
}) {
  const [values, setValues] = useState(() => normalizeProfile(profile));
  const [imageFiles, setImageFiles] = useState({});
  const [imageErrors, setImageErrors] = useState({});
  const [notice, setNotice] = useState("");
  const imageFilesRef = useRef(imageFiles);

  const email = profile?.email || loginSeller?.email || "";
  const phone =
    profile?.phone ||
    loginSeller?.phone ||
    loginSeller?.mobile ||
    "";

  const avatar =
    imageFiles.profileImage?.preview ||
    resolveImageUrl(values.profileImage) ||
    imageFiles.logo?.preview ||
    resolveImageUrl(values.logo);

  /* -----------------------------------------------------
     Sync external profile changes into local form state.
     ----------------------------------------------------- */
  useEffect(() => {
    setValues(normalizeProfile(profile));
  }, [profile]);

  const updateField = (name, value) => {
    setNotice("");
    if (name === "profileImage" || name === "logo") {
      setImageErrors((current) => ({ ...current, [name]: "" }));
      const currentFile = imageFiles[name];
      if (currentFile) {
        URL.revokeObjectURL(currentFile.preview);
        setImageFiles((current) => {
          const next = { ...current };
          delete next[name];
          return next;
        });
      }
    }
    setValues((current) => ({ ...current, [name]: value }));
  };

  useEffect(() => {
    imageFilesRef.current = imageFiles;
  }, [imageFiles]);

  useEffect(
    () => () => {
      Object.values(imageFilesRef.current).forEach(({ preview }) => {
        if (preview) URL.revokeObjectURL(preview);
      });
    },
    []
  );

  const chooseImage = (name, file) => {
    setNotice("");
    setImageErrors((current) => ({ ...current, [name]: "" }));
    if (!file) return;

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      setImageErrors((current) => ({
        ...current,
        [name]: "Choose a JPG, PNG, or WebP image.",
      }));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageErrors((current) => ({
        ...current,
        [name]: "Image must be 5 MB or smaller.",
      }));
      return;
    }

    const previous = imageFiles[name]?.preview;
    if (previous) URL.revokeObjectURL(previous);

    const preview = URL.createObjectURL(file);
    setImageFiles((current) => ({
      ...current,
      [name]: { file, preview },
    }));
  };

  const removeImageFile = (name) => {
    const preview = imageFiles[name]?.preview;
    if (preview) URL.revokeObjectURL(preview);
    setImageFiles((current) => {
      const next = { ...current };
      delete next[name];
      return next;
    });
    setImageErrors((current) => ({ ...current, [name]: "" }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setNotice("");

    const payload = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [
        key,
        typeof value === "string" ? value.trim() : value,
      ])
    );

    for (const field of ["latitude", "longitude"]) {
      payload[field] = payload[field] === "" ? undefined : Number(payload[field]);
    }

    try {
      const response = await onSubmit(payload, {
        profileImage: imageFiles.profileImage?.file,
        logo: imageFiles.logo?.file,
      });

      const savedProfile =
        response?.data?.profile ||
        response?.data?.data?.profile ||
        response?.profile ||
        null;

      if (savedProfile) setValues(normalizeProfile(savedProfile));

      Object.values(imageFiles).forEach(({ preview }) => {
        if (preview) URL.revokeObjectURL(preview);
      });
      setImageFiles({});

      setNotice("Your seller profile has been saved.");
    } catch {
      /* Errors are surfaced via mutationError + fieldErrors */
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {/* =====================================================
          ACCOUNT HEADER
      ===================================================== */}
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_12px_35px_rgba(15,23,42,.05)]">
        <div className="flex flex-col gap-4 bg-gradient-to-r from-slate-50 to-emerald-50/70 p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl border border-white bg-white text-xl font-black text-emerald-800 shadow-sm">
            {avatar ? (
              <img
                src={avatar}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              (values.sellerName || values.businessName || "S")
                .trim()
                .charAt(0)
                .toUpperCase()
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-[9px] font-extrabold uppercase tracking-[.15em] text-emerald-800">
              Seller account
            </p>
            <h2 className="mt-1 truncate text-base font-black text-slate-900">
              {values.businessName || "Your store profile"}
            </h2>
            <p className="mt-1 truncate text-[11px] text-slate-500">
              {values.sellerName ||
                "Add your name and store information below."}
            </p>
          </div>

          <span
            className={cx(
              "inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1.5 text-[9px] font-extrabold",
              complete
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-100 text-amber-800"
            )}
          >
            <Icon
              name={complete ? "check-circle-fill" : "circle-half"}
            />
            {complete ? "Profile complete" : "Profile in progress"}
          </span>
        </div>

        <div className="grid gap-3 border-t border-slate-100 p-4 sm:grid-cols-2 sm:p-5">
          <div>
            <p className="mb-1.5 text-[11px] font-bold text-slate-700">
              Login email
            </p>
            <div className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs text-slate-600">
              <Icon name="envelope" className="text-slate-400" />
              <span className="min-w-0 flex-1 truncate">
                {email || "Not available"}
              </span>
              <Icon
                name="lock-fill"
                className="text-[9px] text-slate-400"
              />
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[11px] font-bold text-slate-700">
              Login phone
            </p>
            <div className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs text-slate-600">
              <Icon name="telephone" className="text-slate-400" />
              <span className="min-w-0 flex-1 truncate">
                {phone || "Not available"}
              </span>
              <Icon
                name="lock-fill"
                className="text-[9px] text-slate-400"
              />
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================
          FORM SECTIONS
      ===================================================== */}
      {fields.map((section, index) => (
        <section
          key={section.title}
          className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,.04)] transition-shadow hover:shadow-[0_12px_30px_rgba(15,23,42,.07)]"
        >
          <div className="flex items-start gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
              <Icon
                name={
                  ["person-vcard", "telephone", "geo-alt", "receipt"][
                    index
                  ]
                }
              />
            </span>
            <div>
              <h2 className="text-sm font-black text-slate-900">
                {section.title}
              </h2>
              <p className="mt-1 text-[10px] leading-4 text-slate-500">
                {section.description}
              </p>
            </div>
          </div>

          <div className="grid gap-x-4 gap-y-4 p-4 sm:grid-cols-2 sm:p-5">
            {section.items.map((item) => (
              <ProfileField
                key={item.name}
                item={item}
                value={values[item.name]}
                onChange={updateField}
                error={fieldErrors?.[item.name] || null}
              />
            ))}

            {section.title === "Personal & business" &&
              ["profileImage", "logo"].map((name) => (
                <div key={name} className="sm:col-span-2">
                  <ImageAssetField
                    name={name}
                    label={
                      name === "profileImage"
                        ? "Profile image"
                        : "Store logo"
                    }
                    value={values[name]}
                    file={imageFiles[name]?.file}
                    preview={
                      imageFiles[name]?.preview ||
                      resolveImageUrl(values[name])
                    }
                    error={imageErrors[name] || null}
                    onUrlChange={(value) => updateField(name, value)}
                    onFileChange={(file) => chooseImage(name, file)}
                    onRemoveFile={() => removeImageFile(name)}
                  />
                </div>
              ))}
          </div>
        </section>
      ))}

      {/* =====================================================
          FEEDBACK
      ===================================================== */}
      {storeNameConflict && !mutationError && (
        <p
          role="alert"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold leading-5 text-amber-900"
        >
          <Icon name="exclamation-triangle-fill" className="mr-2" />
          This store name is already in use by another seller. Try a
          different business name.
        </p>
      )}

      {notice && (
        <p
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800"
        >
          <Icon name="check-circle-fill" className="mr-2" />
          {notice}
        </p>
      )}

      {mutationError && (
        <p
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold leading-5 text-rose-800"
        >
          <Icon
            name="exclamation-circle-fill"
            className="mr-2"
          />
          {mutationError}
        </p>
      )}

      {/* =====================================================
          STICKY SAVE BAR
      ===================================================== */}
      <div className="sticky bottom-3 z-10 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-xl shadow-slate-900/10 backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <p className="px-1 text-[10px] text-slate-500">
          Required fields are marked with{" "}
          <span className="font-bold text-rose-500">*</span>.
        </p>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-xs font-extrabold text-white shadow-lg shadow-emerald-900/15 transition hover:-translate-y-0.5 hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200 disabled:cursor-wait disabled:opacity-60"
        >
          {saving ? (
            <Icon name="arrow-repeat" className="animate-spin" />
          ) : (
            <Icon name="check-lg" />
          )}
          {saving
            ? "Saving profile…"
            : exists
            ? "Save profile changes"
            : "Create seller profile"}
        </button>
      </div>
    </form>
  );
}

/* =========================================================
   PAGE
========================================================= */

export default function SellerProfile() {
  const dispatch = useDispatch();

  const profile = useSelector(selectSellerProfile);
  const exists = useSelector(selectSellerProfileExists);
  const complete = useSelector(selectSellerProfileComplete);
  const loading = useSelector(selectProfileFetchLoading);
  const fetchError = useSelector(selectProfileFetchError);
  const creating = useSelector(selectProfileCreating);
  const updating = useSelector(selectProfileUpdating);
  const freshSeller = useSelector(selectFreshSeller);

  const mutationError = useSelector(
    (state) => state.sellerProfile?.mutationError || null
  );

  const { seller: loginSeller, updateSeller: updateSellerContext } =
    useSeller();

  /* -----------------------------------------------------
     Track field-level errors + store-name conflict
     ----------------------------------------------------- */
  const [fieldErrors, setFieldErrors] = useState({});
  const [storeNameConflict, setStoreNameConflict] = useState(false);

  /* -----------------------------------------------------
     Load profile on mount
     ----------------------------------------------------- */
  useEffect(() => {
    dispatch(fetchSellerProfile());
  }, [dispatch]);

  /* =========================================================
     ✅ PROPAGATE FRESH SELLER → AUTH REDUX + CONTEXT
     ---------------------------------------------------------
     When the profile slice captures a fresh Seller object
     from a successful create/update response, we:
       1. Push it into the auth Redux slice
       2. Push it into SellerContext (React state + storage)
       3. Fire the context event so header/sidebar re-render
       4. Acknowledge so it doesn't process twice
  ========================================================= */
  const consumedRef = useRef(null);

  useEffect(() => {
    if (!freshSeller) return;
    if (consumedRef.current === freshSeller) return;

    consumedRef.current = freshSeller;

    /* 1. Redux auth slice */
    try {
      dispatch(applyFreshSeller(freshSeller));
    } catch {
      /* ignore — reducer may not exist in older builds */
    }

    /* 2. SellerContext */
    if (typeof updateSellerContext === "function") {
      updateSellerContext({
        ...(loginSeller || {}),
        ...freshSeller,
        sellerName: freshSeller.sellerName,
        owner: freshSeller.owner,
        storeName: freshSeller.storeName,
      });
    }

    /* 3. Cleanup */
    dispatch(acknowledgeFreshSeller());
  }, [
    freshSeller,
    dispatch,
    updateSellerContext,
    loginSeller,
  ]);

  /* =========================================================
     SUBMIT
     ---------------------------------------------------------
     • Builds FormData when there are image files
     • Dispatches create or update
     • Maps 409 / 422 errors back to the correct form field
  ========================================================= */
  const submitProfile = async (profileData, imageFiles) => {
    setFieldErrors({});
    setStoreNameConflict(false);

    let payload = profileData;

    if (imageFiles?.profileImage || imageFiles?.logo) {
      payload = new FormData();
      Object.entries(profileData).forEach(([key, value]) => {
        if (value === undefined || value === null) return;
        if (key === "profileImage" && imageFiles.profileImage) return;
        if (key === "logo" && imageFiles.logo) return;
        payload.append(key, String(value));
      });
      if (imageFiles.profileImage) {
        payload.append("profileImage", imageFiles.profileImage);
      }
      if (imageFiles.logo) {
        payload.append("logo", imageFiles.logo);
      }
    }

    const action = exists
      ? updateSellerProfile({ profileData: payload })
      : createSellerProfile({ profileData: payload });

    try {
      const response = await dispatch(action).unwrap();
      return response;
    } catch (error) {
      /* ---------------------------------------------------
         Map server errors back to form fields
      --------------------------------------------------- */

      /* 1. Store name conflict (409 SELLER_STORE_NAME_TAKEN) */
      const code = error?.code || error?.data?.code;
      if (
        code === "SELLER_STORE_NAME_TAKEN" ||
        (error?.status === 409 &&
          (error?.field === "businessName" ||
            error?.data?.field === "businessName"))
      ) {
        setStoreNameConflict(true);
        setFieldErrors((prev) => ({
          ...prev,
          businessName: "This store name is already taken.",
        }));
      }

      /* 2. Field-level validation errors */
      const fieldErrorsFromServer =
        error?.errors ||
        error?.data?.errors ||
        (Array.isArray(error?.data?.details) ? error.data.details : null);

      if (Array.isArray(fieldErrorsFromServer)) {
        const mapped = {};
        for (const item of fieldErrorsFromServer) {
          const key = item?.field || item?.path;
          const message = item?.message;
          if (key && message) mapped[key] = message;
        }
        if (Object.keys(mapped).length > 0) {
          setFieldErrors((prev) => ({ ...prev, ...mapped }));
        }
      }

      /* Rethrow so the form's catch still runs and the slice's
         mutationError continues to be shown */
      throw error;
    }
  };

  return (
    <main className="min-h-screen bg-[#f5f7f8] px-3 py-4 text-slate-900 sm:px-5 sm:py-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-5xl">
        {/* =====================================================
            HERO
        ===================================================== */}
        <header className="relative mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-[#071d49] via-[#0b2c68] to-[#075e54] p-5 text-white shadow-[0_18px_45px_rgba(7,29,73,.16)] sm:mb-6 sm:p-7 lg:p-8">
          <div
            aria-hidden="true"
            className="absolute -right-10 -top-16 h-56 w-56 rounded-full border border-white/10 bg-white/5"
          />
          <div className="relative flex items-center gap-3.5">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-emerald-100/20 bg-white/10 text-emerald-100 sm:h-14 sm:w-14">
              <Icon name="person-badge-fill" className="text-xl" />
            </span>
            <div>
              <p className="text-[9px] font-extrabold uppercase tracking-[.18em] text-emerald-100 sm:text-[10px]">
                Account & store
              </p>
              <h1
                className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl"
                style={{ color: "#fff" }}
              >
                Seller profile
              </h1>
              <p className="mt-1 max-w-xl text-[11px] leading-5 text-white/75 sm:text-sm">
                Keep your seller information current and give customers
                confidence in your store.
              </p>
            </div>
          </div>
        </header>

        {/* =====================================================
            BODY
        ===================================================== */}
        {loading ? (
          <div className="grid min-h-56 place-items-center rounded-3xl border border-slate-200 bg-white">
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-500">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-600 border-r-transparent" />
              Loading your profile…
            </div>
          </div>
        ) : fetchError ? (
          <div
            role="alert"
            className="rounded-3xl border border-rose-200 bg-white p-6 text-center shadow-sm sm:p-10"
          >
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 text-rose-600">
              <Icon name="exclamation-triangle-fill" />
            </span>
            <h2 className="mt-4 text-sm font-black text-slate-900">
              Profile could not be loaded
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-xs leading-5 text-slate-500">
              {fetchError}
            </p>
            <button
              type="button"
              onClick={() => dispatch(fetchSellerProfile())}
              className="mt-5 min-h-10 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-emerald-800"
            >
              <Icon name="arrow-clockwise" className="mr-2" />
              Try again
            </button>
          </div>
        ) : (
          <SellerProfileForm
            key={
              profile?.id ||
              profile?.sellerId ||
              (exists ? "existing-profile" : "new-profile")
            }
            profile={profile}
            exists={exists}
            loginSeller={loginSeller}
            onSubmit={submitProfile}
            saving={creating || updating}
            complete={complete}
            mutationError={mutationError}
            fieldErrors={fieldErrors}
            storeNameConflict={storeNameConflict}
          />
        )}
      </div>
    </main>
  );
}