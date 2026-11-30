"use strict";

import React, { useState } from "react";
import { Link } from "react-router-dom";
import TicketTable from "../components/TicketTable";
import ChatPanel from "../components/ChatPanel";

export default function SupportDashboard() {
  const [selectedTicket, setSelectedTicket] = useState(null);

  const sampleTickets = [
    {
      id: "TCK-4091",
      customerName: "Ayesha Khan",
      customerEmail: "ayesha.k@example.com",
      channel: "Chat",
      timeAgo: "3 mins ago",
      subject: "Damaged Bottle in Order #ORD-8924",
      preview: "One of the luxury scent bottles arrived with a cracked seal and leaked. Can I get a replacement or refund?",
      priority: "Urgent",
      slaTime: "4m remaining",
      slaUrgent: true,
      slaBreached: false,
      status: "Open",
    },
    {
      id: "TCK-4089",
      customerName: "Rajesh Kulkarni",
      customerEmail: "rajesh.k@example.com",
      channel: "WhatsApp",
      timeAgo: "12 mins ago",
      subject: "Address Correction before Dispatch",
      preview: "I made a mistake in flat number. It is flat 302 not 203. Please update before courier picks up.",
      priority: "High",
      slaTime: "24m remaining",
      slaUrgent: false,
      slaBreached: false,
      status: "In Progress",
    },
    {
      id: "TCK-4085",
      customerName: "Pooja Hegde",
      customerEmail: "pooja.h@example.com",
      channel: "Email",
      timeAgo: "25 mins ago",
      subject: "Invoice & GST Receipt Request",
      preview: "Need tax invoice with our corporate GSTIN mentioned for expense filing.",
      priority: "Medium",
      slaTime: "1h 15m remaining",
      slaUrgent: false,
      slaBreached: false,
      status: "Waiting Customer",
    },
    {
      id: "TCK-4080",
      customerName: "David Miller",
      customerEmail: "david.m@example.com",
      channel: "Phone",
      timeAgo: "40 mins ago",
      subject: "Exchange Size for Luxury Silk Robe",
      preview: "Size L is slightly loose, requested size M exchange courier pickup.",
      priority: "Low",
      slaTime: "2h remaining",
      slaUrgent: false,
      slaBreached: false,
      status: "Resolved",
    },
  ];

  return (
    <div className="space-y-6 animate-seller-fade-in">
      {/* Top Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl">
        <div className="absolute right-0 top-0 -mt-10 -mr-10 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Helpdesk Active • Priority Queue
              </span>
              <span className="text-xs text-slate-400">Agent: Elena Rostova</span>
            </div>
            <h1 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
              Customer Support Command Center
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              12 open tickets across Chat, WhatsApp, Email & Voice. 99.4% SLA compliance today.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/support/tickets"
              className="inline-flex items-center gap-2 rounded-2xl bg-amber-400 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-md transition hover:bg-amber-300 active:scale-95"
            >
              <span>📥 Open Ticket Inbox</span>
              <span className="rounded-full bg-slate-950/20 px-2 py-0.5 text-xs font-black">
                12 Pending
              </span>
            </Link>

            <Link
              to="/support/complaints"
              className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
            >
              ⚠️ Complaints Desk (3)
            </Link>
          </div>
        </div>
      </div>

      {/* SLA Alert Callout */}
      <div className="flex items-center justify-between rounded-2xl border border-rose-300 bg-rose-50 p-4 shadow-sm animate-seller-fade-up">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white font-bold text-lg animate-bounce">
            ⚠️
          </span>
          <div>
            <p className="text-sm font-bold text-rose-950">
              Priority Ticket #TCK-4091 has 4 minutes remaining before SLA breach
            </p>
            <p className="text-xs text-rose-800">
              Customer Ayesha Khan • Damaged perfume bottle dispute • Live chat waiting
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSelectedTicket(sampleTickets[0])}
          className="rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700 transition"
        >
          Attend Immediately →
        </button>
      </div>

      {/* Key Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">CSAT Score</span>
            <span className="text-xl">⭐</span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-amber-500">4.94 <span className="text-xs font-bold text-slate-400">/ 5.0</span></p>
          <p className="mt-1 text-xs text-emerald-600 font-bold">↑ +0.12 vs last month</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">First Response (FRT)</span>
            <span className="text-xl">⏱️</span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-indigo-700">1m 32s</p>
          <p className="mt-1 text-xs text-slate-500">Benchmark target: &lt; 2m</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">Avg. Resolution Time</span>
            <span className="text-xl">🎯</span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">14m</p>
          <p className="mt-1 text-xs text-emerald-600 font-bold">↓ 4m faster than SLA</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">Resolved Today</span>
            <span className="text-xl">✅</span>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-emerald-700">48 Tickets</p>
          <p className="mt-1 text-xs text-slate-500">89% First-Contact Resolution</p>
        </div>
      </div>

      {/* Ticket Table Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Active Live Tickets</h2>
            <p className="text-xs text-slate-500">Click any ticket to open real-time concierge chat and resolution panel</p>
          </div>
          <Link
            to="/support/tickets"
            className="text-xs font-bold text-indigo-600 hover:text-indigo-800"
          >
            View Full Inbox (12) →
          </Link>
        </div>

        <TicketTable
          tickets={sampleTickets}
          onSelectTicket={(t) => setSelectedTicket(t)}
        />
      </div>

      {/* Interactive Modal for Chat/Ticket */}
      {selectedTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-seller-fade-in">
          <div className="h-[90vh] w-full max-w-4xl overflow-hidden rounded-3xl animate-seller-pop-in">
            <ChatPanel
              ticket={selectedTicket}
              onClose={() => setSelectedTicket(null)}
              onResolve={() => {
                alert(`Ticket ${selectedTicket.id} marked as resolved!`);
                setSelectedTicket(null);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
