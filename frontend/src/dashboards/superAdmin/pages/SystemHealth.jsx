"use strict";

import SuperAdminWorkspacePage from "./SuperAdminWorkspacePage";

export default function SystemHealthPage() {
  return (
    <SuperAdminWorkspacePage
      eyebrow="System"
      title="System health"
      description="A clear status overview layout for service availability and operational checks."
      icon="bi-heart-pulse"
      notice="No health checks are connected. Service status is intentionally shown as unavailable rather than incorrectly reporting that systems are healthy."
      columns={[
        { key: "service", label: "Service" },
        { key: "status", label: "Status" },
        { key: "checked", label: "Last checked" },
      ]}
      emptyTitle="Health data is not connected"
      emptyDescription="Connect authenticated monitoring checks to display verified service status."
    />
  );
}