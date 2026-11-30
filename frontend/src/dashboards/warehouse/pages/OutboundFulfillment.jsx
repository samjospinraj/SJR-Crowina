"use strict";

import React, { useState } from "react";

export default function OutboundFulfillment() {
  const [waves, setWaves] = useState([
    {
      waveId: "WAVE-04",
      zone: "Central Hub • Zone A & B",
      courier: "Delhivery Air Express",
      cutoffTime: "Today • 06:00 PM",
      totalOrders: 142,
      packed: 118,
      status: "Picking in Progress",
      assignedPickers: ["Ramesh (Cart 02)", "Suresh (Cart 05)", "Deepa (Cart 08)"],
    },
    {
      waveId: "WAVE-05",
      zone: "Same-Day Hyperlocal (Bangalore Central)",
      courier: "SJR In-House Fleet",
      cutoffTime: "Today • 08:30 PM",
      totalOrders: 64,
      packed: 42,
      status: "Staging Ready",
      assignedPickers: ["Alex M.", "Vijay K."],
    },
    {
      waveId: "WAVE-06",
      zone: "Interstate Heavy & Furniture",
      courier: "BlueDart Surface Ground",
      cutoffTime: "Tomorrow • 10:00 AM",
      totalOrders: 28,
      packed: 0,
      status: "Queued",
      assignedPickers: ["Pending Assignment"],
    },
  ]);

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Outbound Wave Picking & Fulfillment
          </h1>
          <p className="text-xs text-slate-500">
            Batch wave optimization, picker routing algorithms, and carrier dispatch staging
          </p>
        </div>

        <button
          type="button"
          onClick={() => alert("Generate New Wave Picking List")}
          className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 transition"
        >
          <span>⚡ Release Next Wave</span>
        </button>
      </div>

      <div className="space-y-4">
        {waves.map((w) => {
          const progress = Math.round((w.packed / w.totalOrders) * 100);

          return (
            <div
              key={w.waveId}
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 transition hover:shadow-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-sm font-extrabold text-slate-900">
                    {w.waveId}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {w.zone}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-rose-600">Cutoff: {w.cutoffTime}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      w.status === "Staging Ready"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-indigo-100 text-indigo-800"
                    }`}
                  >
                    {w.status}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between text-xs">
                <div>
                  <span className="text-slate-400">Carrier Partner:</span>{" "}
                  <strong className="text-slate-900">{w.courier}</strong>
                </div>
                <div>
                  <span className="text-slate-400">Assigned Pickers:</span>{" "}
                  <span className="font-semibold text-slate-700">{w.assignedPickers.join(", ")}</span>
                </div>
              </div>

              {/* Progress */}
              <div className="rounded-2xl bg-slate-50 p-4">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-slate-600">Packing & Label Staging</span>
                  <span className="font-bold text-slate-900">
                    {w.packed} / {w.totalOrders} Orders Packed ({progress}%)
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => alert(`Printing Shipping Labels for ${w.waveId}`)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Print Batch Labels (AWB)
                </button>
                <button
                  type="button"
                  onClick={() => alert(`Handover manifest generated for ${w.courier}`)}
                  className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  Dispatch to Carrier Bay
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
