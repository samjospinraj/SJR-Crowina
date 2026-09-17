import React, {
    createContext,
    useContext,
    useEffect,
    useState,
} from "react";


/*
=====================================================
GIFT CARD CONTEXT
=====================================================
*/

const GiftCardContext = createContext(null);


/*
=====================================================
LOCAL STORAGE KEY
=====================================================
*/

const GIFT_CARD_STORAGE_KEY =
    "sjr_crownia_gift_cards";


/*
=====================================================
DEFAULT DATA
=====================================================
*/

const DEFAULT_GIFT_CARDS = [
    {
        id: 1,
        code: "SJR-GIFT-500",
        amount: 500,
        balance: 500,
        status: "active",
        expiry: "20 Aug 2027",
    },

    {
        id: 2,
        code: "SJR-GIFT-300",
        amount: 300,
        balance: 300,
        status: "active",
        expiry: "15 Sep 2027",
    },
];


/*
=====================================================
CREATE DEFAULT DATA COPY
=====================================================
*/

const getDefaultGiftCards = () => {

    return DEFAULT_GIFT_CARDS.map(
        (card) => ({
            ...card,
        })
    );
};


/*
=====================================================
LOAD DATA FROM LOCAL STORAGE
=====================================================
*/

const getSavedGiftCards = () => {

    try {

        const saved =
            localStorage.getItem(
                GIFT_CARD_STORAGE_KEY
            );


        /*
        -----------------------------------------------
        NO DATA
        -----------------------------------------------
        */

        if (!saved) {

            return getDefaultGiftCards();

        }


        const parsed =
            JSON.parse(saved);


        /*
        -----------------------------------------------
        INVALID DATA
        -----------------------------------------------
        */

        if (!Array.isArray(parsed)) {

            return [];

        }


        /*
        -----------------------------------------------
        CLEAN DATA
        -----------------------------------------------
        */

        return parsed.map(
            (card) => ({

                id:
                    card?.id ??
                    Date.now(),

                code:
                    card?.code ||
                    "SJR-GIFT-UNKNOWN",

                amount:
                    Number(
                        card?.amount || 0
                    ),

                balance:
                    Number(
                        card?.balance || 0
                    ),

                status:
                    card?.status ||
                    (
                        Number(
                            card?.balance || 0
                        ) > 0
                            ? "active"
                            : "used"
                    ),

                expiry:
                    card?.expiry ||
                    "No expiry",

            })
        );

    } catch (error) {

        console.error(
            "Gift Card: Failed to load data",
            error
        );

        return [];

    }
};


/*
=====================================================
GENERATE GIFT CARD CODE
=====================================================
*/

const generateGiftCardCode = () => {

    const randomPart =
        Math.random()
            .toString(36)
            .substring(2, 8)
            .toUpperCase();

    return `SJR-GIFT-${randomPart}`;
};


/*
=====================================================
GENERATE EXPIRY DATE
=====================================================
*/

const generateExpiryDate = () => {

    const date =
        new Date();

    date.setFullYear(
        date.getFullYear() + 1
    );

    return date.toLocaleDateString(
        "en-IN",
        {
            day: "2-digit",
            month: "short",
            year: "numeric",
        }
    );
};


/*
=====================================================
GIFT CARD PROVIDER
=====================================================
*/

