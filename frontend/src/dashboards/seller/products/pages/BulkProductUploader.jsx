/* =========================================================
   src/pages/seller/product/components/BulkProductUploader.jsx
   Bulk create UI — paste / upload JSON or CSV → preview → submit
   ---------------------------------------------------------
   • Tailwind only (no custom CSS files)
   • Responsive: phone → tablet → desktop
   • Same hook + same form shape as before (nothing to re-wire)
========================================================= */

import React, {
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import { useBulkProductSubmit } from "./hooks/useBulkProductSubmit";

/* ---------------------------------------------------------
   PARSERS
--------------------------------------------------------- */

const parseJSON = (text) => {
  const trimmed = String(text || "").trim();
  if (!trimmed) return [];
  const parsed = JSON.parse(trimmed);
  if (!Array.isArray(parsed)) {
    throw new Error("JSON must be a top-level array of product objects.");
  }
  return parsed;
};

/* CSV with support for "quoted, values" and "" escaped quotes */
const splitCSVLine = (line) => {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
};

const parseCSV = (text) => {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const headers = splitCSVLine(lines[0]);

  return lines.slice(1).map((line) => {
    const cells = splitCSVLine(line);
    const row = {};
    headers.forEach((h, i) => {
      row[h] = cells[i] ?? "";
    });
    return row;
  });
};

/* ---------------------------------------------------------
   ROW NORMALISER
--------------------------------------------------------- */

const emptyMedia = () => ({
  mainImage: { src: "", url: "", name: "", file: null, isFile: false },
  gallery: [],
  videos: [],
});

const emptyForm = () => ({
  basic: {},
  media: emptyMedia(),
  details: {},
  specs: {},
  nutrition: {},
  seller: {},
  shipping: {},
  offers: {},
  returns: {},
  warranty: {},
  compliance: {},
  variants: [],
});

const flatRowToForm = (row) => {
  const base = emptyForm();
  return {
    ...base,
    basic: {
      name:           row.name || "",
      productType:    row.productType || "",
      category:       row.categoryId || row.category || "",
      subcategory:    row.subcategoryId || row.subcategory || "",
      subSubcategory: row.subSubcategoryId || row.subSubcategory || "",
      brand:          row.brand || "",
      sku:            row.sku || "",
      status:         row.status || "Active",
      price:          row.price ?? "",
      oldPrice:       row.oldPrice ?? "",
      discount:       row.discountPercent ?? row.discount ?? "",
      gst:            row.taxPercent ?? row.gst ?? "",
      stock:          row.stockQuantity ?? row.stock ?? "",
      lowStockAlert:  row.lowStockAlert ?? "5",
      unit:           row.unit || "PCS",
      minOrderQty:    row.minimumOrderQty ?? row.minOrderQty ?? "1",
      badge:          row.badge || "",
      tags:           Array.isArray(row.tags)
                        ? row.tags
                        : typeof row.tags === "string"
                          ? row.tags.split("|").map((t) => t.trim()).filter(Boolean)
                          : [],
      manufacturingDate: row.manufacturingDate || "",
      expiryDate:        row.expiryDate || "",
      returnUntil:       row.returnUntil || "",
      countryOfOrigin:   row.countryOfOrigin || "",
      manufacturer:      row.manufacturer || "",
      batchNumber:       row.batchNumber || "",
      fssai:             row.fssaiLicenseNumber || row.fssai || "",
      subDescription:    row.shortDescription || "",
      description:       row.description || "",
    },
  };
};

/* ---------------------------------------------------------
   SAMPLES
--------------------------------------------------------- */

const SAMPLE_JSON = `[
  {
    "name": "Organic Honey 500g",
    "price": 499,
    "stockQuantity": 10,
    "unit": "PCS",
    "brand": "Sweet Hive",
    "description": "Pure, raw organic honey."
  },
  {
    "name": "Cold Pressed Coconut Oil 1L",
    "price": 350,
    "stockQuantity": 25,
    "unit": "PCS",
    "brand": "Palm Co",
    "description": "Cold pressed, unrefined."
  }
]`;

const SAMPLE_CSV = `name,price,stockQuantity,unit,brand,description
Organic Honey 500g,499,10,PCS,Sweet Hive,"Pure, raw organic honey."
Cold Pressed Coconut Oil 1L,350,25,PCS,Palm Co,"Cold pressed, unrefined."`;

const PREVIEW_LIMIT = 50;

/* ---------------------------------------------------------
   SMALL UI PIECES
--------------------------------------------------------- */

const Icon = ({ d, className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

const ICONS = {
  upload: "M12 16V4m0 0L8 8m4-4l4 4M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3",
  download: "M12 4v12m0 0l-4-4m4 4l4-4M4 20h16",
  wand: "M15 4l5 5M4 20l11-11 3 3L7 23M5 3v3M3.5 4.5h3M19 15v3M17.5 16.5h3",
  trash: "M4 7h16M10 11v6m4-6v6M6 7l1 12a1 1 0 001 1h8a1 1 0 001-1l1-12M9 7V4h6v3",
  check: "M5 13l4 4L19 7",
  alert: "M12 9v4m0 4h.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  x: "M6 6l12 12M18 6L6 18",
  spinner: "M12 3a9 9 0 109 9",
};

const Spinner = () => (
  <Icon d={ICONS.spinner} className="h-4 w-4 animate-spin motion-reduce:animate-none" />
);

const Btn = ({
  variant = "ghost",
  className = "",
  children,
  ...props
}) => {
  const styles = {
    primary:
      "bg-indigo-600 text-white shadow-sm hover:bg-indigo-500 active:scale-[.98] focus-visible:outline-indigo-600",
    ghost:
      "bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 active:scale-[.98] focus-visible:outline-indigo-600",
    danger:
      "bg-white text-rose-600 ring-1 ring-inset ring-rose-200 hover:bg-rose-50 active:scale-[.98] focus-visible:outline-rose-600",
  };
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium
        transition duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2
        disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100
        motion-reduce:transition-none ${styles[variant]} ${className}`}
    >
      {children}
    </button>
  );
};

/* Entrance animation (only used for things that appear after an action) */
const Reveal = ({ children, className = "" }) => (
  <div
    className={`animate-[sjrIn_.25s_ease-out] motion-reduce:animate-none ${className}`}
  >
    {children}
  </div>
);

const Step = ({ n, label, state }) => {
  const done = state === "done";
  const active = state === "active";
  return (
    <li className="flex items-center gap-2">
      <span
        className={`grid h-6 w-6 place-items-center rounded-full text-xs font-semibold transition-colors duration-300
          ${done ? "bg-emerald-500 text-white" : active ? "bg-indigo-600 text-white" : "bg-slate-200 text-slate-500"}`}
      >
        {done ? <Icon d={ICONS.check} className="h-3.5 w-3.5" /> : n}
      </span>
      <span
        className={`hidden text-sm sm:inline ${
          active || done ? "font-medium text-slate-800" : "text-slate-500"
        }`}
      >
        {label}
      </span>
    </li>
  );
};

const Divider = () => (
  <li aria-hidden="true" className="h-px flex-1 bg-slate-200" />
);

/* ---------------------------------------------------------
   COMPONENT
--------------------------------------------------------- */

export default function BulkProductUploader({ onSuccess, onError } = {}) {
  const [mode, setMode] = useState("json"); // "json" | "csv"
  const [raw, setRaw] = useState("");
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const fileRef = useRef(null);

  const {
    submit,
    cancel,
    reset,
    submitting,
    step,
    percent,
    error,
    rowErrors = [],
    result,
  } = useBulkProductSubmit();

  /* ---------------- parse + normalise ---------------- */
  const parsed = useMemo(() => {
    try {
      const rows = mode === "json" ? parseJSON(raw) : parseCSV(raw);
      return { ok: true, rows, forms: rows.map(flatRowToForm), error: null };
    } catch (err) {
      return { ok: false, rows: [], forms: [], error: err.message };
    }
  }, [raw, mode]);

  /* errors grouped by row index for the preview */
  const errorsByRow = useMemo(() => {
    const map = new Map();
    rowErrors.forEach((r) => map.set(r.index, r.list || []));
    return map;
  }, [rowErrors]);

  const rowCount = parsed.rows.length;
  const hasErrors = rowErrors.length > 0;
  const finished = !!result?.success;

  const stage = finished
    ? 3
    : submitting
    ? 2
    : parsed.ok && rowCount > 0
    ? 1
    : 0;

  const stepState = (i) => (i < stage ? "done" : i === stage ? "active" : "todo");

  /* ---------------- file handling ---------------- */
  const readFile = useCallback(
    (file) => {
      if (!file) return;
      const isCsv = /\.csv$/i.test(file.name);
      const isJson = /\.json$/i.test(file.name);
      if (!isCsv && !isJson) {
        onError?.("Please choose a .json or .csv file.");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setMode(isCsv ? "csv" : "json");
        setRaw(String(reader.result || ""));
        setFileName(file.name);
        reset();
      };
      reader.onerror = () => onError?.("Could not read that file.");
      reader.readAsText(file);
    },
    [onError, reset]
  );

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    if (submitting) return;
    readFile(e.dataTransfer.files?.[0]);
  };

  const downloadTemplate = () => {
    const blob = new Blob([mode === "json" ? SAMPLE_JSON : SAMPLE_CSV], {
      type: mode === "json" ? "application/json" : "text/csv",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `products-template.${mode}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  /* ---------------- actions ---------------- */
  const handleSubmit = useCallback(async () => {
    if (!parsed.ok) {
      onError?.(parsed.error);
      return;
    }
    if (parsed.forms.length === 0) {
      onError?.("Nothing to submit.");
      return;
    }

    const res = await submit({
      forms: parsed.forms,
      mediaList: parsed.forms.map(() => emptyMedia()),
      isDraft: false,
      skipValidation: false,
    });

    if (res?.success) onSuccess?.(res);
    else if (res?.error) onError?.(res.error);
  }, [parsed, submit, onSuccess, onError]);

  const handleClear = useCallback(() => {
    setRaw("");
    setFileName("");
    reset();
  }, [reset]);

  const switchMode = (m) => {
    if (submitting || m === mode) return;
    setMode(m);
    setRaw("");
    setFileName("");
    reset();
  };

  const previewRows = parsed.rows.slice(0, PREVIEW_LIMIT);

  /* ---------------------------------------------------
     RENDER
  --------------------------------------------------- */
  return (
    <div className="mx-auto w-full max-w-5xl px-3 pb-28 pt-4 sm:px-6 sm:pb-8 sm:pt-8">
      {/* local keyframes — keeps everything inside this one file */}
      <style>{`
        @keyframes sjrIn { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
        @keyframes sjrStripe { from { background-position: 0 0 } to { background-position: 32px 0 } }
      `}</style>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
        {/* ---------- header ---------- */}
        <div className="border-b border-slate-100 px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 sm:text-xl">
                Bulk add products
              </h2>
              <p className="mt-0.5 max-w-prose text-sm text-slate-500">
                Paste your data or drop a file, check the preview, then create
                all products in one go.
              </p>
            </div>

            <ol className="flex w-full max-w-xs items-center gap-2 sm:w-auto sm:max-w-none sm:gap-3">
              <Step n={1} label="Add data" state={stepState(0)} />
              <Divider />
              <Step n={2} label="Review" state={stepState(1)} />
              <Divider />
              <Step n={3} label="Create" state={stepState(2)} />
            </ol>
          </div>
        </div>

        <div className="space-y-5 p-4 sm:p-6">
          {/* ---------- toolbar ---------- */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {/* segmented control with sliding thumb */}
            <div
              role="tablist"
              aria-label="Data format"
              className="relative grid w-full grid-cols-2 rounded-xl bg-slate-100 p-1 sm:w-56"
            >
              <span
                aria-hidden="true"
                className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-lg bg-white shadow-sm
                  transition-transform duration-300 ease-out motion-reduce:transition-none
                  ${mode === "csv" ? "translate-x-full" : "translate-x-0"}`}
              />
              {["json", "csv"].map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  disabled={submitting}
                  onClick={() => switchMode(m)}
                  className={`relative z-10 rounded-lg py-2 text-sm font-medium transition-colors
                    focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600
                    disabled:cursor-not-allowed
                    ${mode === m ? "text-slate-900" : "text-slate-500 hover:text-slate-700"}`}
                >
                  {m.toUpperCase()}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2 sm:flex">
              <Btn onClick={() => fileRef.current?.click()} disabled={submitting}>
                <Icon d={ICONS.upload} />
                <span className="hidden xs:inline sm:inline">Upload</span>
              </Btn>
              <Btn
                onClick={() => {
                  setRaw(mode === "json" ? SAMPLE_JSON : SAMPLE_CSV);
                  setFileName("");
                  reset();
                }}
                disabled={submitting}
              >
                <Icon d={ICONS.wand} />
                <span className="hidden xs:inline sm:inline">Sample</span>
              </Btn>
              <Btn onClick={downloadTemplate}>
                <Icon d={ICONS.download} />
                <span className="hidden xs:inline sm:inline">Template</span>
              </Btn>
            </div>

            <input
              ref={fileRef}
              type="file"
              accept=".json,.csv,application/json,text/csv"
              className="hidden"
              onChange={(e) => {
                readFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>

          {/* ---------- input / dropzone ---------- */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!submitting) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`relative rounded-xl transition duration-200 motion-reduce:transition-none
              ${dragging ? "scale-[1.005] ring-2 ring-indigo-500" : "ring-1 ring-slate-300 focus-within:ring-2 focus-within:ring-indigo-500"}`}
          >
            <label htmlFor="bulk-input" className="sr-only">
              Product data in {mode.toUpperCase()} format
            </label>
            <textarea
              id="bulk-input"
              rows={10}
              spellCheck={false}
              value={raw}
              onChange={(e) => {
                setRaw(e.target.value);
                setFileName("");
              }}
              disabled={submitting}
              placeholder={
                mode === "json"
                  ? `[\n  { "name": "Product A", "price": 499, "stockQuantity": 10, "unit": "PCS", "description": "..." }\n]`
                  : `name,price,stockQuantity,unit,description\nProduct A,499,10,PCS,"Main description, with commas"`
              }
              className="block max-h-[60vh] min-h-[200px] w-full resize-y rounded-xl border-0 bg-slate-50/60 p-3.5
                font-mono text-[13px] leading-relaxed text-slate-800 placeholder:text-slate-400
                focus:outline-none disabled:opacity-60 sm:p-4"
            />

            {/* drag overlay */}
            {dragging && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-xl bg-indigo-50/90 backdrop-blur-[1px]">
                <div className="flex items-center gap-2 text-sm font-medium text-indigo-700">
                  <Icon d={ICONS.upload} className="h-5 w-5" />
                  Drop your .json or .csv file
                </div>
              </div>
            )}

            {/* footer strip inside the box */}
            <div className="flex items-center justify-between gap-2 rounded-b-xl border-t border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-500">
              <span className="truncate">
                {fileName ? `Loaded: ${fileName}` : "Tip: you can also drag a file onto this box"}
              </span>
              <span className="shrink-0 tabular-nums">{raw.length.toLocaleString()} chars</span>
            </div>
          </div>

          {/* ---------- feedback ---------- */}
          <div aria-live="polite" className="space-y-3">
            {!parsed.ok && raw.trim() && (
              <Reveal>
                <div className="flex gap-3 rounded-xl bg-rose-50 p-3.5 text-sm text-rose-800 ring-1 ring-rose-200">
                  <Icon d={ICONS.alert} className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium">We couldn't read this data</p>
                    <p className="mt-0.5 break-words text-rose-700">{parsed.error}</p>
                  </div>
                </div>
              </Reveal>
            )}

            {parsed.ok && rowCount > 0 && !finished && (
              <Reveal>
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 ring-1 ring-emerald-200">
                  <Icon d={ICONS.check} className="h-4 w-4 shrink-0" />
                  <span>
                    <strong className="tabular-nums">{rowCount}</strong>{" "}
                    {rowCount === 1 ? "product" : "products"} ready to review
                  </span>
                </div>
              </Reveal>
            )}

            {error && !hasErrors && (
              <Reveal>
                <div className="flex gap-3 rounded-xl bg-rose-50 p-3.5 text-sm text-rose-800 ring-1 ring-rose-200">
                  <Icon d={ICONS.alert} className="mt-0.5 h-4 w-4 shrink-0" />
                  <p className="break-words">{error}</p>
                </div>
              </Reveal>
            )}

            {hasErrors && (
              <Reveal>
                <div className="rounded-xl bg-amber-50 p-3.5 text-sm text-amber-900 ring-1 ring-amber-200">
                  <p className="flex items-center gap-2 font-medium">
                    <Icon d={ICONS.alert} className="h-4 w-4" />
                    Fix these {rowErrors.length} row(s), then try again
                  </p>
                  <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto pr-1">
                    {rowErrors.flatMap((r) =>
                      (r.list || []).map((e, i) => (
                        <li key={`${r.index}-${i}`} className="flex gap-2">
                          <span className="shrink-0 rounded bg-amber-200/70 px-1.5 text-xs font-medium leading-5">
                            Row {r.index + 1}
                          </span>
                          <span className="min-w-0 break-words">
                            <strong>{e.label}:</strong> {e.message}
                          </span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              </Reveal>
            )}
          </div>

          {/* ---------- preview ---------- */}
          {parsed.ok && rowCount > 0 && (
            <Reveal>
              <section aria-label="Preview">
                <div className="mb-2 flex items-baseline justify-between">
                  <h3 className="text-sm font-semibold text-slate-800">Preview</h3>
                  {rowCount > PREVIEW_LIMIT && (
                    <span className="text-xs text-slate-500">
                      Showing first {PREVIEW_LIMIT} of {rowCount}
                    </span>
                  )}
                </div>

                {/* desktop / tablet: table */}
                <div className="hidden overflow-x-auto rounded-xl ring-1 ring-slate-200 md:block">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-slate-600">
                      <tr>
                        <th className="w-12 px-3 py-2 font-medium">#</th>
                        <th className="px-3 py-2 font-medium">Name</th>
                        <th className="px-3 py-2 font-medium">Brand</th>
                        <th className="px-3 py-2 text-right font-medium">Price</th>
                        <th className="px-3 py-2 text-right font-medium">Stock</th>
                        <th className="px-3 py-2 font-medium">Unit</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {previewRows.map((r, i) => {
                        const bad = errorsByRow.has(i);
                        const f = parsed.forms[i].basic;
                        return (
                          <tr
                            key={i}
                            className={`transition-colors ${bad ? "bg-amber-50" : "hover:bg-slate-50"}`}
                          >
                            <td className="px-3 py-2 tabular-nums text-slate-400">{i + 1}</td>
                            <td className="max-w-[16rem] truncate px-3 py-2 font-medium text-slate-800">
                              {f.name || <em className="font-normal text-rose-500">missing</em>}
                            </td>
                            <td className="px-3 py-2 text-slate-600">{f.brand || "—"}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{f.price || "—"}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{f.stock || "—"}</td>
                            <td className="px-3 py-2 text-slate-600">{f.unit}</td>
                            <td className="px-3 py-2">
                              <span
                                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                                  bad
                                    ? "bg-amber-200 text-amber-900"
                                    : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {bad ? "Needs fixing" : f.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* phone: cards */}
                <ul className="space-y-2 md:hidden">
                  {previewRows.map((r, i) => {
                    const bad = errorsByRow.has(i);
                    const f = parsed.forms[i].basic;
                    return (
                      <li
                        key={i}
                        className={`rounded-xl p-3 ring-1 ${
                          bad ? "bg-amber-50 ring-amber-200" : "bg-white ring-slate-200"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="min-w-0 break-words font-medium text-slate-800">
                            <span className="mr-1.5 text-xs text-slate-400">#{i + 1}</span>
                            {f.name || <em className="font-normal text-rose-500">missing name</em>}
                          </p>
                          {bad && (
                            <span className="shrink-0 rounded-full bg-amber-200 px-2 py-0.5 text-xs font-medium text-amber-900">
                              Needs fixing
                            </span>
                          )}
                        </div>
                        <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                          {[
                            ["Price", f.price || "—"],
                            ["Stock", f.stock || "—"],
                            ["Unit", f.unit],
                          ].map(([k, v]) => (
                            <div key={k} className="rounded-lg bg-slate-50 px-2 py-1.5">
                              <dt className="text-slate-500">{k}</dt>
                              <dd className="mt-0.5 font-medium tabular-nums text-slate-800">{v}</dd>
                            </div>
                          ))}
                        </dl>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </Reveal>
          )}

          {/* ---------- progress ---------- */}
          {submitting && (
            <Reveal>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(percent || 0)}
                className="rounded-xl bg-indigo-50 p-4 ring-1 ring-indigo-100"
              >
                <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2 font-medium text-indigo-900">
                    <Spinner />
                    <span className="truncate">{step || "Working…"}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-indigo-700">
                    {Math.round(percent || 0)}%
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-indigo-100">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-[width] duration-500 ease-out
                      [background-image:linear-gradient(45deg,rgba(255,255,255,.25)_25%,transparent_25%,transparent_50%,rgba(255,255,255,.25)_50%,rgba(255,255,255,.25)_75%,transparent_75%)]
                      [background-size:32px_32px] animate-[sjrStripe_1s_linear_infinite] motion-reduce:animate-none"
                    style={{ width: `${Math.min(100, Math.max(3, percent || 0))}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-indigo-700/80">
                  Keep this page open until it finishes.
                </p>
              </div>
            </Reveal>
          )}

          {/* ---------- result ---------- */}
          {finished && (
            <Reveal>
              <div className="rounded-xl bg-emerald-50 p-4 ring-1 ring-emerald-200 sm:p-5">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-emerald-500 text-white">
                    <Icon d={ICONS.check} className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-semibold text-emerald-900">Bulk create finished</p>
                    <p className="text-sm text-emerald-800/80">
                      Your products have been processed.
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-white p-3 text-center ring-1 ring-emerald-100">
                    <p className="text-2xl font-semibold tabular-nums text-emerald-700">
                      {result.createdCount ?? 0}
                    </p>
                    <p className="text-xs text-slate-500">Created</p>
                  </div>
                  <div className="rounded-lg bg-white p-3 text-center ring-1 ring-rose-100">
                    <p
                      className={`text-2xl font-semibold tabular-nums ${
                        result.failedCount ? "text-rose-600" : "text-slate-400"
                      }`}
                    >
                      {result.failedCount ?? 0}
                    </p>
                    <p className="text-xs text-slate-500">Failed</p>
                  </div>
                </div>
              </div>
            </Reveal>
          )}
        </div>

        {/* ---------- actions (sticky on phones) ---------- */}
        <div
          className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-3 py-3 backdrop-blur
            pb-[max(0.75rem,env(safe-area-inset-bottom))]
            sm:static sm:z-auto sm:border-t sm:bg-slate-50 sm:px-6 sm:py-4 sm:backdrop-blur-none"
        >
          <div className="mx-auto flex max-w-5xl flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
            {submitting ? (
              <Btn variant="danger" onClick={cancel} className="w-full sm:w-auto">
                <Icon d={ICONS.x} />
                Cancel
              </Btn>
            ) : (
              <Btn
                onClick={handleClear}
                disabled={!raw && !result && !error}
                className="w-full sm:w-auto"
              >
                <Icon d={ICONS.trash} />
                Clear
              </Btn>
            )}

            <Btn
              variant="primary"
              onClick={handleSubmit}
              disabled={submitting || !parsed.ok || rowCount === 0}
              className="w-full sm:min-w-[12rem] sm:w-auto"
            >
              {submitting ? (
                <>
                  <Spinner /> Creating…
                </>
              ) : (
                `Create ${rowCount || ""} ${rowCount === 1 ? "product" : "products"}`.replace(/\s+/g, " ")
              )}
            </Btn>
          </div>
        </div>
      </div>
    </div>
  );
}