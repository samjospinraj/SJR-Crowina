"use strict";

import React, { useState } from "react";

export default function ExpensesBudgets() {
  const [budgets, setBudgets] = useState([
    {
      dept: "Logistics & Fleet Operations",
      spent: "₹6.80 L",
      budget: "₹8.00 L",
      pct: 85,
      lead: "Alex Mercer / Ops",
      status: "On Track",
    },
    {
      dept: "Cloud & Infrastructure (AWS + CDN)",
      spent: "₹2.40 L",
      budget: "₹3.00 L",
      pct: 80,
      lead: "DevOps Team",
      status: "On Track",
    },
    {
      dept: "Paid Marketing & Influencer Ads",
      spent: "₹4.85 L",
      budget: "₹5.00 L",
      pct: 97,
      lead: "Growth Director",
      status: "Near Cap (97%)",
    },
    {
      dept: "Customer Support & Call Center",
      spent: "₹1.80 L",
      budget: "₹2.20 L",
      pct: 81,
      lead: "Elena Rostova",
      status: "On Track",
    },
    {
      dept: "Corporate Legal & Compliance",
      spent: "₹0.90 L",
      budget: "₹1.50 L",
      pct: 60,
      lead: "Legal Counsel",
      status: "Under Budget",
    },
  ]);

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Departmental Budgets & OPEX Control
          </h1>
          <p className="text-xs text-slate-500">
            Real-time departmental burn-rate tracking against approved quarterly allocations
          </p>
        </div>

        <button
          type="button"
          onClick={() => alert("Request Departmental Budget Increase Modal")}
          className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-indigo-700 transition"
        >
          <span>+ Request Budget Increase</span>
        </button>
      </div>

      <div className="space-y-4">
        {budgets.map((b) => (
          <div
            key={b.dept}
            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 transition hover:shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">{b.dept}</h3>
                <p className="text-xs text-slate-400 mt-0.5">Budget Lead: {b.lead}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-500">
                  Allocated: <strong className="text-slate-900">{b.budget}</strong>
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    b.status.includes("Near")
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {b.status}
                </span>
              </div>
            </div>

            {/* Burn Progress */}
            <div>
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-slate-600">Actual Spend YTD</span>
                <span className="font-black text-slate-900">
                  {b.spent} ({b.pct}% of allocation)
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    b.pct > 90 ? "bg-amber-500" : "bg-emerald-600"
                  }`}
                  style={{ width: `${b.pct}%` }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
