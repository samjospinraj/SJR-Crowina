"use strict";

import React, { useState } from "react";

export default function Refunds() {
  const [refundRequests, setRefundRequests] = useState([
    {
      id: "RFD-5021",
      customer: "Ayesha Khan",
      orderId: "ORD-8924",
      amount: "₹1,200",
      reason: "Damaged Scent Bottle",
      mode: "Original Method (Razorpay UPI)",
      requestedAt: "Nov 08 • 10:15 AM",
      status: "Pending Approval",
    },
    {
      id: "RFD-5018",
      customer: "Siddharth Rao",
      orderId: "ORD-8871",
      amount: "₹4,890",
      reason: "Order Cancelled Prior to Dispatch",
      mode: "SJR Crownia Wallet (Instant)",
      requestedAt: "Nov 08 • 08:45 AM",
      status: "Approved",
    },
    {
      id: "RFD-5012",
      customer: "Geeta Basra",
      orderId: "ORD-8760",
      amount: "₹2,450",
      reason: "Return QC Approved (Wrong Size)",
      mode: "HDFC Credit Card (3-5 Days)",
      requestedAt: "Nov 07 • 06:30 PM",
      status: "Processing",
    },
  ]);

  const handleApprove = (id) => {
    setRefundRequests(
      refundRequests.map((r) =>
        r.id === id ? { ...r, status: "Approved" } : r
      )
    );
    alert(`Refund ${id} approved and sent to payment gateway.`);
  };

  const handleReject = (id) => {
    setRefundRequests(
      refundRequests.map((r) =>
        r.id === id ? { ...r, status: "Rejected" } : r
      )
    );
    alert(`Refund ${id} rejected.`);
  };

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Refund Approvals Queue
          </h1>
          <p className="text-xs text-slate-500">
            Payment gateway refund triggers, reversal audits, and customer wallet credits
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-2 text-xs">
            <span className="text-slate-400">Total Refunded Today:</span>{" "}
            <span className="font-extrabold text-slate-900">₹8,540</span>
          </div>
        </div>
      </div>

      {/* Refunds Table */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50 font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3.5">Refund ID & Order</th>
                <th className="px-6 py-3.5">Customer</th>
                <th className="px-6 py-3.5">Amount</th>
                <th className="px-6 py-3.5">Payout Method</th>
                <th className="px-6 py-3.5">Reason</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Approval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {refundRequests.map((r) => (
                <tr key={r.id} className="transition hover:bg-slate-50/80">
                  <td className="px-6 py-4">
                    <p className="font-mono font-bold text-slate-900">{r.id}</p>
                    <p className="text-[11px] text-slate-400">{r.orderId} • {r.requestedAt}</p>
                  </td>
                  <td className="px-6 py-4 font-bold text-slate-800">
                    {r.customer}
                  </td>
                  <td className="px-6 py-4 font-black text-slate-900 text-sm">
                    {r.amount}
                  </td>
                  <td className="px-6 py-4 text-[11px] text-slate-600">
                    {r.mode}
                  </td>
                  <td className="px-6 py-4 max-w-xs text-slate-700">
                    {r.reason}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                        r.status === "Approved"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : r.status === "Rejected"
                          ? "bg-rose-50 text-rose-700 border-rose-200"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    {r.status === "Pending Approval" ? (
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleApprove(r.id)}
                          className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReject(r.id)}
                          className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 transition"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs font-semibold text-slate-400">Processed</span>
                    )}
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
