import React, {
    createContext,
    useContext,
    useEffect,
    useMemo,
    useState,
} from "react";


/*
=====================================================
WALLET CONTEXT
=====================================================
*/

const WalletContext = createContext(null);


/*
=====================================================
LOCAL STORAGE KEY
=====================================================
*/

const WALLET_STORAGE_KEY = "sjr_crownia_wallet";


/*
=====================================================
DEFAULT WALLET
=====================================================
*/

const DEFAULT_WALLET = {

    balance: 2450,

    transactions: [

        {
            id: 1,
            title: "Wallet Recharge",
            type: "credit",
            amount: 1000,
            date: "20 Aug 2026",
        },

        {
            id: 2,
            title: "Milk Order",
            type: "debit",
            amount: 350,
            date: "19 Aug 2026",
        },

        {
            id: 3,
            title: "Grocery Shopping",
            type: "debit",
            amount: 1200,
            date: "18 Aug 2026",
        },

        {
            id: 4,
            title: "Wallet Recharge",
            type: "credit",
            amount: 2000,
            date: "17 Aug 2026",
        },

        {
            id: 5,
            title: "Milk Order",
            type: "debit",
            amount: 400,
            date: "16 Aug 2026",
        },

        {
            id: 6,
            title: "Vegetable Order",
            type: "debit",
            amount: 300,
            date: "15 Aug 2026",
        },

        {
            id: 7,
            title: "Refund - Damaged Item",
            type: "credit",
            amount: 250,
            date: "14 Aug 2026",
        },

        {
            id: 8,
            title: "Utility Bill Payment",
            type: "debit",
            amount: 800,
            date: "13 Aug 2026",
        },

        {
            id: 9,
            title: "Wallet Recharge",
            type: "credit",
            amount: 1500,
            date: "12 Aug 2026",
        },

        {
            id: 10,
            title: "Bakery Items",
            type: "debit",
            amount: 550,
            date: "11 Aug 2026",
        },

        {
            id: 11,
            title: "Fruit Order",
            type: "debit",
            amount: 700,
            date: "10 Aug 2026",
        },

        {
            id: 12,
            title: "Cashback Reward",
            type: "credit",
            amount: 100,
            date: "09 Aug 2026",
        },

        {
            id: 13,
            title: "Dairy Products",
            type: "debit",
            amount: 450,
            date: "08 Aug 2026",
        },

        {
            id: 14,
            title: "Wallet Recharge",
            type: "credit",
            amount: 3000,
            date: "07 Aug 2026",
        },

        {
            id: 15,
            title: "Snacks Order",
            type: "debit",
            amount: 250,
            date: "06 Aug 2026",
        },

        {
            id: 16,
            title: "Subscription Fee",
            type: "debit",
            amount: 199,
            date: "05 Aug 2026",
        },

        {
            id: 17,
            title: "Referral Bonus",
            type: "credit",
            amount: 300,
            date: "04 Aug 2026",
        },

    ],
};


/*
=====================================================
GET SAVED WALLET
=====================================================
*/

const getSavedWallet = () => {

    try {

        const saved =
            localStorage.getItem(
                WALLET_STORAGE_KEY
            );

        if (!saved) {

            return DEFAULT_WALLET;

        }

        const parsed =
            JSON.parse(saved);

        if (
            !parsed ||
            typeof parsed !== "object"
        ) {

            return DEFAULT_WALLET;

        }

        return {

            balance:
                Number(
                    parsed.balance || 0
                ),

            transactions:
                Array.isArray(
                    parsed.transactions
                )
                    ? parsed.transactions
                    : [],

        };

    } catch (error) {

        console.error(
            "Failed to load wallet:",
            error
        );

        return DEFAULT_WALLET;

    }

};


/*
=====================================================
PROVIDER
=====================================================
*/

