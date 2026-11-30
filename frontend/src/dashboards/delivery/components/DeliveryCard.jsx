"use strict";

import React from "react";
import { Link } from "react-router-dom";

export default function DeliveryCard({
  order,
  onAction,
  onOpenOtp,
  showActions = true,
}) {
  const {
    id = "ORD-8921",
    customerName = "Priya Sharma",
    customerPhone = "+91 98765 43210",
    pickupAddress = "SJR Central Hub, Indiranagar, 100ft Rd",
    deliveryAddress = "Flat 402, Royal Palms, Koramangala 4th Block",
    distance = "3.8 km",
    duration = "16 mins",
    amount = "₹1,450",
    paymentMode = "Prepaid (UPI)",
    itemsCount = 3,
    status = "In Transit",
    priority = "Express",
    placedAt = "10 mins ago",
    otp = "4892",
  } = order || {};

  const statusColors = {
    "Pending Pickup": "bg-amber-100 text-amber-800 border-amber-300",
    "In Transit": "bg-blue-100 text-blue-800 border-blue-300",
    "Out for Delivery": "bg-emerald-100 text-emerald-800 border-emerald-300",
    "Delivered": "bg-slate-100 text-slate-700 border-slate-300",
  };

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* Top row: Order ID, Priority, Status */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-bold text-slate-900">{id}</span>
          {priority === "Express" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-bold text-rose-700">
              ⚡ Express
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">{placedAt}</span>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
              statusColors[status] || "bg-slate-100 text-slate-800 border-slate-200"
            }`}
          >
            {status}
          </span>
        </div>
      </div>

      {/* Addresses Route Section */}
      <div className="relative mt-4 space-y-4 pl-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-gradient-to-b before:from-indigo-500 before:via-slate-300 before:to-emerald-500">
        {/* Pickup */}
        <div className="relative">
          <span className="absolute -left-6 top-1 h-3 w-3 rounded-full border-2 border-white bg-indigo-600 ring-2 ring-indigo-200" />
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Pickup</p>
          <p className="text-xs font-semibold text-slate-800 leading-snug">{pickupAddress}</p>
        </div>

        {/* Dropoff */}
        <div className="relative">
          <span className="absolute -left-6 top-1 h-3 w-3 rounded-full border-2 border-white bg-emerald-600 ring-2 ring-emerald-200" />
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Delivery</p>
          <p className="text-xs font-semibold text-slate-800 leading-snug">{deliveryAddress}</p>
          <p className="mt-0.5 text-[11px] font-medium text-slate-500">Recipient: <span className="text-slate-700 font-semibold">{customerName}</span></p>
        </div>
      </div>

      {/* Meta Specs: Distance, ETA, Payment */}
      <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs">
        <div>
          <p className="text-[10px] text-slate-400 font-medium">Distance</p>
          <p className="font-bold text-slate-800">{distance}</p>
        </div>
        <div>
          <p className="text-[10px] text-slate-400 font-medium">ETA</p>
          <p className="font-bold text-indigo-700">{duration}</p>
        </div>
        <div>
          <p className="text-[10px] text-slate-400 font-medium">{paymentMode.includes("COD") ? "COD Due" : "Payment"}</p>
          <p className="font-bold text-emerald-700">{amount}</p>
        </div>
      </div>

      {/* Action Footer */}
      {showActions && (
        <div className="mt-4 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <a
            href={`tel:${customerPhone}`}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 active:scale-98"
          >
            <svg className="h-3.5 w-3.5 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
            </svg>
            Call
          </a>

          <Link
            to="/delivery/active"
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 active:scale-98"
          >
            <svg className="h-3.5 w-3.5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
            </svg>
            Navigate
          </Link>

          {onOpenOtp && (
            <button
              type="button"
              onClick={() => onOpenOtp(order)}
              className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 active:scale-98"
            >
              Verify OTP
            </button>
          )}
        </div>
      )}
    </div>
  );
}
