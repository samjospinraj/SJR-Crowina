"use strict";

import SuperAdminWorkspacePage from "./SuperAdminWorkspacePage";

export default function SecurityPage() {
  return (
    <SuperAdminWorkspacePage
      eyebrow="Account security"
      title="Security center"
      description="A dedicated overview for security controls and account-protection workflows."
      icon="bi-shield-lock"
      notice="Live security events and enforcement controls are not connected. This page does not claim that any security check is operational."
      columns={[
        { key: "control", label: "Control" },
        { key: "status", label: "Status" },
        { key: "details", label: "Details" },
      ]}
      emptyTitle="Security monitoring is not connected"
      emptyDescription="Connect verified security and audit sources before displaying alerts, controls, or account events."
    />
  );
}