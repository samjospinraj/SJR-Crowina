"use strict";

import React from "react";

export default function DeliveryStats({ stats }) {
  const defaultStats = [
    {
      id: "earnings",
      label: "Today's Earnings",
      value: "₹2,840",
      change: "+18.4%",
      changeType: "up",
      note: "vs yesterday",
      icon: "💰",
      gradient: "from-amber-500/10 via-amber-500/5 to-transparent",
      accent: "border-amber-200 text-amber-900",
      badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
    {
      id: "deliveries",
      label: "Completed Drops",
      value: "14",
      subvalue: "/ 16 assigned",
      change: "87.5%",
      changeType: "up",
      note: "Completion rate",
      icon: "📦",
      gradient: "from-indigo-500/10 via-indigo-500/5 to-transparent",
      accent: "border-indigo-200 text-indigo-900",
      badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-200",
    },
    {
      id: "ontime",
      label: "On-Time Dispatch",
      value: "98.2%",
      change: "+2.1%",
      changeType: "up",
      note: "SLA compliance",
      icon: "⚡",
      gradient: "from-emerald-500/10 via-emerald-500/5 to-transparent",
      accent: "border-emerald-200 text-emerald-900",
      badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
    {
      id: "avgtime",
      label: "Avg. Drop Duration",
      value: "21m",
      change: "-3 mins",
      changeType: "up",
      note: "Faster than target",
      icon: "⏱️",
      gradient: "from-blue-500/10 via-blue-500/5 to-transparent",
      accent: "border-blue-200 text-blue-900",
      badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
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
              {stat.changeType === "up" ? "↑" : "↓"} {stat.change}
            </span>
            <span className="text-slate-500 font-medium">{stat.note}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
