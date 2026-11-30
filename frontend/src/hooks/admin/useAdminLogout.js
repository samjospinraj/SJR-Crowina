"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN LOGOUT HOOK

   FILE:
   src/hooks/admin/useAdminLogout.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Wrap AdminContext.logout with a redirect.
   • Guard against double-submits.

   USAGE
   ---------------------------------------------------------
       const { logout, loggingOut } = useAdminLogout();
       <button onClick={logout} disabled={loggingOut}>
         Sign out
       </button>
========================================================= */

import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useAdmin } from "../../contexts/admin/AdminContext";

export default function useAdminLogout({
  redirectTo = "/admin/login",
} = {}) {
  const navigate = useNavigate();
  const { logout: contextLogout } = useAdmin();
  const [loggingOut, setLoggingOut] = useState(false);

  const logout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await contextLogout();
    } finally {
      setLoggingOut(false);
      navigate(redirectTo, { replace: true });
    }
  }, [contextLogout, navigate, redirectTo, loggingOut]);

  return { logout, loggingOut };
}