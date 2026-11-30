"use strict";

import { Suspense, lazy } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import DeliveryLayout from "../dashboards/delivery/DeliveryLayout";

const DeliveryDashboard = lazy(() => import("../dashboards/delivery/pages/DeliveryDashboard"));
const ActiveDelivery = lazy(() => import("../dashboards/delivery/pages/ActiveDelivery"));
const AssignedOrders = lazy(() => import("../dashboards/delivery/pages/AssignedOrders"));
const DeliveryHistory = lazy(() => import("../dashboards/delivery/pages/DeliveryHistory"));
const Earnings = lazy(() => import("../dashboards/delivery/pages/Earnings"));
const Profile = lazy(() => import("../dashboards/delivery/pages/Profile"));
const Settings = lazy(() => import("../dashboards/delivery/pages/Settings"));

function DeliveryFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-indigo-600 border-t-transparent" />
        <p className="text-xs font-semibold text-slate-500">Loading delivery portal…</p>
      </div>
    </div>
  );
}

export default function DeliveryRoutes() {
  return (
    <Suspense fallback={<DeliveryFallback />}>
      <Routes>
        <Route element={<DeliveryLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<DeliveryDashboard />} />
          <Route path="active" element={<ActiveDelivery />} />
          <Route path="assigned" element={<AssignedOrders />} />
          <Route path="history" element={<DeliveryHistory />} />
          <Route path="earnings" element={<Earnings />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="dashboard" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
