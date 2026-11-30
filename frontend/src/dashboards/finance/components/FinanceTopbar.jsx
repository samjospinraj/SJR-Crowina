"use strict";

import React, { useState } from "react";
import { Link } from "react-router-dom";

export default function FinanceTopbar({
  onToggleSidebar,
  fiscalPeriod = "FY 2026-27 (Q3)",
  onPeriodChange,
}) {
  const [showPeriodMenu, setShowPeriodMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [currency, setCurrency] = useState("INR");

  const periods = [
    "This Month (November 2026)",
    "Last Month (October 2026)",
    "Q3 FY 2026-27 (Oct - Dec)",
    "Annual FY 2026-27",
  ];

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-md sm:px-6">
      {/* Left: Hamburger & Title */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle finance sidebar"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition hover:bg-slate-100 lg:hidden"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-800 to-teal-950 text-emerald-300 font-bold shadow-sm">
            💹
          </span>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">Finance & Accounting Suite</h1>
            <p className="hidden text-xs text-slate-500 sm:block">SJR Escrow, Ledger & Treasury Management</p>
          </div>
        </div>
      </div>

      {/* Middle: Fiscal Period Picker */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowPeriodMenu(!showPeriodMenu)}
          className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-800 shadow-xs transition hover:bg-slate-100"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="hidden sm:inline font-bold">{fiscalPeriod}</span>
          <span className="sm:hidden font-bold">Q3 2026</span>
          <svg className="h-3.5 w-3.5 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {showPeriodMenu && (
          <div className="absolute left-1/2 mt-2 w-64 -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ring-1 ring-black/5 animate-seller-pop-in z-50">
            <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Select Accounting Period
            </div>
            {periods.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  onPeriodChange?.(p);
                  setShowPeriodMenu(false);
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                <span>{p}</span>
                {fiscalPeriod === p && <span className="text-emerald-600 font-bold">✓</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right: Currency Toggle, Portals Hub, Notifications, User */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Currency Toggle */}
        <div className="hidden items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold md:flex">
          <button
            type="button"
            onClick={() => setCurrency("INR")}
            className={`rounded-lg px-2 py-1 transition ${
              currency === "INR" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
            }`}
          >
            ₹ INR
          </button>
          <button
            type="button"
            onClick={() => setCurrency("USD")}
            className={`rounded-lg px-2 py-1 transition ${
              currency === "USD" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
            }`}
          >
            $ USD
          </button>
        </div>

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
            <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white">
              2
            </span>
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl ring-1 ring-black/5 animate-seller-pop-in z-50">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-bold text-slate-900">Treasury Alerts</span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                  Settlements Ready
                </span>
              </div>
              <div className="mt-2 space-y-2 text-xs">
                <div className="rounded-xl bg-emerald-50/70 p-2 text-emerald-950">
                  <p className="font-semibold">💰 Batch T+2 Merchant Payouts (₹14.2L)</p>
                  <p className="text-[11px] text-emerald-800">42 sellers queued for release at 05:00 PM</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2 text-slate-700">
                  <p className="font-semibold">📋 GSTR-1 Reconciliation Ready</p>
                  <p className="text-[11px] text-slate-500">October invoice ledger auto-verified</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* CFO Avatar */}
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 py-1 pl-1 pr-2.5">
          <img
            src="https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=100&h=100&fit=crop&crop=faces"
            alt="Nathaniel Drake"
            className="h-7 w-7 rounded-lg object-cover ring-1 ring-emerald-500"
          />
          <div className="hidden text-left xl:block">
            <p className="text-xs font-semibold text-slate-900 leading-none">Nathaniel D.</p>
            <p className="text-[10px] text-emerald-600 font-medium">Head of Treasury</p>
          </div>
        </div>
      </div>
    </header>
  );
}
