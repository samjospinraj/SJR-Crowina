import React, { useEffect, useState } from "react";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/giftcard/GiftCardList.css";

/* =====================================================
   GET COUNTDOWN
===================================================== */

const getCountdown = (expiry) => {
    if (!expiry) {
        return null;
    }

    const expiryDate = new Date(expiry);

    if (Number.isNaN(expiryDate.getTime())) {
        return null;
    }

    // Expiry date ends at 11:59:59 PM
    expiryDate.setHours(23, 59, 59, 999);

    const difference =
        expiryDate.getTime() - Date.now();

    if (difference <= 0) {
        return {
            expired: true,
            days: 0,
            hours: 0,
            minutes: 0,
            seconds: 0,
        };
    }

    const totalSeconds = Math.floor(
        difference / 1000
    );

    const days = Math.floor(
        totalSeconds / 86400
    );

    const hours = Math.floor(
        (totalSeconds % 86400) / 3600
    );

    const minutes = Math.floor(
        (totalSeconds % 3600) / 60
    );

    const seconds =
        totalSeconds % 60;

    return {
        expired: false,
        days,
        hours,
        minutes,
        seconds,
    };
};

/* =====================================================
   FORMAT DATE
===================================================== */

const formatDate = (date) => {
    if (!date) {
        return "";
    }

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
        return date;
    }

    return parsedDate.toLocaleDateString(
        "en-IN",
        {
            day: "2-digit",
            month: "short",
            year: "numeric",
        }
    );
};

/* =====================================================
   GIFT CARD LIST
===================================================== */

