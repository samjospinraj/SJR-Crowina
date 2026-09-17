import React from "react";

import {
    useNavigate,
} from "react-router-dom";

import Header from "../../components/header/Header";
import Footer from "../../components/footer/Footer";

import WalletBalance from "../../components/wallet/WalletBalance";
import WalletActions from "../../components/wallet/WalletActions";
import WalletStats from "../../components/wallet/WalletStats";
import RecentTransactions from "../../components/wallet/RecentTransactions";

import { useWallet } from "../../contexts/WalletContext";

import "bootstrap-icons/font/bootstrap-icons.css";

import "../../styles/wallet/Wallet.css";

const Wallet = () => {

    const navigate = useNavigate();

    const wallet = useWallet();


    /*
    ================================================
    SAFE WALLET DATA
    ================================================
    */

    const balance = Number(
        wallet?.balance || 0
    );

    const totalCredit = Number(
        wallet?.totalCredit || 0
    );

    const totalDebit = Number(
        wallet?.totalDebit || 0
    );

    const transactions = Array.isArray(
        wallet?.transactions
    )
        ? wallet.transactions
        : [];


    /*
    ================================================
    BACK TO HOME
    ================================================
    */

    const handleBackToHome = () => {

        navigate("/");

    };


    /*
    ================================================
    RENDER
    ================================================
    */

    return (
        <>
            <Header />

            <main className="wallet-page">

                {/* ========================================
                    WALLET HEADER
                ======================================== */}

                <section className="wallet-header">

                    <div className="wallet-header-content">

                        <div>

                            <h1>
                                My Wallet
                            </h1>

                            <p>
                                Manage your wallet balance
                                and transactions
                            </p>

                        </div>


                        {/* =================================
                            BACK TO HOME
                        ================================= */}

                        <button
                            type="button"
                            className="wallet-home-button"
                            onClick={handleBackToHome}
                        >

                            <i className="bi bi-house-door"></i>

                            <span>
                                Back to Home
                            </span>

                        </button>

                    </div>

                </section>


                {/* ========================================
                    WALLET BALANCE
                ======================================== */}

                <section className="wallet-section">

                    <WalletBalance
                        balance={balance}
                        updatedAt={wallet?.updatedAt}
                    />

                </section>


                {/* ========================================
                    WALLET ACTIONS
                ======================================== */}

                <section className="wallet-section">

                    <WalletActions />

                </section>


                {/* ========================================
                    WALLET STATS
                ======================================== */}

                <section className="wallet-section">

                    <WalletStats
                        totalCredit={totalCredit}
                        totalDebit={totalDebit}
                        transactionCount={
                            transactions.length
                        }
                    />

                </section>


                {/* ========================================
                    RECENT TRANSACTIONS
                ======================================== */}

                <section className="wallet-section">

                    <RecentTransactions
                        transactions={transactions}
                    />

                </section>

            </main>

            <Footer />
        </>
    );
};

export default Wallet;