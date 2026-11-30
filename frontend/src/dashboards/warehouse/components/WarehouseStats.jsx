"use strict";

import React from "react";

export default function WarehouseStats({ stats }) {
  const defaultStats = [
    {
      id: "valuation",
      label: "Total Inventory Value",
      value: "₹4.82 Cr",
      change: "+6.4%",
      changeType: "up",
      note: "Asset valuation",
      icon: "💎",
      accent: "border-indigo-200",
      gradient: "from-indigo-500/10 via-indigo-500/5 to-transparent",
      badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-200",
    },
    {
      id: "skus",
      label: "Active Catalog SKUs",
      value: "3,412",
      subvalue: "SKUs",
      change: "+128 new",
      changeType: "up",
      note: "Across 14 categories",
      icon: "🏷️",
      accent: "border-slate-200",
      gradient: "from-slate-500/10 via-slate-500/5 to-transparent",
      badgeColor: "bg-slate-50 text-slate-700 border-slate-200",
    },
    {
      id: "capacity",
      label: "Storage Space Filled",
      value: "84.6%",
      subvalue: "1,692 bays",
      change: "+3.2%",
      changeType: "up",
      note: "Central Hub",
      icon: "📦",
      accent: "border-amber-200",
      gradient: "from-amber-500/10 via-amber-500/5 to-transparent",
      badgeColor: "bg-amber-50 text-amber-800 border-amber-200",
    },
    {
      id: "dispatchRate",
      label: "Pick & Pack Velocity",
      value: "142 /hr",
      change: "+18%",
      changeType: "up",
      note: "Above shift target",
      icon: "⚡",
      accent: "border-emerald-200",
      gradient: "from-emerald-500/10 via-emerald-500/5 to-transparent",
      badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
  ];

  const items = stats || defaultStats;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((stat) => (
        <div
          key={stat.id}
          className={`relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${stat.accent}`}
        >
          <div className={`absolute -right-4 -top-4 h-24 w-24 rounded-full bg-gradient-to-br ${stat.gradient} blur-xl pointer-events-none`} />

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {stat.label}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-lg shadow-2xs">
              {stat.icon}
            </span>
          </div>

          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {stat.value}
            </span>
            {stat.subvalue && (
              <span className="text-xs font-semibold text-slate-400">
                {stat.subvalue}
              </span>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-bold ${stat.badgeColor}`}
            >
              {stat.change}
            </span>
            <span className="text-slate-500 font-medium">{stat.note}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
