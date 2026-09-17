"use strict";


/* =========================================================
   SAVE EXPRESS SESSION
========================================================= */

const saveSession = (req) => {

    return new Promise((resolve, reject) => {

        /* =====================================================
           SESSION CHECK
        ===================================================== */

        if (!req.session) {

            const error =
                new Error(
                    "Session is not configured."
                );

            error.code =
                "SESSION_NOT_CONFIGURED";

            reject(error);

            return;

        }


        /* =====================================================
           SAVE SESSION
        ===================================================== */

        req.session.save((error) => {

            if (error) {

                reject(error);

                return;

            }


            resolve();

        });

    });

};


/* =========================================================
   EXPORT
========================================================= */

module.exports = {
    saveSession,
};