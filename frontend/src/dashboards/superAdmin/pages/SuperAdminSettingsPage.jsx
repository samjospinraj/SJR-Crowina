"use strict";

import { useState } from "react";
import {
  PageHeader,
  PreviewNotice,
} from "./SuperAdminWorkspacePage";

const DEFAULT_PREFERENCES = [
  {
    id: "email",
    title: "Security email alerts",
    description: "Preview preference for important sign-in and security notices.",
    enabled: true,
  },
  {
    id: "digest",
    title: "Weekly activity summary",
    description: "Preview preference for a weekly operational summary.",
    enabled: false,
  },
  {
    id: "compact",
    title: "Compact data tables",
    description: "Preview preference for denser tables on smaller screens.",
    enabled: false,
  },
];

export default function SuperAdminSettingsPage() {
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [saved, setSaved] = useState(false);

  const toggle = (id) => {
    setPreferences((current) =>
      current.map((preference) =>
        preference.id === id
          ? { ...preference, enabled: !preference.enabled }
          : preference
      )
    );
    setSaved(false);
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pb-8 animate-seller-fade-up motion-reduce:animate-none">
      <PageHeader
        eyebrow="System"
        title="Preferences"
        description="A simple, responsive home for dashboard and notification preferences."
        icon="bi-gear"
      />
      <PreviewNotice>
        These switches are local UI previews only. They do not update platform,
        notification, or account settings.
      </PreviewNotice>

      <section className="overflow-hidden rounded-2xl border border-seller-border bg-white shadow-sm">
        <div className="border-b border-seller-border-light px-5 py-4 sm:px-6">
          <h2 className="text-base font-bold text-seller-navy">
            Dashboard preferences
          </h2>
          <p className="mt-1 text-sm text-seller-muted">
            Preview how common settings can be managed.
          </p>
        </div>
        <div className="divide-y divide-seller-border-light">
          {preferences.map((preference) => (
            <div
              key={preference.id}
              className="flex items-start justify-between gap-4 px-5 py-5 sm:px-6"
            >
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-seller-navy">
                  {preference.title}
                </h3>
                <p className="mt-1 text-sm leading-5 text-seller-muted">
                  {preference.description}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preference.enabled}
                aria-label={preference.title}
                onClick={() => toggle(preference.id)}
                className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400 focus-visible:ring-offset-2 ${
                  preference.enabled ? "bg-seller-navy" : "bg-seller-border-medium"
                }`}
              >
                <span
                  className={`mt-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                    preference.enabled ? "translate-x-5" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3 border-t border-seller-border-light bg-seller-surface-soft px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-xs leading-5 text-seller-text-faint">
            Preview settings reset when this page is refreshed.
          </p>
          <button
            type="button"
            onClick={() => setSaved(true)}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-seller-navy px-4 text-sm font-semibold text-white transition hover:bg-seller-navy-light"
          >
            <i aria-hidden="true" className="bi bi-check2" />
            Save preview
          </button>
        </div>
      </section>
      {saved && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-4 bottom-4 z-[400] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-emerald-200 bg-white p-4 text-sm font-semibold text-seller-navy shadow-xl animate-seller-slide-down motion-reduce:animate-none sm:inset-x-auto sm:right-6 sm:top-6 sm:bottom-auto"
        >
          <i aria-hidden="true" className="bi bi-check-circle-fill text-emerald-600" />
          Preview saved for this page session only.
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setSaved(false)}
            className="ml-auto rounded-lg p-1 text-seller-text-faint hover:bg-seller-surface-muted"
          >
            <i aria-hidden="true" className="bi bi-x-lg" />
          </button>
        </div>
      )}
    </div>
  );
}