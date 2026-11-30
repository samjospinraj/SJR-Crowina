"use strict";

import { Suspense, lazy } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import WarehouseLayout from "../dashboards/warehouse/WarehouseLayout";

const WarehouseDashboard = lazy(() => import("../dashboards/warehouse/pages/WarehouseDashboard"));
const InventoryList = lazy(() => import("../dashboards/warehouse/pages/InventoryList"));
const InboundShipments = lazy(() => import("../dashboards/warehouse/pages/InboundShipments"));
const OutboundFulfillment = lazy(() => import("../dashboards/warehouse/pages/OutboundFulfillment"));
const StockTransfers = lazy(() => import("../dashboards/warehouse/pages/StockTransfers"));
const WarehouseZones = lazy(() => import("../dashboards/warehouse/pages/WarehouseZones"));

function WarehouseFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-amber-500 border-t-transparent" />
        <p className="text-xs font-semibold text-slate-500">Loading warehouse management system…</p>
      </div>
    </div>
  );
}

export default function WarehouseRoutes() {
  return (
    <Suspense fallback={<WarehouseFallback />}>
      <Routes>
        <Route element={<WarehouseLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<WarehouseDashboard />} />
          <Route path="inventory" element={<InventoryList />} />
          <Route path="inbound" element={<InboundShipments />} />
          <Route path="outbound" element={<OutboundFulfillment />} />
          <Route path="transfers" element={<StockTransfers />} />
          <Route path="zones" element={<WarehouseZones />} />
          <Route path="*" element={<Navigate to="dashboard" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
