"use strict";

import { Suspense, lazy } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import SupportLayout from "../dashboards/support/SupportLayout";

const SupportDashboard = lazy(() => import("../dashboards/support/pages/SupportDashboard"));
const Tickets = lazy(() => import("../dashboards/support/pages/Tickets"));
const Complaints = lazy(() => import("../dashboards/support/pages/Complaints"));
const Disputes = lazy(() => import("../dashboards/support/pages/Disputes"));
const Refunds = lazy(() => import("../dashboards/support/pages/Refunds"));
const Returns = lazy(() => import("../dashboards/support/pages/Returns"));

function SupportFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-indigo-600 border-t-transparent" />
        <p className="text-xs font-semibold text-slate-500">Loading support portal…</p>
      </div>
    </div>
  );
}

export default function SupportRoutes() {
  return (
    <Suspense fallback={<SupportFallback />}>
      <Routes>
        <Route element={<SupportLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<SupportDashboard />} />
          <Route path="tickets" element={<Tickets />} />
          <Route path="complaints" element={<Complaints />} />
          <Route path="disputes" element={<Disputes />} />
          <Route path="refunds" element={<Refunds />} />
          <Route path="returns" element={<Returns />} />
          <Route path="*" element={<Navigate to="dashboard" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
