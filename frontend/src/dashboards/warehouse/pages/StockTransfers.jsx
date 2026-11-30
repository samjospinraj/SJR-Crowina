"use strict";

import React, { useState } from "react";

export default function StockTransfers() {
  const [transfers, setTransfers] = useState([
    {
      transferId: "TRF-209",
      origin: "SJR Central Mega Hub (Indiranagar)",
      destination: "West Coast DC (Bhiwandi, Mumbai)",
      carrier: "SJR Inter-Hub Freight Logistics",
      truck: "KA-01-TR-9041",
      totalItems: 850,
      value: "₹34.2 Lakhs",
      dispatchedAt: "Nov 07 • 10:00 PM",
      status: "In Transit on Highway NH-48",
      eta: "Today • 04:00 PM",
    },
    {
      transferId: "TRF-212",
      origin: "North Fulfilment Center (Gurugram)",
      destination: "SJR Central Mega Hub (Indiranagar)",
      carrier: "BlueDart Express Air Freight",
      truck: "Flight BD-612",
      totalItems: 140,
      value: "₹18.9 Lakhs",
      dispatchedAt: "Nov 08 • 06:00 AM",
      status: "Arrived at Bangalore Airport",
      eta: "Today • 01:30 PM",
    },
  ]);

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Inter-Warehouse Stock Transfers
          </h1>
          <p className="text-xs text-slate-500">
            Balancing inventory between regional hubs and fulfillment centers
          </p>
        </div>

        <button
          type="button"
          onClick={() => alert("Create Inter-Hub Transfer Request")}
          className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 transition"
        >
          <span>+ Create Stock Transfer</span>
        </button>
      </div>

      <div className="space-y-4">
        {transfers.map((t) => (
          <div
            key={t.transferId}
            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 transition hover:shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-sm font-extrabold text-slate-900">
                  {t.transferId}
                </span>
                <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">
                  {t.status}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-slate-400">Inventory Valuation</span>
                <p className="text-sm font-black text-slate-900">{t.value}</p>
              </div>
            </div>

            {/* Origin to Destination Route */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 rounded-2xl bg-slate-50 p-4 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400">Origin Facility</span>
                <p className="font-bold text-slate-900 mt-0.5">{t.origin}</p>
                <p className="text-[11px] text-slate-500">Dispatched: {t.dispatchedAt}</p>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400">Destination Facility</span>
                <p className="font-bold text-slate-900 mt-0.5">{t.destination}</p>
                <p className="text-[11px] text-indigo-600 font-semibold">ETA: {t.eta}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between text-xs pt-1">
              <div className="space-x-3 text-slate-600">
                <span>Vehicle: <strong className="text-slate-900">{t.truck}</strong></span>
                <span>•</span>
                <span>Items: <strong className="text-slate-900">{t.totalItems} Units</strong></span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => alert(`Tracking GPS for ${t.transferId}`)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-bold text-indigo-600 hover:bg-slate-50"
                >
                  Live GPS
                </button>
                <button
                  type="button"
                  onClick={() => alert(`Transfer ${t.transferId} received and signed off!`)}
                  className="rounded-xl bg-slate-900 px-4 py-1.5 font-bold text-white hover:bg-slate-800"
                >
                  Acknowledge Receipt
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
