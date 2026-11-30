"use strict";

import React, { useState } from "react";
import DeliveryCard from "../components/DeliveryCard";

export default function AssignedOrders() {
  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [optimized, setOptimized] = useState(false);

  const initialOrders = [
    {
      id: "ORD-9214",
      customerName: "Ananya Iyer",
      customerPhone: "+91 94482 12093",
      pickupAddress: "SJR Mega Warehouse Indiranagar, Dock 4",
      deliveryAddress: "Villa 12, Palm Meadows, Whitefield",
      distance: "5.4 km",
      duration: "18 mins",
      amount: "₹2,150",
      paymentMode: "Prepaid",
      itemsCount: 4,
      status: "In Transit",
      priority: "Express",
      placedAt: "8 mins ago",
    },
    {
      id: "ORD-9215",
      customerName: "Vikram Malhotra",
      customerPhone: "+91 98801 34567",
      pickupAddress: "SJR Crownia Hub, Koramangala 80ft Rd",
      deliveryAddress: "Flat 801, Prestige Oasis, HSR Sector 2",
      distance: "3.2 km",
      duration: "14 mins",
      amount: "₹890",
      paymentMode: "Cash on Delivery",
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
    {
      id: "ORD-9217",
      customerName: "Rahul Dravid",
      customerPhone: "+91 98450 11223",
      pickupAddress: "SJR Indiranagar Hub, 100ft Rd",
      deliveryAddress: "House 45, 4th Main, Domlur Layout",
      distance: "4.0 km",
      duration: "15 mins",
      amount: "₹1,120",
      paymentMode: "Prepaid",
      itemsCount: 1,
      status: "Pending Pickup",
      priority: "Standard",
      placedAt: "30 mins ago",
    },
    {
      id: "ORD-9218",
      customerName: "Sneha Reddy",
      customerPhone: "+91 99002 99881",
      pickupAddress: "SJR Koramangala Hub, 5th Block",
      deliveryAddress: "Penthouse 14B, Divyasree 77 Place, Yemalur",
      distance: "6.8 km",
      duration: "24 mins",
      amount: "₹4,890",
      paymentMode: "Prepaid",
      itemsCount: 6,
      status: "Pending Pickup",
      priority: "Express",
      placedAt: "45 mins ago",
    },
  ];

  const filteredOrders = initialOrders.filter((ord) => {
    const matchesTab =
      activeTab === "all" ||
      (activeTab === "transit" && ord.status === "In Transit") ||
      (activeTab === "pending" && ord.status === "Pending Pickup") ||
      (activeTab === "express" && ord.priority === "Express");

    const matchesSearch =
      ord.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ord.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ord.deliveryAddress.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesTab && matchesSearch;
  });

  return (
    <div className="space-y-6 animate-seller-fade-in">
      {/* Header & Controls */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Assigned Delivery Queue ({initialOrders.length})
          </h1>
          <p className="text-xs text-slate-500">
            Current shift batch orders assigned for delivery today
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setOptimized(true)}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition shadow-xs ${
              optimized
                ? "bg-emerald-600 text-white"
                : "bg-indigo-600 text-white hover:bg-indigo-700"
            }`}
          >
            <span>{optimized ? "✓ Route Optimized (Saves 34 mins)" : "⚡ AI Route Optimizer"}</span>
          </button>
        </div>
      </div>

      {/* Tabs & Search Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: "All Orders", count: 5 },
            { id: "transit", label: "In Transit", count: 1 },
            { id: "pending", label: "Pending Pickup", count: 4 },
            { id: "express", label: "Express Priority", count: 3 },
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

        {/* Search input */}
        <div className="relative min-w-[240px]">
          <input
            type="text"
            placeholder="Search orders, recipient, area..."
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

      {/* Orders Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {filteredOrders.map((order) => (
          <DeliveryCard key={order.id} order={order} showActions={true} />
        ))}
      </div>

      {filteredOrders.length === 0 && (
        <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center text-slate-500">
          <p className="text-3xl">📦</p>
          <p className="mt-2 text-sm font-bold text-slate-700">No matching orders found</p>
          <p className="text-xs text-slate-400">Try adjusting your filter or search query</p>
        </div>
      )}
    </div>
  );
}
