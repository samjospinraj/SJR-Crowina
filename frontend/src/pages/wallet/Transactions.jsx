import React, {
    useMemo,
    useState,
} from "react";

import {
    useNavigate,
} from "react-router-dom";

import Header from "../../components/header/Header";
import Footer from "../../components/footer/Footer";
import TransactionList from "../../components/wallet/TransactionList";

import {
    useWallet,
} from "../../contexts/WalletContext";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/wallet/Transactions.css";


const Transactions = () => {

    const navigate = useNavigate();

    const wallet = useWallet();


    /*
    =====================================================
    SEARCH
    =====================================================
    */

    const [
        searchTerm,
        setSearchTerm,
    ] = useState("");


    /*
    =====================================================
    FILTER
    =====================================================
    */

    const [
        filterType,
        setFilterType,
    ] = useState("all");


    /*
    =====================================================
    SAFE TRANSACTIONS
    =====================================================
    */

    const transactions =
        Array.isArray(
            wallet?.transactions
        )
            ? wallet.transactions
            : [];


    /*
    =====================================================
    FILTER + SEARCH
    =====================================================
    */

    const filteredTransactions =
        useMemo(() => {

            const search =
                searchTerm
                    .trim()
                    .toLowerCase();


            return transactions.filter(
                (item) => {

                    /*
                    =====================================
                    TYPE FILTER
                    =====================================
                    */

                    const matchesType =
                        filterType === "all" ||
                        item.type === filterType;


                    /*
                    =====================================
                    SEARCH FILTER
                    =====================================
                    */

                    const matchesSearch =
                        !search ||
                        String(
                            item.title || ""
                        )
                            .toLowerCase()
                            .includes(search) ||

                        String(
                            item.date || ""
                        )
                            .toLowerCase()
                            .includes(search) ||

                        String(
                            item.amount || ""
                        )
                            .toLowerCase()
                            .includes(search);


                    return (
                        matchesType &&
                        matchesSearch
                    );

                }
            );

        }, [
            transactions,
            searchTerm,
            filterType,
        ]);


    /*
    =====================================================
    BACK TO WALLET
    =====================================================
    */

    const handleBackToWallet = () => {

        navigate("/wallet");

    };


    /*
    =====================================================
    BACK TO HOME
    =====================================================
    */

    const handleBackToHome = () => {

        navigate("/");

    };


    /*
    =====================================================
    CLEAR SEARCH
    =====================================================
    */

    const handleClearSearch = () => {

        setSearchTerm("");

    };


    /*
    =====================================================
    CLEAR FILTER
    =====================================================
    */

    const handleClearFilters = () => {

        setSearchTerm("");

        setFilterType("all");

    };


    /*
    =====================================================
    RENDER
    =====================================================
    */

    return (
        <>
            <Header />


            <main className="transactions-page">


                {/* =================================================
                    HEADER
                ================================================= */}

                <section className="transactions-header">

                    <div className="transactions-header-content">


                        <div className="transactions-title">

                            <div className="transactions-title-icon">

                                <i className="bi bi-clock-history"></i>

                            </div>

                            <div>

                                <h1>
                                    Transactions
                                </h1>

                                <p>
                                    View your complete wallet
                                    transaction history
                                </p>

                            </div>

                        </div>


                        {/* =================================================
                            HEADER ACTIONS
                        ================================================= */}

                        <div className="transactions-header-actions">

                            <button
                                type="button"
                                className="transaction-back-button"
                                onClick={
                                    handleBackToWallet
                                }
                            >

                                <i className="bi bi-wallet2"></i>

                                <span>
                                    Back to Wallet
                                </span>

                            </button>


                            <button
                                type="button"
                                className="transaction-home-button"
                                onClick={
                                    handleBackToHome
                                }
                            >

                                <i className="bi bi-house-door"></i>

                                <span>
                                    Home
                                </span>

                            </button>

                        </div>

                    </div>

                </section>


                {/* =================================================
                    SUMMARY
                ================================================= */}

                <section className="transactions-summary">


                    <div className="transaction-summary-card">

                        <div className="summary-icon">

                            <i className="bi bi-receipt"></i>

                        </div>

                        <div>

                            <span>
                                Total Transactions
                            </span>

                            <strong>
                                {transactions.length}
                            </strong>

                        </div>

                    </div>


                    <div className="transaction-summary-card">

                        <div className="summary-icon credit-icon">

                            <i className="bi bi-arrow-down-circle"></i>

                        </div>

                        <div>

                            <span>
                                Total Credit
                            </span>

                            <strong className="credit">

                                ₹
                                {Number(
                                    wallet?.totalCredit || 0
                                ).toFixed(2)}

                            </strong>

                        </div>

                    </div>


                    <div className="transaction-summary-card">

                        <div className="summary-icon debit-icon">

                            <i className="bi bi-arrow-up-circle"></i>

                        </div>

                        <div>

                            <span>
                                Total Debit
                            </span>

                            <strong className="debit">

                                ₹
                                {Number(
                                    wallet?.totalDebit || 0
                                ).toFixed(2)}

                            </strong>

                        </div>

                    </div>

                </section>


                {/* =================================================
                    SEARCH + FILTER
                ================================================= */}

                <section className="transactions-tools">


                    {/* =================================================
                        SEARCH
                    ================================================= */}

                    <div className="transaction-search">

                        <i className="bi bi-search"></i>

                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(event) =>
                                setSearchTerm(
                                    event.target.value
                                )
                            }
                            placeholder="Search transactions..."
                            aria-label="Search transactions"
                        />


                        {searchTerm && (

                            <button
                                type="button"
                                className="clear-search"
                                onClick={
                                    handleClearSearch
                                }
                                aria-label="Clear search"
                            >

                                <i className="bi bi-x-circle-fill"></i>

                            </button>

                        )}

                    </div>


                    {/* =================================================
                        FILTER
                    ================================================= */}

                    <div className="transaction-filter">

                        <i className="bi bi-funnel"></i>

                        <select
                            value={filterType}
                            onChange={(event) =>
                                setFilterType(
                                    event.target.value
                                )
                            }
                            aria-label="Filter transactions"
                        >

                            <option value="all">
                                All Transactions
                            </option>

                            <option value="credit">
                                Credit
                            </option>

                            <option value="debit">
                                Debit
                            </option>

                        </select>

                    </div>


                    {/* =================================================
                        CLEAR FILTER
                    ================================================= */}

                    {(searchTerm ||
                        filterType !== "all") && (

                        <button
                            type="button"
                            className="clear-filters-button"
                            onClick={
                                handleClearFilters
                            }
                        >

                            <i className="bi bi-arrow-counterclockwise"></i>

                            <span>
                                Clear
                            </span>

                        </button>

                    )}

                </section>


                {/* =================================================
                    RESULT COUNT
                ================================================= */}

                <div className="transactions-result-info">

                    <span>

                        Showing{" "}

                        <strong>
                            {filteredTransactions.length}
                        </strong>{" "}

                        of{" "}

                        <strong>
                            {transactions.length}
                        </strong>{" "}

                        transactions

                    </span>

                </div>


                {/* =================================================
                    TRANSACTION LIST
                ================================================= */}

                <section className="transactions-content">

                    <TransactionList
                        transactions={
                            filteredTransactions
                        }
                    />

                </section>


            </main>


            <Footer />

        </>
    );
};


export default Transactions;