"use strict";

import React, { useState } from "react";

export default function Disputes() {
  const [disputes, setDisputes] = useState([
    {
      id: "DSP-304",
      buyer: "Nisha Kapoor",
      seller: "Crownia Royal Jewels Pvt Ltd",
      orderId: "ORD-9021",
      amount: "₹18,500",
      reason: "Item not as described (Gemstone certificate mismatch)",
      status: "Evidence Submitted",
      daysOpen: 2,
      buyerEvidence: "Certificate issued by seller mentions Lab AAA, but laboratory serial search returns Lab AA grading.",
      sellerEvidence: "Seller provided stamped origin invoice and official test certificate. Claims buyer scanned third-party website.",
    },
    {
      id: "DSP-299",
      buyer: "Aditya Roy",
      seller: "Milan Leather Crafters",
      orderId: "ORD-8812",
      amount: "₹4,200",
      reason: "Claim of non-receipt after tracking marked Delivered",
      status: "Awaiting Carrier GPS Report",
      daysOpen: 4,
      buyerEvidence: "Buyer shares CCTV footage of front porch showing delivery driver left parcel with building cleaner who is missing.",
      sellerEvidence: "Seller fulfilled on-time. Courier proof-of-delivery signed by 'Gate Security'.",
    },
  ]);

  const [selectedDispute, setSelectedDispute] = useState(null);

  const handleVerdict = (disputeId, verdict) => {
    alert(`Dispute ${disputeId} verdict applied: "${verdict}". Parties notified.`);
    setSelectedDispute(null);
  };

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Buyer-Seller Dispute Mediation
          </h1>
          <p className="text-xs text-slate-500">
            Neutral arbitration tribunal for customer chargebacks, counterfeit claims, and escrow releases
          </p>
        </div>

        <span className="rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-bold text-indigo-700">
          Escrow Locked: ₹22,700
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6">
        {disputes.map((d) => (
          <div
            key={d.id}
            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-slate-900">{d.id}</span>
                <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                  {d.status}
                </span>
                <span className="text-xs text-slate-400">Open {d.daysOpen} days</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-slate-400">Escrow Value</span>
                <p className="text-base font-extrabold text-indigo-700">{d.amount}</p>
              </div>
            </div>

            <div>
              <p className="text-sm font-bold text-slate-900">Reason: {d.reason}</p>
              <p className="text-xs text-slate-500 mt-0.5">Order ID: <strong className="text-slate-700">{d.orderId}</strong></p>
            </div>

            {/* Two Column Evidence Comparison */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
              <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
                <div className="flex items-center justify-between text-blue-900 font-bold mb-2">
                  <span>Buyer: {d.buyer}</span>
                  <span className="text-[10px] rounded-md bg-blue-100 px-1.5 py-0.5">Claimant</span>
                </div>
                <p className="text-slate-700 leading-relaxed">{d.buyerEvidence}</p>
              </div>

              <div className="rounded-2xl border border-amber-100 bg-amber-50/40 p-4">
                <div className="flex items-center justify-between text-amber-900 font-bold mb-2">
                  <span>Merchant: {d.seller}</span>
                  <span className="text-[10px] rounded-md bg-amber-100 px-1.5 py-0.5">Respondent</span>
                </div>
                <p className="text-slate-700 leading-relaxed">{d.sellerEvidence}</p>
              </div>
            </div>

            {/* Arbitration Verdict Triggers */}
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => handleVerdict(d.id, "Full Refund to Buyer")}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 transition"
              >
                ⚖️ Rule in Favor of Buyer (Refund {d.amount})
              </button>
              <button
                type="button"
                onClick={() => handleVerdict(d.id, "Release Funds to Seller")}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50 transition"
              >
                ⚖️ Rule in Favor of Seller (Release Escrow)
              </button>
              <button
                type="button"
                onClick={() => handleVerdict(d.id, "Goodwill 50/50 Settlement")}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 transition"
              >
                Split 50% Goodwill Resolution
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
