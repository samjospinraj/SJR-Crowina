"use strict";

import React, { useState } from "react";

export default function TransactionsLedger() {
  const [filterType, setFilterType] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const transactions = [
    {
      id: "TXN-98421",
      date: "Nov 08, 2026 • 10:14 AM",
      type: "Order Escrow Inflow",
      account: "Yes Bank Escrow (Acct 8910)",
      party: "Customer: Nisha Kapoor",
      credit: "₹18,500",
      debit: "-",
      balance: "₹1,42,85,100",
      status: "Settled",
    },
    {
      id: "TXN-98420",
      date: "Nov 08, 2026 • 10:14 AM",
      type: "Platform Commission (15%)",
      account: "SJR Crownia Revenue",
      party: "Merchant: Crownia Jewels",
      credit: "₹2,775",
      debit: "-",
      balance: "₹28,40,250",
      status: "Recognized",
    },
    {
      id: "TXN-98418",
      date: "Nov 08, 2026 • 09:30 AM",
      type: "Seller Payout (T+2)",
      account: "Yes Bank Escrow",
      party: "24 Verified Sellers",
      credit: "-",
      debit: "₹4,89,200",
      balance: "₹1,37,95,900",
      status: "Disbursed",
    },
    {
      id: "TXN-98415",
      date: "Nov 08, 2026 • 07:45 AM",
      type: "Courier Freight Invoice",
      account: "Operational Bank Account",
      party: "Delhivery Logistics Pvt Ltd",
      credit: "-",
      debit: "₹42,100",
      balance: "₹12,60,400",
      status: "Cleared",
    },
    {
      id: "TXN-98410",
      date: "Nov 07, 2026 • 08:20 PM",
      type: "Buyer Refund",
      account: "Razorpay Gateway Reversal",
      party: "Customer: Ayesha Khan",
      credit: "-",
      debit: "₹1,200",
      balance: "₹1,42,83,900",
      status: "Refunded",
    },
  ];

  const filtered = transactions.filter((t) => {
    const matchesType =
      filterType === "all" ||
      (filterType === "credits" && t.credit !== "-") ||
      (filterType === "debits" && t.debit !== "-");

    const matchesSearch =
      t.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.type.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.party.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesType && matchesSearch;
  });

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Double-Entry Transaction Ledger
          </h1>
          <p className="text-xs text-slate-500">
            Immutable financial audit trail across bank accounts, escrow reserves, and fee disbursements
          </p>
        </div>

        <button
          type="button"
          onClick={() => alert("Exporting financial ledger as CSV / Excel statement...")}
          className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition"
        >
          <span>📥 Export Ledger CSV / Excel</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
        <div className="flex items-center gap-1.5">
          {[
            { id: "all", label: "All Journal Entries" },
            { id: "credits", label: "Credits / Inflows (+)" },
            { id: "debits", label: "Debits / Outflows (-)" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterType(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                filterType === tab.id
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px]">
          <input
            type="text"
            placeholder="Search TXN ID, counterparty, description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
          />
          <svg
            className="absolute left-3 top-2.5 h-4 w-4 text-slate-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 font-bold uppercase text-slate-500 border-b border-slate-100">
              <tr>
                <th className="px-6 py-3.5">Date & TXN Ref</th>
                <th className="px-6 py-3.5">Journal Classification</th>
                <th className="px-6 py-3.5">Counterparty</th>
                <th className="px-6 py-3.5 text-right">Debit (-)</th>
                <th className="px-6 py-3.5 text-right">Credit (+)</th>
                <th className="px-6 py-3.5 text-right">Running Balance</th>
                <th className="px-6 py-3.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {filtered.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-6 py-4">
                    <p className="font-mono font-bold text-slate-900">{t.id}</p>
                    <p className="text-[11px] text-slate-400">{t.date}</p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-bold text-slate-800">{t.type}</p>
                    <p className="text-[11px] text-slate-400">{t.account}</p>
                  </td>
                  <td className="px-6 py-4 font-semibold text-slate-700">
                    {t.party}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <span className="font-bold text-rose-600">
                      {t.debit !== "-" ? t.debit : ""}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <span className="font-bold text-emerald-600">
                      {t.credit !== "-" ? t.credit : ""}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right font-mono font-bold text-slate-900">
                    {t.balance}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      {t.status}
                    </span>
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
