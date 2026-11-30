"use strict";

import React, { useState } from "react";
import { Outlet } from "react-router-dom";
import WarehouseSidebar from "./components/WarehouseSidebar";
import WarehouseTopbar from "./components/WarehouseTopbar";
import BarcodeScannerModal from "./components/BarcodeScannerModal";

export default function WarehouseLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [facility, setFacility] = useState("SJR Central Mega Hub (Indiranagar)");
  const [scannerOpen, setScannerOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
      {/* Sidebar Navigation */}
      <WarehouseSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        lowStockCount={4}
        inboundDocks={2}
      />

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <WarehouseTopbar
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          currentFacility={facility}
          onFacilityChange={setFacility}
          onOpenScanner={() => setScannerOpen(true)}
        />

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet context={{ facility, setFacility, onOpenScanner: () => setScannerOpen(true) }} />
          </div>
        </main>
      </div>

      {/* Barcode Scanner Modal */}
      <BarcodeScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
}
