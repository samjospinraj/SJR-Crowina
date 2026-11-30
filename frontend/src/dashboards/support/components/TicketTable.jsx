"use strict";

import React from "react";

export default function TicketTable({ tickets, onSelectTicket }) {
  const priorityColors = {
    Urgent: "bg-rose-100 text-rose-800 border-rose-300",
    High: "bg-amber-100 text-amber-800 border-amber-300",
    Medium: "bg-blue-100 text-blue-800 border-blue-300",
    Low: "bg-slate-100 text-slate-700 border-slate-300",
  };

  const channelIcons = {
    Email: "✉️",
    Chat: "💬",
    WhatsApp: "🟢",
    Phone: "📞",
  };

  const statusColors = {
    Open: "bg-indigo-50 text-indigo-700 border-indigo-200",
    "In Progress": "bg-blue-50 text-blue-700 border-blue-200",
    "Waiting Customer": "bg-amber-50 text-amber-700 border-amber-200",
    Resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  };

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-100 bg-slate-50 font-bold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-6 py-3.5">Ticket & Channel</th>
              <th className="px-6 py-3.5">Customer</th>
              <th className="px-6 py-3.5">Subject & Preview</th>
              <th className="px-6 py-3.5">Priority</th>
              <th className="px-6 py-3.5">SLA Deadline</th>
              <th className="px-6 py-3.5">Status</th>
              <th className="px-6 py-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
            {tickets.map((t) => (
              <tr
                key={t.id}
                onClick={() => onSelectTicket?.(t)}
                className="cursor-pointer transition hover:bg-slate-50/80"
              >
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <span className="text-base" title={t.channel}>{channelIcons[t.channel] || "💬"}</span>
                    <div>
                      <p className="font-mono font-bold text-slate-900">{t.id}</p>
                      <p className="text-[10px] text-slate-400">{t.channel} • {t.timeAgo}</p>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <p className="font-bold text-slate-900">{t.customerName}</p>
                  <p className="text-[11px] text-slate-400">{t.customerEmail}</p>
                </td>
                <td className="px-6 py-4 max-w-xs">
                  <p className="font-semibold text-slate-800 truncate">{t.subject}</p>
                  <p className="text-[11px] text-slate-400 truncate">{t.preview}</p>
                </td>
                <td className="px-6 py-4">
                  <span
                    className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                      priorityColors[t.priority] || priorityColors.Medium
                    }`}
                  >
                    {t.priority}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <span
                    className={`font-semibold ${
                      t.slaBreached
                        ? "text-rose-600 font-bold"
                        : t.slaUrgent
                        ? "text-amber-600 font-bold"
                        : "text-slate-600"
                    }`}
                  >
                    {t.slaTime}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <span
                    className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                      statusColors[t.status] || "bg-slate-100 text-slate-800"
                    }`}
                  >
                    {t.status}
                  </span>
                </td>
                <td className="px-6 py-4 text-right">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTicket?.(t);
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-indigo-600 hover:bg-indigo-50 hover:border-indigo-200 transition"
                  >
                    Open Chat
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
