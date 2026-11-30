"use strict";

import React, { useState } from "react";

export default function InventoryList() {
  const [activeCategory, setActiveCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [inventory, setInventory] = useState([
    {
      sku: "SKU-CRW-104",
      barcode: "8901248001042",
      name: "Imperial Embroidered Velvet Blazer (Black / 42)",
      category: "Apparel",
      stock: 3,
      minReserve: 20,
      cost: "₹4,200",
      retail: "₹8,900",
      location: "A-03-14",
      status: "Low Stock",
    },
    {
      sku: "SKU-CRW-208",
      barcode: "8901248002087",
      name: "Crownia Imperial Amber Extrait de Parfum (100ml)",
      category: "Fragrances",
      stock: 68,
      minReserve: 30,
      cost: "₹1,850",
      retail: "₹4,500",
      location: "B-04-02",
      status: "Healthy",
    },
    {
      sku: "SKU-CRW-312",
      barcode: "8901248003121",
      name: "Cashmere Pashmina Shawl (Royal Navy)",
      category: "Apparel",
      stock: 5,
      minReserve: 25,
      cost: "₹3,400",
      retail: "₹7,200",
      location: "C-01-09",
      status: "Low Stock",
    },
    {
      sku: "SKU-CRW-540",
      barcode: "8901248005408",
      name: "Rose Gold Crownia Chronograph Watch",
      category: "Jewelry",
      stock: 2,
      minReserve: 15,
      cost: "₹12,000",
      retail: "₹24,900",
      location: "V-01-04",
      status: "Critical",
    },
    {
      sku: "SKU-CRW-881",
      barcode: "8901248008812",
      name: "Italian Calfskin Oxford Dress Shoes (Brown / 43)",
      category: "Footwear",
      stock: 44,
      minReserve: 20,
      cost: "₹5,100",
      retail: "₹11,500",
      location: "D-02-18",
      status: "Healthy",
    },
  ]);

  const filtered = inventory.filter((item) => {
    const matchesCat =
      activeCategory === "all" ||
      item.category.toLowerCase() === activeCategory.toLowerCase();

    const matchesSearch =
      item.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.barcode.includes(searchQuery) ||
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.location.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesCat && matchesSearch;
  });

  const handleAdjust = (sku, delta) => {
    setInventory(
      inventory.map((item) => {
        if (item.sku === sku) {
          const newStock = Math.max(0, item.stock + delta);
          let newStatus = "Healthy";
          if (newStock <= 5) newStatus = "Critical";
          else if (newStock <= item.minReserve) newStatus = "Low Stock";
          return { ...item, stock: newStock, status: newStatus };
        }
        return item;
      })
    );
  };

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Inventory & SKU Master Catalog
          </h1>
          <p className="text-xs text-slate-500">
            Real-time multi-bin locations, stock valuation, and reorder levels
          </p>
        </div>

        <button
          type="button"
          onClick={() => alert("Add New SKU dialog")}
          className="inline-flex items-center gap-2 rounded-2xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-xs hover:bg-amber-400 transition"
        >
          <span>+ Add New SKU to Warehouse</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          {["all", "apparel", "fragrances", "jewelry", "footwear"].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition ${
                activeCategory === cat
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {cat === "all" ? "All Categories" : cat}
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px]">
          <input
            type="text"
            placeholder="Search SKU, barcode, title, bin..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none"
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

      {/* Main Table */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 font-bold uppercase text-slate-500 border-b border-slate-100">
              <tr>
                <th className="px-6 py-3.5">SKU & Barcode</th>
                <th className="px-6 py-3.5">Item Description</th>
                <th className="px-6 py-3.5">Category</th>
                <th className="px-6 py-3.5">Bin Coordinates</th>
                <th className="px-6 py-3.5">Cost / Retail</th>
                <th className="px-6 py-3.5">Quantity on Hand</th>
                <th className="px-6 py-3.5 text-right">Quick Adjust</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {filtered.map((item) => (
                <tr key={item.sku} className="hover:bg-slate-50">
                  <td className="px-6 py-4">
                    <p className="font-mono font-bold text-slate-900">{item.sku}</p>
                    <p className="font-mono text-[10px] text-slate-400">{item.barcode}</p>
                  </td>
                  <td className="px-6 py-4 max-w-xs">
                    <p className="font-bold text-slate-900">{item.name}</p>
                    <span
                      className={`inline-block mt-1 rounded-full px-2 py-0.2 text-[10px] font-bold ${
                        item.status === "Critical"
                          ? "bg-rose-100 text-rose-800"
                          : item.status === "Low Stock"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {item.status} (Min {item.minReserve})
                    </span>
                  </td>
                  <td className="px-6 py-4 font-semibold text-slate-700">
                    {item.category}
                  </td>
                  <td className="px-6 py-4 font-mono font-bold text-indigo-700">
                    {item.location}
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-bold text-slate-900">{item.cost}</p>
                    <p className="text-[10px] text-slate-400">MSRP: {item.retail}</p>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-black text-slate-900 text-sm">
                      {item.stock} Units
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAdjust(item.sku, -1)}
                        className="h-7 w-7 rounded-lg border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-100"
                      >
                        -1
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdjust(item.sku, 1)}
                        className="h-7 w-7 rounded-lg border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-100"
                      >
                        +1
                      </button>
                    </div>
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
