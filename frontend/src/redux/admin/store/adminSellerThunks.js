"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN SELLER THUNKS — RE-EXPORT SHIM

   FILE:
   src/redux/store/admin/adminSellerThunks.js

   The thunks now live in ONE place (the slice). This file only
   re-exports them so any old import keeps working and there is
   no second copy that can drift out of sync.

   You can delete this file once nothing imports it.
========================================================= */

export {
    fetchSellers,
    fetchSeller,
    approveSeller,
    rejectSeller,
    suspendSeller,
    reactivateSeller,
    approveSellers,
    rejectSellers,
    suspendSellers,
    reactivateSellers,
} from "../../admin/slices/adminSellerSlice";