import React, { useEffect, useState } from "react";
import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/profile/AddressBook.css";

const STORAGE_KEY = "sjr_crownia_checkout_addresses";

const LIMITS = {
    fullName: 60,
    phone: 10,
    address: 180,
    city: 40,
    state: 40,
    pincode: 6,
};

const ADDRESS_TYPES = ["Home", "Work", "Other"];

const EMPTY_ADDRESS = {
    id: "",
    fullName: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    type: "Home",
    isDefault: false,
};


/* =========================================================
   HELPERS
========================================================= */

const cleanText = (value) =>
    String(value ?? "")
        .trim()
        .replace(/\s+/g, " ");


const createId = () =>
    `${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 10)}`;


const getSavedAddresses = () => {
    try {
        const stored =
            localStorage.getItem(STORAGE_KEY);

        if (
            !stored ||
            stored === "undefined" ||
            stored === "null"
        ) {
            return [];
        }

        const parsed = JSON.parse(stored);

        return Array.isArray(parsed)
            ? parsed
            : [];
    } catch (error) {
        console.error(
            "Failed to load addresses:",
            error
        );

        return [];
    }
};


const normalizeAddresses = (addresses) => {
    if (!Array.isArray(addresses)) {
        return [];
    }

    let list = addresses.map((item) => ({
        ...EMPTY_ADDRESS,
        ...item,
        id: item.id || createId(),
        type: ADDRESS_TYPES.includes(item.type)
            ? item.type
            : "Home",
        isDefault: Boolean(item.isDefault),
    }));

    /*
     * Only one address can be default.
     */
    let defaultFound = false;

    list = list.map((item) => {
        if (item.isDefault && !defaultFound) {
            defaultFound = true;

            return {
                ...item,
                isDefault: true,
            };
        }

        return {
            ...item,
            isDefault: false,
        };
    });

    /*
     * If addresses exist but none is default,
     * make first one default.
     */
    if (
        list.length > 0 &&
        !list.some((item) => item.isDefault)
    ) {
        list[0] = {
            ...list[0],
            isDefault: true,
        };
    }

    return list;
};


/* =========================================================
   COMPONENT
========================================================= */