export const GiftCardProvider = ({
    children,
}) => {

    const [
        giftCards,
        setGiftCards,
    ] = useState(
        getSavedGiftCards
    );


    /*
    =================================================
    SAVE TO LOCAL STORAGE
    =================================================
    */

    useEffect(() => {

        try {

            localStorage.setItem(
                GIFT_CARD_STORAGE_KEY,
                JSON.stringify(giftCards)
            );

        } catch (error) {

            console.error(
                "Gift Card: Failed to save data",
                error
            );

        }

    }, [giftCards]);


    /*
    =================================================
    ADD GIFT CARD
    =================================================
    */

    const addGiftCard = (
        amount
    ) => {

        const cardAmount =
            Number(amount);


        /*
        -----------------------------------------------
        VALIDATION
        -----------------------------------------------
        */

        if (
            !Number.isFinite(
                cardAmount
            ) ||
            cardAmount <= 0
        ) {

            return {
                success: false,
                message:
                    "Invalid gift card amount.",
            };

        }


        /*
        -----------------------------------------------
        NEW CARD
        -----------------------------------------------
        */

        const newCard = {

            id:
                Date.now(),

            code:
                generateGiftCardCode(),

            amount:
                cardAmount,

            balance:
                cardAmount,

            status:
                "active",

            expiry:
                generateExpiryDate(),

        };


        /*
        -----------------------------------------------
        SAVE
        -----------------------------------------------
        */

        setGiftCards(
            (previousCards) => [

                newCard,

                ...(
                    Array.isArray(
                        previousCards
                    )
                        ? previousCards
                        : []
                ),

            ]
        );


        return {
            success: true,
            card: newCard,
        };
    };


    /*
    =================================================
    REDEEM GIFT CARD
    =================================================
    */

    const redeemGiftCard = (
        cardId,
        amount
    ) => {

        const redeemAmount =
            Number(amount);


        /*
        -----------------------------------------------
        VALIDATE AMOUNT
        -----------------------------------------------
        */

        if (
            !Number.isFinite(
                redeemAmount
            ) ||
            redeemAmount <= 0
        ) {

            return {
                success: false,
                message:
                    "Invalid redemption amount.",
            };

        }


        let result = {
            success: false,
            message:
                "Gift card not found.",
        };


        /*
        -----------------------------------------------
        UPDATE CARD
        -----------------------------------------------
        */

        setGiftCards(
            (previousCards) => {

                if (
                    !Array.isArray(
                        previousCards
                    )
                ) {

                    return [];

                }


                return previousCards.map(
                    (card) => {

                        if (
                            String(card.id) !==
                            String(cardId)
                        ) {

                            return card;

                        }


                        const currentBalance =
                            Number(
                                card.balance || 0
                            );


                        /*
                        -----------------------------
                        CARD ALREADY USED
                        -----------------------------
                        */

                        if (
                            currentBalance <= 0
                        ) {

                            result = {
                                success: false,
                                message:
                                    "This gift card has no balance.",
                            };

                            return card;

                        }


                        /*
                        -----------------------------
                        AMOUNT TOO HIGH
                        -----------------------------
                        */

                        if (
                            redeemAmount >
                            currentBalance
                        ) {

                            result = {
                                success: false,
                                message:
                                    "Insufficient gift card balance.",
                            };

                            return card;

                        }


                        /*
                        -----------------------------
                        NEW BALANCE
                        -----------------------------
                        */

                        const newBalance =
                            currentBalance -
                            redeemAmount;


                        result = {

                            success: true,

                            message:
                                "Gift card redeemed successfully.",

                            balance:
                                newBalance,

                        };


                        return {

                            ...card,

                            balance:
                                newBalance,

                            status:
                                newBalance === 0
                                    ? "used"
                                    : "active",

                        };

                    }
                );

            }
        );


        return result;
    };


    /*
    =================================================
    CLEAR ALL GIFT CARDS
    =================================================
    
    Useful for testing / reset.
    =================================================
    */

    const clearGiftCards = () => {

        setGiftCards([]);

    };


    /*
    =================================================
    RESTORE DEFAULT GIFT CARDS
    =================================================
    */

    const restoreDefaultGiftCards = () => {

        setGiftCards(
            getDefaultGiftCards()
        );

    };


    /*
    =================================================
    ACTIVE CARDS
    =================================================
    */

    const safeGiftCards =
        Array.isArray(giftCards)
            ? giftCards
            : [];


    const activeCards =
        safeGiftCards.filter(
            (card) =>
                String(
                    card?.status || ""
                ).toLowerCase() ===
                "active" &&
                Number(
                    card?.balance || 0
                ) > 0
        );


    /*
    =================================================
    USED CARDS
    =================================================
    */

    const usedCards =
        safeGiftCards.filter(
            (card) =>
                String(
                    card?.status || ""
                ).toLowerCase() ===
                "used" ||
                Number(
                    card?.balance || 0
                ) <= 0
        );


    /*
    =================================================
    TOTAL BALANCE
    =================================================
    */

    const totalBalance =
        safeGiftCards.reduce(
            (
                total,
                card
            ) => {

                const balance =
                    Number(
                        card?.balance || 0
                    );


                return (
                    total +
                    (
                        Number.isFinite(
                            balance
                        )
                            ? balance
                            : 0
                    )
                );

            },
            0
        );


    /*
    =================================================
    TOTAL CARD COUNT
    =================================================
    */

    const totalCards =
        safeGiftCards.length;


    /*
    =================================================
    ACTIVE CARD COUNT
    =================================================
    */

    const activeCardCount =
        activeCards.length;


    /*
    =================================================
    USED CARD COUNT
    =================================================
    */

    const usedCardCount =
        usedCards.length;


    /*
    =================================================
    CONTEXT VALUE
    =================================================
    */

    const value = {

        /*
        -----------------------------
        DATA
        -----------------------------
        */

        giftCards:
            safeGiftCards,

        activeCards,

        usedCards,


        /*
        -----------------------------
        BALANCE
        -----------------------------
        */

        totalBalance,


        /*
        -----------------------------
        COUNTS
        -----------------------------
        */

        totalCards,

        activeCardCount,

        usedCardCount,


        /*
        -----------------------------
        ACTIONS
        -----------------------------
        */

        addGiftCard,

        redeemGiftCard,

        clearGiftCards,

        restoreDefaultGiftCards,

    };


    /*
    =================================================
    PROVIDER
    =================================================
    */

    return (

        <GiftCardContext.Provider
            value={value}
        >

            {children}

        </GiftCardContext.Provider>

    );
};


/*
=====================================================
USE GIFT CARDS HOOK
=====================================================
*/

export const useGiftCards = () => {

    const context =
        useContext(
            GiftCardContext
        );


    if (!context) {

        throw new Error(
            "useGiftCards must be used inside GiftCardProvider"
        );

    }


    return context;
};