"use strict";

import React, { useState } from "react";
import TicketTable from "../components/TicketTable";
import ChatPanel from "../components/ChatPanel";

export default function Tickets() {
  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTicket, setSelectedTicket] = useState(null);

  const initialTickets = [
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
      id: "TCK-4083",
      customerName: "Farhan Akhtar",
      customerEmail: "farhan.a@example.com",
      channel: "Chat",
      timeAgo: "32 mins ago",
      subject: "Payment Deducted but Order Pending",
      preview: "UPI transaction completed and debited ₹4,200 but screen showed timeout.",
      priority: "Urgent",
      slaTime: "8m remaining",
      slaUrgent: true,
      slaBreached: false,
      status: "Open",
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

  const filtered = initialTickets.filter((t) => {
    const matchesTab =
      activeTab === "all" ||
      (activeTab === "open" && t.status === "Open") ||
      (activeTab === "urgent" && t.priority === "Urgent") ||
      (activeTab === "progress" && t.status === "In Progress") ||
      (activeTab === "resolved" && t.status === "Resolved");

    const matchesSearch =
      t.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.subject.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesTab && matchesSearch;
  });

  return (
    <div className="space-y-6 animate-seller-fade-in">
      {/* Top Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Customer Ticket Inbox
          </h1>
          <p className="text-xs text-slate-500">
            Omnichannel triage queue across Chat, WhatsApp, Email and Support Hotline
          </p>
        </div>

        <button
          type="button"
          onClick={() => alert("New Ticket Creation Modal")}
          className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-indigo-700 transition"
        >
          <span>+ Create Support Ticket</span>
        </button>
      </div>

      {/* Tabs & Search Filter */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: "All Tickets", count: initialTickets.length },
            { id: "open", label: "Open", count: 2 },
            { id: "urgent", label: "Urgent Priority", count: 2 },
            { id: "progress", label: "In Progress", count: 1 },
            { id: "resolved", label: "Resolved", count: 1 },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                  activeTab === tab.id
                    ? "bg-slate-800 text-amber-300"
                    : "bg-slate-200/70 text-slate-700"
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative min-w-[240px]">
          <input
            type="text"
            placeholder="Search tickets, customers, subject..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:bg-white focus:outline-none"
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

      {/* Main Tickets Table */}
      <TicketTable
        tickets={filtered}
        onSelectTicket={(t) => setSelectedTicket(t)}
      />

      {/* Chat / Resolution Panel Modal */}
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
