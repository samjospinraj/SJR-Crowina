"use strict";

import React, { useState } from "react";

export default function Earnings() {
  const [withdrawModal, setWithdrawModal] = useState(false);
  const [withdrawnAmount, setWithdrawnAmount] = useState("");
  const [withdrawSuccess, setWithdrawSuccess] = useState(false);

  const weeklyData = [
    { day: "Mon", amount: 1450, height: "55%" },
    { day: "Tue", amount: 1820, height: "70%" },
    { day: "Wed", amount: 1200, height: "45%" },
    { day: "Thu", amount: 2100, height: "80%" },
    { day: "Fri", amount: 2450, height: "92%" },
    { day: "Sat", amount: 2840, height: "100%" },
    { day: "Sun (Est)", amount: 1600, height: "60%" },
  ];

  const handleWithdraw = (e) => {
    e.preventDefault();
    setWithdrawSuccess(true);
    setTimeout(() => {
      setWithdrawSuccess(false);
      setWithdrawModal(false);
    }, 2000);
  };

  return (
    <div className="space-y-6 animate-seller-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Delivery Earnings & Wallet
          </h1>
          <p className="text-xs text-slate-500">
            Real-time payout ledger, bonuses, incentives, and instant bank settlements
          </p>
        </div>

        <button
          type="button"
          onClick={() => setWithdrawModal(true)}
          className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-700 transition active:scale-95"
        >
          <span>💸 Cash Out to Bank (₹6,450)</span>
        </button>
      </div>

      {/* Main Wallet Cards */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {/* Total Available Balance */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-950 p-6 text-white shadow-xl">
          <div className="absolute right-0 top-0 h-32 w-32 rounded-full bg-amber-400/10 blur-2xl" />
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Available Withdrawable Balance
          </p>
          <p className="mt-2 text-4xl font-black text-amber-400 tracking-tight">₹6,450.00</p>
          <p className="mt-1 text-xs text-slate-300">
            Linked Account: HDFC Bank •••• 9102 (IMPS Instant)
          </p>

          <div className="mt-6 flex gap-2">
            <button
              type="button"
              onClick={() => setWithdrawModal(true)}
              className="flex-1 rounded-xl bg-amber-400 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300 transition"
            >
              Transfer to Bank
            </button>
          </div>
        </div>

        {/* Weekly Total */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            This Week's Gross Pay
          </p>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">₹13,460</p>
          <div className="mt-3 space-y-1.5 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Base Trip Fares</span>
              <span className="font-bold text-slate-900">₹8,920</span>
            </div>
            <div className="flex justify-between">
              <span>Peak Surge Incentives</span>
              <span className="font-bold text-indigo-600">+₹2,400</span>
            </div>
            <div className="flex justify-between">
              <span>Customer Tips</span>
              <span className="font-bold text-emerald-600">+₹2,140</span>
            </div>
          </div>
        </div>

        {/* Cash-on-Delivery (COD) Holding */}
        <div className="rounded-3xl border border-amber-200 bg-amber-50/60 p-6 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-900">
            Cash Collected (COD in hand)
          </p>
          <p className="mt-2 text-3xl font-extrabold text-amber-950">₹2,340</p>
          <p className="mt-1 text-xs text-amber-800">
            Deposit due at SJR Indiranagar Hub by 10:00 PM tonight.
          </p>
          <button
            type="button"
            className="mt-4 w-full rounded-xl border border-amber-300 bg-white py-2 text-xs font-bold text-amber-900 hover:bg-amber-50 transition"
          >
            Generate Hub Cash QR Deposit
          </button>
        </div>
      </div>

      {/* Weekly Visual Chart & Incentive Targets */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* 2 Cols: Weekly Bar Visualizer */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Daily Payout Trajectory</h2>
              <p className="text-xs text-slate-500">Current week earnings breakdown</p>
            </div>
            <span className="text-xs font-bold text-emerald-600">+22.4% vs last week</span>
          </div>

          <div className="mt-6 flex h-48 items-end gap-3 sm:gap-6 pt-6 px-2">
            {weeklyData.map((d) => (
              <div key={d.day} className="flex flex-1 flex-col items-center gap-2">
                <span className="text-[10px] font-bold text-slate-500">₹{d.amount}</span>
                <div
                  className="w-full rounded-t-xl bg-gradient-to-t from-slate-900 to-indigo-600 transition-all duration-500 hover:from-amber-500 hover:to-amber-400"
                  style={{ height: d.height }}
                />
                <span className="text-xs font-semibold text-slate-700">{d.day}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 1 Col: Weekend Bonus Target */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-slate-900">Active Incentive Milestones</h2>
          
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-indigo-950">Weekend 25-Drops Bonus</span>
              <span className="font-extrabold text-indigo-700">₹1,500</span>
            </div>
            <p className="text-[11px] text-indigo-800 mt-1">18 of 25 completed (7 remaining)</p>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-indigo-200">
              <div className="h-full rounded-full bg-indigo-600" style={{ width: "72%" }} />
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-emerald-950">Peak Hours Rain Bonus</span>
              <span className="font-extrabold text-emerald-700">+₹50/order</span>
            </div>
            <p className="text-[11px] text-emerald-800 mt-1">Active automatically during rain alerts</p>
          </div>

          <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-amber-950">5-Star Customer Rating Hero</span>
              <span className="font-extrabold text-amber-700">₹800/mo</span>
            </div>
            <p className="text-[11px] text-amber-800 mt-1">Current Rating: 4.96 ★ (Target: ≥4.85)</p>
          </div>
        </div>
      </div>

      {/* Withdrawal Modal */}
      {withdrawModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-seller-fade-in">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-seller-pop-in">
            <div className="text-center">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 text-2xl font-bold">
                🏦
              </span>
              <h3 className="mt-3 text-lg font-black text-slate-900">
                Instant Bank Settlement
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Transfer your delivery earnings directly to your verified bank account
              </p>
            </div>

            {withdrawSuccess ? (
              <div className="mt-6 rounded-2xl bg-emerald-50 p-4 text-center text-emerald-900 font-bold text-sm">
                ✓ IMPS Transfer Initiated! Funds will reflect in ~60 seconds.
              </div>
            ) : (
              <form onSubmit={handleWithdraw} className="mt-6 space-y-4">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Withdrawal Amount (₹)
                  </label>
                  <input
                    type="number"
                    defaultValue="6450"
                    placeholder="Enter amount"
                    className="mt-1.5 w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-xl font-black text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Available: ₹6,450.00 • No withdrawal processing fees
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  <p className="font-bold">Destination Account</p>
                  <p className="text-slate-500 text-[11px]">HDFC Bank • Alex Mercer • A/C ...9102 • IFSC: HDFC0001248</p>
                </div>

                <div className="mt-6 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setWithdrawModal(false)}
                    className="flex-1 rounded-2xl border border-slate-200 py-3 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 rounded-2xl bg-emerald-600 py-3 text-xs font-bold text-white hover:bg-emerald-700 shadow-md"
                  >
                    Confirm Payout
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
