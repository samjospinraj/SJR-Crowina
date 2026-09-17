/* =========================================================
   SJR CROWNIA
   VALIDATION MIDDLEWARE

   Flow:
   Request
      ↓
   express-validator
      ↓
   validationMiddleware
      ↓
   Valid → next()
   Invalid → 400 response
========================================================= */

const { validationResult } = require("express-validator");


/* =========================================================
   VALIDATION MIDDLEWARE
========================================================= */

const validationMiddleware = (req, res, next) => {

    const errors = validationResult(req);


    /* -------------------------------------------------------
       NO VALIDATION ERRORS
    ------------------------------------------------------- */

    if (errors.isEmpty()) {
        return next();
    }


    /* -------------------------------------------------------
       FORMAT VALIDATION ERRORS
    ------------------------------------------------------- */

    const formattedErrors = errors.array().map((error) => ({

        field:
            error.path ||
            error.param ||
            "unknown",

        message:
            error.msg || "Invalid value.",

        value:
            error.value,

    }));


    /* -------------------------------------------------------
       FIRST ERROR
    ------------------------------------------------------- */

    const firstError = formattedErrors[0];


    /* -------------------------------------------------------
       RESPONSE
    ------------------------------------------------------- */

    return res.status(400).json({

        success: false,

        message:
            firstError?.message ||
            "Validation failed.",

        errors: formattedErrors,

    });

};


/* =========================================================
   EXPORT
========================================================= */

module.exports = validationMiddleware;