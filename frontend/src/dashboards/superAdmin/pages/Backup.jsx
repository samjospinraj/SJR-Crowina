"use strict";

import SuperAdminWorkspacePage from "./SuperAdminWorkspacePage";

export default function BackupPage() {
  return (
    <SuperAdminWorkspacePage
      eyebrow="Operations"
      title="Backups"
      description="A safe landing page for backup status and restore workflows."
      icon="bi-cloud-arrow-down"
      notice="Backup jobs and restore controls are not connected. No backups are being created, deleted, or restored from this screen."
      columns={[
        { key: "name", label: "Backup" },
        { key: "created", label: "Created" },
        { key: "status", label: "Status" },
      ]}
      emptyTitle="Backup service is not connected"
      emptyDescription="Connect a verified backup service before showing snapshots or offering restore actions."
    />
  );
}