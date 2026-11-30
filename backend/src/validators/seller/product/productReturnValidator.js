"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT RETURN POLICY VALIDATOR — DEPRECATED SHIM

   FILE:
   src/validators/seller/product/productReturnValidator.js

   ---------------------------------------------------------
   This file previously held the only implementation of the
   return-policy validator. It has been superseded by:

       src/validators/seller/product/productReturnPolicyValidator.js

   (named after the model it validates, matching the rest
   of the product validators — productWarrantyValidator,
   productOfferValidator, and so on).

   The new module exports the same `validateReturnPayload`
   entry point plus every helper the old one exposed, so
   this shim simply re-exports it. This keeps any
   straggling `require("./productReturnValidator")` working
   while guaranteeing there is only ONE implementation to
   maintain.

   The route and controller have been repointed to the new
   file directly; this shim is only a compatibility net.
========================================================= */

module.exports = require("./productReturnPolicyValidator");
