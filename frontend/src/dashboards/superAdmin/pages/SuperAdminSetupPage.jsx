"use strict";

import {
  PageHeader,
  PreviewNotice,
} from "./SuperAdminWorkspacePage";

const STEPS = [
  {
    title: "Verify administrator identity",
    detail: "Confirm the authorized owner of this platform workspace.",
    icon: "bi-person-check",
  },
  {
    title: "Connect platform services",
    detail: "Configure and verify the backend services used by the dashboard.",
    icon: "bi-diagram-3",
  },
  {
    title: "Review access and security",
    detail: "Connect the role, permission, and account-security workflows.",
    icon: "bi-shield-check",
  },
  {
    title: "Enable operational monitoring",
    detail: "Connect verified health checks, audit events, and backup status.",
    icon: "bi-heart-pulse",
  },
];

export default function SuperAdminSetupPage() {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pb-8 animate-seller-fade-up motion-reduce:animate-none">
      <PageHeader
        eyebrow="Getting started"
        title="Super Admin setup"
        description="A clear checklist for connecting the real platform services behind this dashboard."
        icon="bi-sliders"
      />
      <PreviewNotice>
        Setup actions are not connected to backend services. This checklist
        describes the integration steps only and does not change account,
        security, or platform configuration.
      </PreviewNotice>
      <section className="overflow-hidden rounded-2xl border border-seller-border bg-white shadow-sm">
        <div className="border-b border-seller-border-light px-5 py-4 sm:px-6">
          <h2 className="text-base font-bold text-seller-navy">
            Setup checklist
          </h2>
          <p className="mt-1 text-sm text-seller-muted">
            Each step remains pending until its service is connected and
            verified.
          </p>
        </div>
        <ol className="divide-y divide-seller-border-light">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              className="flex items-start gap-4 px-5 py-5 sm:px-6"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-seller-navy-soft text-seller-navy">
                <i aria-hidden="true" className={`bi ${step.icon}`} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-seller-navy">
                    {index + 1}. {step.title}
                  </h3>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-seller-surface-muted px-2.5 py-1 text-[11px] font-semibold text-seller-text-secondary">
                    <span className="h-1.5 w-1.5 rounded-full bg-seller-text-faint" />
                    Not connected
                  </span>
                </div>
                <p className="mt-1 text-sm leading-5 text-seller-muted">
                  {step.detail}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
