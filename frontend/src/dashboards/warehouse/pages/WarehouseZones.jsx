"use strict";

import React, { useState } from "react";

export default function WarehouseZones() {
  const [selectedZone, setSelectedZone] = useState("zoneA");

  const zones = {
    zoneA: {
      name: "Zone A: Luxury Apparel & Silks",
      code: "Z-APP-01",
      aisles: "Aisles 01 – 06",
      racks: 72,
      bins: 864,
      occupancy: "82%",
      temp: "23°C",
      humidity: "48%",
      type: "Standard Ambient",
      description: "Dedicated to hung designer suits, silk sarees, cashmere stoles, and outerwear garments.",
      color: "from-indigo-500 to-indigo-700",
      accent: "border-indigo-300",
    },
    zoneB: {
      name: "Zone B: Fragrances & Cosmetics Vault",
      code: "Z-FRG-02",
      aisles: "Aisles 07 – 12",
      racks: 48,
      bins: 576,
      occupancy: "91%",
      temp: "19°C (Climate Controlled)",
      humidity: "42%",
      type: "Temperature Controlled",
      description: "Specialized cold-storage and fire-suppressed storage for perfumes, alcohol formulations, and organic serums.",
      color: "from-amber-500 to-amber-700",
      accent: "border-amber-300",
    },
    zoneC: {
      name: "Zone C: High-Value Jewelry Vault",
      code: "Z-JWL-VAULT",
      aisles: "Secure Vault Room 01",
      racks: 12,
      bins: 144,
      occupancy: "64%",
      temp: "21°C",
      humidity: "40%",
      type: "Biometric Dual-Key Safe",
      description: "Armored reinforced room with Class 3 CCTV, dual-biometric access for gold, diamonds, and chronographs.",
      color: "from-rose-500 to-rose-700",
      accent: "border-rose-300",
    },
    zoneD: {
      name: "Zone D: Footwear & Leathergoods",
      code: "Z-FTW-04",
      aisles: "Aisles 13 – 18",
      racks: 60,
      bins: 720,
      occupancy: "76%",
      temp: "22°C",
      humidity: "45%",
      type: "Standard Ambient",
      description: "Italian calfskin shoes, luxury leather luggage, handbags, and travel trunks.",
      color: "from-emerald-500 to-emerald-700",
      accent: "border-emerald-300",
    },
    zoneE: {
      name: "Zone E: Packing, QC & Courier Staging",
      code: "Z-STG-05",
      aisles: "Docks 1 – 4 & Conveyor Belts",
      racks: 24,
      bins: 288,
      occupancy: "88%",
      temp: "24°C",
      humidity: "50%",
      type: "Fulfillment Staging Gate",
      description: "Automated tape conveyors, label printers, weighing scales, and courier collection cages.",
      color: "from-slate-700 to-slate-900",
      accent: "border-slate-300",
    },
  };

  const current = zones[selectedZone] || zones.zoneA;

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Warehouse Zones, Racks & Environmental Controls
          </h1>
          <p className="text-xs text-slate-500">
            Physical layout blueprint, zone capacities, aisle occupancy, and climate telemetry
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-800">
            🌡️ Climate Sensors: Normal (All Zones)
          </span>
        </div>
      </div>

      {/* Visual Floorplan Grid Selector */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Object.entries(zones).map(([key, z]) => {
          const isSelected = selectedZone === key;

          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedZone(key)}
              className={`rounded-2xl border p-4 text-left transition-all ${
                isSelected
                  ? "border-amber-500 bg-amber-50/60 shadow-md ring-2 ring-amber-300"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-slate-400">{z.code}</span>
                <span className="text-xs font-extrabold text-amber-700">{z.occupancy}</span>
              </div>
              <p className="font-bold text-slate-900 text-xs mt-2 truncate">{z.name.split(":")[1] || z.name}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">{z.aisles}</p>
            </button>
          );
        })}
      </div>

      {/* Active Zone Detail Cockpit */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-amber-700">
              {current.code} • {current.type}
            </span>
            <h2 className="text-xl font-black text-slate-900 mt-1">{current.name}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{current.description}</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => alert(`Printing Rack Labels for ${current.name}`)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Print Bin Directory
            </button>
          </div>
        </div>

        {/* Telemetry row */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 rounded-2xl bg-slate-50 p-4 text-center">
          <div>
            <p className="text-[10px] uppercase font-bold text-slate-400">Total Racks</p>
            <p className="text-2xl font-black text-slate-900 mt-0.5">{current.racks}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase font-bold text-slate-400">Total Bins</p>
            <p className="text-2xl font-black text-indigo-700 mt-0.5">{current.bins}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase font-bold text-slate-400">Ambient Temp</p>
            <p className="text-2xl font-black text-emerald-600 mt-0.5">{current.temp}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase font-bold text-slate-400">Relative Humidity</p>
            <p className="text-2xl font-black text-amber-600 mt-0.5">{current.humidity}</p>
          </div>
        </div>

        {/* Simulated Rack Visualizer */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
            Simulated Aisle Rack Grid (Pick Path Optimization)
          </h3>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
            {Array.from({ length: 16 }).map((_, i) => (
              <div
                key={i}
                className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center text-[11px] font-mono hover:border-amber-400 hover:bg-amber-50 cursor-pointer transition"
              >
                <span className="text-slate-400 text-[9px] block">RACK {i + 1}</span>
                <span className="font-black text-slate-900">BIN {100 + i}</span>
                <span className="block mt-1 text-[9px] font-bold text-emerald-600">88% Full</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
