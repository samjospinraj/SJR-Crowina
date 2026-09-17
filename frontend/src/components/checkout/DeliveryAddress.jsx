import React, { useEffect, useMemo, useState } from "react";

import {
    getSavedAddresses,
    saveAddress,
    getGuestProfileId,
} from "../../utils/checkout/checkoutStorage";

import {
    validateDeliveryAddress,
} from "../../utils/checkout/checkoutValidation";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/checkout/DeliveryAddress.css";


/* =====================================================
   DEFAULT ADDRESS
===================================================== */

const DEFAULT_ADDRESS = {
    id: "",
    address: "",
    apartment: "",
    city: "",
    state: "",
    pincode: "",
    landmark: "",
    addressType: "home",
};


/* =====================================================
   INPUT LIMITS
===================================================== */

const LIMITS = {
    address: 200,
    apartment: 100,
    city: 50,
    state: 50,
    pincode: 6,
    landmark: 100,
};


/* =====================================================
   HELPERS
===================================================== */

const normalizePincode = (value = "") =>
    String(value)
        .replace(/\D/g, "")
        .slice(0, LIMITS.pincode);


const normalizeText = (value = "") =>
    String(value)
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();


const createAddressId = () =>
    `${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 9)}`;


const sanitizeSavedAddress = (item) => {
    if (!item) {
        return null;
    }

    return {
        id: String(
            item.id ||
            item._id ||
            ""
        ),

        address: String(
            item.address || ""
        ),

        apartment: String(
            item.apartment || ""
        ),

        city: String(
            item.city || ""
        ),

        state: String(
            item.state || ""
        ),

        pincode: normalizePincode(
            item.pincode
        ),

        landmark: String(
            item.landmark || ""
        ),

        addressType:
            item.addressType === "work"
                ? "work"
                : "home",
    };
};


/* =====================================================
   COMPONENT
===================================================== */

