import React, {
    useMemo,
    useState,
} from "react";

import {
    useNavigate,
} from "react-router-dom";

import Header from "../../components/header/Header";
import Footer from "../../components/footer/Footer";

import CoinBalance from "../../components/coins/CoinBalance";
import CoinActions from "../../components/coins/CoinActions";
import CoinHistory from "../../components/coins/CoinHistory";

import {
    useCoins,
} from "../../contexts/CoinContext";

import "bootstrap-icons/font/bootstrap-icons.css";

import "../../styles/coins/Coins.css";


const Coins = () => {

    const navigate = useNavigate();

    const coins = useCoins();

    const balance = Number(
        coins?.balance || 0
    );

    const history = Array.isArray(
        coins?.history
    )
        ? coins.history
        : [];


    /* =========================================
       SEARCH
    ========================================= */

    const [search, setSearch] = useState("");


    /* =========================================
       FILTER
    ========================================= */

    const [filter, setFilter] = useState("all");


    /* =========================================
       FILTER + SEARCH
    ========================================= */

    const filteredHistory = useMemo(() => {

        const searchValue =
            search.trim().toLowerCase();

        return history.filter((item) => {

            const type =
                String(
                    item?.type || ""
                ).toLowerCase();

            const title =
                String(
                    item?.title || ""
                ).toLowerCase();

            const date =
                String(
                    item?.date || ""
                ).toLowerCase();

            const amount =
                String(
                    item?.amount || ""
                ).toLowerCase();


            /* FILTER */

            if (
                filter !== "all" &&
                type !== filter
            ) {
                return false;
            }


            /* SEARCH */

            if (!searchValue) {
                return true;
            }


            return (
                title.includes(searchValue) ||
                type.includes(searchValue) ||
                date.includes(searchValue) ||
                amount.includes(searchValue)
            );

        });

    }, [
        history,
        search,
        filter,
    ]);


    /* =========================================
       CLEAR SEARCH + FILTER
    ========================================= */

    const clearFilters = () => {

        setSearch("");
        setFilter("all");

    };


    /* =========================================
       HOME
    ========================================= */

    const handleHome = () => {

        navigate("/");

    };


    return (
        <>
            <Header />

            <main className="coins-page">

                <div className="coins-container">

                    {/* =================================
                        HEADER
                    ================================= */}

                    <section className="coins-header">

                        <div className="coins-heading">

                            <div className="coins-heading-icon">

                                <i className="bi bi-coin"></i>

                            </div>

                            <div>

                                <span className="coins-label">
                                    REWARDS
                                </span>

                                <h1>
                                    SJR Coins
                                </h1>

                                <p>
                                    Earn coins and use them
                                    for exciting rewards.
                                </p>

                            </div>

                        </div>


                        <button
                            type="button"
                            className="coins-home-button"
                            onClick={handleHome}
                        >

                            <i className="bi bi-house-door"></i>

                            <span>
                                Home
                            </span>

                        </button>

                    </section>


                    {/* =================================
                        BALANCE
                    ================================= */}

                    <section className="coins-section">

                        <CoinBalance
                            balance={balance}
                        />

                    </section>


                    {/* =================================
                        ACTIONS
                    ================================= */}

                    <section className="coins-section">

                        <CoinActions
                            addCoins={
                                coins?.addCoins
                            }

                            redeemCoins={
                                coins?.redeemCoins
                            }
                        />

                    </section>


                    {/* =================================
                        SEARCH + FILTER
                    ================================= */}

                    <section className="coin-tools">

                        {/* SEARCH */}

                        <div className="coin-search">

                            <i className="bi bi-search"></i>

                            <input
                                type="search"
                                value={search}
                                onChange={(event) =>
                                    setSearch(
                                        event.target.value
                                    )
                                }
                                placeholder="Search coin history..."
                                aria-label="Search coin history"
                            />

                            {search && (

                                <button
                                    type="button"
                                    className="coin-clear-search"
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

                        <div className="coin-filter">

                            <i className="bi bi-funnel"></i>

                            <select
                                value={filter}
                                onChange={(event) =>
                                    setFilter(
                                        event.target.value
                                    )
                                }
                                aria-label="Filter coin history"
                            >

                                <option value="all">
                                    All Transactions
                                </option>

                                <option value="credit">
                                    Coins Earned
                                </option>

                                <option value="debit">
                                    Coins Redeemed
                                </option>

                            </select>

                        </div>

                    </section>


                    {/* =================================
                        RESULT INFO
                    ================================= */}

                    <section className="coin-results">

                        <span>

                            Showing{" "}

                            <strong>
                                {filteredHistory.length}
                            </strong>

                            {" "}of{" "}

                            <strong>
                                {history.length}
                            </strong>

                            {" "}transactions

                        </span>


                        {(search || filter !== "all") && (

                            <button
                                type="button"
                                onClick={clearFilters}
                            >

                                <i className="bi bi-arrow-counterclockwise"></i>

                                Clear Filters

                            </button>

                        )}

                    </section>


                    {/* =================================
                        HISTORY
                    ================================= */}

                    <section className="coins-section">

                        <CoinHistory
                            history={
                                filteredHistory
                            }
                        />

                    </section>


                    {/* =================================
                        NO SEARCH RESULT
                    ================================= */}

                    {history.length > 0 &&
                        filteredHistory.length === 0 && (

                            <section className="coin-filter-empty">

                                <div className="coin-filter-empty-icon">

                                    <i className="bi bi-search"></i>

                                </div>

                                <h3>
                                    No Transactions Found
                                </h3>

                                <p>
                                    No coin transactions match
                                    your search or selected filter.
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


export default Coins;