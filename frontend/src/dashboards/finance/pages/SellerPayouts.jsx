"use strict";

import React, { useState } from "react";

export default function SellerPayouts() {
  const [payouts, setPayouts] = useState([
    {
      id: "PAY-BATCH-401",
      seller: "Crownia Royal Jewels Pvt Ltd",
      account: "HDFC Bank •••• 4120",
      cycle: "T+2 Verified Delivery",
      grossSales: "₹4,80,000",
      commission: "-₹72,000 (15%)",
      tds: "-₹4,800 (1% TDS)",
      netDisbursement: "₹4,03,200",
      status: "Ready for Disbursement",
    },
    {
      id: "PAY-BATCH-402",
      seller: "Milan Leather Crafters",
      account: "ICICI Bank •••• 9811",
      cycle: "T+2 Verified Delivery",
      grossSales: "₹2,10,000",
      commission: "-₹31,500 (15%)",
      tds: "-₹2,100 (1% TDS)",
      netDisbursement: "₹1,76,400",
      status: "Ready for Disbursement",
    },
    {
      id: "PAY-BATCH-398",
      seller: "Kashmir Crownia Looms",
      account: "State Bank of India •••• 3021",
      cycle: "T+7 Standard",
      grossSales: "₹3,40,000",
      commission: "-₹51,000 (15%)",
      tds: "-₹3,400 (1% TDS)",
      netDisbursement: "₹2,85,600",
      status: "Transferred ✓ (UTR: YESB901428)",
    },
  ]);

  const handleDisburse = (id) => {
    setPayouts(
      payouts.map((p) =>
        p.id === id ? { ...p, status: "Transferred ✓ (IMPS Instant)" } : p
      )
    );
    alert(`Batch payout ${id} successfully disbursed via bank IMPS gateway.`);
  };

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Seller Settlements & Escrow Release
          </h1>
          <p className="text-xs text-slate-500">
            Marketplace merchant payouts, commission deductions, and statutory TDS compliance
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setPayouts(
              payouts.map((p) => ({
                ...p,
                status: "Transferred ✓ (IMPS Instant)",
              }))
            );
            alert("All pending merchant settlements released successfully!");
          }}
          className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-700 transition"
        >
          <span>💸 Release All Pending Batch Payouts</span>
        </button>
      </div>

      <div className="space-y-4">
        {payouts.map((p) => (
          <div
            key={p.id}
            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 transition hover:shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-sm font-extrabold text-slate-900">
                  {p.id}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {p.cycle}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-slate-400">Net Transfer to Bank</span>
                <p className="text-lg font-black text-emerald-700">{p.netDisbursement}</p>
              </div>
            </div>

            <div>
              <p className="text-sm font-bold text-slate-900">{p.seller}</p>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">Bank: {p.account}</p>
            </div>

            {/* Payout Calculation Ledger */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-2xl bg-slate-50 p-4 text-xs text-center">
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">Gross Sales</p>
                <p className="font-bold text-slate-900 mt-0.5">{p.grossSales}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">Commission Deducted</p>
                <p className="font-bold text-rose-600 mt-0.5">{p.commission}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">1% TDS Sec 194-O</p>
                <p className="font-bold text-indigo-600 mt-0.5">{p.tds}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">Payout Status</p>
                <p className="font-bold text-slate-800 mt-0.5">{p.status}</p>
              </div>
            </div>

            {/* Action */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {p.status.includes("Ready") ? (
                <button
                  type="button"
                  onClick={() => handleDisburse(p.id)}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition"
                >
                  Approve & Disburse {p.netDisbursement}
                </button>
              ) : (
                <span className="text-xs font-semibold text-emerald-700">
                  Settlement Completed ✓
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