const AddressBook = () => {

    const [addresses, setAddresses] =
        useState([]);

    const [showForm, setShowForm] =
        useState(false);

    const [editingId, setEditingId] =
        useState(null);

    const [form, setForm] =
        useState({
            ...EMPTY_ADDRESS,
        });

    const [errors, setErrors] =
        useState({});

    const [formMessage, setFormMessage] =
        useState("");

    const [showVerification, setShowVerification] =
        useState(false);

    const [pendingAddress, setPendingAddress] =
        useState(null);

    const [verificationSuccess, setVerificationSuccess] =
        useState(false);

    const [saving, setSaving] =
        useState(false);


    /* =====================================================
       LOAD
    ===================================================== */

    useEffect(() => {
        const loaded =
            normalizeAddresses(
                getSavedAddresses()
            );

        setAddresses(loaded);

        /*
         * Repair old storage if necessary.
         */
        try {
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(loaded)
            );
        } catch {
            // Ignore storage repair failure.
        }
    }, []);


    /* =====================================================
       PERSIST
    ===================================================== */

    const persistAddresses = (list) => {
        try {
            const normalized =
                normalizeAddresses(list);

            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(normalized)
            );

            setAddresses(normalized);

            return true;
        } catch (error) {
            console.error(
                "Failed to save addresses:",
                error
            );

            setFormMessage(
                "Unable to save address. Please try again."
            );

            return false;
        }
    };


    /* =====================================================
       RESET FORM
    ===================================================== */

    const resetForm = () => {
        if (saving) {
            return;
        }

        setForm({
            ...EMPTY_ADDRESS,
        });

        setEditingId(null);
        setErrors({});
        setFormMessage("");
        setShowForm(false);
    };


    /* =====================================================
       ADD ADDRESS
    ===================================================== */

    const handleAddAddress = () => {

        setForm({
            ...EMPTY_ADDRESS,

            isDefault:
                addresses.length === 0,
        });

        setEditingId(null);
        setErrors({});
        setFormMessage("");
        setShowForm(true);
    };


    /* =====================================================
       INPUT CHANGE
    ===================================================== */

    const handleChange = (event) => {

        const {
            name,
            value,
            checked,
            type,
        } = event.target;


        /* PHONE */

        if (name === "phone") {

            if (!/^\d*$/.test(value)) {
                return;
            }

            if (
                value.length >
                LIMITS.phone
            ) {
                return;
            }
        }


        /* PINCODE */

        if (name === "pincode") {

            if (!/^\d*$/.test(value)) {
                return;
            }

            if (
                value.length >
                LIMITS.pincode
            ) {
                return;
            }
        }


        /* TEXT LIMITS */

        if (
            LIMITS[name] &&
            value.length > LIMITS[name]
        ) {
            return;
        }


        setForm((previous) => ({
            ...previous,

            [name]:
                type === "checkbox"
                    ? checked
                    : value,
        }));


        if (errors[name]) {
            setErrors((previous) => ({
                ...previous,
                [name]: "",
            }));
        }

        if (errors.general) {
            setErrors((previous) => ({
                ...previous,
                general: "",
            }));
        }

        if (formMessage) {
            setFormMessage("");
        }
    };


    /* =====================================================
       EDIT
    ===================================================== */

    const handleEdit = (address) => {

        setEditingId(address.id);

        setForm({
            ...EMPTY_ADDRESS,
            ...address,
        });

        setErrors({});
        setFormMessage("");
        setShowForm(true);
    };


    /* =====================================================
       DELETE
    ===================================================== */

    const handleDelete = (id) => {

        const address =
            addresses.find(
                (item) => item.id === id
            );

        if (!address) {
            return;
        }

        const confirmed =
            window.confirm(
                `Delete the ${address.type} address?`
            );

        if (!confirmed) {
            return;
        }

        let updated =
            addresses.filter(
                (item) => item.id !== id
            );


        /*
         * If default address was deleted,
         * first remaining address becomes default.
         */
        if (
            address.isDefault &&
            updated.length > 0
        ) {
            updated = updated.map(
                (item, index) => ({
                    ...item,
                    isDefault:
                        index === 0,
                })
            );
        }

        persistAddresses(updated);
    };


    /* =====================================================
       SET DEFAULT
    ===================================================== */

    const handleSetDefault = (id) => {

        const updated =
            addresses.map((item) => ({
                ...item,

                isDefault:
                    item.id === id,
            }));

        persistAddresses(updated);
    };


    /* =====================================================
       VALIDATION
    ===================================================== */

    const validateForm = () => {

        const newErrors = {};

        const fullName =
            cleanText(form.fullName);

        const phone =
            String(form.phone || "").trim();

        const address =
            cleanText(form.address);

        const city =
            cleanText(form.city);

        const state =
            cleanText(form.state);

        const pincode =
            String(form.pincode || "").trim();


        /* NAME */

        if (!fullName) {

            newErrors.fullName =
                "Full name is required.";

        } else if (fullName.length < 2) {

            newErrors.fullName =
                "Name must contain at least 2 characters.";

        } else if (
            !/^[A-Za-zÀ-ÿ.'\-\s]+$/.test(
                fullName
            )
        ) {

            newErrors.fullName =
                "Name can contain only letters, spaces, . ' and -.";
        }


        /* PHONE */

        if (!phone) {

            newErrors.phone =
                "Phone number is required.";

        } else if (
            !/^[6-9]\d{9}$/.test(phone)
        ) {

            newErrors.phone =
                "Enter a valid 10 digit Indian mobile number.";
        }


        /* ADDRESS */

        if (!address) {

            newErrors.address =
                "Street address is required.";

        } else if (address.length < 5) {

            newErrors.address =
                "Please enter a complete address.";
        }


        /* CITY */

        if (!city) {

            newErrors.city =
                "City is required.";

        } else if (city.length < 2) {

            newErrors.city =
                "Enter a valid city.";

        } else if (
            !/^[A-Za-zÀ-ÿ\s.'-]+$/.test(
                city
            )
        ) {

            newErrors.city =
                "City can contain only letters.";
        }


        /* STATE */

        if (!state) {

            newErrors.state =
                "State is required.";

        } else if (state.length < 2) {

            newErrors.state =
                "Enter a valid state.";

        } else if (
            !/^[A-Za-zÀ-ÿ\s.'-]+$/.test(
                state
            )
        ) {

            newErrors.state =
                "State can contain only letters.";
        }


        /* PINCODE */

        if (!pincode) {

            newErrors.pincode =
                "Pincode is required.";

        } else if (
            !/^\d{6}$/.test(pincode)
        ) {

            newErrors.pincode =
                "Enter a valid 6 digit pincode.";

        } else if (
            pincode === "000000"
        ) {

            newErrors.pincode =
                "Please enter a valid pincode.";
        }


        /* TYPE */

        if (
            !ADDRESS_TYPES.includes(
                form.type
            )
        ) {

            newErrors.type =
                "Select a valid address type.";
        }


        /* DUPLICATE */

        const duplicate =
            addresses.some((item) => {

                if (
                    editingId &&
                    item.id === editingId
                ) {
                    return false;
                }

                return (
                    String(item.phone || "").trim() ===
                        phone &&

                    cleanText(item.address)
                        .toLowerCase() ===
                        address.toLowerCase() &&

                    cleanText(item.city)
                        .toLowerCase() ===
                        city.toLowerCase() &&

                    cleanText(item.state)
                        .toLowerCase() ===
                        state.toLowerCase() &&

                    String(item.pincode || "").trim() ===
                        pincode
                );
            });


        if (duplicate) {
            newErrors.general =
                "This address already exists.";
        }


        setErrors(newErrors);

        return (
            Object.keys(newErrors).length ===
            0
        );
    };


    /* =====================================================
       SUBMIT FORM
    ===================================================== */

    const handleSubmit = (event) => {

        event.preventDefault();

        if (saving) {
            return;
        }

        setFormMessage("");

        if (!validateForm()) {
            return;
        }


        const preparedAddress = {
            ...form,

            fullName:
                cleanText(form.fullName),

            phone:
                String(form.phone).trim(),

            address:
                cleanText(form.address),

            city:
                cleanText(form.city),

            state:
                cleanText(form.state),

            pincode:
                String(form.pincode).trim(),

            type:
                ADDRESS_TYPES.includes(
                    form.type
                )
                    ? form.type
                    : "Home",

            isDefault:
                Boolean(form.isDefault),
        };


        setPendingAddress(
            preparedAddress
        );

        setShowVerification(true);
    };


    /* =====================================================
       VERIFY + SAVE
    ===================================================== */

    const handleVerifyAddress = () => {

        if (
            !pendingAddress ||
            saving
        ) {
            return;
        }

        setSaving(true);


        setTimeout(() => {

            let updated =
                [...addresses];


            const addressToSave = {
                ...pendingAddress,

                id:
                    editingId ||
                    createId(),
            };


            /*
             * If this address is default,
             * remove default from all others.
             */
            if (
                addressToSave.isDefault
            ) {

                updated =
                    updated.map(
                        (item) => ({
                            ...item,

                            isDefault:
                                false,
                        })
                    );
            }


            /*
             * EDIT
             */

            if (editingId) {

                updated =
                    updated.map(
                        (item) =>
                            item.id ===
                            editingId
                                ? addressToSave
                                : item
                    );

            } else {

                /*
                 * ADD
                 */

                updated.push(
                    addressToSave
                );
            }


            /*
             * Always keep one default
             */

            updated =
                normalizeAddresses(
                    updated
                );


            const success =
                persistAddresses(
                    updated
                );


            if (success) {

                setVerificationSuccess(
                    true
                );


                setTimeout(() => {

                    setShowVerification(
                        false
                    );

                    setVerificationSuccess(
                        false
                    );

                    setPendingAddress(
                        null
                    );

                    setSaving(false);

                    setForm({
                        ...EMPTY_ADDRESS,
                    });

                    setEditingId(null);
                    setErrors({});
                    setFormMessage("");
                    setShowForm(false);

                }, 900);

            } else {

                setSaving(false);
            }

        }, 500);
    };


    /* =====================================================
       CANCEL VERIFICATION
    ===================================================== */

    const cancelVerification = () => {

        if (saving) {
            return;
        }

        setShowVerification(false);

        setPendingAddress(null);

        setVerificationSuccess(false);
    };


    /* =====================================================
       ADDRESS ICON
    ===================================================== */

    const getAddressIcon = (type) => {

        switch (type) {

            case "Work":
                return "bi bi-briefcase-fill";

            case "Other":
                return "bi bi-geo-alt-fill";

            case "Home":
            default:
                return "bi bi-house-fill";
        }
    };


    /* =====================================================
       RENDER
    ===================================================== */

    return (
        <section className="address-book-card">


            {/* =================================================
                HEADER
            ================================================= */}

            <div className="address-header">

                <div className="address-title">

                    <span className="section-tag">
                        ADDRESS BOOK
                    </span>

                    <h2>
                        Saved Addresses
                    </h2>

                    <p>
                        Manage your delivery
                        addresses securely and
                        conveniently.
                    </p>

                </div>


                <button
                    type="button"
                    className="add-address-btn"
                    onClick={
                        handleAddAddress
                    }
                >

                    <i className="bi bi-plus-lg"></i>

                    Add Address

                </button>

            </div>


            {/* =================================================
                COUNT
            ================================================= */}

            {addresses.length > 0 && (

                <div className="address-count">

                    <i className="bi bi-geo-alt-fill"></i>

                    <span>
                        {addresses.length}{" "}
                        {addresses.length === 1
                            ? "saved address"
                            : "saved addresses"}
                    </span>

                </div>
            )}


            {/* =================================================
                EMPTY
            ================================================= */}

            {addresses.length === 0 ? (

                <div className="empty-address">

                    <div className="empty-icon">
                        <i className="bi bi-geo-alt-fill"></i>
                    </div>

                    <span className="empty-tag">
                        YOUR ADDRESS BOOK
                    </span>

                    <h3>
                        No Address Found
                    </h3>

                    <p>
                        Add your first delivery
                        address to make checkout
                        faster and easier.
                    </p>

                    <button
                        type="button"
                        className="empty-add-btn"
                        onClick={
                            handleAddAddress
                        }
                    >

                        <i className="bi bi-plus-lg"></i>

                        Add Your First Address

                    </button>

                </div>

            ) : (

                <div className="address-grid">

                    {addresses.map(
                        (item, index) => (

                            <article
                                className="address-card"
                                key={item.id}
                                style={{
                                    "--address-delay":
                                        `${index * 0.07}s`,
                                }}
                            >


                                {/* TOP */}

                                <div className="address-top">

                                    <div className="address-person">

                                        <div className="address-person-icon">

                                            <i
                                                className={
                                                    getAddressIcon(
                                                        item.type
                                                    )
                                                }
                                            ></i>

                                        </div>


                                        <div className="address-person-details">

                                            <h3>
                                                {
                                                    item.fullName
                                                }
                                            </h3>

                                            <div className="badges">

                                                <span className="type-badge">

                                                    <i
                                                        className={
                                                            getAddressIcon(
                                                                item.type
                                                            )
                                                        }
                                                    ></i>

                                                    {item.type}

                                                </span>


                                                {item.isDefault && (

                                                    <span className="default-badge">

                                                        <i className="bi bi-check-circle-fill"></i>

                                                        Default

                                                    </span>

                                                )}

                                            </div>

                                        </div>

                                    </div>


                                    <div className="action-icons">

                                        <button
                                            type="button"
                                            className="edit-btn"
                                            title="Edit address"
                                            aria-label="Edit address"
                                            onClick={() =>
                                                handleEdit(
                                                    item
                                                )
                                            }
                                        >

                                            <i className="bi bi-pencil"></i>

                                        </button>


                                        <button
                                            type="button"
                                            className="delete-btn"
                                            title="Delete address"
                                            aria-label="Delete address"
                                            onClick={() =>
                                                handleDelete(
                                                    item.id
                                                )
                                            }
                                        >

                                            <i className="bi bi-trash3"></i>

                                        </button>

                                    </div>

                                </div>


                                {/* INFO */}

                                <div className="address-info">

                                    <p>

                                        <i className="bi bi-telephone-fill"></i>

                                        <span>
                                            +91{" "}
                                            {item.phone}
                                        </span>

                                    </p>


                                    <p>

                                        <i className="bi bi-geo-alt-fill"></i>

                                        <span>
                                            {item.address},{" "}
                                            {item.city},{" "}
                                            {item.state}
                                            {" - "}
                                            {item.pincode}
                                        </span>

                                    </p>

                                </div>


                                {/* DEFAULT */}

                                {!item.isDefault && (

                                    <button
                                        type="button"
                                        className="default-btn"
                                        onClick={() =>
                                            handleSetDefault(
                                                item.id
                                            )
                                        }
                                    >

                                        <i className="bi bi-star"></i>

                                        Set as Default

                                    </button>

                                )}

                            </article>

                        )
                    )}

                </div>
            )}


            {/* =================================================
                ADD / EDIT MODAL
            ================================================= */}

            {showForm && (

                <div
                    className="address-modal"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="address-form-title"
                    onMouseDown={(event) => {

                        if (
                            event.target ===
                            event.currentTarget
                        ) {
                            resetForm();
                        }

                    }}
                >

                    <form
                        className="address-form"
                        onSubmit={handleSubmit}
                        noValidate
                    >


                        {/* HEADER */}

                        <div className="form-header">

                            <div>

                                <span className="form-tag">

                                    {editingId
                                        ? "UPDATE ADDRESS"
                                        : "NEW ADDRESS"}

                                </span>

                                <h3 id="address-form-title">

                                    {editingId
                                        ? "Edit Address"
                                        : "Add Address"}

                                </h3>

                                <p>
                                    Enter your delivery
                                    details carefully.
                                </p>

                            </div>


                            <button
                                type="button"
                                className="modal-close"
                                onClick={
                                    resetForm
                                }
                                aria-label="Close"
                            >

                                <i className="bi bi-x-lg"></i>

                            </button>

                        </div>


                        {/* GENERAL ERROR */}

                        {(errors.general ||
                            formMessage) && (

                            <div className="form-alert">

                                <i className="bi bi-exclamation-circle-fill"></i>

                                <span>
                                    {errors.general ||
                                        formMessage}
                                </span>

                            </div>
                        )}


                        {/* FULL NAME */}

                        <div
                            className={`form-group ${
                                errors.fullName
                                    ? "has-error"
                                    : ""
                            }`}
                        >

                            <div className="label-row">

                                <label htmlFor="fullName">
                                    Full Name
                                </label>

                                <span className="counter">
                                    {
                                        form.fullName
                                            .length
                                    }
                                    /
                                    {
                                        LIMITS.fullName
                                    }
                                </span>

                            </div>


                            <div className="input-wrapper">

                                <i className="bi bi-person"></i>

                                <input
                                    id="fullName"
                                    name="fullName"
                                    type="text"
                                    placeholder="Enter full name"
                                    value={
                                        form.fullName
                                    }
                                    onChange={
                                        handleChange
                                    }
                                    maxLength={
                                        LIMITS.fullName
                                    }
                                    autoComplete="name"
                                />

                            </div>


                            {errors.fullName && (

                                <small className="error-text">

                                    <i className="bi bi-exclamation-circle"></i>

                                    {
                                        errors.fullName
                                    }

                                </small>
                            )}

                        </div>


                        {/* PHONE */}

                        <div
                            className={`form-group ${
                                errors.phone
                                    ? "has-error"
                                    : ""
                            }`}
                        >

                            <div className="label-row">

                                <label htmlFor="phone">
                                    Phone Number
                                </label>

                                <span className="counter">
                                    {
                                        form.phone
                                            .length
                                    }
                                    /
                                    {
                                        LIMITS.phone
                                    }
                                </span>

                            </div>


                            <div className="input-wrapper phone-input">

                                <span className="phone-prefix">
                                    +91
                                </span>

                                <input
                                    id="phone"
                                    name="phone"
                                    type="tel"
                                    placeholder="10 digit mobile number"
                                    maxLength={
                                        LIMITS.phone
                                    }
                                    inputMode="numeric"
                                    value={
                                        form.phone
                                    }
                                    onChange={
                                        handleChange
                                    }
                                    autoComplete="tel"
                                />

                            </div>


                            {errors.phone && (

                                <small className="error-text">

                                    <i className="bi bi-exclamation-circle"></i>

                                    {
                                        errors.phone
                                    }

                                </small>
                            )}

                        </div>


                        {/* ADDRESS */}

                        <div
                            className={`form-group ${
                                errors.address
                                    ? "has-error"
                                    : ""
                            }`}
                        >

                            <div className="label-row">

                                <label htmlFor="address">
                                    Street Address
                                </label>

                                <span className="counter">
                                    {
                                        form.address
                                            .length
                                    }
                                    /
                                    {
                                        LIMITS.address
                                    }
                                </span>

                            </div>


                            <div className="input-wrapper textarea-wrapper">

                                <i className="bi bi-geo-alt"></i>

                                <textarea
                                    id="address"
                                    name="address"
                                    rows="3"
                                    placeholder="House / Street / Area"
                                    value={
                                        form.address
                                    }
                                    onChange={
                                        handleChange
                                    }
                                    maxLength={
                                        LIMITS.address
                                    }
                                />

                            </div>


                            {errors.address && (

                                <small className="error-text">

                                    <i className="bi bi-exclamation-circle"></i>

                                    {
                                        errors.address
                                    }

                                </small>
                            )}

                        </div>


                        {/* CITY / STATE */}

                        <div className="grid-2">


                            {/* CITY */}

                            <div
                                className={`form-group ${
                                    errors.city
                                        ? "has-error"
                                        : ""
                                }`}
                            >

                                <div className="label-row">

                                    <label htmlFor="city">
                                        City
                                    </label>

                                    <span className="counter">
                                        {
                                            form.city
                                                .length
                                        }
                                        /
                                        {
                                            LIMITS.city
                                        }
                                    </span>

                                </div>


                                <input
                                    id="city"
                                    name="city"
                                    type="text"
                                    placeholder="City"
                                    value={
                                        form.city
                                    }
                                    onChange={
                                        handleChange
                                    }
                                    maxLength={
                                        LIMITS.city
                                    }
                                />


                                {errors.city && (

                                    <small className="error-text">

                                        <i className="bi bi-exclamation-circle"></i>

                                        {
                                            errors.city
                                        }

                                    </small>
                                )}

                            </div>


                            {/* STATE */}

                            <div
                                className={`form-group ${
                                    errors.state
                                        ? "has-error"
                                        : ""
                                }`}
                            >

                                <div className="label-row">

                                    <label htmlFor="state">
                                        State
                                    </label>

                                    <span className="counter">
                                        {
                                            form.state
                                                .length
                                        }
                                        /
                                        {
                                            LIMITS.state
                                        }
                                    </span>

                                </div>


                                <input
                                    id="state"
                                    name="state"
                                    type="text"
                                    placeholder="State"
                                    value={
                                        form.state
                                    }
                                    onChange={
                                        handleChange
                                    }
                                    maxLength={
                                        LIMITS.state
                                    }
                                />


                                {errors.state && (

                                    <small className="error-text">

                                        <i className="bi bi-exclamation-circle"></i>

                                        {
                                            errors.state
                                        }

                                    </small>
                                )}

                            </div>

                        </div>


                        {/* PINCODE */}

                        <div
                            className={`form-group ${
                                errors.pincode
                                    ? "has-error"
                                    : ""
                            }`}
                        >

                            <div className="label-row">

                                <label htmlFor="pincode">
                                    Pincode
                                </label>

                                <span className="counter">
                                    {
                                        form.pincode
                                            .length
                                    }
                                    /
                                    {
                                        LIMITS.pincode
                                    }
                                </span>

                            </div>


                            <input
                                id="pincode"
                                name="pincode"
                                type="tel"
                                placeholder="6 digit pincode"
                                maxLength={
                                    LIMITS.pincode
                                }
                                inputMode="numeric"
                                value={
                                    form.pincode
                                }
                                onChange={
                                    handleChange
                                }
                            />


                            {errors.pincode && (

                                <small className="error-text">

                                    <i className="bi bi-exclamation-circle"></i>

                                    {
                                        errors.pincode
                                    }

                                </small>
                            )}

                        </div>


                        {/* TYPE */}

                        <div
                            className={`form-group ${
                                errors.type
                                    ? "has-error"
                                    : ""
                            }`}
                        >

                            <label htmlFor="type">
                                Address Type
                            </label>

                            <select
                                id="type"
                                name="type"
                                value={
                                    form.type
                                }
                                onChange={
                                    handleChange
                                }
                            >

                                {ADDRESS_TYPES.map(
                                    (type) => (
                                        <option
                                            value={type}
                                            key={type}
                                        >
                                            {type}
                                        </option>
                                    )
                                )}

                            </select>


                            {errors.type && (

                                <small className="error-text">

                                    <i className="bi bi-exclamation-circle"></i>

                                    {
                                        errors.type
                                    }

                                </small>
                            )}

                        </div>


                        {/* DEFAULT */}

                        <label className="check-row">

                            <input
                                type="checkbox"
                                name="isDefault"
                                checked={
                                    form.isDefault
                                }
                                onChange={
                                    handleChange
                                }
                            />

                            <span className="custom-check">

                                <i className="bi bi-check"></i>

                            </span>

                            <span>
                                Make this my
                                default address
                            </span>

                        </label>


                        {/* ACTIONS */}

                        <div className="form-actions">

                            <button
                                type="button"
                                className="cancel-btn"
                                onClick={
                                    resetForm
                                }
                                disabled={saving}
                            >
                                Cancel
                            </button>


                            <button
                                type="submit"
                                className="save-btn"
                                disabled={saving}
                            >

                                <i className="bi bi-shield-check"></i>

                                {editingId
                                    ? "Verify & Update"
                                    : "Verify & Save"}

                            </button>

                        </div>

                    </form>

                </div>
            )}


            {/* =================================================
                VERIFICATION MODAL
            ================================================= */}

            {showVerification &&
                pendingAddress && (

                    <div
                        className="verification-modal"
                        role="dialog"
                        aria-modal="true"
                    >

                        <div
                            className={`verification-card ${
                                verificationSuccess
                                    ? "verification-success"
                                    : ""
                            }`}
                        >


                            {verificationSuccess ? (

                                <div className="verification-success-view">

                                    <div className="success-icon">
                                        <i className="bi bi-check-lg"></i>
                                    </div>

                                    <span className="verification-tag">
                                        SUCCESS
                                    </span>

                                    <h3>
                                        Address Saved
                                    </h3>

                                    <p>
                                        Your address has
                                        been saved
                                        successfully.
                                    </p>

                                </div>

                            ) : (

                                <>

                                    <div className="verification-icon">

                                        <i className="bi bi-shield-check"></i>

                                    </div>

                                    <span className="verification-tag">
                                        FINAL VERIFICATION
                                    </span>

                                    <h3>
                                        Verify Your Address
                                    </h3>

                                    <p className="verification-description">
                                        Review your
                                        address details
                                        before saving.
                                    </p>


                                    <div className="verification-details">


                                        <div className="verify-row">

                                            <i className="bi bi-person-fill"></i>

                                            <div>

                                                <small>
                                                    Full Name
                                                </small>

                                                <strong>
                                                    {
                                                        pendingAddress.fullName
                                                    }
                                                </strong>

                                            </div>

                                        </div>


                                        <div className="verify-row">

                                            <i className="bi bi-telephone-fill"></i>

                                            <div>

                                                <small>
                                                    Phone
                                                </small>

                                                <strong>
                                                    +91{" "}
                                                    {
                                                        pendingAddress.phone
                                                    }
                                                </strong>

                                            </div>

                                        </div>


                                        <div className="verify-row">

                                            <i className="bi bi-geo-alt-fill"></i>

                                            <div>

                                                <small>
                                                    Delivery
                                                    Address
                                                </small>

                                                <strong>
                                                    {
                                                        pendingAddress.address
                                                    }
                                                    ,{" "}
                                                    {
                                                        pendingAddress.city
                                                    }
                                                    ,{" "}
                                                    {
                                                        pendingAddress.state
                                                    }
                                                    {" - "}
                                                    {
                                                        pendingAddress.pincode
                                                    }
                                                </strong>

                                            </div>

                                        </div>


                                        <div className="verify-row">

                                            <i className="bi bi-tag-fill"></i>

                                            <div>

                                                <small>
                                                    Address
                                                    Type
                                                </small>

                                                <strong>
                                                    {
                                                        pendingAddress.type
                                                    }
                                                </strong>

                                            </div>

                                        </div>

                                    </div>


                                    <div className="verification-actions">

                                        <button
                                            type="button"
                                            className="verify-edit-btn"
                                            disabled={
                                                saving
                                            }
                                            onClick={() => {

                                                setShowVerification(
                                                    false
                                                );

                                                setPendingAddress(
                                                    null
                                                );

                                            }}
                                        >

                                            <i className="bi bi-pencil"></i>

                                            Edit

                                        </button>


                                        <button
                                            type="button"
                                            className="verify-confirm-btn"
                                            disabled={
                                                saving
                                            }
                                            onClick={
                                                handleVerifyAddress
                                            }
                                        >

                                            {saving ? (

                                                <>
                                                    <span className="button-spinner"></span>
                                                    Saving...
                                                </>

                                            ) : (

                                                <>
                                                    <i className="bi bi-shield-check"></i>

                                                    {editingId
                                                        ? "Verify & Update"
                                                        : "Verify & Save"}
                                                </>

                                            )}

                                        </button>

                                    </div>

                                </>

                            )}

                        </div>

                    </div>
                )}

        </section>
    );
};


export default AddressBook;