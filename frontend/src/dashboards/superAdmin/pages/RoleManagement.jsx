"use strict";

import SuperAdminWorkspacePage from "./SuperAdminWorkspacePage";

export default function RoleManagementPage() {
  return (
    <SuperAdminWorkspacePage
      eyebrow="Access control"
      title="Roles"
      description="A structured workspace for reviewing role definitions and proposals."
      icon="bi-person-gear"
      notice="Role data and assignment workflows are not connected. These local previews do not create roles or change account permissions."
      columns={[
        { key: "role", label: "Role" },
        { key: "description", label: "Description" },
        { key: "status", label: "Preview status" },
      ]}
      fields={[
        { key: "role", label: "Role name" },
        { key: "description", label: "Description", required: false },
        { key: "status", label: "Status", options: ["Draft preview", "Review preview"] },
      ]}
      actionLabel="Add role preview"
      emptyTitle="No role previews"
      emptyDescription="Create a local role proposal preview, or connect the page to the role-management service."
    />
  );
}