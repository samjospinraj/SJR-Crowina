"use strict";

import React, { useState } from "react";

export default function DeliveryHistory() {
  const [filterPeriod, setFilterPeriod] = useState("today");
  const [selectedTrip, setSelectedTrip] = useState(null);

  const historyTrips = [
    {
      id: "ORD-9190",
      customer: "Rohan Verma",
      date: "Nov 08, 2026 • 01:20 PM",
      pickup: "SJR Indiranagar Hub",
      destination: "7th Block, Koramangala",
      distance: "4.2 km",
      timeTaken: "24 mins",
      basePay: "₹95",
      distancePay: "₹45",
      surge: "₹30",
      tip: "₹50",
      totalEarned: "₹220",
      rating: 5,
      status: "Delivered",
      proofImg: "doorstep_9190.jpg",
    },
    {
      id: "ORD-9188",
      customer: "Kavita Rao",
      date: "Nov 08, 2026 • 11:45 AM",
      pickup: "SJR Central Logistics",
      destination: "Brigade Road, Ashok Nagar",
      distance: "2.8 km",
      timeTaken: "16 mins",
      basePay: "₹85",
      distancePay: "₹30",
      surge: "₹20",
      tip: "₹30",
      totalEarned: "₹165",
      rating: 5,
      status: "Delivered",
      proofImg: "doorstep_9188.jpg",
    },
    {
      id: "ORD-9182",
      customer: "Arjun Nair",
      date: "Nov 07, 2026 • 07:15 PM",
      pickup: "SJR Whitefield DC",
      destination: "ITPL Main Rd, Whitefield",
      distance: "3.5 km",
      timeTaken: "20 mins",
      basePay: "₹90",
      distancePay: "₹40",
      surge: "₹50",
      tip: "₹40",
      totalEarned: "₹220",
      rating: 5,
      status: "Delivered",
      proofImg: "doorstep_9182.jpg",
    },
    {
      id: "ORD-9175",
      customer: "Deepika Padukone",
      date: "Nov 07, 2026 • 04:30 PM",
      pickup: "SJR Indiranagar Hub",
      destination: "Lavelle Road, Shanthala Nagar",
      distance: "5.1 km",
      timeTaken: "28 mins",
      basePay: "₹100",
      distancePay: "₹55",
      surge: "₹40",
      tip: "₹100",
      totalEarned: "₹295",
      rating: 5,
      status: "Delivered",
      proofImg: "doorstep_9175.jpg",
    },
  ];

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Delivery Trip History
          </h1>
          <p className="text-xs text-slate-500">
            Log of completed dropoffs, customer ratings, and verified payouts
          </p>
        </div>

        <div className="flex items-center gap-2">
          {["today", "week", "month"].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setFilterPeriod(p)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition ${
                filterPeriod === p
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              {p === "today" ? "Today" : p === "week" ? "This Week" : "This Month"}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Chips */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs text-slate-500 font-semibold uppercase">Total Trips</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">42 Drops</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs text-slate-500 font-semibold uppercase">Total Payouts</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">₹8,490</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs text-slate-500 font-semibold uppercase">Distance Covered</p>
          <p className="text-2xl font-extrabold text-indigo-700 mt-1">168 km</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs text-slate-500 font-semibold uppercase">Customer Rating</p>
          <p className="text-2xl font-extrabold text-amber-500 mt-1">★ 4.96</p>
        </div>
      </div>

      {/* History Table */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50 font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3.5">Trip & Order ID</th>
                <th className="px-6 py-3.5">Customer & Recipient</th>
                <th className="px-6 py-3.5">Pickup → Drop</th>
                <th className="px-6 py-3.5">Distance & Time</th>
                <th className="px-6 py-3.5">Earned</th>
                <th className="px-6 py-3.5">Rating</th>
                <th className="px-6 py-3.5 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {historyTrips.map((trip) => (
                <tr key={trip.id} className="transition hover:bg-slate-50/80">
                  <td className="px-6 py-4">
                    <p className="font-mono font-bold text-slate-900">{trip.id}</p>
                    <p className="text-[11px] text-slate-400">{trip.date}</p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-semibold text-slate-800">{trip.customer}</p>
                    <span className="inline-block rounded-full bg-emerald-50 px-2 py-0.2 text-[10px] font-bold text-emerald-700">
                      Delivered ✓
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-[11px] text-slate-500">{trip.pickup}</p>
                    <p className="text-xs font-semibold text-slate-800">→ {trip.destination}</p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-bold text-slate-800">{trip.distance}</p>
                    <p className="text-[11px] text-slate-400">{trip.timeTaken}</p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-extrabold text-emerald-700 text-sm">{trip.totalEarned}</p>
                    <p className="text-[10px] text-slate-400">Incl. tip {trip.tip}</p>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-bold text-amber-500">{"★".repeat(trip.rating)}</span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedTrip(trip)}
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-indigo-600 hover:bg-slate-50 transition"
                    >
                      Breakdown
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Trip Breakdown Drawer Modal */}
      {selectedTrip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-seller-fade-in">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-seller-pop-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="font-mono text-xs font-bold text-slate-400">PAYOUT RECEIPT</span>
                <h3 className="text-lg font-black text-slate-900">{selectedTrip.id}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTrip(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Base Delivery Fare</span>
                <span className="font-bold text-slate-900">{selectedTrip.basePay}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Distance Compensation ({selectedTrip.distance})</span>
                <span className="font-bold text-slate-900">{selectedTrip.distancePay}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Peak Surge Multiplier</span>
                <span className="font-bold text-indigo-600">{selectedTrip.surge}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Customer Gratuity / Tip</span>
                <span className="font-bold text-emerald-600">{selectedTrip.tip}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-sm font-extrabold text-slate-900">
                <span>Net Credited to Rider Wallet</span>
                <span className="text-emerald-700 text-base">{selectedTrip.totalEarned}</span>
              </div>
            </div>

            <div className="mt-5 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
              <p className="font-bold text-slate-800">Dropoff Verified</p>
              <p className="text-[11px] text-slate-500">{selectedTrip.date}</p>
              <p className="text-[11px] text-emerald-600 font-semibold mt-1">Recipient gave a 5-star rating: "Super fast and courteous rider!"</p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedTrip(null)}
              className="mt-5 w-full rounded-2xl bg-slate-900 py-3 text-xs font-bold text-white hover:bg-slate-800"
            >
              Close Breakdown
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
