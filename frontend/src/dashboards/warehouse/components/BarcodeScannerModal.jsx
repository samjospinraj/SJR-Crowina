"use strict";

import React, { useState } from "react";

export default function BarcodeScannerModal({ isOpen, onClose }) {
  const [scannedItem, setScannedItem] = useState(null);
  const [scanning, setScanning] = useState(false);

  if (!isOpen) return null;

  const mockSamples = [
    {
      sku: "SKU-CRW-104",
      name: "Imperial Embroidered Velvet Blazer (Black / 42)",
      barcode: "8901248001042",
      category: "Luxury Apparel",
      inStock: 14,
      location: "Aisle A • Rack 03 • Bin 14",
      unitCost: "₹4,200",
      reorderPoint: 20,
      status: "Low Stock Alert",
    },
    {
      sku: "SKU-CRW-208",
      name: "SJR Crownia Imperial Amber Extrait de Parfum (100ml)",
      barcode: "8901248002087",
      category: "Fragrances & Cosmetics",
      inStock: 68,
      location: "Aisle B • Rack 04 • Bin 02 (Vault)",
      unitCost: "₹1,850",
      reorderPoint: 30,
      status: "Healthy Stock",
    },
  ];

  const handleSimulateScan = (item) => {
    setScanning(true);
    setTimeout(() => {
      setScanning(false);
      setScannedItem(item);
    }, 600);
  };

  const handleAdjustStock = (delta) => {
    if (!scannedItem) return;
    setScannedItem({
      ...scannedItem,
      inStock: Math.max(0, scannedItem.inStock + delta),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm animate-seller-fade-in">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-seller-pop-in">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800 text-lg font-bold">
              📷
            </span>
            <div>
              <h3 className="font-extrabold text-slate-900 text-base">
                Optical Barcode & QR Scanner
              </h3>
              <p className="text-[11px] text-slate-500">Live camera WMS inventory lookup</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
          >
            ✕
          </button>
        </div>

        {/* Viewfinder simulation */}
        <div className="relative mt-4 flex h-56 w-full flex-col items-center justify-center overflow-hidden rounded-2xl bg-slate-950 text-white">
          <div className="relative flex h-36 w-64 items-center justify-center rounded-2xl border-2 border-dashed border-amber-400/80">
            {/* Animated Laser Line */}
            <div className="absolute inset-x-0 h-0.5 bg-amber-400 shadow-[0_0_12px_#f59e0b] animate-bounce" />
            <p className="text-[11px] font-mono text-slate-400">Align Barcode within Guide</p>
          </div>
          {scanning && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80">
              <span className="text-amber-400 font-bold text-xs animate-pulse">
                ⚡ Decoding 1D/2D symbology…
              </span>
            </div>
          )}
        </div>

        {/* Quick simulator buttons */}
        <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 p-2.5 text-xs">
          <span className="font-bold text-slate-600">Scan Test SKUs:</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleSimulateScan(mockSamples[0])}
              className="rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-1 font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              Velvet Blazer (104)
            </button>
            <button
              type="button"
              onClick={() => handleSimulateScan(mockSamples[1])}
              className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100"
            >
              Amber Perfume (208)
            </button>
          </div>
        </div>

        {/* Scanned result card */}
        {scannedItem && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm animate-seller-fade-up">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <span className="font-mono text-xs font-bold text-amber-700">
                  {scannedItem.sku}
                </span>
                <h4 className="text-sm font-bold text-slate-900 leading-snug">
                  {scannedItem.name}
                </h4>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  scannedItem.status.includes("Low")
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {scannedItem.status}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-slate-50 p-2">
                <span className="text-[10px] text-slate-400 font-semibold uppercase">Bin Rack Coordinates</span>
                <p className="font-bold text-slate-900 mt-0.5">{scannedItem.location}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-2">
                <span className="text-[10px] text-slate-400 font-semibold uppercase">Barcode Symbology</span>
                <p className="font-mono font-bold text-slate-900 mt-0.5">{scannedItem.barcode}</p>
              </div>
            </div>

            {/* Quick stock adjustment actions */}
            <div className="mt-4 flex items-center justify-between rounded-xl bg-indigo-50/60 p-3">
              <div>
                <span className="text-[11px] font-semibold text-indigo-900">Physical Stock Count</span>
                <p className="text-xl font-black text-indigo-950">{scannedItem.inStock} Units</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAdjustStock(-1)}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-white border border-indigo-200 font-bold text-slate-700 hover:bg-slate-100"
                >
                  -1
                </button>
                <button
                  type="button"
                  onClick={() => handleAdjustStock(1)}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-white border border-indigo-200 font-bold text-slate-700 hover:bg-slate-100"
                >
                  +1
                </button>
                <button
                  type="button"
                  onClick={() => handleAdjustStock(10)}
                  className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 shadow-2xs"
                >
                  +10 Intake
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Close Scanner
          </button>
        </div>
      </div>
    </div>
  );
}