const DeliveryAddress = ({
    customer = null,
    onContinue,
    onBack,
}) => {

    const [address, setAddress] = useState({
        ...DEFAULT_ADDRESS,
    });

    const [savedAddresses, setSavedAddresses] =
        useState([]);

    const [selectedId, setSelectedId] =
        useState("");

    const [error, setError] =
        useState("");

    const [loading, setLoading] =
        useState(false);


    /* =================================================
       OWNER IDENTITY

       Saved addresses must be scoped to whoever is
       actually checking out - a logged-in customer's
       account id, or a verified guest's profile id.
       Without an owner id, no saved addresses belong
       to "this" visitor, so none should be shown.
    ================================================= */

    const ownerId = useMemo(() => {

        const loggedInId =
            customer?.id ||
            customer?._id ||
            null;

        if (loggedInId) {
            return `user:${loggedInId}`;
        }

        const guestProfileId =
            getGuestProfileId();

        if (guestProfileId) {
            return `guest:${guestProfileId}`;
        }

        return null;

    }, [customer]);


    /* =================================================
       LOAD SAVED ADDRESSES
    ================================================= */

    useEffect(() => {
        try {
            if (!ownerId) {
                setSavedAddresses([]);
                return;
            }

            const saved = getSavedAddresses(ownerId);

            if (!Array.isArray(saved)) {
                setSavedAddresses([]);
                return;
            }

            const validAddresses = saved
                .map(sanitizeSavedAddress)
                .filter(
                    (item) =>
                        item &&
                        item.id
                );

            setSavedAddresses(
                validAddresses
            );

        } catch (storageError) {
            console.error(
                "DeliveryAddress: Failed to load addresses:",
                storageError
            );

            setSavedAddresses([]);
        }
    }, [ownerId]);


    /* =================================================
       HANDLE INPUT
    ================================================= */

    const handleChange = (event) => {
        const {
            name,
            value,
        } = event.target;


        /* PINCODE */

        if (name === "pincode") {
            const cleaned =
                normalizePincode(value);

            setAddress((previous) => ({
                ...previous,
                pincode: cleaned,
            }));
        }


        /* CITY / STATE */

        else if (
            name === "city" ||
            name === "state"
        ) {
            if (
                !/^[a-zA-Z\s'-]*$/.test(value)
            ) {
                return;
            }

            if (
                value.length >
                LIMITS[name]
            ) {
                return;
            }

            setAddress((previous) => ({
                ...previous,
                [name]: value,
            }));
        }


        /* OTHER FIELDS */

        else {
            if (
                LIMITS[name] &&
                value.length >
                LIMITS[name]
            ) {
                return;
            }

            setAddress((previous) => ({
                ...previous,
                [name]: value,
            }));
        }


        setSelectedId("");
        setError("");
    };


    /* =================================================
       SELECT SAVED ADDRESS
    ================================================= */

    const handleSelectSavedAddress = (item) => {
        const selected =
            sanitizeSavedAddress(item);

        if (!selected) {
            return;
        }

        setAddress(selected);
        setSelectedId(selected.id);
        setError("");
    };


    /* =================================================
       ADDRESS TYPE
    ================================================= */

    const handleAddressTypeChange = (
        type
    ) => {
        if (
            type !== "home" &&
            type !== "work"
        ) {
            return;
        }

        setAddress((previous) => ({
            ...previous,
            addressType: type,
        }));

        setSelectedId("");
        setError("");
    };


    /* =================================================
       CLEAN ADDRESS
    ================================================= */

    const getCleanedAddress = () => ({
        address: String(
            address.address || ""
        ).trim(),

        apartment: String(
            address.apartment || ""
        ).trim(),

        city: String(
            address.city || ""
        ).trim(),

        state: String(
            address.state || ""
        ).trim(),

        pincode: normalizePincode(
            address.pincode
        ),

        landmark: String(
            address.landmark || ""
        ).trim(),

        addressType:
            address.addressType === "work"
                ? "work"
                : "home",
    });


    /* =================================================
       FIND DUPLICATE
    ================================================= */

    const findDuplicateAddress = (
        cleanedAddress
    ) => {
        return savedAddresses.find(
            (item) =>
                normalizeText(item.address) ===
                    normalizeText(
                        cleanedAddress.address
                    ) &&

                normalizeText(item.apartment) ===
                    normalizeText(
                        cleanedAddress.apartment
                    ) &&

                normalizeText(item.city) ===
                    normalizeText(
                        cleanedAddress.city
                    ) &&

                normalizeText(item.state) ===
                    normalizeText(
                        cleanedAddress.state
                    ) &&

                normalizePincode(
                    item.pincode
                ) ===
                    cleanedAddress.pincode
        );
    };


    /* =================================================
       CREATE / SAVE ADDRESS
    ================================================= */

    const createOrGetAddress = (
        cleanedAddress
    ) => {
        const duplicate =
            findDuplicateAddress(
                cleanedAddress
            );

        if (duplicate?.id) {
            return {
                ...cleanedAddress,
                id: String(
                    duplicate.id
                ),
            };
        }

        const newAddress = {
            ...cleanedAddress,
            id: createAddressId(),
        };

        if (!ownerId) {
            /* No identified owner yet (e.g. guest
               hasn't completed verification) - use
               this address for the current checkout
               only, without persisting it to the
               saved-address list. */
            return newAddress;
        }

        try {
            const updated =
                saveAddress(
                    newAddress,
                    ownerId
                );

            if (Array.isArray(updated)) {
                const sanitized =
                    updated
                        .map(
                            sanitizeSavedAddress
                        )
                        .filter(
                            (item) =>
                                item &&
                                item.id
                        );

                setSavedAddresses(
                    sanitized
                );
            } else {
                setSavedAddresses(
                    (previous) => [
                        ...previous,
                        newAddress,
                    ]
                );
            }

        } catch (storageError) {
            console.error(
                "DeliveryAddress: Save failed:",
                storageError
            );
        }

        return newAddress;
    };


    /* =================================================
       CONTINUE
    ================================================= */

    const handleContinue = () => {
        if (loading) {
            return;
        }

        setError("");


        if (
            typeof onContinue !==
            "function"
        ) {
            setError(
                "Unable to continue checkout."
            );
            return;
        }


        const cleanedAddress =
            getCleanedAddress();


        const validation =
            validateDeliveryAddress(
                cleanedAddress
            );


        if (
            !validation?.valid
        ) {
            setError(
                validation?.message ||
                "Please enter a valid delivery address."
            );
            return;
        }


        try {
            setLoading(true);

            let finalAddress;


            if (selectedId) {
                finalAddress = {
                    ...cleanedAddress,
                    id: selectedId,
                };
            } else {
                finalAddress =
                    createOrGetAddress(
                        cleanedAddress
                    );
            }


            const checkoutAddress = {
                ...finalAddress,

                customerType:
                    customer?.type ||
                    (customer?.id ? "user" : "guest"),

                customerId:
                    customer?.id ||
                    customer?._id ||
                    null,

                guestProfileId:
                    customer?.id ||
                    customer?._id
                        ? null
                        : getGuestProfileId(),
            };


            onContinue(
                checkoutAddress
            );

        } catch (continueError) {
            console.error(
                "DeliveryAddress: Continue failed:",
                continueError
            );

            setError(
                "Unable to continue checkout. Please try again."
            );

        } finally {
            setLoading(false);
        }
    };


    /* =================================================
       BACK
    ================================================= */

    const handleBack = () => {
        if (loading) {
            return;
        }

        setError("");

        if (
            typeof onBack ===
            "function"
        ) {
            onBack();
        }
    };


    /* =================================================
       RENDER
    ================================================= */

    return (
        <section
            className="delivery-address"
            aria-labelledby="delivery-address-title"
        >

            {/* HEADER */}

            <header className="delivery-address-header">

                <div className="delivery-address-heading">

                    <span className="checkout-section-label">
                        STEP 2
                    </span>

                    <h2 id="delivery-address-title">
                        Delivery Address
                    </h2>

                    <p>
                        Enter the address where your
                        order should be delivered.
                    </p>

                </div>

                <div
                    className="address-icon"
                    aria-hidden="true"
                >
                    <i className="bi bi-geo-alt-fill" />
                </div>

            </header>


            {/* SAVED ADDRESSES */}

            {ownerId && (
                <section
                    className="saved-address-section"
                    aria-labelledby="saved-address-title"
                >

                    <div className="saved-address-heading">

                        <div>
                            <h3 id="saved-address-title">
                                Saved Addresses
                            </h3>

                            <p>
                                Select a saved address
                                or enter a new one.
                            </p>
                        </div>

                        {savedAddresses.length > 0 && (
                            <span className="saved-address-count">
                                {savedAddresses.length}
                            </span>
                        )}

                    </div>


                    {savedAddresses.length === 0 ? (

                        <div className="saved-address-empty">
                            <i className="bi bi-info-circle-fill" />
                            <span>
                                You don't have any saved
                                addresses yet. Fill in the
                                form below and it'll be
                                saved here for next time.
                            </span>
                        </div>

                    ) : (

                        <div className="saved-address-list">

                        {savedAddresses.map(
                            (item) => {
                                const itemId =
                                    String(item.id);

                                const selected =
                                    selectedId ===
                                    itemId;

                                const isWork =
                                    item.addressType ===
                                    "work";

                                return (
                                    <button
                                        type="button"
                                        key={itemId}
                                        className={[
                                            "saved-address-card",
                                            selected
                                                ? "selected"
                                                : "",
                                        ]
                                            .filter(Boolean)
                                            .join(" ")}
                                        onClick={() =>
                                            handleSelectSavedAddress(
                                                item
                                            )
                                        }
                                        disabled={
                                            loading
                                        }
                                        aria-pressed={
                                            selected
                                        }
                                    >

                                        <div className="saved-address-title">

                                            <strong>
                                                <i
                                                    className={
                                                        isWork
                                                            ? "bi bi-building-fill"
                                                            : "bi bi-house-door-fill"
                                                    }
                                                />

                                                {isWork
                                                    ? "Work"
                                                    : "Home"}
                                            </strong>

                                            {selected && (
                                                <i
                                                    className="bi bi-check-circle-fill saved-address-check"
                                                />
                                            )}

                                        </div>


                                        <div className="saved-address-details">

                                            <p>
                                                {item.address}
                                            </p>

                                            {item.apartment && (
                                                <p>
                                                    {
                                                        item.apartment
                                                    }
                                                </p>
                                            )}

                                            <p>
                                                {item.city}

                                                {item.city &&
                                                    item.state &&
                                                    ", "}

                                                {item.state}

                                                {item.pincode &&
                                                    ` - ${item.pincode}`}
                                            </p>

                                            {item.landmark && (
                                                <p className="saved-address-landmark">
                                                    <i className="bi bi-signpost-2-fill" />
                                                    {item.landmark}
                                                </p>
                                            )}

                                        </div>

                                    </button>
                                );
                            }
                        )}

                        </div>

                    )}

                </section>
            )}


            {/* FORM */}

            <div className="delivery-address-form">

                <div className="delivery-form-title">

                    <div>
                        <h3>
                            Delivery Details
                        </h3>

                        <p>
                            Fill in your delivery
                            address details.
                        </p>
                    </div>

                    <span>
                        <b>*</b> Required
                    </span>

                </div>


                {/* ADDRESS */}

                <div className="address-form-group">

                    <label htmlFor="delivery-address">
                        Address
                        <span>*</span>
                    </label>

                    <textarea
                        id="delivery-address"
                        name="address"
                        value={address.address}
                        onChange={handleChange}
                        rows={3}
                        maxLength={
                            LIMITS.address
                        }
                        placeholder="House number, street, area"
                        autoComplete="street-address"
                        disabled={loading}
                    />

                    <div className="address-input-footer">
                        <small>
                            House number, street and area
                        </small>

                        <span>
                            {address.address.length}/
                            {LIMITS.address}
                        </span>
                    </div>

                </div>


                {/* APARTMENT */}

                <div className="address-form-group">

                    <label htmlFor="delivery-apartment">
                        Apartment / Building
                    </label>

                    <input
                        id="delivery-apartment"
                        type="text"
                        name="apartment"
                        value={
                            address.apartment
                        }
                        onChange={handleChange}
                        maxLength={
                            LIMITS.apartment
                        }
                        placeholder="Apartment / Building"
                        autoComplete="address-line2"
                        disabled={loading}
                    />

                </div>


                {/* CITY + STATE */}

                <div className="address-form-row">

                    <div className="address-form-group">

                        <label htmlFor="delivery-city">
                            City
                            <span>*</span>
                        </label>

                        <input
                            id="delivery-city"
                            type="text"
                            name="city"
                            value={address.city}
                            onChange={handleChange}
                            maxLength={
                                LIMITS.city
                            }
                            placeholder="City"
                            autoComplete="address-level2"
                            disabled={loading}
                        />

                    </div>


                    <div className="address-form-group">

                        <label htmlFor="delivery-state">
                            State
                            <span>*</span>
                        </label>

                        <input
                            id="delivery-state"
                            type="text"
                            name="state"
                            value={address.state}
                            onChange={handleChange}
                            maxLength={
                                LIMITS.state
                            }
                            placeholder="State"
                            autoComplete="address-level1"
                            disabled={loading}
                        />

                    </div>

                </div>


                {/* PINCODE + LANDMARK */}

                <div className="address-form-row">

                    <div className="address-form-group">

                        <label htmlFor="delivery-pincode">
                            Pincode
                            <span>*</span>
                        </label>

                        <input
                            id="delivery-pincode"
                            type="text"
                            name="pincode"
                            value={address.pincode}
                            onChange={handleChange}
                            maxLength={
                                LIMITS.pincode
                            }
                            inputMode="numeric"
                            pattern="[0-9]{6}"
                            placeholder="6-digit pincode"
                            autoComplete="postal-code"
                            disabled={loading}
                        />

                        <small className="address-field-hint">
                            Enter exactly 6 digits
                        </small>

                    </div>


                    <div className="address-form-group">

                        <label htmlFor="delivery-landmark">
                            Landmark
                        </label>

                        <input
                            id="delivery-landmark"
                            type="text"
                            name="landmark"
                            value={address.landmark}
                            onChange={handleChange}
                            maxLength={
                                LIMITS.landmark
                            }
                            placeholder="Nearby landmark"
                            autoComplete="off"
                            disabled={loading}
                        />

                    </div>

                </div>


                {/* ADDRESS TYPE */}

                <div className="address-form-group">

                    <label>
                        Address Type
                    </label>

                    <div
                        className="address-type-list"
                        role="group"
                        aria-label="Address type"
                    >

                        <button
                            type="button"
                            className={
                                address.addressType ===
                                "home"
                                    ? "active"
                                    : ""
                            }
                            onClick={() =>
                                handleAddressTypeChange(
                                    "home"
                                )
                            }
                            disabled={loading}
                            aria-pressed={
                                address.addressType ===
                                "home"
                            }
                        >
                            <i className="bi bi-house-door-fill" />
                            <span>Home</span>
                        </button>


                        <button
                            type="button"
                            className={
                                address.addressType ===
                                "work"
                                    ? "active"
                                    : ""
                            }
                            onClick={() =>
                                handleAddressTypeChange(
                                    "work"
                                )
                            }
                            disabled={loading}
                            aria-pressed={
                                address.addressType ===
                                "work"
                            }
                        >
                            <i className="bi bi-building-fill" />
                            <span>Work</span>
                        </button>

                    </div>

                </div>


                {/* ERROR */}

                {error && (
                    <div
                        className="delivery-address-error"
                        role="alert"
                        aria-live="assertive"
                    >
                        <i className="bi bi-exclamation-circle-fill" />

                        <span>
                            {error}
                        </span>
                    </div>
                )}


                {/* ACTIONS */}

                <div className="delivery-address-actions">

                    {typeof onBack ===
                        "function" && (
                        <button
                            type="button"
                            className="delivery-address-back"
                            onClick={handleBack}
                            disabled={loading}
                        >
                            <i className="bi bi-arrow-left" />
                            <span>Back</span>
                        </button>
                    )}


                    <button
                        type="button"
                        className="delivery-address-continue"
                        onClick={handleContinue}
                        disabled={loading}
                    >

                        {loading ? (
                            <>
                                <span
                                    className="address-spinner"
                                    aria-hidden="true"
                                />

                                <span>
                                    Saving...
                                </span>
                            </>
                        ) : (
                            <>
                                <span>
                                    Continue to Delivery
                                </span>

                                <i className="bi bi-arrow-right" />
                            </>
                        )}

                    </button>

                </div>

            </div>

        </section>
    );
};


export default DeliveryAddress;