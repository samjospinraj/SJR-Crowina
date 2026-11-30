"use strict";

import React, { useState } from "react";
import { Link } from "react-router-dom";

export default function WarehouseTopbar({
  onToggleSidebar,
  currentFacility = "SJR Central Mega Hub (Indiranagar)",
  onFacilityChange,
  onOpenScanner,
}) {
  const [showFacilityMenu, setShowFacilityMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const facilities = [
    { id: "blr-central", name: "SJR Central Mega Hub (Indiranagar)", capacity: "84% Utilized", status: "Active" },
    { id: "mum-west", name: "West Coast DC (Bhiwandi, Mumbai)", capacity: "68% Utilized", status: "Active" },
    { id: "del-north", name: "North Fulfilment Center (Gurugram)", capacity: "91% Near Full", status: "Active" },
  ];

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-md sm:px-6">
      {/* Left: Hamburger & Title */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle warehouse sidebar"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition hover:bg-slate-100 lg:hidden"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-600 to-amber-900 text-white font-bold shadow-sm">
            🏭
          </span>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">Warehouse & Inventory Hub</h1>
            <p className="hidden text-xs text-slate-500 sm:block">SJR Automated Fulfillment & Inventory WMS</p>
          </div>
        </div>
      </div>

      {/* Middle: Facility Switcher */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowFacilityMenu(!showFacilityMenu)}
          className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-800 shadow-xs transition hover:bg-slate-100"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="hidden sm:inline font-bold">{currentFacility}</span>
          <span className="sm:hidden font-bold">Central Hub</span>
          <svg className="h-3.5 w-3.5 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {showFacilityMenu && (
          <div className="absolute left-1/2 mt-2 w-72 -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ring-1 ring-black/5 animate-seller-pop-in z-50">
            <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Select Warehouse Facility
            </div>
            {facilities.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  onFacilityChange?.(f.name);
                  setShowFacilityMenu(false);
                }}
                className="flex w-full flex-col items-start rounded-xl px-2.5 py-2 text-xs transition hover:bg-slate-50"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-bold text-slate-900">{f.name}</span>
                  <span className="text-[10px] text-emerald-600 font-bold">{f.status}</span>
                </div>
                <span className="text-[11px] text-slate-400 mt-0.5">{f.capacity}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right: Barcode scanner trigger, Hub, Notifications, User */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Optical Scanner Button */}
        <button
          type="button"
          onClick={onOpenScanner}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 transition active:scale-95"
        >
          <svg className="h-4 w-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
          </svg>
          <span className="hidden md:inline">Scan SKU Barcode</span>
        </button>

        {/* Portals Link */}
        <Link
          to="/dashboards"
          title="Switch Portal Hub"
          className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
        >
          <svg className="h-3.5 w-3.5 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
          </svg>
          Portals
        </Link>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowNotifications(!showNotifications)}
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
          >
            <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold text-white">
              4
            </span>
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl ring-1 ring-black/5 animate-seller-pop-in z-50">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-bold text-slate-900">Inventory Warnings</span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  4 Low Stock SKUs
                </span>
              </div>
              <div className="mt-2 space-y-2 text-xs">
                <div className="rounded-xl bg-amber-50/70 p-2 text-amber-950">
                  <p className="font-semibold">⚠️ SKU-CRW-104 (Velvet Blazer)</p>
                  <p className="text-[11px] text-amber-800">Only 3 units left in Bin A-14 • Reorder triggered</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2 text-slate-700">
                  <p className="font-semibold">🚚 Inbound PO #9822 arrived Dock 2</p>
                  <p className="text-[11px] text-slate-500">120 units from Milan Luxury Suppliers</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Manager Avatar */}
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 py-1 pl-1 pr-2.5">
          <img
            src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=faces"
            alt="Vikram Singh"
            className="h-7 w-7 rounded-lg object-cover ring-1 ring-amber-500"
          />
          <div className="hidden text-left xl:block">
            <p className="text-xs font-semibold text-slate-900 leading-none">Vikram S.</p>
            <p className="text-[10px] text-amber-600 font-medium">Warehouse Director</p>
          </div>
        </div>
      </div>
    </header>
  );
}
