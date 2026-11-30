"use strict";

import React, { useState } from "react";

export default function Returns() {
  const [rmaList, setRmaList] = useState([
    {
      rmaId: "RMA-9042",
      orderId: "ORD-8910",
      customer: "Kabir Bedi",
      item: "Imperial Embroidered Velvet Blazer (Black / 42)",
      value: "₹8,900",
      reason: "Size too tight across chest",
      courier: "Delhivery Surface Return",
      tracking: "DLV-RET-8819024",
      courierStatus: "Delivered to Warehouse Dock 2",
      qcStatus: "QC Passed (Brand Tag Intact)",
      actionTaken: "Exchange Size 44 Dispatched",
    },
    {
      rmaId: "RMA-9039",
      orderId: "ORD-8854",
      customer: "Sunita Roy",
      item: "Pure Rose Gold Silk Saree",
      value: "₹14,200",
      reason: "Color differs slightly under warm room light",
      courier: "BlueDart Express Return",
      tracking: "BLU-RET-449102",
      courierStatus: "In Transit to SJR Indiranagar Hub",
      qcStatus: "Awaiting Intake Inspection",
      actionTaken: "Refund On Hold Pending QC",
    },
    {
      rmaId: "RMA-9031",
      orderId: "ORD-8711",
      customer: "Akash Singhal",
      item: "Handmade Ceramic Crockery Set",
      value: "₹3,150",
      reason: "Multiple plates chipped on edge",
      courier: "SJR In-House Fleet",
      tracking: "SJR-RET-1092",
      courierStatus: "Received at Warehouse",
      qcStatus: "Damaged in Transit Confirmed",
      actionTaken: "Immediate 100% Refund Issued",
    },
  ]);

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Returns & RMA Operations
          </h1>
          <p className="text-xs text-slate-500">
            Reverse pickup tracking, warehouse quality inspections, and replacement triggers
          </p>
        </div>

        <span className="rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-bold text-indigo-700">
          3 Active RMAs in Pipeline
        </span>
      </div>

      <div className="space-y-4">
        {rmaList.map((rma) => (
          <div
            key={rma.rmaId}
            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 transition hover:shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-extrabold text-slate-900">{rma.rmaId}</span>
                <span className="text-xs text-slate-400">Order: <strong className="text-slate-700">{rma.orderId}</strong></span>
                <span className="text-xs font-bold text-slate-800">• Recipient: {rma.customer}</span>
              </div>
              <span className="font-black text-slate-900 text-sm">{rma.value}</span>
            </div>

            <div>
              <p className="text-sm font-bold text-slate-900">{rma.item}</p>
              <p className="text-xs text-slate-500 mt-0.5">Return Reason: <span className="text-slate-700 font-semibold">{rma.reason}</span></p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-2xl bg-slate-50 p-4 text-xs">
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">Reverse Logistics</p>
                <p className="font-bold text-slate-900 mt-0.5">{rma.courier}</p>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">{rma.tracking}</p>
                <p className="text-[11px] font-semibold text-indigo-600 mt-1">{rma.courierStatus}</p>
              </div>

              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">Warehouse QC Check</p>
                <p className="font-bold text-slate-900 mt-0.5">{rma.qcStatus}</p>
                <span className="inline-block mt-1.5 rounded-full bg-emerald-100 px-2 py-0.2 text-[10px] font-bold text-emerald-800">
                  Inspected by QA Dock
                </span>
              </div>

              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">Resolution Action</p>
                <p className="font-bold text-slate-900 mt-0.5">{rma.actionTaken}</p>
                <button
                  type="button"
                  onClick={() => alert(`RMA ${rma.rmaId} details view`)}
                  className="mt-2 text-xs font-bold text-indigo-600 hover:text-indigo-800"
                >
                  View Inspection Photos →
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
