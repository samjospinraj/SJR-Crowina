"use strict";

import SuperAdminWorkspacePage from "./SuperAdminWorkspacePage";

export default function SuperAdminAdminsPage() {
  return (
    <SuperAdminWorkspacePage
      eyebrow="Governance"
      title="Admin directory"
      description="Review the administrator workspace and prepare a profile preview."
      icon="bi-person-badge"
      actionLabel="Add admin preview"
      columns={[
        { key: "name", label: "Name" },
        { key: "email", label: "Email" },
        { key: "role", label: "Role" },
        { key: "status", label: "Status" },
      ]}
      fields={[
        { key: "name", label: "Full name" },
        { key: "email", label: "Work email", type: "email" },
        { key: "role", label: "Role", options: ["Administrator", "Support administrator"] },
        { key: "status", label: "Status", options: ["Pending preview", "Active preview"] },
      ]}
      emptyTitle="Admin directory is ready"
      emptyDescription="Add a temporary profile preview or connect the frontend to an administrator directory."
    />
  );
}