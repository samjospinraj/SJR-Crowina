"use strict";

import React, { useState } from "react";

export default function Invoices() {
  const [selectedInvoice, setSelectedInvoice] = useState(null);

  const invoices = [
    {
      invoiceNo: "INV-2026-0891",
      date: "Nov 08, 2026",
      dueDate: "Nov 22, 2026",
      client: "Crownia Royal Jewels Pvt Ltd",
      clientGst: "29AABCU9603R1ZM",
      type: "Merchant Commission & Ad Slot Fee",
      subtotal: "₹38,000",
      gst: "₹6,840 (18% GST)",
      total: "₹44,840",
      status: "Due in 14 Days",
    },
    {
      invoiceNo: "INV-2026-0888",
      date: "Nov 06, 2026",
      dueDate: "Nov 20, 2026",
      client: "Milan Leather Crafters",
      clientGst: "27AAECK5512B1ZP",
      type: "Marketplace Fulfillment & Packaging Fee",
      subtotal: "₹18,500",
      gst: "₹3,330 (18% GST)",
      total: "₹21,830",
      status: "Paid ✓",
    },
    {
      invoiceNo: "INV-2026-0875",
      date: "Nov 01, 2026",
      dueDate: "Nov 05, 2026",
      client: "Kashmir Crownia Looms",
      clientGst: "01AAGCK9914Q1ZQ",
      type: "Express Logistics SLA Surcharge",
      subtotal: "₹12,400",
      gst: "₹2,232 (18% GST)",
      total: "₹14,632",
      status: "Overdue (3 Days)",
    },
  ];

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Invoices & Corporate Billing
          </h1>
          <p className="text-xs text-slate-500">
            GST-compliant corporate tax invoices, vendor billings, and e-invoicing IRN generation
          </p>
        </div>

        <button
          type="button"
          onClick={() => alert("Generate New Tax Invoice Dialog")}
          className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 transition"
        >
          <span>+ Create New Tax Invoice</span>
        </button>
      </div>

      <div className="space-y-4">
        {invoices.map((inv) => (
          <div
            key={inv.invoiceNo}
            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 transition hover:shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-sm font-extrabold text-slate-900">
                  {inv.invoiceNo}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    inv.status.includes("Paid")
                      ? "bg-emerald-100 text-emerald-800"
                      : inv.status.includes("Overdue")
                      ? "bg-rose-100 text-rose-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {inv.status}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-slate-400">Total Invoice Amount</span>
                <p className="text-base font-black text-slate-900">{inv.total}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 rounded-2xl bg-slate-50 p-4 text-xs">
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">Billed Entity</p>
                <p className="font-bold text-slate-900 mt-0.5">{inv.client}</p>
                <p className="font-mono text-[11px] text-slate-500 mt-0.5">GSTIN: {inv.clientGst}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">Services Description</p>
                <p className="font-semibold text-slate-800 mt-0.5">{inv.type}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Taxable Base: {inv.subtotal}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400">Tax Breakdown</p>
                <p className="font-bold text-slate-900 mt-0.5">{inv.gst}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Issued: {inv.date}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSelectedInvoice(inv)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-indigo-600 hover:bg-slate-50"
              >
                PDF Preview
              </button>
              <button
                type="button"
                onClick={() => alert(`Invoice ${inv.invoiceNo} sent to accounting email!`)}
                className="rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                Send Client Reminder
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* PDF Preview Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm animate-seller-fade-in">
          <div className="w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 shadow-2xl animate-seller-pop-in">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600">TAX INVOICE</span>
                <h3 className="text-xl font-black text-slate-900">{selectedInvoice.invoiceNo}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-slate-400 uppercase font-bold text-[10px]">Issued By:</p>
                <p className="font-extrabold text-slate-900 text-sm mt-0.5">SJR CROWNIA LUXURY PVT LTD</p>
                <p className="text-slate-500">Crownia Tower, 100ft Rd, Indiranagar, Bangalore - 560038</p>
                <p className="font-mono text-slate-500 mt-1">GSTIN: 29AAGCS0014M1Z2</p>
              </div>
              <div>
                <p className="text-slate-400 uppercase font-bold text-[10px]">Billed To:</p>
                <p className="font-extrabold text-slate-900 text-sm mt-0.5">{selectedInvoice.client}</p>
                <p className="font-mono text-slate-500 mt-1">GSTIN: {selectedInvoice.clientGst}</p>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-slate-200 p-4 text-xs">
              <div className="flex justify-between font-bold border-b border-slate-100 pb-2">
                <span>Description</span>
                <span>Amount</span>
              </div>
              <div className="flex justify-between py-2 text-slate-700">
                <span>{selectedInvoice.type}</span>
                <span className="font-semibold">{selectedInvoice.subtotal}</span>
              </div>
              <div className="flex justify-between py-1 text-slate-500">
                <span>Integrated GST (18%)</span>
                <span>{selectedInvoice.gst}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-sm font-black text-slate-900">
                <span>Total Due</span>
                <span className="text-emerald-700 text-base">{selectedInvoice.total}</span>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => alert("Printing invoice PDF...")}
                className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                🖨️ Download / Print Official PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
