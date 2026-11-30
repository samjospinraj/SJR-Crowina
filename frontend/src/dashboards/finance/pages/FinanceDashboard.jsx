"use strict";

import React from "react";
import { Link, useOutletContext } from "react-router-dom";
import FinanceStats from "../components/FinanceStats";

export default function FinanceDashboard() {
  const { fiscalPeriod } = useOutletContext() || {};

  const monthlyBreakdown = [
    { month: "Jun", revenue: 18.2, expenses: 9.1, revHeight: "60%", expHeight: "35%" },
    { month: "Jul", revenue: 21.4, expenses: 9.8, revHeight: "72%", expHeight: "38%" },
    { month: "Aug", revenue: 23.8, expenses: 10.4, revHeight: "80%", expHeight: "41%" },
    { month: "Sep", revenue: 25.1, expenses: 11.2, revHeight: "85%", expHeight: "44%" },
    { month: "Oct", revenue: 27.6, expenses: 12.1, revHeight: "92%", expHeight: "47%" },
    { month: "Nov (Est)", revenue: 28.4, expenses: 12.6, revHeight: "100%", expHeight: "50%" },
  ];

  const recentTransactions = [
    {
      id: "TXN-98421",
      type: "Order Payment (Escrow Inflow)",
      amount: "+₹18,500",
      isCredit: true,
      party: "Customer: Nisha Kapoor",
      method: "Razorpay (HDFC CC)",
      time: "2 mins ago",
      status: "Settled in Escrow",
    },
    {
      id: "TXN-98420",
      type: "Platform Commission (15%)",
      amount: "+₹2,775",
      isCredit: true,
      party: "Merchant: Crownia Jewels",
      method: "Auto-Split Fee",
      time: "2 mins ago",
      status: "Realized Revenue",
    },
    {
      id: "TXN-98418",
      type: "Batch Seller Settlement",
      amount: "-₹4,89,200",
      isCredit: false,
      party: "24 Verified Sellers (T+2)",
      method: "Yes Bank Escrow IMPS",
      time: "1 hour ago",
      status: "Transferred",
    },
    {
      id: "TXN-98415",
      type: "Courier Freight Payment",
      amount: "-₹42,100",
      isCredit: false,
      party: "Delhivery Logistics Pvt Ltd",
      method: "Corporate Netbanking",
      time: "3 hours ago",
      status: "Paid",
    },
  ];

  return (
    <div className="space-y-6 animate-seller-fade-in">
      {/* Top Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl">
        <div className="absolute right-0 top-0 -mt-10 -mr-10 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Ledger Balanced • Auto-Reconciliation Active
              </span>
              <span className="text-xs text-slate-400">{fiscalPeriod || "Q3 FY 2026-27"}</span>
            </div>
            <h1 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
              Financial Executive Cockpit
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              ₹1.48 Cr GMV processed • Net Profit Margin 19.2% • All Escrow accounts fully collateralized.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/finance/payouts"
              className="inline-flex items-center gap-2 rounded-2xl bg-amber-400 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-md transition hover:bg-amber-300 active:scale-95"
            >
              <span>⚡ Authorize Batch Payouts</span>
              <span className="rounded-full bg-slate-950/20 px-2 py-0.5 text-xs font-black">
                ₹14.2L
              </span>
            </Link>

            <Link
              to="/finance/transactions"
              className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
            >
              📋 General Ledger
            </Link>
          </div>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <FinanceStats />

      {/* Revenue vs Expenses Chart & Gateways */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Revenue Trends */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Revenue & OPEX Trajectory</h2>
              <p className="text-xs text-slate-500">Monthly net platform revenue vs operational burn (in Lakhs ₹)</p>
            </div>
            <div className="flex items-center gap-4 text-xs font-bold">
              <span className="flex items-center gap-1.5 text-emerald-700">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Net Revenue
              </span>
              <span className="flex items-center gap-1.5 text-slate-400">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" /> OPEX
              </span>
            </div>
          </div>

          <div className="flex h-56 items-end gap-4 sm:gap-8 pt-6 px-2">
            {monthlyBreakdown.map((m) => (
              <div key={m.month} className="flex flex-1 flex-col items-center gap-2">
                <div className="flex w-full items-end justify-center gap-1.5 h-44">
                  {/* Revenue Bar */}
                  <div
                    className="w-1/2 rounded-t-lg bg-emerald-600 hover:bg-emerald-500 transition-all cursor-pointer"
                    style={{ height: m.revHeight }}
                    title={`Revenue: ₹${m.revenue}L`}
                  />
                  {/* Expense Bar */}
                  <div
                    className="w-1/2 rounded-t-lg bg-slate-200 hover:bg-slate-300 transition-all cursor-pointer"
                    style={{ height: m.expHeight }}
                    title={`Expenses: ₹${m.expenses}L`}
                  />
                </div>
                <span className="text-xs font-semibold text-slate-600">{m.month}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Payment Gateway Health */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-slate-900">Payment Gateway Health</h2>
          <p className="text-xs text-slate-500">Uptime & routing success rates</p>

          <div className="space-y-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900">Razorpay Direct (Cards & Netbanking)</span>
                <span className="font-extrabold text-emerald-600">99.98%</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">Success Rate: 97.4% • Latency 210ms</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900">NPCI Unified Payments (UPI)</span>
                <span className="font-extrabold text-emerald-600">99.94%</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">Zero-fee settlement active</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900">Stripe Global (International FX)</span>
                <span className="font-extrabold text-emerald-600">100.0%</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">Cross-border USD/EUR checkout</p>
            </div>
          </div>
        </div>
      </div>

      {/* Real-time Ledger Stream */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Live Double-Entry Transactions Stream</h2>
            <p className="text-xs text-slate-500">Real-time inflows, commission splits, and payouts</p>
          </div>
          <Link
            to="/finance/transactions"
            className="text-xs font-bold text-emerald-700 hover:text-emerald-900"
          >
            Full Transaction Ledger →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">TXN Reference</th>
                <th className="px-4 py-3">Transaction Type</th>
                <th className="px-4 py-3">Counterparty</th>
                <th className="px-4 py-3">Payment Channel</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {recentTransactions.map((txn) => (
                <tr key={txn.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3.5 font-mono font-bold text-slate-900">
                    {txn.id}
                  </td>
                  <td className="px-4 py-3.5 font-semibold text-slate-800">
                    {txn.type}
                  </td>
                  <td className="px-4 py-3.5 text-slate-600">
                    {txn.party}
                  </td>
                  <td className="px-4 py-3.5 text-[11px] text-slate-500">
                    {txn.method}
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`font-black text-sm ${
                        txn.isCredit ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {txn.amount}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      {txn.status}
                    </span>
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
