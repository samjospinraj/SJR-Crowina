"use strict";

import { useState } from "react";
import {
  MetricCard,
  PageHeader,
  PreviewNotice,
} from "./SuperAdminWorkspacePage";

const SERIES = {
  "7 days": [28, 38, 34, 52, 45, 68, 61],
  "30 days": [34, 48, 40, 58, 52, 72, 64],
  "90 days": [24, 42, 37, 61, 55, 76, 68],
};

export default function SuperAdminAnalyticsPage() {
  const [range, setRange] = useState("30 days");
  const bars = SERIES[range];

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-6 pb-8 animate-seller-fade-up motion-reduce:animate-none">
      <PageHeader
        eyebrow="Overview"
        title="Platform analytics"
        description="A clear overview layout for platform trends and operational metrics."
        icon="bi-graph-up-arrow"
      />
      <PreviewNotice>
        Charts and metrics below are illustrative UI samples, not live platform
        analytics. Connect a reporting API before using them for decisions.
      </PreviewNotice>

      <section
        aria-label="Sample platform metrics"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <MetricCard label="Gross merchandise value" value="Sample" detail="Connect reporting data to show a real total." icon="bi-currency-rupee" tone="gold" />
        <MetricCard label="Completed orders" value="—" detail="No live data source connected." icon="bi-bag-check" tone="green" />
        <MetricCard label="Active sellers" value="—" detail="No live data source connected." icon="bi-shop" tone="blue" />
        <MetricCard label="Conversion rate" value="—" detail="No live data source connected." icon="bi-percent" />
      </section>

      <section className="rounded-2xl border border-seller-border bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-seller-navy">
              Trend preview
            </h2>
            <p className="mt-1 text-sm text-seller-muted">
              Illustrative activity shape · not a real measurement
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-seller-text-secondary">
            <span>Time range</span>
            <select
              value={range}
              onChange={(event) => setRange(event.target.value)}
              className="min-h-10 rounded-xl border border-seller-border bg-white px-3 text-sm outline-none focus:border-seller-gold-500 focus:ring-4 focus:ring-seller-gold-100"
            >
              {Object.keys(SERIES).map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>
        <div
          role="img"
          aria-label={`Illustrative activity chart for ${range}`}
          className="mt-6 grid h-48 grid-cols-7 items-end gap-2 border-b border-l border-seller-border-light px-3 sm:h-64 sm:gap-4 sm:px-5"
        >
          {bars.map((height, index) => (
            <div
              key={`${range}-${index}`}
              className="group relative flex h-full items-end justify-center"
            >
              <span
                className="w-full max-w-12 rounded-t-lg bg-gradient-to-t from-seller-navy to-seller-sapphire-400 opacity-85 transition-all duration-500 group-hover:opacity-100"
                style={{ height: `${height}%` }}
              />
              <span className="absolute -bottom-6 text-[10px] text-seller-text-faint">
                {index + 1}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-10 text-center text-xs text-seller-text-faint">
          Sample visualization · replace with verified analytics data
        </p>
      </section>
    </div>
  );
}