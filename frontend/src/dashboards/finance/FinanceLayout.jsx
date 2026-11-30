"use strict";

import React, { useState } from "react";
import { Outlet } from "react-router-dom";
import FinanceSidebar from "./components/FinanceSidebar";
import FinanceTopbar from "./components/FinanceTopbar";

export default function FinanceLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [fiscalPeriod, setFiscalPeriod] = useState("FY 2026-27 (Q3)");

  return (
    <div className="flex min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
      {/* Sidebar Navigation */}
      <FinanceSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        invoicesDue={6}
      />

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <FinanceTopbar
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          fiscalPeriod={fiscalPeriod}
          onPeriodChange={setFiscalPeriod}
        />

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet context={{ fiscalPeriod, setFiscalPeriod }} />
          </div>
        </main>
      </div>
    </div>
  );
}