const GiftCardList = ({
    giftCards = [],
}) => {

    const cards = Array.isArray(giftCards)
        ? giftCards
        : [];

    /*
    -----------------------------------------------------
    Current time
    Updating every second makes countdown work.
    -----------------------------------------------------
    */

    const [now, setNow] = useState(
        Date.now()
    );

    useEffect(() => {

        const timer = setInterval(() => {
            setNow(Date.now());
        }, 1000);

        return () => {
            clearInterval(timer);
        };

    }, []);

    /*
    Prevent compiler from treating now as unused.
    */

    void now;

    /* =================================================
       NO DATA
    ================================================= */

    if (cards.length === 0) {

        return (
            <section className="gift-card-list">

                <div className="gift-card-list-header">

                    <div>
                        <span className="gift-card-section-label">
                            MY COLLECTION
                        </span>

                        <h2>
                            My Gift Cards
                        </h2>

                        <p>
                            Your purchased and received
                            gift cards will appear here.
                        </p>
                    </div>

                    <span className="gift-card-count">
                        0 Cards
                    </span>

                </div>

                <div className="gift-card-empty">

                    <div className="gift-card-empty-icon">
                        <i className="bi bi-gift"></i>
                    </div>

                    <h3>
                        No Gift Cards Yet
                    </h3>

                    <p>
                        You don't have any gift cards yet.
                        Apply a gift card to see it here.
                    </p>

                </div>

            </section>
        );
    }

    /* =================================================
       LIST
    ================================================= */

    return (
        <section className="gift-card-list">

            {/* HEADER */}

            <div className="gift-card-list-header">

                <div>

                    <span className="gift-card-section-label">
                        MY COLLECTION
                    </span>

                    <h2>
                        My Gift Cards
                    </h2>

                    <p>
                        Manage your available gift cards
                    </p>

                </div>

                <span className="gift-card-count">
                    {cards.length}{" "}
                    {cards.length === 1
                        ? "Card"
                        : "Cards"}
                </span>

            </div>

            {/* CARDS */}

            <div className="gift-card-grid">

                {cards.map((card, index) => {

                    const amount =
                        Number(card?.amount) || 0;

                    const balance =
                        Number(
                            card?.balance ?? amount
                        ) || 0;

                    const expiry =
                        card?.expiry ||
                        card?.expiryDate ||
                        null;

                    const countdown =
                        getCountdown(expiry);

                    /*
                    -------------------------------------
                    STATUS
                    -------------------------------------
                    */

                    let status = "active";

                    if (
                        countdown?.expired
                    ) {
                        status = "expired";
                    } else if (
                        balance <= 0
                    ) {
                        status = "used";
                    }

                    const statusLabel =
                        status === "active"
                            ? "Active"
                            : status === "used"
                                ? "Used"
                                : "Expired";

                    /*
                    -------------------------------------
                    BALANCE %
                    -------------------------------------
                    */

                    const percentage =
                        amount > 0
                            ? Math.min(
                                100,
                                Math.max(
                                    0,
                                    (balance / amount) *
                                    100
                                )
                            )
                            : 0;

                    /*
                    -------------------------------------
                    WARNING
                    -------------------------------------
                    */

                    const warning =
                        countdown &&
                        !countdown.expired &&
                        countdown.days <= 7;

                    return (
                        <article
                            className={`gift-card-item ${status}`}
                            key={
                                card?.id ||
                                card?.code ||
                                index
                            }
                        >

                            {/* CARD TOP */}

                            <div className="gift-card-top">

                                <div className="gift-card-icon">
                                    <i className="bi bi-gift-fill"></i>
                                </div>

                                <span
                                    className={`status-badge ${status}`}
                                >
                                    <i
                                        className={
                                            status === "active"
                                                ? "bi bi-check-circle-fill"
                                                : status === "used"
                                                    ? "bi bi-check2-all"
                                                    : "bi bi-exclamation-circle-fill"
                                        }
                                    />

                                    {statusLabel}
                                </span>

                            </div>

                            {/* CARD BODY */}

                            <div className="gift-card-body">

                                <div className="gift-card-brand">
                                    <span>SJR</span>
                                    <strong>CROWNIA</strong>
                                </div>

                                <div className="gift-card-amount">

                                    <small>
                                        Gift Card Value
                                    </small>

                                    <strong>
                                        ₹
                                        {amount.toLocaleString(
                                            "en-IN"
                                        )}
                                    </strong>

                                </div>

                                <div className="gift-card-code">

                                    <span>
                                        Gift Card Code
                                    </span>

                                    <strong>
                                        {card?.code ||
                                            "XXXX-XXXX-XXXX"}
                                    </strong>

                                </div>

                            </div>

                            {/* FOOTER */}

                            <div className="gift-card-footer">

                                <div>
                                    <small>
                                        Available Balance
                                    </small>

                                    <strong>
                                        ₹
                                        {balance.toLocaleString(
                                            "en-IN"
                                        )}
                                    </strong>
                                </div>

                                {expiry && (
                                    <div className="gift-card-expiry">

                                        <small>
                                            Expires
                                        </small>

                                        <strong>
                                            {formatDate(expiry)}
                                        </strong>

                                    </div>
                                )}

                            </div>

                            {/* PROGRESS */}

                            <div className="gift-card-progress">

                                <div className="gift-card-progress-header">

                                    <span>
                                        Remaining
                                    </span>

                                    <strong>
                                        {Math.round(
                                            percentage
                                        )}%
                                    </strong>

                                </div>

                                <div className="progress-track">

                                    <div
                                        className="progress-fill"
                                        style={{
                                            width:
                                                `${percentage}%`,
                                        }}
                                    />

                                </div>

                            </div>

                            {/* COUNTDOWN */}

                            {expiry && countdown && (

                                <div
                                    className={`gift-card-countdown ${
                                        countdown.expired
                                            ? "expired"
                                            : warning
                                                ? "warning"
                                                : ""
                                    }`}
                                >

                                    <div className="countdown-icon">

                                        <i
                                            className={
                                                countdown.expired
                                                    ? "bi bi-exclamation-circle-fill"
                                                    : "bi bi-clock-fill"
                                            }
                                        />

                                    </div>

                                    <div className="countdown-content">

                                        {countdown.expired ? (

                                            <>
                                                <strong>
                                                    Gift Card Expired
                                                </strong>

                                                <span>
                                                    This gift card can no longer be used.
                                                </span>
                                            </>

                                        ) : (

                                            <>
                                                <strong>
                                                    Time Remaining
                                                </strong>

                                                <div className="countdown-time">

                                                    <div>
                                                        <b>
                                                            {String(
                                                                countdown.days
                                                            ).padStart(2, "0")}
                                                        </b>

                                                        <small>
                                                            Days
                                                        </small>
                                                    </div>

                                                    <span>:</span>

                                                    <div>
                                                        <b>
                                                            {String(
                                                                countdown.hours
                                                            ).padStart(2, "0")}
                                                        </b>

                                                        <small>
                                                            Hrs
                                                        </small>
                                                    </div>

                                                    <span>:</span>

                                                    <div>
                                                        <b>
                                                            {String(
                                                                countdown.minutes
                                                            ).padStart(2, "0")}
                                                        </b>

                                                        <small>
                                                            Min
                                                        </small>
                                                    </div>

                                                    <span>:</span>

                                                    <div>
                                                        <b>
                                                            {String(
                                                                countdown.seconds
                                                            ).padStart(2, "0")}
                                                        </b>

                                                        <small>
                                                            Sec
                                                        </small>
                                                    </div>

                                                </div>
                                            </>

                                        )}

                                    </div>

                                </div>

                            )}

                        </article>
                    );
                })}

            </div>

        </section>
    );
};

export default GiftCardList;