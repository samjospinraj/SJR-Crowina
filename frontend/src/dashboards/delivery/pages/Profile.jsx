"use strict";

import React from "react";

export default function Profile() {
  const driver = {
    name: "Alex Mercer",
    id: "SJR-DLV-4092",
    phone: "+91 98450 99112",
    email: "alex.mercer@sjrcrownia-riders.com",
    zone: "Central Bangalore Hub",
    joinedDate: "January 2025",
    rating: 4.96,
    totalTrips: 1248,
    kycStatus: "Verified",
    vehicleType: "Electric Scooter (Ather 450X)",
    vehicleReg: "KA 01 EQ 4821",
    licenseNo: "KA-01-2018-009412",
    licenseExpiry: "Aug 14, 2029",
    insuranceExpiry: "Oct 28, 2027",
  };

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Delivery Agent Profile
          </h1>
          <p className="text-xs text-slate-500">
            KYC credentials, fleet vehicle telemetry, safety compliance & ratings
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-800">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          KYC Fully Verified
        </span>
      </div>

      {/* Driver Identity Card */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="relative">
            <img
              src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&h=200&fit=crop&crop=faces"
              alt={driver.name}
              className="h-24 w-24 rounded-3xl object-cover ring-4 ring-slate-100 shadow-md"
            />
            <span className="absolute -bottom-1 -right-1 rounded-full bg-emerald-500 p-1 text-white shadow-xs">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
              </svg>
            </span>
          </div>

          <div className="flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-black text-slate-900">{driver.name}</h2>
              <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                {driver.id}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {driver.zone} • Member since {driver.joinedDate}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs">
              <span className="font-bold text-amber-500">★ {driver.rating} Rating (480 reviews)</span>
              <span className="text-slate-300">|</span>
              <span className="font-bold text-slate-800">{driver.totalTrips} Completed Drops</span>
              <span className="text-slate-300">|</span>
              <span className="font-bold text-emerald-600">Zero SLA Breaches</span>
            </div>
          </div>
        </div>

        {/* Badges Carousel */}
        <div className="mt-8 border-t border-slate-100 pt-6">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Earned Merit Badges
          </p>
          <div className="mt-3 flex flex-wrap gap-2.5">
            <span className="rounded-2xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900">
              🏆 Top 1% Fleet Performer
            </span>
            <span className="rounded-2xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-900">
              ⚡ 15-Minute Drop Speedster
            </span>
            <span className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900">
              🌧️ Monsoon Delivery Champion
            </span>
            <span className="rounded-2xl border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-bold text-purple-900">
              🛡️ 100% Safe Driving Score
            </span>
          </div>
        </div>
      </div>

      {/* Vehicle & Compliance Grid */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Fleet Vehicle Specs */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">Assigned Fleet Vehicle</h3>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
              Electric Green Fleet
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Vehicle Model</span>
              <span className="font-bold text-slate-900">{driver.vehicleType}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Registration Number</span>
              <span className="font-mono font-bold text-slate-900">{driver.vehicleReg}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Comprehensive Insurance</span>
              <span className="font-bold text-emerald-600">Valid till {driver.insuranceExpiry}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Fast Charging Station</span>
              <span className="font-bold text-slate-900">Indiranagar SJR Charging Bay #3</span>
            </div>
          </div>
        </div>

        {/* License & Government Compliance */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">Driver License & ID</h3>
            <span className="text-xs font-bold text-indigo-600">Active</span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Driving License Number</span>
              <span className="font-mono font-bold text-slate-900">{driver.licenseNo}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">License Validity</span>
              <span className="font-bold text-emerald-600">Valid till {driver.licenseExpiry}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Police Verification Certificate</span>
              <span className="font-bold text-emerald-600">Cleared & Attached ✓</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Emergency Contact</span>
              <span className="font-bold text-slate-900">Sarah Mercer (+91 99120 44551)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
