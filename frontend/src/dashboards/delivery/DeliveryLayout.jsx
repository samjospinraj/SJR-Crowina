"use strict";

import React, { useState } from "react";
import { Outlet } from "react-router-dom";
import DeliverySidebar from "./components/DeliverySidebar";
import DeliveryTopbar from "./components/DeliveryTopbar";

export default function DeliveryLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [driverStatus, setDriverStatus] = useState("online");

  return (
    <div className="flex min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
      {/* Sidebar Navigation */}
      <DeliverySidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeCount={1}
        assignedCount={4}
      />

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <DeliveryTopbar
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          driverStatus={driverStatus}
          onStatusChange={setDriverStatus}
          activeCount={1}
        />

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet context={{ driverStatus, setDriverStatus }} />
          </div>
        </main>
      </div>
    </div>
  );
}
