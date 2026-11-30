"use strict";

import React, { useState } from "react";

export default function InboundShipments() {
  const [shipments, setShipments] = useState([
    {
      poNumber: "PO-8920",
      supplier: "Milan Luxury Crafters Ltd",
      carrier: "Delhivery Heavy Freight (Truck MH-04-AB-1290)",
      dock: "Dock Bay 1",
      eta: "Today • 08:30 AM (At Dock)",
      expectedUnits: 450,
      receivedUnits: 290,
      status: "Unloading in Progress",
      category: "Textiles & Apparel",
    },
    {
      poNumber: "PO-8922",
      supplier: "Grasse Perfumery Laboratories (France)",
      carrier: "Air Cargo International Express",
      dock: "Dock Bay 2",
      eta: "Today • 11:15 AM (At Dock)",
      expectedUnits: 120,
      receivedUnits: 30,
      status: "Quality Inspection & Vault Intake",
      category: "Extrait Concentrates",
    },
    {
      poNumber: "PO-8928",
      supplier: "Swiss Crownia Timepieces",
      carrier: "Brink's Secure Armored Vehicle",
      dock: "Secure Vault Bay 0",
      eta: "Tomorrow • 02:00 PM",
      expectedUnits: 50,
      receivedUnits: 0,
      status: "Scheduled En Route",
      category: "High-Value Horology",
    },
  ]);

  const handleCompleteIntake = (po) => {
    setShipments(
      shipments.map((s) =>
        s.poNumber === po
          ? { ...s, receivedUnits: s.expectedUnits, status: "Intake Verified ✓" }
          : s
      )
    );
    alert(`Inbound PO ${po} marked as 100% verified into warehouse inventory.`);
  };

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Inbound Shipments & Dock Receiving
          </h1>
          <p className="text-xs text-slate-500">
            Supplier purchase order intake, freight dock scheduling, and barcode scanning verification
          </p>
        </div>

        <button
          type="button"
          onClick={() => alert("Schedule Inbound Delivery Dock Slot")}
          className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-indigo-700 transition"
        >
          <span>+ Schedule Dock Arrival</span>
        </button>
      </div>

      <div className="space-y-4">
        {shipments.map((s) => {
          const progress = Math.round((s.receivedUnits / s.expectedUnits) * 100);

          return (
            <div
              key={s.poNumber}
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 transition hover:shadow-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-extrabold text-slate-900">
                    {s.poNumber}
                  </span>
                  <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800">
                    {s.dock}
                  </span>
                  <span className="text-xs text-slate-500">{s.category}</span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-700">{s.eta}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      s.status.includes("Verified")
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {s.status}
                  </span>
                </div>
              </div>

              <div>
                <p className="text-sm font-bold text-slate-900">Supplier: {s.supplier}</p>
                <p className="text-xs text-slate-500 mt-0.5 font-medium">Carrier: {s.carrier}</p>
              </div>

              {/* Ingestion progress bar */}
              <div className="rounded-2xl bg-slate-50 p-4">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-slate-600">Pallet Verification Progress</span>
                  <span className="font-bold text-indigo-700">
                    {s.receivedUnits} / {s.expectedUnits} Units ({progress}%)
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => alert(`Printing Inbound Barcode Labels for ${s.poNumber}`)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Print Bin Labels
                </button>
                <button
                  type="button"
                  onClick={() => handleCompleteIntake(s.poNumber)}
                  className="rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                >
                  Verify All & Putaway
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
