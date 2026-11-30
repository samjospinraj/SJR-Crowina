import { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  deleteProductOffer as deleteProductOfferThunk,
  fetchProducts,
  saveProductOffer as saveProductOfferThunk,
  selectProducts,
} from "../../redux/seller/slices/productSlice";
import { getProductOffer } from "../../api/seller/productApi";

const cx = (...values) => values.filter(Boolean).join(" ");
const toText = (value) => (value == null ? "" : String(value));
const money = (value) =>
  `₹${(Number(value) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const getId = (product) => toText(product?.id || product?.productId || product?._id).trim();
const getName = (product) =>
  toText(product?.name || product?.basic?.productName || "Unnamed product").trim();
const getPrice = (product) =>
  Number(product?.price ?? product?.pricing?.price ?? product?.basic?.price ?? 0) || 0;
const getImage = (product) =>
  product?.media?.find?.((media) => media?.type === "MAIN_IMAGE")?.url ||
  product?.media?.[0]?.url ||
  product?.image ||
  product?.basic?.image ||
  product?.media?.mainImage?.url ||
  "";

function unwrapOffer(response) {
  let value = response;
  for (let depth = 0; depth < 4 && value && typeof value === "object"; depth += 1) {
    if (Object.prototype.hasOwnProperty.call(value, "offer")) return value.offer;
    if (Object.prototype.hasOwnProperty.call(value, "data")) {
      value = value.data;
      continue;
    }
    break;
  }
  return value && typeof value === "object" ? value : null;
}

function offerStatus(offer) {
  if (!offer?.enabled) return "Disabled";
  const today = new Date().toISOString().slice(0, 10);
  if (offer.startDate && offer.startDate > today) return "Scheduled";
  if (offer.endDate && offer.endDate < today) return "Expired";
  return "Active";
}

const emptyOffer = () => ({
  enabled: true,
  title: "",
  type: "PERCENTAGE",
  value: "",
  startDate: new Date().toISOString().slice(0, 10),
  endDate: "",
  minimumQuantity: "",
  maximumDiscount: "",
  usageLimit: "",
});

function Icon({ name, className = "" }) {
  return <i className={cx("bi", `bi-${name}`, className)} aria-hidden="true" />;
}

function OfferEditor({ product, initialOffer, saving, onClose, onSave }) {
  const [offer, setOffer] = useState(() => ({
    ...emptyOffer(),
    ...(initialOffer || {}),
    value: initialOffer?.value ?? "",
    minimumQuantity: initialOffer?.minimumQuantity ?? "",
    maximumDiscount: initialOffer?.maximumDiscount ?? "",
    usageLimit: initialOffer?.usageLimit ?? "",
  }));
  const [error, setError] = useState("");
  const setField = (field, value) =>
    setOffer((current) => ({ ...current, [field]: value }));

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!offer.title.trim()) {
      setError("Enter an offer title.");
      return;
    }
    if (!offer.startDate || !offer.endDate || offer.endDate <= offer.startDate) {
      setError("Choose a valid start date and an end date after it.");
      return;
    }
    const value = Number(offer.value);
    if (!Number.isFinite(value) || value <= 0 || (offer.type === "PERCENTAGE" && value > 100)) {
      setError(offer.type === "PERCENTAGE" ? "Enter a percentage from 0.01 to 100." : "Enter a discount amount greater than zero.");
      return;
    }
    const payload = {
      enabled: Boolean(offer.enabled),
      title: offer.title.trim(),
      type: offer.type,
      value,
      startDate: offer.startDate,
      endDate: offer.endDate,
    };
    for (const field of ["minimumQuantity", "maximumDiscount", "usageLimit"]) {
      if (offer[field] !== "" && offer[field] !== null && offer[field] !== undefined) {
        payload[field] = Number(offer[field]);
      }
    }
    try {
      await onSave(product, payload);
    } catch (saveError) {
      setError(saveError.message || "Could not save this offer. Please try again.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-slate-950/55 p-0 backdrop-blur-sm sm:place-items-center sm:p-4" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose();
    }}>
      <section role="dialog" aria-modal="true" aria-labelledby="offer-editor-title" className="max-h-[94vh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl animate-[offer-in_.22s_ease-out] sm:max-w-xl sm:rounded-3xl">
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-slate-100 bg-white/95 px-5 py-4 backdrop-blur sm:px-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-700">Product offer</p>
            <h2 id="offer-editor-title" className="mt-1 text-lg font-black text-slate-900">Manage discount</h2>
            <p className="mt-1 max-w-sm truncate text-xs text-slate-500">{getName(product)}</p>
          </div>
          <button type="button" aria-label="Close offer editor" disabled={saving} onClick={onClose} className="grid h-9 w-9 place-items-center rounded-xl text-slate-500 transition hover:bg-slate-100 disabled:opacity-50"><Icon name="x-lg" /></button>
        </div>

        <form onSubmit={submit} className="space-y-5 p-5 sm:p-6">
          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
            <span><span className="block text-sm font-extrabold text-slate-900">Offer is enabled</span><span className="mt-1 block text-[11px] text-slate-500">Turn off to keep it saved without applying the discount.</span></span>
            <input type="checkbox" checked={offer.enabled} onChange={(event) => setField("enabled", event.target.checked)} className="h-5 w-5 accent-emerald-600" />
          </label>

          <div>
            <label htmlFor="offer-title" className="mb-1.5 block text-xs font-bold text-slate-700">Offer title</label>
            <input id="offer-title" maxLength={180} value={offer.title} onChange={(event) => setField("title", event.target.value)} placeholder="e.g. Weekend special" className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-50" required={offer.enabled} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="offer-type" className="mb-1.5 block text-xs font-bold text-slate-700">Discount type</label>
              <select id="offer-type" value={offer.type} onChange={(event) => setField("type", event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-50">
                <option value="PERCENTAGE">Percentage off</option>
                <option value="FLAT">Flat amount off</option>
              </select>
            </div>
            <div>
              <label htmlFor="offer-value" className="mb-1.5 block text-xs font-bold text-slate-700">Discount {offer.type === "PERCENTAGE" ? "percentage" : "amount"}</label>
              <div className="relative">
                <input id="offer-value" type="number" min="0.01" max={offer.type === "PERCENTAGE" ? "100" : undefined} step="0.01" value={offer.value} onChange={(event) => setField("value", event.target.value)} placeholder="10" className="h-11 w-full rounded-xl border border-slate-200 px-3.5 pr-10 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-50" required={offer.enabled} />
                <span className="absolute inset-y-0 right-3 grid place-items-center text-xs font-bold text-slate-400">{offer.type === "PERCENTAGE" ? "%" : "₹"}</span>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div><label htmlFor="offer-start" className="mb-1.5 block text-xs font-bold text-slate-700">Starts</label><input id="offer-start" type="date" value={offer.startDate || ""} onChange={(event) => setField("startDate", event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-50" required={offer.enabled} /></div>
            <div><label htmlFor="offer-end" className="mb-1.5 block text-xs font-bold text-slate-700">Ends</label><input id="offer-end" type="date" min={offer.startDate || undefined} value={offer.endDate || ""} onChange={(event) => setField("endDate", event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-50" required={offer.enabled} /></div>
          </div>

          <details className="group rounded-2xl border border-slate-200 p-4">
            <summary className="cursor-pointer list-none text-xs font-extrabold text-slate-700">Optional offer limits <span className="float-right text-slate-400 transition group-open:rotate-180"><Icon name="chevron-down" /></span></summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div><label htmlFor="offer-minimum" className="mb-1.5 block text-[11px] font-bold text-slate-600">Minimum quantity</label><input id="offer-minimum" type="number" min="1" step="1" value={offer.minimumQuantity} onChange={(event) => setField("minimumQuantity", event.target.value)} placeholder="No minimum" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs outline-none focus:border-emerald-500" /></div>
              <div><label htmlFor="offer-cap" className="mb-1.5 block text-[11px] font-bold text-slate-600">Maximum discount (₹)</label><input id="offer-cap" type="number" min="0.01" step="0.01" value={offer.maximumDiscount} onChange={(event) => setField("maximumDiscount", event.target.value)} placeholder="No cap" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs outline-none focus:border-emerald-500" /></div>
              <div className="sm:col-span-2"><label htmlFor="offer-limit" className="mb-1.5 block text-[11px] font-bold text-slate-600">Usage limit</label><input id="offer-limit" type="number" min="1" step="1" value={offer.usageLimit} onChange={(event) => setField("usageLimit", event.target.value)} placeholder="Unlimited" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs outline-none focus:border-emerald-500 sm:max-w-[calc(50%-0.5rem)]" /></div>
            </div>
          </details>

          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-700">{error}</p>}
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button type="button" disabled={saving} onClick={onClose} className="h-11 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-xs font-extrabold text-white shadow-lg shadow-emerald-900/15 transition hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60">{saving ? <Icon name="arrow-repeat" className="animate-spin" /> : <Icon name="check-lg" />}{saving ? "Saving offer…" : "Save offer"}</button>
          </div>
        </form>
      </section>
      <style>{`@keyframes offer-in{from{opacity:0;transform:translateY(16px) scale(.99)}to{opacity:1;transform:translateY(0) scale(1)}}`}</style>
    </div>
  );
}

export default function SellerOffers() {
  const dispatch = useDispatch();
  const products = useSelector(selectProducts);
  const [offers, setOffers] = useState({});
  const [loadingOffers, setLoadingOffers] = useState(false);
  const [offerErrors, setOfferErrors] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productError, setProductError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [editingProduct, setEditingProduct] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let active = true;
    dispatch(fetchProducts({ params: { page: 1, limit: 100 } }))
      .unwrap()
      .then(() => { if (active) setProductError(""); })
      .catch((error) => { if (active) setProductError(String(error || "Could not load your products.")); })
      .finally(() => { if (active) setLoadingProducts(false); });
    return () => { active = false; };
  }, [dispatch]);

  useEffect(() => {
    if (loadingProducts || !products.length) return;
    let active = true;
    const validProducts = products.filter((product) => getId(product));
    const loadOfferDetails = async () => {
      const nextOffers = {};
      const failures = [];
      for (let index = 0; index < validProducts.length; index += 8) {
        const batch = validProducts.slice(index, index + 8);
        const results = await Promise.allSettled(
          batch.map((product) => getProductOffer(getId(product)))
        );
        results.forEach((result, resultIndex) => {
          const product = batch[resultIndex];
          const id = getId(product);
          if (result.status === "fulfilled") {
            const offer = unwrapOffer(result.value);
            if (offer && typeof offer === "object") nextOffers[id] = offer;
          } else {
            failures.push({ name: getName(product), message: result.reason?.message || "Offer could not be loaded." });
          }
        });
      }
      if (active) {
        setOffers(nextOffers);
        setOfferErrors(failures);
        setLoadingOffers(false);
      }
    };
    const timer = window.setTimeout(() => {
      setLoadingOffers(true);
      setOfferErrors([]);
      void loadOfferDetails();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [products, loadingProducts]);

  const listedProducts = useMemo(() => products
    .filter((product) => getId(product))
    .map((product) => ({ ...product, offer: offers[getId(product)] || null }))
    .filter((product) => {
      const status = offerStatus(product.offer).toLowerCase();
      const matchesFilter = filter === "all" ||
        (filter === "with-offer" ? Boolean(product.offer) : status === filter);
      const matchesQuery = !query.trim() ||
        `${getName(product)} ${product.sku || product.basic?.sku || ""} ${product.offer?.title || ""}`.toLowerCase().includes(query.trim().toLowerCase());
      return matchesFilter && matchesQuery;
    }), [products, offers, filter, query]);

  const counts = useMemo(() => {
    const values = products.filter((product) => getId(product)).map((product) => offers[getId(product)]).filter(Boolean);
    return {
      active: values.filter((offer) => offerStatus(offer) === "Active").length,
      scheduled: values.filter((offer) => offerStatus(offer) === "Scheduled").length,
      expired: values.filter((offer) => offerStatus(offer) === "Expired").length,
      total: values.length,
    };
  }, [products, offers]);

  const saveOffer = useCallback(async (product, offer) => {
    setSaving(true);
    try {
      const response = await dispatch(saveProductOfferThunk({ productId: getId(product), offer })).unwrap();
      const savedOffer = unwrapOffer(response) || offer;
      setOffers((current) => ({ ...current, [getId(product)]: savedOffer }));
      setEditingProduct(null);
      setNotice({ type: "success", text: "Offer saved for this product." });
    } finally {
      setSaving(false);
    }
  }, [dispatch]);

  const removeOffer = async (product) => {
    const id = getId(product);
    setDeletingId(id);
    setNotice(null);
    try {
      await dispatch(deleteProductOfferThunk({ productId: id })).unwrap();
      setOffers((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      setNotice({ type: "success", text: "Offer removed from this product." });
    } catch (error) {
      setNotice({ type: "error", text: String(error || "Could not remove this offer.") });
    } finally {
      setDeletingId("");
    }
  };

  const retry = () => {
    setProductError("");
    setOffers({});
    setLoadingProducts(true);
    dispatch(fetchProducts({ params: { page: 1, limit: 100 } }))
      .unwrap()
      .then(() => setLoadingProducts(false))
      .catch((error) => {
        setProductError(String(error || "Could not load your products."));
        setLoadingProducts(false);
      });
  };

  const busy = loadingProducts || loadingOffers;
  return (
    <main className="min-h-screen bg-[#f5f7f8] px-3 py-4 text-slate-900 sm:px-5 sm:py-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-7xl">
        <header className="relative mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-[#071d49] via-[#0b2c68] to-[#075e54] p-5 text-white shadow-[0_18px_45px_rgba(7,29,73,.16)] sm:mb-6 sm:p-7 lg:p-8">
          <div aria-hidden="true" className="absolute -right-12 -top-20 h-64 w-64 rounded-full border border-white/10 bg-white/5" />
          <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-emerald-100/20 bg-white/10 text-emerald-100 sm:h-14 sm:w-14"><Icon name="tag-fill" className="text-xl" /></span>
              <div>
                <p className="text-[9px] font-extrabold uppercase tracking-[.18em] text-emerald-100 sm:text-[10px]">Grow your sales</p>
                <h1 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl" style={{ color: "#fff" }}>Offers</h1>
                <p className="mt-1 max-w-xl text-[11px] leading-5 text-white/75 sm:text-sm">Create and manage product discounts, timing, and purchase limits in one place.</p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-start rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2.5 sm:self-auto">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-white/10 text-emerald-100"><Icon name="lightning-charge-fill" /></span>
              <div><p className="text-lg font-black leading-none">{counts.active}</p><p className="mt-1 text-[9px] font-semibold text-white/70">active offers</p></div>
            </div>
          </div>
        </header>

        {notice && <div role="status" className={cx("mb-4 flex items-start gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold", notice.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800")}><Icon name={notice.type === "success" ? "check-circle-fill" : "exclamation-circle-fill"} className="mt-0.5" /><span>{notice.text}</span><button type="button" aria-label="Dismiss message" className="ml-auto" onClick={() => setNotice(null)}><Icon name="x-lg" /></button></div>}
        {productError && <div role="alert" className="mb-4 flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 sm:flex-row sm:items-center sm:justify-between"><span><strong>Products could not be loaded.</strong> {productError}</span><button type="button" onClick={retry} className="min-h-9 rounded-xl bg-rose-700 px-3 font-bold text-white hover:bg-rose-800">Try again</button></div>}
        {offerErrors.length > 0 && <div role="alert" className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900"><strong>Some offer details could not be loaded.</strong> {offerErrors.length} product{offerErrors.length === 1 ? "" : "s"} may show incomplete information. Refresh to retry. <span className="block text-[10px]">{offerErrors.slice(0, 3).map((failure) => `${failure.name}: ${failure.message}`).join(" · ")}</span></div>}

        <section aria-label="Offer summary" className="mb-4 grid grid-cols-2 gap-3 sm:mb-5 sm:grid-cols-4">
          {[
            ["Products with offers", counts.total, "tag"],
            ["Active now", counts.active, "lightning-charge"],
            ["Scheduled", counts.scheduled, "calendar-event"],
            ["Expired", counts.expired, "clock-history"],
          ].map(([label, value, icon]) => <article key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,.04)] sm:p-5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Icon name={icon} /></span><p className="mt-3 text-xl font-black text-slate-900">{busy ? "—" : value}</p><p className="mt-1 text-[10px] font-semibold text-slate-500 sm:text-xs">{label}</p></article>)}
        </section>

        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_12px_35px_rgba(15,23,42,.06)]">
          <div className="border-b border-slate-100 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div><h2 className="text-sm font-black text-slate-900 sm:text-base">Product offers</h2><p className="mt-1 text-[10px] text-slate-500">{busy ? "Loading offer details…" : `${listedProducts.length} product${listedProducts.length === 1 ? "" : "s"} shown`}</p></div>
              <label className="flex h-10 w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-400 focus-within:border-emerald-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-50 sm:max-w-xs"><Icon name="search" className="text-xs" /><input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search offers" placeholder="Search products or offers" className="min-w-0 flex-1 bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400" />{query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><Icon name="x" /></button>}</label>
            </div>
            <div className="mt-4 flex gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Filter offers">
              {[["all", "All products"], ["with-offer", "With offers"], ["active", "Active"], ["scheduled", "Scheduled"], ["expired", "Expired"], ["disabled", "Disabled"]].map(([value, label]) => <button key={value} type="button" onClick={() => setFilter(value)} aria-pressed={filter === value} className={cx("min-h-9 shrink-0 rounded-full px-3.5 text-[9px] font-bold transition sm:text-[10px]", filter === value ? "bg-[#d9fdd3] text-[#075e54]" : "bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800")}>{label}</button>)}
            </div>
          </div>

          {busy ? <div className="grid min-h-56 place-items-center"><div className="flex items-center gap-3 text-xs font-semibold text-slate-500"><span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-600 border-r-transparent" />Loading products and their offers…</div></div> :
            listedProducts.length > 0 ? <div className="divide-y divide-slate-100">
              {listedProducts.map((product) => {
                const offer = product.offer;
                const status = offerStatus(offer);
                const price = getPrice(product);
                const amount = offer?.type === "PERCENTAGE" ? price * (Number(offer.value) || 0) / 100 : Number(offer?.value) || 0;
                const finalPrice = Math.max(0, price - amount);
                const image = getImage(product);
                return <article key={getId(product)} className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {image ? <img src={image} alt="" className="h-12 w-12 shrink-0 rounded-xl bg-slate-100 object-cover" loading="lazy" /> : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-400"><Icon name="image" /></span>}
                    <div className="min-w-0"><h3 className="truncate text-xs font-extrabold text-slate-900 sm:text-sm">{getName(product)}</h3><p className="mt-1 text-[10px] text-slate-500">{product.sku || product.basic?.sku ? `SKU ${product.sku || product.basic?.sku} · ` : ""}Price {money(price)}</p>
                      {offer ? <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-[10px] font-bold text-emerald-700">{offer.title || "Untitled offer"}</span><span className={cx("rounded-full px-2 py-0.5 text-[8px] font-extrabold", status === "Active" ? "bg-emerald-50 text-emerald-700" : status === "Scheduled" ? "bg-blue-50 text-blue-700" : status === "Expired" ? "bg-slate-100 text-slate-500" : "bg-amber-50 text-amber-700")}>{status}</span></div> : <p className="mt-1 text-[10px] text-slate-400">No offer set for this product</p>}
                    </div>
                  </div>
                  {offer && <div className="flex items-center justify-between rounded-xl bg-emerald-50/70 px-3 py-2 sm:block sm:min-w-32 sm:bg-transparent sm:p-0 sm:text-right"><p className="text-sm font-black text-emerald-800">{offer.type === "PERCENTAGE" ? `${offer.value}% off` : `${money(offer.value)} off`}</p><p className="text-[9px] text-slate-500">Customer pays {money(finalPrice)}</p></div>}
                  <div className="flex gap-2 sm:shrink-0"><button type="button" onClick={() => setEditingProduct(product)} className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 text-[10px] font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 sm:flex-none"><Icon name={offer ? "pencil" : "plus-lg"} />{offer ? "Edit offer" : "Add offer"}</button>{offer && <button type="button" disabled={deletingId === getId(product)} onClick={() => removeOffer(product)} aria-label={`Remove offer from ${getName(product)}`} className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50">{deletingId === getId(product) ? <Icon name="arrow-repeat" className="animate-spin" /> : <Icon name="trash3" />}</button>}</div>
                </article>;
              })}
            </div> : <div className="px-5 py-14 text-center sm:py-16"><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400"><Icon name={products.length ? "search" : "tag"} className="text-xl" /></span><h3 className="mt-4 text-sm font-extrabold text-slate-800">{products.length ? "No matching products" : "No products yet"}</h3><p className="mx-auto mt-1 max-w-sm text-[10px] leading-5 text-slate-500">{products.length ? "Try another filter or search term." : "Add products to your catalog before creating product offers."}</p></div>}
        </section>
        <p className="mt-3 px-1 text-[9px] leading-4 text-slate-400">Offers are saved separately for each product. Discount estimates use the listed product price; final checkout totals may include taxes or other promotions.</p>
      </div>
      {editingProduct && <OfferEditor product={editingProduct} initialOffer={offers[getId(editingProduct)]} saving={saving} onClose={() => setEditingProduct(null)} onSave={saveOffer} />}
    </main>
  );
}
