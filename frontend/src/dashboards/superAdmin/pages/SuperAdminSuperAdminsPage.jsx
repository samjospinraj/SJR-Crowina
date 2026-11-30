"use strict";

import SuperAdminWorkspacePage from "./SuperAdminWorkspacePage";

export default function SuperAdminSuperAdminsPage() {
  return (
    <SuperAdminWorkspacePage
      eyebrow="Privileged access"
      title="Super Admin access"
      description="Review the privileged-access workspace and prepare a safe profile preview."
      icon="bi-shield-lock"
      actionLabel="Add access preview"
      notice="No super-admin directory or role-management API is connected to this screen. Preview entries do not grant access, send invitations, or modify any account."
      columns={[
        { key: "name", label: "Name" },
        { key: "email", label: "Email" },
        { key: "access", label: "Access level" },
        { key: "status", label: "Status" },
      ]}
      fields={[
        { key: "name", label: "Full name" },
        { key: "email", label: "Work email", type: "email" },
        { key: "access", label: "Access level", options: ["Read-only preview", "Full access preview"] },
        { key: "status", label: "Status", options: ["Pending preview", "Active preview"] },
      ]}
      emptyTitle="Privileged access is protected"
      emptyDescription="No live account data is displayed. You can prepare a local preview entry without changing permissions."
    />
  );
}