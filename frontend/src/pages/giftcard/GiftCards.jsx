import React, {
    useMemo,
    useState,
} from "react";

import {
    useNavigate,
} from "react-router-dom";

import Header from "../../components/header/Header";
import Footer from "../../components/footer/Footer";

import GiftCardBalance from "../../components/giftcard/GiftCardBalance";
import GiftCardActions from "../../components/giftcard/GiftCardActions";
import GiftCardList from "../../components/giftcard/GiftCardList";

import {
    useGiftCards,
} from "../../contexts/GiftCardContext";

import "bootstrap-icons/font/bootstrap-icons.css";

import "../../styles/giftcard/GiftCards.css";


const GiftCards = () => {

    const navigate = useNavigate();

    const {
        giftCards = [],
        totalBalance = 0,
        addGiftCard,
    } = useGiftCards();


    /* =====================================================
       SAFE DATA
    ===================================================== */

    const cards = Array.isArray(giftCards)
        ? giftCards
        : [];

    const balance = Number(totalBalance) || 0;


    /* =====================================================
       SEARCH
    ===================================================== */

    const [
        search,
        setSearch,
    ] = useState("");


    /* =====================================================
       FILTER
    ===================================================== */

    const [
        filter,
        setFilter,
    ] = useState("all");


    /* =====================================================
       FILTER + SEARCH
    ===================================================== */

    const filteredGiftCards = useMemo(() => {

        const searchValue = search
            .trim()
            .toLowerCase();


        return cards.filter((card) => {

            const status = String(
                card?.status || "active"
            )
                .trim()
                .toLowerCase();


            /* STATUS FILTER */

            if (
                filter !== "all" &&
                status !== filter
            ) {
                return false;
            }


            /* SEARCH */

            if (!searchValue) {
                return true;
            }


            const code = String(
                card?.code || ""
            ).toLowerCase();

            const title = String(
                card?.title || ""
            ).toLowerCase();

            const amount = String(
                card?.amount || ""
            ).toLowerCase();

            const expiry = String(
                card?.expiry || ""
            ).toLowerCase();


            return (
                code.includes(searchValue) ||
                title.includes(searchValue) ||
                amount.includes(searchValue) ||
                expiry.includes(searchValue) ||
                status.includes(searchValue)
            );
        });

    }, [
        cards,
        search,
        filter,
    ]);


    /* =====================================================
       CLEAR FILTERS
    ===================================================== */

    const clearFilters = () => {

        setSearch("");
        setFilter("all");

    };


    /* =====================================================
       HOME
    ===================================================== */

    const handleHome = () => {

        navigate("/");

    };


    /* =====================================================
       RENDER
    ===================================================== */

    return (
        <>
            <Header />


            <main className="gift-cards-page">

                <div className="gift-cards-container">


                    {/* =================================================
                        PAGE HEADER
                    ================================================= */}

                    <header className="gift-cards-header">

                        <div className="gift-cards-heading">

                            <div className="gift-cards-heading-icon">

                                <i className="bi bi-gift-fill"></i>

                            </div>


                            <div>

                                <span className="gift-cards-label">
                                    SJR CROWNIA
                                </span>

                                <h1>
                                    Gift Cards
                                </h1>

                                <p>
                                    Manage your gift cards,
                                    balances and benefits.
                                </p>

                            </div>

                        </div>


                        <button
                            type="button"
                            className="gift-cards-home-button"
                            onClick={handleHome}
                        >

                            <i className="bi bi-house-door"></i>

                            <span>
                                Home
                            </span>

                        </button>

                    </header>


                    {/* =================================================
                        BALANCE
                    ================================================= */}

                    <GiftCardBalance
                        balance={balance}
                        cardCount={cards.length}
                    />


                    {/* =================================================
                        APPLY GIFT CARD
                    ================================================= */}

                    <GiftCardActions
                        addGiftCard={addGiftCard}
                    />


                    {/* =================================================
                        SEARCH + FILTER
                    ================================================= */}

                    <section className="gift-card-tools">

                        {/* SEARCH */}

                        <div className="gift-card-search">

                            <i className="bi bi-search"></i>

                            <input
                                type="search"
                                value={search}
                                onChange={(event) =>
                                    setSearch(
                                        event.target.value
                                    )
                                }
                                placeholder="Search gift cards..."
                                aria-label="Search gift cards"
                            />


                            {search && (

                                <button
                                    type="button"
                                    className="gift-card-clear-search"
                                    onClick={() =>
                                        setSearch("")
                                    }
                                    aria-label="Clear search"
                                >

                                    <i className="bi bi-x-circle-fill"></i>

                                </button>

                            )}

                        </div>


                        {/* FILTER */}

                        <div className="gift-card-filter">

                            <i className="bi bi-funnel"></i>

                            <select
                                value={filter}
                                onChange={(event) =>
                                    setFilter(
                                        event.target.value
                                    )
                                }
                                aria-label="Filter gift cards"
                            >

                                <option value="all">
                                    All Gift Cards
                                </option>

                                <option value="active">
                                    Active
                                </option>

                                <option value="used">
                                    Used
                                </option>

                                <option value="expired">
                                    Expired
                                </option>

                            </select>

                        </div>

                    </section>


                    {/* =================================================
                        RESULT INFORMATION
                    ================================================= */}

                    {cards.length > 0 && (

                        <div className="gift-card-results">

                            <div>

                                <i className="bi bi-collection"></i>

                                <span>
                                    Showing{" "}
                                    <strong>
                                        {filteredGiftCards.length}
                                    </strong>{" "}
                                    of{" "}
                                    <strong>
                                        {cards.length}
                                    </strong>{" "}
                                    gift cards
                                </span>

                            </div>


                            {(search || filter !== "all") && (

                                <button
                                    type="button"
                                    onClick={clearFilters}
                                    className="gift-card-clear-filter"
                                >

                                    <i className="bi bi-arrow-counterclockwise"></i>

                                    Clear Filters

                                </button>

                            )}

                        </div>

                    )}


                    {/* =================================================
                        LIST
                    ================================================= */}

                    {filteredGiftCards.length > 0 ? (

                        <GiftCardList
                            giftCards={
                                filteredGiftCards
                            }
                        />

                    ) : cards.length === 0 ? (

                        /*
                        ==============================================
                        NO GIFT CARDS AT ALL
                        ==============================================
                        */

                        <GiftCardList
                            giftCards={[]}
                        />

                    ) : (

                        /*
                        ==============================================
                        SEARCH / FILTER NO RESULT
                        ==============================================
                        */

                        <section className="gift-card-filter-empty">

                            <div className="gift-card-filter-empty-icon">

                                <i className="bi bi-search"></i>

                            </div>


                            <h3>
                                No Gift Cards Found
                            </h3>


                            <p>
                                We couldn't find any gift
                                cards matching your search
                                or filter.
                            </p>


                            <button
                                type="button"
                                onClick={clearFilters}
                            >

                                <i className="bi bi-arrow-counterclockwise"></i>

                                Clear Search & Filter

                            </button>

                        </section>

                    )}

                </div>

            </main>


            <Footer />
        </>
    );
};


export default GiftCards;