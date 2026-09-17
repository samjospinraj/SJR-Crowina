const bcrypt = require("bcryptjs");


/* =========================================================
   SJR CROWNIA
   PASSWORD HASH UTILITY
========================================================= */

const SALT_ROUNDS = 12;


/* =========================================================
   HASH PASSWORD
========================================================= */

const hashPassword = async (password) => {

    if (typeof password !== "string" || password.length === 0) {

        throw new Error("Password is required.");

    }

    return bcrypt.hash(password, SALT_ROUNDS);

};


/* =========================================================
   COMPARE PASSWORD
========================================================= */

const comparePassword = async (password, passwordHash) => {

    if (typeof password !== "string" || password.length === 0) {

        return false;

    }

    if (typeof passwordHash !== "string" || passwordHash.length === 0) {

        return false;

    }

    return bcrypt.compare(password, passwordHash);

};


/* =========================================================
   EXPORT
========================================================= */

module.exports = {

    hashPassword,

    comparePassword,

};
