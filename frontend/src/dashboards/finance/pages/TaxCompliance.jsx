"use strict";

import React from "react";

export default function TaxCompliance() {
  const taxSummary = [
    { type: "Total Taxable Marketplace GMV", amount: "₹1,25,40,000", note: "Net of customer cancellations" },
    { type: "Output GST on Commissions (18%)", amount: "₹5,11,200", note: "Platform fee revenue GST" },
    { type: "TCS Collected at Source (1% Sec 52)", amount: "₹1,25,400", note: "Payable to govt for sellers" },
    { type: "Input Tax Credit (ITC) Claimable", amount: "₹1,84,600", note: "Cloud, freight & office OPEX GST" },
    { type: "Net GST Liability Payable", amount: "₹4,52,000", note: "Due by 20th of this month" },
  ];

  const filings = [
    { form: "GSTR-1", desc: "Outward supplies statement", period: "October 2026", dueDate: "Nov 11, 2026", status: "Filed ✓ (ARN: AA29102600142)" },
    { form: "GSTR-8", desc: "E-commerce TCS Return", period: "October 2026", dueDate: "Nov 10, 2026", status: "Ready for Filing" },
    { form: "GSTR-3B", desc: "Summary return & tax payment", period: "October 2026", dueDate: "Nov 20, 2026", status: "Payment Challan Generated" },
  ];

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            GST & Statutory Tax Compliance
          </h1>
          <p className="text-xs text-slate-500">
            E-commerce TCS, GST output liability, input tax credits (ITC), and government filings
          </p>
        </div>

        <button
          type="button"
          onClick={() => alert("Downloading GST Audit Package for CA...")}
          className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 transition"
        >
          <span>📥 Download CA Audit Excel Package</span>
        </button>
      </div>

      {/* Tax Liability Cards */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">Tax Liability Computation (Current Month)</h2>

        <div className="space-y-3">
          {taxSummary.map((t, idx) => (
            <div
              key={idx}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 p-4 text-xs"
            >
              <div>
                <p className="font-bold text-slate-900">{t.type}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{t.note}</p>
              </div>
              <span className="font-black text-slate-900 text-sm">{t.amount}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Filing Schedule Table */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">Government Portal Filing Pipeline</h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 font-bold uppercase text-slate-500 border-b border-slate-100">
              <tr>
                <th className="px-4 py-3">Return Form</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Tax Period</th>
                <th className="px-4 py-3">Statutory Due Date</th>
                <th className="px-4 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {filings.map((f) => (
                <tr key={f.form} className="hover:bg-slate-50">
                  <td className="px-4 py-3.5 font-bold text-slate-900 font-mono">
                    {f.form}
                  </td>
                  <td className="px-4 py-3.5">{f.desc}</td>
                  <td className="px-4 py-3.5">{f.period}</td>
                  <td className="px-4 py-3.5 text-rose-700 font-semibold">{f.dueDate}</td>
                  <td className="px-4 py-3.5 text-right">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        f.status.includes("Filed")
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-indigo-100 text-indigo-800"
                      }`}
                    >
                      {f.status}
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
