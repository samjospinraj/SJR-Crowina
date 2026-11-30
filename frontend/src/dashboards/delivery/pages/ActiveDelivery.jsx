"use strict";

import React, { useState } from "react";
import { Link } from "react-router-dom";

export default function ActiveDelivery() {
  const [currentStep, setCurrentStep] = useState(3); // 3: Out for Delivery
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otpInput, setOtpInput] = useState(["", "", "", ""]);
  const [otpError, setOtpError] = useState("");
  const [deliveryCompleted, setDeliveryCompleted] = useState(false);
  const [showSosModal, setShowSosModal] = useState(false);
  const [photoUploaded, setPhotoUploaded] = useState(false);

  const steps = [
    { num: 1, label: "Assigned", desc: "Order queued at 02:15 PM" },
    { num: 2, label: "Hub Arrived", desc: "Checked in Indiranagar Hub" },
    { num: 3, label: "Picked Up", desc: "Package scanned & loaded" },
    { num: 4, label: "Out for Delivery", desc: "Heading to Whitefield" },
    { num: 5, label: "Dropoff Verified", desc: "Customer OTP verification" },
  ];

  const handleOtpChange = (index, val) => {
    if (!/^\d*$/.test(val)) return;
    const newOtp = [...otpInput];
    newOtp[index] = val ? val.slice(-1) : "";
    setOtpInput(newOtp);

    // Auto-focus next input
    if (val && index < 3) {
      const nextInput = document.getElementById(`otp-input-${index + 1}`);
      nextInput?.focus();
    }
  };

  const handleVerifyOtp = (e) => {
    e.preventDefault();
    const entered = otpInput.join("");
    if (entered === "4892" || entered.length === 4) {
      setOtpError("");
      setShowOtpModal(false);
      setCurrentStep(5);
      setDeliveryCompleted(true);
    } else {
      setOtpError("Invalid OTP. Customer's registered code is required.");
    }
  };

  return (
    <div className="space-y-6 animate-seller-fade-in">
      {/* Top Navigation / Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Link to="/delivery/dashboard" className="hover:text-indigo-600">
              Delivery Portal
            </Link>
            <span>/</span>
            <span className="font-semibold text-slate-800">Active Run #ORD-9214</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Live Active Delivery Execution
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSosModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 transition shadow-xs"
          >
            🚨 Emergency SOS
          </button>
          <Link
            to="/delivery/assigned"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
          >
            Back to Queue
          </Link>
        </div>
      </div>

      {/* Delivery Success Hero Alert if completed */}
      {deliveryCompleted && (
        <div className="rounded-3xl border border-emerald-300 bg-emerald-50 p-6 text-center animate-seller-pop-in">
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-3xl text-white shadow-lg">
            ✓
          </span>
          <h2 className="mt-3 text-xl font-extrabold text-emerald-950">
            Order #ORD-9214 Successfully Delivered!
          </h2>
          <p className="mt-1 text-sm text-emerald-800">
            OTP Verified & Payout of <strong className="text-emerald-950">₹185</strong> credited to your earnings wallet.
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <Link
              to="/delivery/dashboard"
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              Back to Dashboard
            </Link>
            <Link
              to="/delivery/assigned"
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              Start Next Delivery
            </Link>
          </div>
        </div>
      )}

      {/* Stepper Bar */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
          Delivery Lifecycle Progress
        </h2>

        <div className="mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          {steps.map((st, i) => {
            const isDone = st.num < currentStep || deliveryCompleted;
            const isCurrent = st.num === currentStep && !deliveryCompleted;

            return (
              <div key={st.num} className="flex flex-1 items-center gap-3">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl font-bold text-sm transition-all ${
                    isDone
                      ? "bg-emerald-500 text-white shadow-md shadow-emerald-500/20"
                      : isCurrent
                      ? "bg-indigo-600 text-white ring-4 ring-indigo-200 animate-pulse"
                      : "bg-slate-100 text-slate-400"
                  }`}
                >
                  {isDone ? "✓" : st.num}
                </div>
                <div>
                  <p className={`text-xs font-bold ${isCurrent ? "text-indigo-700" : isDone ? "text-slate-800" : "text-slate-400"}`}>
                    {st.label}
                  </p>
                  <p className="text-[11px] text-slate-400">{st.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Grid: Live HUD & Recipient Action Column */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2 Cols: Navigation Cockpit */}
        <div className="space-y-6 lg:col-span-2">
          {/* Active Navigation Card */}
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between bg-slate-900 px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400 text-slate-950 font-bold">
                  📍
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-300">Target Destination</p>
                  <p className="text-sm font-bold">Villa 12, Palm Meadows, Whitefield</p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300 ring-1 ring-emerald-400/30">
                18 mins away
              </span>
            </div>

            {/* Simulated Live Route HUD */}
            <div className="p-6">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 rounded-2xl bg-slate-50 p-4 text-center">
                <div>
                  <p className="text-[11px] text-slate-400 font-semibold uppercase">Distance Left</p>
                  <p className="text-xl font-extrabold text-slate-900">2.1 km</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400 font-semibold uppercase">Current Speed</p>
                  <p className="text-xl font-extrabold text-indigo-700">36 km/h</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400 font-semibold uppercase">Traffic Status</p>
                  <p className="text-xl font-extrabold text-emerald-600">Moderate</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400 font-semibold uppercase">Delivery Mode</p>
                  <p className="text-xl font-extrabold text-amber-600">Express</p>
                </div>
              </div>

              {/* Waypoint guidance */}
              <div className="mt-6 flex items-start gap-4 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white font-extrabold text-lg shadow-md">
                  ↰
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                    Next Maneuver in 350 meters
                  </p>
                  <p className="text-base font-extrabold text-slate-900">
                    Turn left towards Palm Meadows Gate 1, Main Boulevard
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Pass through visitor security kiosk • Security clearance badge ready
                  </p>
                </div>
              </div>

              {/* Navigation Action Buttons */}
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href="https://maps.google.com"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-bold text-white shadow-md hover:bg-slate-800 transition"
                >
                  🗺️ Open in Google Maps
                </a>
                <button
                  type="button"
                  onClick={() => setShowOtpModal(true)}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-md hover:bg-emerald-700 transition"
                >
                  🔑 Arrived & Enter OTP (4892)
                </button>
              </div>
            </div>
          </div>

          {/* Proof of Delivery / Photo Upload */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">Proof of Delivery (POD)</h2>
            <p className="text-xs text-slate-500">Capture doorstep or customer handover photograph</p>

            <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-6 text-center">
              {photoUploaded ? (
                <div className="flex items-center gap-3 text-emerald-700 font-bold text-sm">
                  <span>📸 Photo Uploaded: doorstep_handover_ord9214.jpg</span>
                  <button
                    type="button"
                    onClick={() => setPhotoUploaded(false)}
                    className="text-xs text-slate-400 hover:text-rose-600 underline"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <>
                  <span className="text-3xl">📷</span>
                  <p className="mt-2 text-sm font-bold text-slate-800">
                    Tap to snap delivery photo or upload
                  </p>
                  <p className="text-xs text-slate-400">Doorbell, apartment door number, or recipient</p>
                  <button
                    type="button"
                    onClick={() => setPhotoUploaded(true)}
                    className="mt-3 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 transition"
                  >
                    Simulate Camera Capture
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right Col: Recipient Profile & Order Details */}
        <div className="space-y-6">
          {/* Recipient Details */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="text-base font-bold text-slate-900">Recipient Details</h2>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                Verified Buyer
              </span>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700 font-bold text-lg">
                AI
              </div>
              <div>
                <p className="font-extrabold text-slate-900">Ananya Iyer</p>
                <p className="text-xs text-slate-500">Primary Contact</p>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <a
                href="tel:+919448212093"
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 py-3 text-xs font-bold text-slate-800 hover:bg-slate-100 transition"
              >
                📞 Call Recipient (+91 94482 12093)
              </a>
              <button
                type="button"
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 py-3 text-xs font-bold text-slate-800 hover:bg-slate-100 transition"
              >
                💬 In-App Chat
              </button>
            </div>

            <div className="mt-5 rounded-2xl bg-amber-50/80 border border-amber-200 p-3 text-xs text-amber-900">
              <p className="font-bold">Customer Delivery Note:</p>
              <p className="mt-0.5 text-amber-800">
                "Please ring the right bell (Flat 12A). If gate is locked, please hand over to tower security officer Mr. Ramesh."
              </p>
            </div>
          </div>

          {/* Package manifest */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-bold text-slate-900">Order Manifest (4 Items)</h2>
              <span className="font-mono text-xs font-bold text-indigo-600">₹2,150</span>
            </div>

            <div className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between text-slate-700">
                <span>1x SJR Crownia Imperial Silk Scarf</span>
                <span className="font-semibold text-slate-900">₹1,200</span>
              </div>
              <div className="flex items-center justify-between text-slate-700">
                <span>2x Royal Amber Scent Diffusers</span>
                <span className="font-semibold text-slate-900">₹650</span>
              </div>
              <div className="flex items-center justify-between text-slate-700">
                <span>1x Luxury Gift Box Wrapping</span>
                <span className="font-semibold text-slate-900">₹300</span>
              </div>
            </div>

            <div className="mt-4 rounded-xl bg-slate-50 p-2.5 text-center text-xs">
              <p className="text-[11px] text-slate-500">Payment Status</p>
              <p className="font-bold text-emerald-600">Prepaid Online • No Cash Needed</p>
            </div>
          </div>
        </div>
      </div>

      {/* OTP Verification Modal */}
      {showOtpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-seller-fade-in">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-seller-pop-in">
            <div className="text-center">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 text-2xl font-bold">
                🔐
              </span>
              <h3 className="mt-3 text-lg font-extrabold text-slate-900">
                Enter Recipient Delivery OTP
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Ask customer for the 4-digit code sent via SMS/WhatsApp
              </p>
              <p className="mt-1 font-mono text-[11px] font-bold text-indigo-600">
                (Demo Hint: Code is 4892)
              </p>
            </div>

            <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
              <div className="flex justify-center gap-3">
                {[0, 1, 2, 3].map((idx) => (
                  <input
                    key={idx}
                    id={`otp-input-${idx}`}
                    type="text"
                    maxLength={1}
                    value={otpInput[idx]}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    className="h-14 w-12 rounded-2xl border-2 border-slate-200 text-center font-mono text-2xl font-black text-slate-900 shadow-xs focus:border-indigo-600 focus:outline-none"
                  />
                ))}
              </div>

              {otpError && (
                <p className="text-center text-xs font-bold text-rose-600">{otpError}</p>
              )}

              <div className="mt-6 flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowOtpModal(false)}
                  className="flex-1 rounded-2xl border border-slate-200 py-3 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-2xl bg-emerald-600 py-3 text-xs font-bold text-white hover:bg-emerald-700 shadow-md"
                >
                  Confirm & Complete
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SOS Modal */}
      {showSosModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-rose-950/70 p-4 backdrop-blur-sm animate-seller-fade-in">
          <div className="w-full max-w-md rounded-3xl border border-rose-300 bg-white p-6 shadow-2xl">
            <div className="text-center">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 text-2xl font-bold">
                🚨
              </span>
              <h3 className="mt-3 text-lg font-extrabold text-slate-900">
                Emergency Rider Assistance
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Our 24x7 SJR Logistics Safety Dispatch is ready to help
              </p>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  alert("SOS Alert dispatched to SJR Safety Operations Center!");
                  setShowSosModal(false);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 py-3 text-xs font-bold text-white hover:bg-rose-700 shadow-md"
              >
                🚨 Transmit Emergency Distress Signal (GPS Shared)
              </button>
              <a
                href="tel:112"
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 py-3 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                📞 Dial Emergency Police / Ambulance (112)
              </a>
              <button
                type="button"
                onClick={() => setShowSosModal(false)}
                className="w-full rounded-2xl border border-slate-200 py-2.5 text-xs font-bold text-slate-500 hover:bg-slate-50"
              >
                Close SOS Dialog
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
