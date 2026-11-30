"use strict";

import SuperAdminWorkspacePage from "./SuperAdminWorkspacePage";

export default function PermissionManagementPage() {
  return (
    <SuperAdminWorkspacePage
      eyebrow="Access control"
      title="Permissions"
      description="Review the permissions workspace without changing anyone’s access."
      icon="bi-shield-check"
      notice="Permission data and enforcement are not connected. Preview entries on this screen do not grant, revoke, or modify access."
      columns={[
        { key: "permission", label: "Permission" },
        { key: "scope", label: "Scope" },
        { key: "status", label: "Preview status" },
      ]}
      fields={[
        { key: "permission", label: "Permission name" },
        { key: "scope", label: "Scope", options: ["Read-only", "Management", "Review"] },
        { key: "status", label: "Status", options: ["Proposed preview", "Review preview"] },
      ]}
      actionLabel="Add permission preview"
      emptyTitle="No permission previews"
      emptyDescription="Create a local proposal preview, or connect this page to the existing permission service."
    />
  );
}