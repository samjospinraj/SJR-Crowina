"use strict";

import React, { useState } from "react";

export default function Complaints() {
  const [complaints, setComplaints] = useState([
    {
      id: "CMP-801",
      customer: "Dr. Vikram Seth",
      orderId: "ORD-7819",
      severity: "Critical",
      category: "Damaged Fragile Luxury Item",
      reportedAt: "Nov 08 • 09:30 AM",
      assignee: "Senior Escalations (Marcus)",
      status: "Investigation Underway",
      slaDue: "2h 15m",
      details: "Customer received broken crystal decanter in gift set. Demands immediate replacement before anniversary tonight.",
    },
    {
      id: "CMP-798",
      customer: "Sonia Gandhi",
      orderId: "ORD-7790",
      severity: "High",
      category: "Delivery Rider Conduct",
      reportedAt: "Nov 07 • 04:15 PM",
      assignee: "Fleet Ops Lead (Alex M.)",
      status: "Rider Interview Scheduled",
      slaDue: "5h",
      details: "Courier left package outside gate in rain without OTP verification. Item soaked.",
    },
    {
      id: "CMP-792",
      customer: "Kiran Mazumdar",
      orderId: "ORD-7622",
      severity: "High",
      category: "Authenticity Verification",
      reportedAt: "Nov 06 • 02:00 PM",
      assignee: "Quality Assurance (Rhea)",
      status: "Lab Certificate Shared",
      slaDue: "Resolved",
      details: "Inquired about origin hologram on Crownia cashmere stoles. Official certificate sent to buyer.",
    },
  ]);

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Customer Complaints & Escalations
          </h1>
          <p className="text-xs text-slate-500">
            High-severity customer grievances, root-cause analysis, and management interventions
          </p>
        </div>

        <span className="rounded-full bg-rose-100 border border-rose-200 px-3 py-1 text-xs font-bold text-rose-800">
          2 Active Critical Escalations
        </span>
      </div>

      {/* Escalation Matrix Banner */}
      <div className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-indigo-50/60 to-white p-6 shadow-xs">
        <h2 className="text-sm font-bold uppercase tracking-wider text-indigo-950">
          SJR High-Priority Escalation Matrix
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
          <div className="rounded-2xl border border-indigo-100 bg-white p-4">
            <span className="font-mono text-[10px] font-bold uppercase text-indigo-600">Tier 1</span>
            <p className="mt-1 font-bold text-slate-900">Frontline Concierge Support</p>
            <p className="text-slate-500 text-[11px] mt-0.5">SLA: 15 mins First Response</p>
          </div>
          <div className="rounded-2xl border border-indigo-100 bg-white p-4">
            <span className="font-mono text-[10px] font-bold uppercase text-amber-600">Tier 2</span>
            <p className="mt-1 font-bold text-slate-900">Senior Customer Experience Lead</p>
            <p className="text-slate-500 text-[11px] mt-0.5">SLA: 2 hours Resolution Target</p>
          </div>
          <div className="rounded-2xl border border-indigo-100 bg-white p-4">
            <span className="font-mono text-[10px] font-bold uppercase text-rose-600">Tier 3</span>
            <p className="mt-1 font-bold text-slate-900">Executive VP Operations Desk</p>
            <p className="text-slate-500 text-[11px] mt-0.5">SLA: 4 hours Executive Sign-off</p>
          </div>
        </div>
      </div>

      {/* Complaints List */}
      <div className="space-y-4">
        {complaints.map((c) => (
          <div
            key={c.id}
            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs transition hover:shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <span className="font-mono text-sm font-extrabold text-slate-900">{c.id}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    c.severity === "Critical"
                      ? "bg-rose-100 text-rose-800 border border-rose-300"
                      : "bg-amber-100 text-amber-800 border border-amber-300"
                  }`}
                >
                  {c.severity} Severity
                </span>
                <span className="text-xs text-slate-500">{c.category}</span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Order: <strong className="text-slate-700">{c.orderId}</strong></span>
                <span className="text-xs font-bold text-indigo-600">SLA: {c.slaDue}</span>
              </div>
            </div>

            <div className="mt-4">
              <p className="text-sm font-bold text-slate-900">{c.customer}</p>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">{c.details}</p>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3 text-xs">
              <div>
                <span className="text-slate-400">Assignee:</span>{" "}
                <span className="font-bold text-slate-800">{c.assignee}</span>
              </div>
              <div>
                <span className="text-slate-400">Status:</span>{" "}
                <span className="font-bold text-indigo-700">{c.status}</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => alert(`Escalated complaint ${c.id} to Executive Desk`)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-100 transition"
                >
                  Escalate
                </button>
                <button
                  type="button"
                  onClick={() => alert(`Compensation approved for ${c.id}`)}
                  className="rounded-xl bg-slate-900 px-3 py-1.5 font-bold text-white hover:bg-slate-800 transition"
                >
                  Offer Instant Replacement
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
