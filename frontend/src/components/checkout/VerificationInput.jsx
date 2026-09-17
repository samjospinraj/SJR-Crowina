import React, { forwardRef } from "react";

import "../../styles/checkout/VerificationInput.css";


/* =====================================================
   VERIFICATION INPUT
===================================================== */

const VerificationInput = forwardRef(
    (
        {
            value = "",
            onChange,
            onKeyDown,
            onPaste,
            onFocus,
            ariaLabel = "OTP digit",
            disabled = false,
            autoFocus = false,
        },
        ref
    ) => {

        /* =================================================
           HANDLE CHANGE
        ================================================= */

        const handleChange = (event) => {

            const value =
                event.target.value
                    .replace(/\D/g, "")
                    .slice(-1);

            if (typeof onChange === "function") {

                onChange({
                    ...event,
                    target: {
                        ...event.target,
                        value,
                    },
                });

            }

        };


        /* =================================================
           HANDLE FOCUS
        ================================================= */

        const handleFocus = (event) => {

            event.target.select();

            if (typeof onFocus === "function") {
                onFocus(event);
            }

        };


        /* =================================================
           RENDER
        ================================================= */

        return (

            <input
                ref={ref}

                type="text"

                className={[
                    "verification-input",
                    value ? "filled" : "",
                    disabled ? "disabled" : "",
                ]
                    .filter(Boolean)
                    .join(" ")}

                value={value}

                onChange={handleChange}

                onKeyDown={onKeyDown}

                onPaste={onPaste}

                onFocus={handleFocus}

                inputMode="numeric"

                pattern="[0-9]"

                maxLength={1}

                autoComplete="one-time-code"

                enterKeyHint="done"

                aria-label={ariaLabel}

                disabled={disabled}

                autoFocus={autoFocus}

                spellCheck={false}

                required

            />

        );

    }
);


VerificationInput.displayName =
    "VerificationInput";


export default VerificationInput;