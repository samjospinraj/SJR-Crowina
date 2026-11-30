"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN ROLE ROUTE

   FILE:
   src/routes/AdminRoleRoute.jsx
========================================================= */

import React from "react";

import AdminProtectedRoute from "./AdminProtectedRoute";

export default function AdminRoleRoute({
  roles,
  permissions,
  loginPath,
  loadingFallback,
  forbiddenFallback,
}) {
  return (
    <AdminProtectedRoute
      requiredRole={roles}
      requiredPermission={permissions}
      loginPath={loginPath}
      loadingFallback={loadingFallback}
      forbiddenFallback={forbiddenFallback}
    />
  );
}

AdminRoleRoute.displayName = "AdminRoleRoute";