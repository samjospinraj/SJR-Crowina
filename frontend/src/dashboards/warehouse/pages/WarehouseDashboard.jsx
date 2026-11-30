"use strict";

import React from "react";
import { Link, useOutletContext } from "react-router-dom";
import WarehouseStats from "../components/WarehouseStats";

export default function WarehouseDashboard() {
  const { facility, onOpenScanner } = useOutletContext() || {};

  const lowStockItems = [
    {
      sku: "SKU-CRW-104",
      name: "Velvet Evening Blazer (Black / 42)",
      currentStock: 3,
      threshold: 20,
      location: "Aisle A • Rack 03",
      supplier: "Milan Crafters Ltd",
    },
    {
      sku: "SKU-CRW-312",
      name: "Cashmere Pashmina Shawl (Royal Navy)",
      currentStock: 5,
      threshold: 25,
      location: "Aisle C • Rack 01",
      supplier: "Kashmir Crownia Looms",
    },
    {
      sku: "SKU-CRW-540",
      name: "Rose Gold Crownia Chronograph Watch",
      currentStock: 2,
      threshold: 15,
      location: "Vault Zone • Safe 04",
      supplier: "Geneva Horology Corp",
    },
  ];

  return (
    <div className="space-y-6 animate-seller-fade-in">
      {/* Top Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-amber-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl">
        <div className="absolute right-0 top-0 -mt-10 -mr-10 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Automated WMS Online
              </span>
              <span className="text-xs text-slate-400">{facility || "Central Mega Hub"}</span>
            </div>
            <h1 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
              Warehouse Operations Command
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              1,692 active pallet locations • Wave 4 picking underway • 2 inbound delivery trucks at dock.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenScanner}
              className="inline-flex items-center gap-2 rounded-2xl bg-amber-400 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-md transition hover:bg-amber-300 active:scale-95"
            >
              <span>📷 Quick Barcode Scan</span>
            </button>

            <Link
              to="/warehouse/outbound"
              className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
            >
              📦 Wave Dispatch (142 orders)
            </Link>
          </div>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <WarehouseStats />

      {/* Two Column Ops: Inbound Docks & Outbound Wave */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Inbound Docks Status */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Inbound Unloading Docks</h2>
              <p className="text-xs text-slate-500">Live dock bay intake status</p>
            </div>
            <Link to="/warehouse/inbound" className="text-xs font-bold text-indigo-600 hover:text-indigo-800">
              Manage Docks →
            </Link>
          </div>

          <div className="space-y-3">
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-indigo-950">Dock 1: Delhivery Heavy Freight (40ft)</span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">Unloading 65%</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">PO #8920 • 450 units luxury textiles • Gate A</p>
              <div className="mt-2.5 h-1.5 w-full rounded-full bg-indigo-200">
                <div className="h-full rounded-full bg-indigo-600" style={{ width: "65%" }} />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900">Dock 2: Air Cargo Express (Van)</span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800">QC Intake</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">PO #8922 • 120 units perfume concentrates • Vault Ingestion</p>
              <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-200">
                <div className="h-full rounded-full bg-amber-500" style={{ width: "25%" }} />
              </div>
            </div>
          </div>
        </div>

        {/* Outbound Wave Fulfillment */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Outbound Wave Picking (Wave #04)</h2>
              <p className="text-xs text-slate-500">Pickers assigned to batch dispatch zones</p>
            </div>
            <Link to="/warehouse/outbound" className="text-xs font-bold text-indigo-600 hover:text-indigo-800">
              View Picking Manifest →
            </Link>
          </div>

          <div className="space-y-3">
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-950">Evening Courier Staging (Delhivery + BlueDart)</span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">84% Picked</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">118 of 142 packages packed & scanned into staging cages</p>
              <div className="mt-2.5 h-1.5 w-full rounded-full bg-emerald-200">
                <div className="h-full rounded-full bg-emerald-600" style={{ width: "84%" }} />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900">SJR Same-Day Fleet Staging (Indiranagar / Koramangala)</span>
                <span className="rounded-full bg-indigo-100 px-2 py-0.5 font-bold text-indigo-800">Ready for Handover</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">42 orders assigned to rider batch #09</p>
            </div>
          </div>
        </div>
      </div>

      {/* Critical Low Stock SKUs Table */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Critical Low Stock Reorder Triggers</h2>
            <p className="text-xs text-slate-500">Items below minimum safety stock reserve threshold</p>
          </div>
          <Link
            to="/warehouse/inventory"
            className="text-xs font-bold text-indigo-600 hover:text-indigo-800"
          >
            Full Inventory Catalog →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">SKU & Item Name</th>
                <th className="px-4 py-3">Current Count</th>
                <th className="px-4 py-3">Safety Threshold</th>
                <th className="px-4 py-3">Bin Location</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {lowStockItems.map((item) => (
                <tr key={item.sku} className="hover:bg-slate-50">
                  <td className="px-4 py-3.5">
                    <p className="font-mono font-bold text-slate-900">{item.sku}</p>
                    <p className="text-slate-800 font-semibold">{item.name}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="inline-block rounded-full bg-rose-100 border border-rose-200 px-2.5 py-0.5 font-black text-rose-700">
                      {item.currentStock} left
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-slate-500">
                    Min. {item.threshold} units
                  </td>
                  <td className="px-4 py-3.5 font-bold text-slate-800">
                    {item.location}
                  </td>
                  <td className="px-4 py-3.5 text-slate-600">
                    {item.supplier}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => alert(`Purchase Order created for ${item.sku}`)}
                      className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      Create PO
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
