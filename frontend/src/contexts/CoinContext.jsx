import React, {
    createContext,
    useContext,
    useEffect,
    useState,
} from "react";

const CoinContext = createContext(null);

const COIN_STORAGE_KEY = "sjr_crownia_coins";


/* =====================================================
   DEFAULT DATA
===================================================== */

const DEFAULT_COIN_DATA = {
    balance: 250,

    history: [
        {
            id: 1,
            title: "Welcome Reward",
            type: "credit",
            amount: 100,
            date: "20 Aug 2026",
        },
        {
            id: 2,
            title: "Order Reward",
            type: "credit",
            amount: 100,
            date: "19 Aug 2026",
        },
        {
            id: 3,
            title: "Coins Redeemed",
            type: "debit",
            amount: 50,
            date: "18 Aug 2026",
        },
        {
            id: 4,
            title: "Referral Bonus",
            type: "credit",
            amount: 100,
            date: "17 Aug 2026",
        },
    ],
};


/* =====================================================
   CREATE FRESH DEFAULT DATA
===================================================== */

const getDefaultCoinData = () => ({
    balance: DEFAULT_COIN_DATA.balance,

    history: DEFAULT_COIN_DATA.history.map(
        (transaction) => ({
            ...transaction,
        })
    ),
});


/* =====================================================
   FORMAT DATE
===================================================== */

const getCurrentDate = () => {
    return new Date().toLocaleDateString(
        "en-IN",
        {
            day: "2-digit",
            month: "short",
            year: "numeric",
        }
    );
};


/* =====================================================
   GENERATE TRANSACTION ID
===================================================== */

const generateTransactionId = () => {
    return `${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;
};


/* =====================================================
   LOAD SAVED COINS
===================================================== */

const getSavedCoins = () => {

    try {

        const saved = localStorage.getItem(
            COIN_STORAGE_KEY
        );


        /*
        ---------------------------------------------
        NO DATA
        ---------------------------------------------
        */

        if (!saved) {
            return getDefaultCoinData();
        }


        const parsed = JSON.parse(saved);


        /*
        ---------------------------------------------
        INVALID DATA
        ---------------------------------------------
        */

        if (
            !parsed ||
            typeof parsed !== "object"
        ) {
            return getDefaultCoinData();
        }


        /*
        ---------------------------------------------
        SAFE BALANCE
        ---------------------------------------------
        */

        const savedBalance =
            Number(parsed.balance);


        const balance =
            Number.isFinite(savedBalance) &&
            savedBalance >= 0
                ? savedBalance
                : 0;


        /*
        ---------------------------------------------
        SAFE HISTORY
        ---------------------------------------------
        */

        const history =
            Array.isArray(parsed.history)
                ? parsed.history
                : [];


        return {
            balance,
            history,
        };

    } catch (error) {

        console.error(
            "Failed to load coins:",
            error
        );

        return getDefaultCoinData();
    }
};


/* =====================================================
   PROVIDER
===================================================== */

export const CoinProvider = ({
    children,
}) => {

    const [
        coins,
        setCoins,
    ] = useState(getSavedCoins);


    /* =================================================
       SAVE TO LOCAL STORAGE
    ================================================= */

    useEffect(() => {

        try {

            localStorage.setItem(
                COIN_STORAGE_KEY,
                JSON.stringify(coins)
            );

        } catch (error) {

            console.error(
                "Failed to save coins:",
                error
            );

        }

    }, [coins]);


    /* =================================================
       ADD COINS
    ================================================= */

    const addCoins = (
        amount,
        title = "Coins Earned"
    ) => {

        const coinAmount = Number(amount);


        if (
            !Number.isFinite(coinAmount) ||
            coinAmount <= 0
        ) {
            return false;
        }


        const transaction = {
            id: generateTransactionId(),

            title:
                title?.trim() ||
                "Coins Earned",

            type: "credit",

            amount: coinAmount,

            date: getCurrentDate(),
        };


        setCoins((previous) => {

            const currentBalance =
                Number(previous?.balance) || 0;


            const currentHistory =
                Array.isArray(previous?.history)
                    ? previous.history
                    : [];


            return {

                balance:
                    currentBalance +
                    coinAmount,

                history: [
                    transaction,
                    ...currentHistory,
                ],

            };

        });


        return true;
    };


    /* =================================================
       REDEEM COINS
    ================================================= */

    const redeemCoins = (
        amount,
        title = "Coins Redeemed"
    ) => {

        const coinAmount = Number(amount);


        if (
            !Number.isFinite(coinAmount) ||
            coinAmount <= 0
        ) {
            return false;
        }


        /*
        ---------------------------------------------
        CHECK CURRENT BALANCE
        ---------------------------------------------
        */

        if (
            coins.balance < coinAmount
        ) {
            return false;
        }


        const transaction = {
            id: generateTransactionId(),

            title:
                title?.trim() ||
                "Coins Redeemed",

            type: "debit",

            amount: coinAmount,

            date: getCurrentDate(),
        };


        setCoins((previous) => {

            const currentBalance =
                Number(previous?.balance) || 0;


            const currentHistory =
                Array.isArray(previous?.history)
                    ? previous.history
                    : [];


            /*
            -----------------------------------------
            SAFETY CHECK
            -----------------------------------------
            */

            if (
                currentBalance <
                coinAmount
            ) {
                return previous;
            }


            return {

                balance:
                    currentBalance -
                    coinAmount,

                history: [
                    transaction,
                    ...currentHistory,
                ],

            };

        });


        return true;
    };


    /* =================================================
       TOTAL CREDIT
    ================================================= */

    const totalCredit =
        coins.history.reduce(
            (total, transaction) => {

                if (
                    transaction?.type !==
                    "credit"
                ) {
                    return total;
                }


                const amount =
                    Number(
                        transaction?.amount
                    ) || 0;


                return total + amount;

            },
            0
        );


    /* =================================================
       TOTAL DEBIT
    ================================================= */

    const totalDebit =
        coins.history.reduce(
            (total, transaction) => {

                if (
                    transaction?.type !==
                    "debit"
                ) {
                    return total;
                }


                const amount =
                    Number(
                        transaction?.amount
                    ) || 0;


                return total + amount;

            },
            0
        );


    /* =================================================
       TRANSACTION COUNT
    ================================================= */

    const transactionCount =
        coins.history.length;


    /* =================================================
       PROVIDER VALUE
    ================================================= */

    const value = {

        balance:
            Number(coins.balance) || 0,

        history:
            Array.isArray(coins.history)
                ? coins.history
                : [],

        totalCredit,

        totalDebit,

        transactionCount,

        addCoins,

        redeemCoins,
    };


    return (
        <CoinContext.Provider value={value}>
            {children}
        </CoinContext.Provider>
    );
};


/* =====================================================
   HOOK
===================================================== */

export const useCoins = () => {

    const context =
        useContext(CoinContext);


    if (!context) {

        throw new Error(
            "useCoins must be used inside CoinProvider"
        );

    }


    return context;
};