"use strict";

import SuperAdminWorkspacePage from "./SuperAdminWorkspacePage";

export default function SuperAdminRecoveryKeysPage() {
  return (
    <SuperAdminWorkspacePage
      eyebrow="Account security"
      title="Recovery keys"
      description="A secure landing page for recovery-key status and rotation workflows."
      icon="bi-key"
      notice="Recovery-key data is deliberately not displayed here. This screen is not connected to the secure recovery service, and it will never generate or expose a pretend key."
      columns={[
        { key: "account", label: "Account" },
        { key: "status", label: "Key status" },
        { key: "rotated", label: "Last rotated" },
      ]}
      emptyTitle="Recovery service is not connected"
      emptyDescription="For your protection, key status and rotation controls will appear only after this page is connected to the authenticated recovery workflow."
    />
  );
}