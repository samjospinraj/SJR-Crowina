"use strict";

import SuperAdminWorkspacePage from "./SuperAdminWorkspacePage";

export default function SuperAdminAuditLogPage() {
  return (
    <SuperAdminWorkspacePage
      eyebrow="Operations"
      title="Audit log"
      description="A dedicated place to review privileged changes and important platform events."
      icon="bi-journal-text"
      notice="Live audit events are not connected. This page intentionally shows no fabricated security or account activity."
      columns={[
        { key: "event", label: "Event" },
        { key: "actor", label: "Actor" },
        { key: "date", label: "Date" },
        { key: "result", label: "Result" },
      ]}
      emptyTitle="No live audit events available"
      emptyDescription="Connect this page to the audit-log service to securely display real events. No sample security records are shown."
      searchPlaceholder="Search audit events"
    />
  );
}