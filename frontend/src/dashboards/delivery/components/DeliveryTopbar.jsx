"use strict";

import React, { useState } from "react";
import { Link } from "react-router-dom";

export default function DeliveryTopbar({
  onToggleSidebar,
  driverStatus,
  onStatusChange,
  activeCount = 1,
}) {
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const statuses = [
    { id: "online", label: "Online (Ready)", color: "bg-emerald-500", text: "text-emerald-700", bg: "bg-emerald-50 border-emerald-200" },
    { id: "busy", label: "On Delivery", color: "bg-amber-500", text: "text-amber-700", bg: "bg-amber-50 border-amber-200" },
    { id: "break", label: "On Break", color: "bg-blue-500", text: "text-blue-700", bg: "bg-blue-50 border-blue-200" },
    { id: "offline", label: "Offline", color: "bg-slate-400", text: "text-slate-700", bg: "bg-slate-100 border-slate-300" },
  ];

  const currentStatus = statuses.find((s) => s.id === driverStatus) || statuses[0];

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-md sm:px-6">
      {/* Left: Mobile hamburger & title */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle delivery sidebar"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition hover:bg-slate-100 lg:hidden"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-seller-navy to-indigo-900 text-seller-gold font-bold shadow-sm">
            🚚
          </span>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">Delivery Portal</h1>
            <p className="hidden text-xs text-slate-500 sm:block">SJR Logistics & Fleet Network</p>
          </div>
        </div>
      </div>

      {/* Middle: Driver Status Switcher */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowStatusMenu(!showStatusMenu)}
          className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-xs transition hover:shadow-sm ${currentStatus.bg} ${currentStatus.text}`}
        >
          <span className={`h-2.5 w-2.5 rounded-full ${currentStatus.color} animate-pulse`} />
          <span className="capitalize">{currentStatus.label}</span>
          <svg className="h-3.5 w-3.5 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {showStatusMenu && (
          <div className="absolute left-1/2 mt-2 w-48 -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ring-1 ring-black/5 animate-seller-pop-in z-50">
            <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Set Shift Status
            </div>
            {statuses.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  onStatusChange(s.id);
                  setShowStatusMenu(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition ${
                  driverStatus === s.id ? "bg-slate-100 text-slate-900 font-semibold" : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                <span className={`h-2.5 w-2.5 rounded-full ${s.color}`} />
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right: Telemetry, Hub link, Notifications & Profile */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Device telemetry (battery & GPS) */}
        <div className="hidden items-center gap-2 rounded-lg bg-slate-100/80 px-2.5 py-1 text-xs text-slate-600 md:flex">
          <span className="flex items-center gap-1 font-medium text-emerald-600">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" /> GPS Strong
          </span>
          <span className="text-slate-300">|</span>
          <span className="flex items-center gap-1 text-slate-600">🔋 88%</span>
        </div>

        {/* Portal Switcher Button */}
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
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-xs">
              3
            </span>
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl ring-1 ring-black/5 animate-seller-pop-in z-50">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-bold text-slate-900">Delivery Alerts</span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                  Live Dispatch
                </span>
              </div>
              <div className="mt-2 space-y-2 text-xs">
                <div className="rounded-xl bg-indigo-50/70 p-2 text-indigo-900">
                  <p className="font-semibold">⚡ New Pickup Assigned #ORD-8942</p>
                  <p className="text-[11px] text-indigo-700">Hub Indiranagar • ETA 14 mins</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2 text-slate-700">
                  <p className="font-semibold">💰 Surge bonus active (+₹40/drop)</p>
                  <p className="text-[11px] text-slate-500">Valid till 9:00 PM in Central Zone</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Rider Avatar Chip */}
        <Link
          to="/delivery/profile"
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 py-1 pl-1 pr-2.5 transition hover:bg-slate-100"
        >
          <img
            src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces"
            alt="Alex Mercer"
            className="h-7 w-7 rounded-lg object-cover ring-1 ring-emerald-500"
          />
          <div className="hidden text-left xl:block">
            <p className="text-xs font-semibold text-slate-900 leading-none">Alex M.</p>
            <p className="text-[10px] text-emerald-600 font-medium">★ 4.92</p>
          </div>
        </Link>
      </div>
    </header>
  );
}
