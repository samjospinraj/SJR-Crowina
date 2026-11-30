"use strict";

import { Navigate, Route, Routes } from "react-router-dom";

function MarketingComingSoon() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <span
          aria-hidden="true"
          className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-purple-100 text-xl"
        >
          🚀
        </span>
        <h1 className="text-xl font-bold text-slate-900">
          Marketing workspace
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Marketing pages are coming soon.
        </p>
      </section>
    </main>
  );
}

export default function MarketingRoutes() {
  return (
    <Routes>
      <Route index element={<MarketingComingSoon />} />
      <Route path="*" element={<Navigate to="/marketing" replace />} />
    </Routes>
  );
}
