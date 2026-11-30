"use strict";

import React, { useState } from "react";

export default function Settings() {
  const [navApp, setNavApp] = useState("google");
  const [autoAccept, setAutoAccept] = useState(false);
  const [radius, setRadius] = useState(6);
  const [audioAlerts, setAudioAlerts] = useState(true);
  const [batterySave, setBatterySave] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = (e) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="space-y-6 animate-seller-fade-in max-w-4xl">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Delivery Fleet Settings
          </h1>
          <p className="text-xs text-slate-500">
            Navigation preferences, order radius, audio notifications & shift schedules
          </p>
        </div>

        {saved && (
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 animate-seller-pop-in">
            ✓ Settings Saved Successfully!
          </span>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Navigation & Maps */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-slate-900">Preferred Navigation Map</h2>
          <p className="text-xs text-slate-500">
            Select which mapping client should open automatically when tapping Navigate
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { id: "google", label: "Google Maps", desc: "Fastest traffic reroutes" },
              { id: "apple", label: "Apple Maps", desc: "Turn-by-turn guidance" },
              { id: "waze", label: "Waze", desc: "Community hazard alerts" },
            ].map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => setNavApp(app.id)}
                className={`rounded-2xl border p-4 text-left transition ${
                  navApp === app.id
                    ? "border-indigo-600 bg-indigo-50/50 shadow-xs ring-2 ring-indigo-200"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <p className="font-bold text-slate-900 text-sm">{app.label}</p>
                <p className="text-[11px] text-slate-500 mt-1">{app.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Dispatch & Order Preferences */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
          <h2 className="text-base font-bold text-slate-900">Order Dispatch Radius</h2>

          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-700">
              <span>Maximum Delivery Radius</span>
              <span className="font-bold text-indigo-600 text-sm">{radius} km</span>
            </div>
            <input
              type="range"
              min="2"
              max="15"
              step="1"
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              className="mt-2 w-full accent-indigo-600 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-semibold">
              <span>2 km (Local neighborhood)</span>
              <span>15 km (Wide city zone)</span>
            </div>
          </div>

          <div className="space-y-4 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-900">Auto-Accept Next Order</p>
                <p className="text-[11px] text-slate-500">Automatically queue compatible orders along current route</p>
              </div>
              <input
                type="checkbox"
                checked={autoAccept}
                onChange={(e) => setAutoAccept(e.target.checked)}
                className="h-5 w-5 rounded-md accent-indigo-600 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-900">Audible Delivery Alerts</p>
                <p className="text-[11px] text-slate-500">Play distinctive chime when new pickup arrives</p>
              </div>
              <input
                type="checkbox"
                checked={audioAlerts}
                onChange={(e) => setAudioAlerts(e.target.checked)}
                className="h-5 w-5 rounded-md accent-indigo-600 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-900">Battery Saver Mode</p>
                <p className="text-[11px] text-slate-500">Reduces GPS refresh rate when stopped</p>
              </div>
              <input
                type="checkbox"
                checked={batterySave}
                onChange={(e) => setBatterySave(e.target.checked)}
                className="h-5 w-5 rounded-md accent-indigo-600 cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="submit"
            className="rounded-2xl bg-slate-900 px-6 py-3 text-xs font-bold text-white shadow-md hover:bg-slate-800 transition active:scale-95"
          >
            Save All Preferences
          </button>
        </div>
      </form>
    </div>
  );
}
