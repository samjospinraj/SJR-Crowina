"use strict";

import { Link } from "react-router-dom";

export default function SuperAdminNotFoundPage() {
  return (
    <main className="flex min-h-[55vh] flex-col items-center justify-center px-5 py-12 text-center animate-seller-fade-up motion-reduce:animate-none">
      <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-seller-navy-soft text-seller-navy">
        <i aria-hidden="true" className="bi bi-compass text-2xl" />
      </span>
      <p className="mt-6 text-xs font-bold uppercase tracking-[0.16em] text-seller-gold-700">
        Super Admin workspace
      </p>
      <h1 className="mt-2 text-2xl font-black text-seller-navy sm:text-3xl">
        We couldn’t find that page
      </h1>
      <p className="mt-2 max-w-md text-sm leading-6 text-seller-muted">
        The link may be out of date, or the page may have moved. Head back to
        your dashboard to continue.
      </p>
      <Link
        to="/super-admin/dashboard"
        className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-seller-navy px-5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-seller-navy-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400 focus-visible:ring-offset-2"
      >
        <i aria-hidden="true" className="bi bi-house-door" />
        Back to dashboard
      </Link>
    </main>
  );
}