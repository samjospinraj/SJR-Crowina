"use strict";

import { useSelector } from "react-redux";
import {
  selectSuperAdmin,
  selectSuperAdminDisplayName,
  selectSuperAdminEmail,
  selectSuperAdminMfaEnabled,
} from "../../../redux/super_admin/slices/superAdminAuthSlice";
import {
  MetricCard,
  PageHeader,
  PreviewNotice,
} from "./SuperAdminWorkspacePage";

export default function SuperAdminProfilePage() {
  const profile = useSelector(selectSuperAdmin);
  const displayName = useSelector(selectSuperAdminDisplayName);
  const email = useSelector(selectSuperAdminEmail);
  const mfaEnabled = useSelector(selectSuperAdminMfaEnabled);
  const name = displayName || "Super Admin";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-8 animate-seller-fade-up motion-reduce:animate-none">
      <PageHeader
        eyebrow="Your account"
        title="Profile"
        description="Review the account identity currently associated with this signed-in session."
        icon="bi-person-circle"
      />
      <PreviewNotice>
        Account details are displayed from the current authenticated session.
        Editing or saving profile details is not available from this frontend
        screen.
      </PreviewNotice>

      <section className="overflow-hidden rounded-2xl border border-seller-border bg-white shadow-sm">
        <div className="bg-gradient-to-r from-seller-navy to-seller-navy-light px-5 py-7 sm:px-8 sm:py-9">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-xl font-black text-white shadow-inner">
              {initials || "SA"}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-seller-gold-200">
                Super Admin account
              </p>
              <h2 className="mt-1 truncate text-xl font-bold text-white sm:text-2xl">
                {name}
              </h2>
              <p className="mt-1 truncate text-sm text-white/75">
                {email || "No email available in this session"}
              </p>
            </div>
          </div>
        </div>
        <dl className="grid grid-cols-1 gap-px bg-seller-border-light sm:grid-cols-2">
          {[
            ["Display name", name],
            ["Email address", email || "Not available"],
            ["Account ID", profile?.id || profile?.uuid || "Not available"],
            ["Multi-factor authentication", mfaEnabled ? "Enabled" : "Not confirmed"],
          ].map(([label, value]) => (
            <div key={label} className="bg-white px-5 py-4 sm:px-6">
              <dt className="text-xs font-semibold uppercase tracking-wide text-seller-text-faint">
                {label}
              </dt>
              <dd className="mt-1 break-words text-sm font-semibold text-seller-text">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section
        aria-label="Session security"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        <MetricCard
          label="Session status"
          value="Signed in"
          detail="This page reflects the current browser session."
          icon="bi-shield-check"
          tone="green"
        />
        <MetricCard
          label="Multi-factor authentication"
          value={mfaEnabled ? "Enabled" : "Not confirmed"}
          detail="For changes, use the account security workflow."
          icon="bi-phone"
          tone={mfaEnabled ? "green" : "gold"}
        />
      </section>
    </div>
  );
}