export const WalletProvider = ({
    children,
}) => {


    /*
    =================================================
    WALLET STATE
    =================================================
    */

    const [
        wallet,
        setWallet,
    ] = useState(
        getSavedWallet
    );


    /*
    =================================================
    SAVE WALLET
    =================================================
    */

    useEffect(() => {

        try {

            localStorage.setItem(
                WALLET_STORAGE_KEY,
                JSON.stringify(wallet)
            );

        } catch (error) {

            console.error(
                "Failed to save wallet:",
                error
            );

        }

    }, [wallet]);


    /*
    =================================================
    ADD TRANSACTION
    =================================================
    */

    const addTransaction = ({
        title,
        type,
        amount,
        description = "",
    }) => {

        const transactionAmount =
            Number(amount);


        if (
            !title ||
            !["credit", "debit"].includes(type) ||
            !Number.isFinite(transactionAmount) ||
            transactionAmount <= 0
        ) {

            return false;

        }


        if (
            type === "debit" &&
            wallet.balance < transactionAmount
        ) {

            return false;

        }


        const newTransaction = {

            id:
                Date.now(),

            title,

            type,

            amount:
                transactionAmount,

            date:
                new Date().toLocaleDateString(
                    "en-IN",
                    {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                    }
                ),

            description,

        };


        setWallet(
            (previousWallet) => ({

                balance:
                    type === "credit"

                        ? previousWallet.balance +
                          transactionAmount

                        : previousWallet.balance -
                          transactionAmount,

                transactions: [
                    newTransaction,
                    ...previousWallet.transactions,
                ],

            })
        );


        /*
        =============================================
        CUSTOM EVENT
        =============================================
        */

        window.dispatchEvent(
            new Event("walletUpdated")
        );


        return true;

    };


    /*
    =================================================
    ADD MONEY
    =================================================
    */

    const addMoney = (
        amount
    ) => {

        return addTransaction({

            title:
                "Wallet Recharge",

            type:
                "credit",

            amount,

        });

    };


    /*
    =================================================
    WITHDRAW
    =================================================
    */

    const withdrawMoney = (
        amount
    ) => {

        return addTransaction({

            title:
                "Wallet Withdrawal",

            type:
                "debit",

            amount,

        });

    };


    /*
    =================================================
    CREDIT
    =================================================
    */

    const addCredit = ({
        title,
        amount,
        description = "",
    }) => {

        return addTransaction({

            title,

            type:
                "credit",

            amount,

            description,

        });

    };


    /*
    =================================================
    DEBIT
    =================================================
    */

    const addDebit = ({
        title,
        amount,
        description = "",
    }) => {

        return addTransaction({

            title,

            type:
                "debit",

            amount,

            description,

        });

    };


    /*
    =================================================
    CALCULATE TOTAL CREDIT
    =================================================
    */

    const totalCredit =
        useMemo(() => {

            return wallet.transactions
                .filter(
                    (item) =>
                        item.type === "credit"
                )
                .reduce(
                    (
                        total,
                        item
                    ) =>
                        total +
                        Number(
                            item.amount || 0
                        ),
                    0
                );

        }, [
            wallet.transactions,
        ]);


    /*
    =================================================
    CALCULATE TOTAL DEBIT
    =================================================
    */

    const totalDebit =
        useMemo(() => {

            return wallet.transactions
                .filter(
                    (item) =>
                        item.type === "debit"
                )
                .reduce(
                    (
                        total,
                        item
                    ) =>
                        total +
                        Number(
                            item.amount || 0
                        ),
                    0
                );

        }, [
            wallet.transactions,
        ]);


    /*
    =================================================
    TRANSACTION COUNT
    =================================================
    */

    const transactionCount =
        wallet.transactions.length;


    /*
    =================================================
    CLEAR WALLET
    =================================================
    */

    const clearWallet = () => {

        setWallet({
            balance: 0,
            transactions: [],
        });

    };


    /*
    =================================================
    CONTEXT VALUE
    =================================================
    */

    const value = {

        /*
        WALLET
        */
        balance:
            Number(
                wallet.balance || 0
            ),

        transactions:
            wallet.transactions,

        /*
        TOTALS
        */
        totalCredit,

        totalDebit,

        transactionCount,

        /*
        ACTIONS
        */
        addTransaction,

        addMoney,

        withdrawMoney,

        addCredit,

        addDebit,

        clearWallet,

    };


    /*
    =================================================
    PROVIDER
    =================================================
    */

    return (

        <WalletContext.Provider
            value={value}
        >

            {children}

        </WalletContext.Provider>

    );

};


/*
=====================================================
HOOK
=====================================================
*/

export const useWallet = () => {

    const context =
        useContext(
            WalletContext
        );


    if (!context) {

        throw new Error(
            "useWallet must be used inside WalletProvider"
        );

    }


    return context;

};