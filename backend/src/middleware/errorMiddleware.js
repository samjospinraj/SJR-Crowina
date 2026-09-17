/* =========================================================
   SJR CROWNIA
   GLOBAL ERROR MIDDLEWARE

   SECURITY FIX
   ---------------------------------------------------------
   The previous version always returned raw Sequelize
   internals (err.sql, err.original.message, stack-adjacent
   detail) in the JSON response body. That leaks schema,
   query structure, and sometimes bound values to any client
   -- a real information-disclosure risk in production.

   Full detail is still logged server-side for debugging, but
   the HTTP response only includes it when NODE_ENV !==
   "production".
========================================================= */

const IS_PRODUCTION =
    process.env.NODE_ENV === "production";

const errorMiddleware = (err, req, res, next) => {
    console.error("==============================================");
    console.error("❌ DATABASE / SERVER ERROR");
    console.error("Name:", err?.name);
    console.error("Message:", err?.message);
    console.error("SQL:", err?.sql || "No SQL available");
    console.error("Original:", err?.original?.message || "No original error");
    console.error("==============================================");

    if (err?.name === "SequelizeDatabaseError") {
        return res.status(500).json({
            success: false,
            message: "Database error occurred.",
            ...(IS_PRODUCTION
                ? {}
                : {
                      error: {
                          name: err.name,
                          message: err.message,
                          sql: err.sql || null,
                          original: err.original?.message || null,
                      },
                  }),
        });
    }

    if (err?.name === "SequelizeValidationError") {
        return res.status(400).json({
            success: false,
            message:
                err.errors?.[0]?.message ||
                "Database validation failed.",
        });
    }

    if (err?.name === "SequelizeUniqueConstraintError") {
        return res.status(409).json({
            success: false,
            message:
                err.errors?.[0]?.message ||
                "Duplicate value already exists.",
        });
    }

    console.error("❌ Unhandled error:", err);

    return res.status(500).json({
        success: false,
        message: "Internal server error.",
        ...(IS_PRODUCTION ? {} : { error: err?.message || null }),
    });
};

module.exports = errorMiddleware;