"use strict";

import React, { useState } from "react";
import { Link } from "react-router-dom";

export default function SupportTopbar({
  onToggleSidebar,
  agentStatus,
  onStatusChange,
}) {
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const statuses = [
    { id: "online", label: "Available (Taking Chats)", color: "bg-emerald-500", text: "text-emerald-700", bg: "bg-emerald-50 border-emerald-200" },
    { id: "busy", label: "In Call / Busy", color: "bg-amber-500", text: "text-amber-700", bg: "bg-amber-50 border-amber-200" },
    { id: "away", label: "Away / Tea Break", color: "bg-blue-500", text: "text-blue-700", bg: "bg-blue-50 border-blue-200" },
    { id: "offline", label: "Offline", color: "bg-slate-400", text: "text-slate-700", bg: "bg-slate-100 border-slate-300" },
  ];

  const currentStatus = statuses.find((s) => s.id === agentStatus) || statuses[0];

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-md sm:px-6">
      {/* Left: Hamburger & Title */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle support sidebar"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition hover:bg-slate-100 lg:hidden"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-950 via-slate-900 to-blue-950 text-indigo-400 font-bold shadow-sm">
            🎧
          </span>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">Customer Support Desk</h1>
            <p className="hidden text-xs text-slate-500 sm:block">SJR 24x7 Helpdesk & Concierge Care</p>
          </div>
        </div>
      </div>

      {/* Middle: Agent Status */}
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
          <div className="absolute left-1/2 mt-2 w-52 -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ring-1 ring-black/5 animate-seller-pop-in z-50">
            <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Agent Presence State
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
                  agentStatus === s.id ? "bg-slate-100 text-slate-900 font-semibold" : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                <span className={`h-2.5 w-2.5 rounded-full ${s.color}`} />
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right: SLA indicator, Portals Hub, Notifications, Profile */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* SLA Ticker */}
        <div className="hidden items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 border border-emerald-200 md:flex">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>SLA: 99.4% Met</span>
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
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
          >
            <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
              5
            </span>
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl ring-1 ring-black/5 animate-seller-pop-in z-50">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-bold text-slate-900">Support Escalations</span>
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-800">
                  2 SLA Warnings
                </span>
              </div>
              <div className="mt-2 space-y-2 text-xs">
                <div className="rounded-xl bg-rose-50/70 p-2 text-rose-900">
                  <p className="font-semibold">⚠️ Ticket #TCK-4091 SLA at risk</p>
                  <p className="text-[11px] text-rose-700">VIP Buyer refund dispute • 4 mins left</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2 text-slate-700">
                  <p className="font-semibold">💬 Live WhatsApp Chat Queue (+3)</p>
                  <p className="text-[11px] text-slate-500">Wait time: 38 seconds</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Support Specialist Avatar */}
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 py-1 pl-1 pr-2.5">
          <img
            src="https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100&h=100&fit=crop&crop=faces"
            alt="Elena Rostova"
            className="h-7 w-7 rounded-lg object-cover ring-1 ring-indigo-500"
          />
          <div className="hidden text-left xl:block">
            <p className="text-xs font-semibold text-slate-900 leading-none">Elena R.</p>
            <p className="text-[10px] text-indigo-600 font-medium">Senior Specialist</p>
          </div>
        </div>
      </div>
    </header>
  );
}
