import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

import ProductDraftList from "./pages/components/addProduct/ProductDraftList";
import {
  deleteProductDraft,
  fetchProductDrafts,
  selectDraftLoading,
  selectProductDrafts,
  submitProductDraft,
} from "../../../redux/seller/slices/productSlice";

const PAGE_SIZE = 10;

export default function SellerProductDrafts() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const drafts = useSelector(selectProductDrafts);
  const loading = useSelector(selectDraftLoading);
  const total = useSelector((state) => state.product?.draftTotal || 0);
  const totalPages = useSelector(
    (state) => state.product?.draftTotalPages || 0
  );
  const error = useSelector((state) => state.product?.draftError || null);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("updatedAt");
  const [sortOrder, setSortOrder] = useState("DESC");
  const [notice, setNotice] = useState(null);

  const params = useMemo(
    () => ({
      page,
      limit: PAGE_SIZE,
      ...(search.trim() ? { search: search.trim() } : {}),
      sortBy,
      sortOrder,
    }),
    [page, search, sortBy, sortOrder]
  );

  const reload = useCallback(
    () => dispatch(fetchProductDrafts({ params })),
    [dispatch, params]
  );

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const handleSearchChange = useCallback((value) => {
    setPage(1);
    setSearch(value);
  }, []);

  const handleSortChange = useCallback((nextSortBy, nextSortOrder) => {
    setPage(1);
    setSortBy(nextSortBy);
    setSortOrder(nextSortOrder);
  }, []);

  const refetchAfterRemoval = useCallback(() => {
    if (page > 1 && drafts.length === 1) {
      setPage((current) => current - 1);
      return;
    }
    reload();
  }, [drafts.length, page, reload]);

  const handleSubmitDraft = useCallback(
    async (draft) => {
      try {
        await dispatch(
          submitProductDraft({ productId: draft.id, productData: {} })
        ).unwrap();
        setNotice({ type: "success", text: "Draft submitted for review." });
        refetchAfterRemoval();
      } catch (submitError) {
        setNotice({
          type: "error",
          text: submitError?.message || String(submitError),
        });
        throw submitError;
      }
    },
    [dispatch, refetchAfterRemoval]
  );

  const handleDeleteDraft = useCallback(
    async (draft) => {
      try {
        await dispatch(deleteProductDraft({ productId: draft.id })).unwrap();
        setNotice({ type: "success", text: "Draft deleted." });
        refetchAfterRemoval();
      } catch (deleteError) {
        setNotice({
          type: "error",
          text: deleteError?.message || String(deleteError),
        });
        throw deleteError;
      }
    },
    [dispatch, refetchAfterRemoval]
  );

  return (
    <main className="mx-auto min-h-screen w-full max-w-[1400px] space-y-4 px-3 py-5 xs:px-4 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-seller-gold-deep">
            Seller products
          </p>
          <h1 className="mt-1 text-2xl font-black text-seller-navy">
            Draft manager
          </h1>
        </div>
        <button
          type="button"
          onClick={() => navigate("/seller/products")}
          className="min-h-10 rounded-xl border border-seller-border bg-white px-4 text-sm font-bold text-seller-navy hover:bg-seller-surface-soft"
        >
          All products
        </button>
      </header>

      {error && !loading && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {String(error)}
          <button
            type="button"
            onClick={reload}
            className="ml-3 font-bold underline"
          >
            Retry
          </button>
        </p>
      )}

      {notice && (
        <p
          role={notice.type === "error" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-3 text-sm ${
            notice.type === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {notice.text}
        </p>
      )}

      <ProductDraftList
        drafts={drafts}
        loading={loading}
        total={total}
        page={page}
        limit={PAGE_SIZE}
        totalPages={Math.max(totalPages, total > 0 ? 1 : 0)}
        search={search}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSearchChange={handleSearchChange}
        onSortChange={handleSortChange}
        onPageChange={setPage}
        onCreate={() => navigate("/seller/products/add")}
        onEdit={(draft) =>
          navigate(`/seller/products/edit/${encodeURIComponent(draft.id)}`)
        }
        onSubmitDraft={handleSubmitDraft}
        onDeleteDraft={handleDeleteDraft}
      />
    </main>
  );
}
