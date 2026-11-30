"use strict";

import React, { useState } from "react";
import { Link } from "react-router-dom";

export default function MarketingTopbar({
  onToggleSidebar,
  dateRange = "Last 30 Days",
  onRangeChange,
  onLaunchCampaign,
}) {
  const [showRangeMenu, setShowRangeMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const ranges = [
    "Today",
    "Last 7 Days",
    "Last 30 Days",
    "This Quarter (Q3)",
    "Year to Date (2026)",
  ];

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-md sm:px-6">
      {/* Left: Hamburger & Title */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle marketing sidebar"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition hover:bg-slate-100 lg:hidden"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-purple-800 to-indigo-950 text-purple-300 font-bold shadow-sm">
            🚀
          </span>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">Growth & Marketing Engine</h1>
            <p className="hidden text-xs text-slate-500 sm:block">SJR Omnichannel Campaigns, ROAS & Retention</p>
          </div>
        </div>
      </div>

      {/* Middle: Date Range Picker */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowRangeMenu(!showRangeMenu)}
          className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-800 shadow-xs transition hover:bg-slate-100"
        >
          <span className="h-2 w-2 rounded-full bg-purple-600 animate-pulse" />
          <span className="hidden sm:inline font-bold">{dateRange}</span>
          <span className="sm:hidden font-bold">30 Days</span>
          <svg className="h-3.5 w-3.5 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {showRangeMenu && (
          <div className="absolute left-1/2 mt-2 w-56 -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ring-1 ring-black/5 animate-seller-pop-in z-50">
            <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Select Performance Window
            </div>
            {ranges.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  onRangeChange?.(r);
                  setShowRangeMenu(false);
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                <span>{r}</span>
                {dateRange === r && <span className="text-purple-600 font-bold">✓</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right: Quick Launch, Portals, Notifications, Avatar */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Launch Campaign */}
        <button
          type="button"
          onClick={onLaunchCampaign}
          className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-purple-700 transition active:scale-95"
        >
          <span className="text-sm">✨</span>
          <span className="hidden md:inline">Create Campaign</span>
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
            <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-purple-600 text-[10px] font-bold text-white">
              3
            </span>
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl ring-1 ring-black/5 animate-seller-pop-in z-50">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-bold text-slate-900">Growth Alerts</span>
                <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-purple-800">
                  ROAS High (4.85x)
                </span>
              </div>
              <div className="mt-2 space-y-2 text-xs">
                <div className="rounded-xl bg-purple-50/70 p-2 text-purple-950">
                  <p className="font-semibold">🔥 Diwali Royal Velvet Campaign</p>
                  <p className="text-[11px] text-purple-700">Surged to 5.4x ROAS on Instagram Reels</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2 text-slate-700">
                  <p className="font-semibold">🎟️ Coupon 'CROWNIA20' Trending</p>
                  <p className="text-[11px] text-slate-500">420 redemptions in past 24 hours</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Growth Lead Avatar */}
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 py-1 pl-1 pr-2.5">
          <img
            src="https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&h=100&fit=crop&crop=faces"
            alt="Clara Vane"
            className="h-7 w-7 rounded-lg object-cover ring-1 ring-purple-500"
          />
          <div className="hidden text-left xl:block">
            <p className="text-xs font-semibold text-slate-900 leading-none">Clara V.</p>
            <p className="text-[10px] text-purple-600 font-medium">Head of Growth</p>
          </div>
        </div>
      </div>
    </header>
  );
}
