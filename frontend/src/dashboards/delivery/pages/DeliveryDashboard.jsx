"use strict";

import React, { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import DeliveryStats from "../components/DeliveryStats";
import DeliveryCard from "../components/DeliveryCard";

export default function DeliveryDashboard() {
  const { driverStatus } = useOutletContext() || { driverStatus: "online" };
  const [activeTab, setActiveTab] = useState("all");
  const [newOrderAlert, setNewOrderAlert] = useState(true);

  const activeOrder = {
    id: "ORD-9214",
    customerName: "Ananya Iyer",
    customerPhone: "+91 94482 12093",
    pickupAddress: "SJR Mega Warehouse Indiranagar, Dock 4",
    deliveryAddress: "Villa 12, Palm Meadows, Whitefield",
    distance: "5.4 km",
    duration: "18 mins",
    amount: "₹2,150",
    paymentMode: "Prepaid (Credit Card)",
    itemsCount: 4,
    status: "In Transit",
    priority: "Express",
    placedAt: "8 mins ago",
  };

  const upcomingOrders = [
    {
      id: "ORD-9215",
      customerName: "Vikram Malhotra",
      customerPhone: "+91 98801 34567",
      pickupAddress: "SJR Crownia Hub, Koramangala 80ft Rd",
      deliveryAddress: "Flat 801, Prestige Oasis, HSR Sector 2",
      distance: "3.2 km",
      duration: "14 mins",
      amount: "₹890",
      paymentMode: "Cash on Delivery (₹890)",
      itemsCount: 2,
      status: "Pending Pickup",
      priority: "Standard",
      placedAt: "15 mins ago",
    },
    {
      id: "ORD-9216",
      customerName: "Meera Sen",
      customerPhone: "+91 97410 88921",
      pickupAddress: "SJR Central Logistics, Bellandur",
      deliveryAddress: "Apt 204, Green Glen Layout, Bellandur",
      distance: "2.1 km",
      duration: "9 mins",
      amount: "₹3,400",
      paymentMode: "Prepaid",
      itemsCount: 5,
      status: "Pending Pickup",
      priority: "Express",
      placedAt: "22 mins ago",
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
                Shift Active • Central Zone
              </span>
              <span className="text-xs text-slate-400">ID: SJR-DLV-4092</span>
            </div>
            <h1 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
              Welcome back, Alex!
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              You are currently <span className="font-bold text-amber-300 uppercase">{driverStatus}</span>. 4 assigned drops in your batch today.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/delivery/active"
              className="inline-flex items-center gap-2 rounded-2xl bg-amber-400 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-md transition hover:bg-amber-300 hover:shadow-lg active:scale-95"
            >
              <span>🚚 Resume Active Run</span>
              <span className="rounded-full bg-slate-950/20 px-2 py-0.5 text-xs font-black">
                18m ETA
              </span>
            </Link>

            <Link
              to="/delivery/earnings"
              className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
            >
              💰 Wallet ₹2,840
            </Link>
          </div>
        </div>
      </div>

      {/* New Incoming Order Broadcast Pill */}
      {newOrderAlert && (
        <div className="flex items-center justify-between rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm animate-seller-fade-up">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white font-bold text-lg animate-bounce">
              ⚡
            </span>
            <div>
              <p className="text-sm font-bold text-amber-950">
                Incoming Delivery Request nearby (0.9 km away)
              </p>
              <p className="text-xs text-amber-800">
                Est. Payout: <strong className="text-slate-900">₹140</strong> • Indira Nagar 12th Main • 2 Items
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNewOrderAlert(false)}
              className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 transition"
            >
              Accept (+45s)
            </button>
            <button
              type="button"
              onClick={() => setNewOrderAlert(false)}
              className="rounded-xl border border-amber-300 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* KPI Stats Grid */}
      <DeliveryStats />

      {/* Live Route Simulation Map & Active Order Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2 Cols: Live Map Visualizer */}
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Live GPS Route Radar</h2>
              <p className="text-xs text-slate-500">Live telemetry tracking for order #ORD-9214</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-bold text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
              Live 4G GPS Link
            </span>
          </div>

          {/* Simulated Interactive Radar Screen */}
          <div className="relative h-72 w-full bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-6 text-white overflow-hidden">
            {/* Grid background lines */}
            <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:2rem_2rem] opacity-30" />

            {/* Simulated Animated Road Pathway */}
            <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
              <path
                d="M 50 200 Q 220 50 480 180 T 800 120"
                fill="none"
                stroke="#3b82f6"
                strokeWidth="4"
                strokeDasharray="6 6"
                className="animate-[dash_20s_linear_infinite]"
              />
            </svg>

            {/* Warehouse Marker */}
            <div className="absolute left-10 top-40 flex flex-col items-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-600 text-lg shadow-lg ring-4 ring-indigo-400/30">
                🏭
              </div>
              <span className="mt-1 rounded-md bg-slate-900/90 px-2 py-0.5 text-[10px] font-bold text-indigo-300">
                Indiranagar Hub
              </span>
            </div>

            {/* Moving Rider Marker */}
            <div className="absolute left-1/2 top-28 -translate-x-1/2 flex flex-col items-center animate-bounce">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400 text-xl font-bold text-slate-950 shadow-xl ring-4 ring-amber-300/40">
                🛵
              </div>
              <span className="mt-1 rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                You (34 km/h)
              </span>
            </div>

            {/* Destination Marker */}
            <div className="absolute right-12 top-20 flex flex-col items-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-600 text-lg shadow-lg ring-4 ring-emerald-400/30">
                🏡
              </div>
              <span className="mt-1 rounded-md bg-slate-900/90 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                Whitefield Drop
              </span>
            </div>

            {/* Bottom HUD Overlay */}
            <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between rounded-2xl bg-slate-900/85 p-3 backdrop-blur-md border border-white/10 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-bold text-amber-400">Next turn in 400m:</span>
                <span className="text-slate-300">Take left onto Outer Ring Rd</span>
              </div>
              <div className="flex items-center gap-3 font-semibold">
                <span className="text-slate-300">Speed: 34 km/h</span>
                <span className="text-emerald-400">Remaining: 2.1 km (7m)</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between bg-slate-50 px-6 py-3 text-xs font-medium text-slate-600">
            <span>Route optimized via SJR AI Routing Engine</span>
            <Link to="/delivery/active" className="font-bold text-indigo-600 hover:text-indigo-800">
              Open Fullscreen HUD →
            </Link>
          </div>
        </div>

        {/* Right Col: Active Run Delivery Card */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Current Active Drop</h2>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
              In Progress
            </span>
          </div>

          <DeliveryCard order={activeOrder} showActions={true} />
        </div>
      </div>

      {/* Assigned Batched Orders List */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Upcoming Batch Deliveries</h2>
            <p className="text-xs text-slate-500">Pickups and dropoffs queued for your shift today</p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/delivery/assigned"
              className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800"
            >
              View All 4 Orders →
            </Link>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {upcomingOrders.map((order) => (
            <DeliveryCard key={order.id} order={order} showActions={true} />
          ))}
        </div>
      </div>
    </div>
  );
}
