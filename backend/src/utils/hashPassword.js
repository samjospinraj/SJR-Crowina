
/* =========================================================
   SJR CROWNIA
   PASSWORD HASH UTILITY

   Purpose:
   - Hash seller/customer passwords
   - Compare plain password with stored hash

   IMPORTANT:
   - Never store plain password in database.
   - Only store passwordHash.
========================================================= */

const bcrypt = require("bcryptjs");


/* =========================================================
   CONFIGURATION
========================================================= */

const SALT_ROUNDS = 12;


/* =========================================================
   HASH PASSWORD
========================================================= */

const hashPassword = async (password) => {

    if (
        password === null ||
        password === undefined ||
        String(password).length === 0
    ) {
        throw new Error(
            "Password is required."
        );
    }


    return await bcrypt.hash(
        String(password),
        SALT_ROUNDS
    );

};


/* =========================================================
   COMPARE PASSWORD
========================================================= */

const comparePassword = async (
    password,
    passwordHash
) => {

    if (
        password === null ||
        password === undefined ||
        String(password).length === 0
    ) {
        return false;
    }


    if (
        !passwordHash ||
        typeof passwordHash !== "string"
    ) {
        return false;
    }


    return await bcrypt.compare(
        String(password),
        passwordHash
    );

};


/* =========================================================
   EXPORT
========================================================= */

module.exports = {
    hashPassword,
    comparePassword,
};
