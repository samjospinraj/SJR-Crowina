"use strict";

import React, { useState } from "react";

export default function ChatPanel({ ticket, onClose, onResolve }) {
  const [messages, setMessages] = useState([
    {
      id: 1,
      sender: "customer",
      name: ticket?.customerName || "Customer",
      time: "10:14 AM",
      text: ticket?.preview || "Hi, I received my package this morning but one of the luxury scent bottles arrived with a cracked seal and leaked. Can I get a replacement or refund?",
    },
    {
      id: 2,
      sender: "agent",
      name: "Elena (SJR Support)",
      time: "10:16 AM",
      text: "Hello! I am so sorry to hear that. I will immediately check the shipment details and organize a swift resolution for you.",
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [isInternalNote, setIsInternalNote] = useState(false);

  const macros = [
    "I've initiated a priority replacement for you.",
    "A full refund of the damaged item has been processed to your original payment method.",
    "Could you please share a quick photo of the damaged seal for our courier insurance?",
    "Here is your real-time courier tracking link: https://track.sjrcrownia.com/live",
  ];

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const newMsg = {
      id: Date.now(),
      sender: isInternalNote ? "note" : "agent",
      name: isInternalNote ? "Internal Note (Specialist)" : "Elena (SJR Support)",
      time: "Just now",
      text: inputText,
    };

    setMessages([...messages, newMsg]);
    setInputText("");
  };

  const handleApplyMacro = (m) => {
    setInputText(m);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/80 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-100 font-bold text-indigo-700">
            {ticket?.customerName?.charAt(0) || "C"}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-extrabold text-slate-900 text-sm">
                {ticket?.customerName || "Customer Support Chat"}
              </h3>
              <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.2 text-[10px] font-bold text-indigo-700">
                {ticket?.id || "TCK-1001"}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Related Order: <span className="font-semibold text-slate-700">#ORD-8924 (₹3,450)</span> • Priority: <span className="font-bold text-rose-600">{ticket?.priority || "High"}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onResolve}
            className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition"
          >
            ✓ Mark Resolved
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200/70"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/40">
        {messages.map((msg) => {
          if (msg.sender === "note") {
            return (
              <div
                key={msg.id}
                className="rounded-2xl border border-amber-300 bg-amber-50/90 p-3 text-xs text-amber-950 animate-seller-fade-up"
              >
                <div className="flex justify-between font-bold text-[11px] text-amber-800">
                  <span>🔒 INTERNAL SPECIALIST NOTE</span>
                  <span>{msg.time}</span>
                </div>
                <p className="mt-1 font-medium">{msg.text}</p>
              </div>
            );
          }

          const isAgent = msg.sender === "agent";

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isAgent ? "items-end" : "items-start"} animate-seller-fade-up`}
            >
              <div className="flex items-center gap-2 text-[11px] text-slate-400 mb-1">
                <span className="font-semibold text-slate-700">{msg.name}</span>
                <span>• {msg.time}</span>
              </div>
              <div
                className={`max-w-md rounded-2xl p-3.5 text-xs font-medium shadow-2xs ${
                  isAgent
                    ? "bg-slate-900 text-white rounded-br-xs"
                    : "bg-white border border-slate-200 text-slate-800 rounded-bl-xs"
                }`}
              >
                {msg.text}
              </div>
            </div>
          );
        })}
      </div>

      {/* Canned Macros Bar */}
      <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
          Quick Response Macros
        </p>
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {macros.map((m, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleApplyMacro(m)}
              className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition"
            >
              {m.slice(0, 32)}…
            </button>
          ))}
        </div>
      </div>

      {/* Input form */}
      <form onSubmit={handleSendMessage} className="border-t border-slate-200 bg-white p-4">
        <div className="mb-2 flex items-center justify-between text-xs">
          <label className="flex items-center gap-2 cursor-pointer text-slate-600 font-semibold">
            <input
              type="checkbox"
              checked={isInternalNote}
              onChange={(e) => setIsInternalNote(e.target.checked)}
              className="rounded accent-amber-500"
            />
            <span className={isInternalNote ? "text-amber-800 font-bold" : ""}>
              Post as Private Agent Note (Customer won't see)
            </span>
          </label>
          <span className="text-[10px] text-slate-400">Shift SLA active</span>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            placeholder={
              isInternalNote
                ? "Write private internal note about this dispute..."
                : "Type your reply to customer..."
            }
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            className={`flex-1 rounded-2xl border px-4 py-3 text-xs font-medium focus:outline-none ${
              isInternalNote
                ? "border-amber-300 bg-amber-50/40 focus:border-amber-500"
                : "border-slate-200 bg-slate-50 focus:border-indigo-600 focus:bg-white"
            }`}
          />
          <button
            type="submit"
            className={`rounded-2xl px-5 py-3 text-xs font-bold text-white transition shadow-sm ${
              isInternalNote
                ? "bg-amber-600 hover:bg-amber-700"
                : "bg-slate-900 hover:bg-slate-800"
            }`}
          >
            {isInternalNote ? "Add Note" : "Send Reply"}
          </button>
        </div>
      </form>
    </div>
  );
}
