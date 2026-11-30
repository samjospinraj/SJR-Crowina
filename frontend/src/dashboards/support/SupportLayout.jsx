"use strict";

import React, { useState } from "react";
import { Outlet } from "react-router-dom";
import SupportSidebar from "./components/SupportSidebar";
import SupportTopbar from "./components/SupportTopbar";

export default function SupportLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [agentStatus, setAgentStatus] = useState("online");

  return (
    <div className="flex min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
      {/* Sidebar Navigation */}
      <SupportSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        openTicketCount={12}
        complaintCount={3}
      />

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <SupportTopbar
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          agentStatus={agentStatus}
          onStatusChange={setAgentStatus}
        />

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet context={{ agentStatus, setAgentStatus }} />
          </div>
        </main>
      </div>
    </div>
  );
}
