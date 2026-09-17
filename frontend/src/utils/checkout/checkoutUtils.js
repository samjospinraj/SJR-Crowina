/* =====================================================
   CHECKOUT UTILS
   SJR CROWNIA
===================================================== */


/* =====================================================
   FORMAT PRICE
===================================================== */

export const formatPrice = (
    amount = 0
) => {

    const numericAmount =
        Number(amount);


    const safeAmount =
        Number.isFinite(
            numericAmount
        )
            ? numericAmount
            : 0;


    return new Intl.NumberFormat(
        "en-IN",
        {
            style: "currency",
            currency: "INR",
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }
    ).format(
        safeAmount
    );

};


/* =====================================================
   SAFE NUMBER
===================================================== */

export const toNumber = (
    value,
    fallback = 0
) => {

    const number =
        Number(value);


    return Number.isFinite(
        number
    )
        ? number
        : fallback;

};


/* =====================================================
   CALCULATE SUBTOTAL
===================================================== */

export const calculateSubtotal = (
    items = []
) => {

    if (!Array.isArray(items)) {

        return 0;

    }


    return items.reduce(
        (
            total,
            item
        ) => {

            const price =
                toNumber(
                    item?.price,
                    0
                );


            const quantity =
                Math.max(
                    1,
                    toNumber(
                        item?.quantity,
                        1
                    )
                );


            return (
                total +
                price * quantity
            );

        },
        0
    );

};


/* =====================================================
   CALCULATE DELIVERY CHARGE
===================================================== */

export const calculateDeliveryCharge = (
    deliveryOption
) => {

    if (!deliveryOption) {

        return 0;

    }


    /*
     * Supports different property names:
     *
     * deliveryOption.price
     * deliveryOption.charge
     * deliveryOption.deliveryCharge
     * deliveryOption.fee
     */

    return toNumber(
        deliveryOption?.deliveryCharge ??
        deliveryOption?.charge ??
        deliveryOption?.fee ??
        deliveryOption?.price ??
        0
    );

};


/* =====================================================
   CALCULATE DISCOUNT
===================================================== */

export const calculateDiscount = (
    discount = 0
) => {

    return Math.max(
        0,
        toNumber(
            discount,
            0
        )
    );

};


/* =====================================================
   CALCULATE TOTAL
===================================================== */

export const calculateTotal = ({
    subtotal = 0,
    deliveryCharge = 0,
    discount = 0,
} = {}) => {

    const safeSubtotal =
        Math.max(
            0,
            toNumber(
                subtotal,
                0
            )
        );


    const safeDeliveryCharge =
        Math.max(
            0,
            toNumber(
                deliveryCharge,
                0
            )
        );


    const safeDiscount =
        Math.max(
            0,
            toNumber(
                discount,
                0
            )
        );


    return Math.max(
        0,
        safeSubtotal +
        safeDeliveryCharge -
        safeDiscount
    );

};


/* =====================================================
   CALCULATE ORDER SUMMARY
===================================================== */

export const calculateOrderSummary = ({
    items = [],
    deliveryCharge = 0,
    discount = 0,
} = {}) => {

    const subtotal =
        calculateSubtotal(
            items
        );


    const safeDeliveryCharge =
        Math.max(
            0,
            toNumber(
                deliveryCharge,
                0
            )
        );


    const safeDiscount =
        calculateDiscount(
            discount
        );


    const total =
        calculateTotal({
            subtotal,
            deliveryCharge:
                safeDeliveryCharge,
            discount:
                safeDiscount,
        });


    return {

        subtotal,

        deliveryCharge:
            safeDeliveryCharge,

        discount:
            safeDiscount,

        total,

    };

};


/* =====================================================
   COUNT TOTAL ITEMS
===================================================== */

export const calculateItemCount = (
    items = []
) => {

    if (!Array.isArray(items)) {

        return 0;

    }


    return items.reduce(
        (
            total,
            item
        ) => {

            const quantity =
                Math.max(
                    0,
                    toNumber(
                        item?.quantity,
                        1
                    )
                );


            return (
                total +
                quantity
            );

        },
        0
    );

};


/* =====================================================
   GENERATE ORDER ID
===================================================== */

export const generateOrderId = () => {

    const timestamp =
        new Date()
            .toISOString()
            .replace(
                /\D/g,
                ""
            )
            .slice(
                0,
                14
            );


    const random =
        Math.floor(
            1000 +
            Math.random() *
            9000
        );


    return (
        `ORD-${timestamp}-${random}`
    );

};


/* =====================================================
   GENERATE ORDER NUMBER
===================================================== */

export const generateOrderNumber = () => {

    const timestamp =
        Date.now()
            .toString()
            .slice(-8);


    const random =
        Math.floor(
            100 +
            Math.random() *
            900
        );


    return (
        `SJR-${timestamp}-${random}`
    );

};


/* =====================================================
   VALIDATE ORDER ITEMS
===================================================== */

export const hasValidOrderItems = (
    items = []
) => {

    if (
        !Array.isArray(items) ||
        items.length === 0
    ) {

        return false;

    }


    return items.every(
        (item) => {

            const price =
                toNumber(
                    item?.price,
                    0
                );


            const quantity =
                toNumber(
                    item?.quantity,
                    0
                );


            return (
                price >= 0 &&
                quantity > 0
            );

        }
    );

};


/* =====================================================
   CHECKOUT SUMMARY TEXT
===================================================== */

export const getItemLabel = (
    count = 0
) => {

    const itemCount =
        toNumber(
            count,
            0
        );


    return (
        itemCount === 1
            ? "1 item"
            : `${itemCount} items`
    );

};