"use strict";

import { Suspense, lazy } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import FinanceLayout from "../dashboards/finance/FinanceLayout";

const FinanceDashboard = lazy(() => import("../dashboards/finance/pages/FinanceDashboard"));
const TransactionsLedger = lazy(() => import("../dashboards/finance/pages/TransactionsLedger"));
const Invoices = lazy(() => import("../dashboards/finance/pages/Invoices"));
const SellerPayouts = lazy(() => import("../dashboards/finance/pages/SellerPayouts"));
const TaxCompliance = lazy(() => import("../dashboards/finance/pages/TaxCompliance"));
const ExpensesBudgets = lazy(() => import("../dashboards/finance/pages/ExpensesBudgets"));

function FinanceFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-emerald-600 border-t-transparent" />
        <p className="text-xs font-semibold text-slate-500">Loading financial suite…</p>
      </div>
    </div>
  );
}

export default function FinanceRoutes() {
  return (
    <Suspense fallback={<FinanceFallback />}>
      <Routes>
        <Route element={<FinanceLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<FinanceDashboard />} />
          <Route path="transactions" element={<TransactionsLedger />} />
          <Route path="invoices" element={<Invoices />} />
          <Route path="payouts" element={<SellerPayouts />} />
          <Route path="tax" element={<TaxCompliance />} />
          <Route path="expenses" element={<ExpensesBudgets />} />
          <Route path="*" element={<Navigate to="dashboard" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
