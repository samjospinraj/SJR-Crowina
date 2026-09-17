import React, {
    createContext,
    useContext,
    useEffect,
    useState,
} from "react";

const NotificationContext = createContext(null);

const NOTIFICATION_STORAGE_KEY =
    "sjr_crownia_notifications";

const DEFAULT_NOTIFICATIONS = [
    {
        id: 1,
        type: "order",
        title: "Order Confirmed",
        message:
            "Your order #SJR1001 has been confirmed successfully.",
        date: "20 Aug 2026",
        time: "10:30 AM",
        read: false,
    },
    {
        id: 2,
        type: "payment",
        title: "Payment Successful",
        message:
            "Your payment of ₹850.00 was completed successfully.",
        date: "20 Aug 2026",
        time: "10:15 AM",
        read: false,
    },
    {
        id: 3,
        type: "coins",
        title: "SJR Coins Earned",
        message:
            "You earned 50 SJR Coins from your recent activity.",
        date: "19 Aug 2026",
        time: "06:20 PM",
        read: true,
    },
    {
        id: 4,
        type: "wallet",
        title: "Wallet Updated",
        message:
            "₹500.00 has been added to your wallet.",
        date: "19 Aug 2026",
        time: "02:45 PM",
        read: true,
    },
    {
        id: 5,
        type: "gift-card",
        title: "Gift Card Applied",
        message:
            "Your SJR gift card has been successfully added.",
        date: "18 Aug 2026",
        time: "11:20 AM",
        read: false,
    },
    {
        id: 6,
        type: "offer",
        title: "New Offer Available",
        message:
            "A special offer is waiting for you. Check it out now.",
        date: "18 Aug 2026",
        time: "09:00 AM",
        read: true,
    },
];

const getSavedNotifications = () => {
    try {
        const saved = localStorage.getItem(
            NOTIFICATION_STORAGE_KEY
        );

        if (!saved) {
            return DEFAULT_NOTIFICATIONS;
        }

        const parsed = JSON.parse(saved);

        return Array.isArray(parsed)
            ? parsed
            : DEFAULT_NOTIFICATIONS;
    } catch (error) {
        console.error(
            "Failed to load notifications:",
            error
        );

        return DEFAULT_NOTIFICATIONS;
    }
};

export const NotificationProvider = ({
    children,
}) => {
    const [
        notifications,
        setNotifications,
    ] = useState(getSavedNotifications);

    useEffect(() => {
        localStorage.setItem(
            NOTIFICATION_STORAGE_KEY,
            JSON.stringify(notifications)
        );
    }, [notifications]);

    const unreadCount = notifications.filter(
        (notification) =>
            !notification.read
    ).length;

    const markAsRead = (id) => {
        setNotifications((previous) =>
            previous.map((notification) =>
                notification.id === id
                    ? {
                          ...notification,
                          read: true,
                      }
                    : notification
            )
        );
    };

    const markAsUnread = (id) => {
        setNotifications((previous) =>
            previous.map((notification) =>
                notification.id === id
                    ? {
                          ...notification,
                          read: false,
                      }
                    : notification
            )
        );
    };

    const toggleRead = (id) => {
        setNotifications((previous) =>
            previous.map((notification) =>
                notification.id === id
                    ? {
                          ...notification,
                          read: !notification.read,
                      }
                    : notification
            )
        );
    };

    const markAllAsRead = () => {
        setNotifications((previous) =>
            previous.map((notification) => ({
                ...notification,
                read: true,
            }))
        );
    };

    const deleteNotification = (id) => {
        setNotifications((previous) =>
            previous.filter(
                (notification) =>
                    notification.id !== id
            )
        );
    };

    const clearAllNotifications = () => {
        setNotifications([]);
    };

    const addNotification = ({
        type = "general",
        title = "New Notification",
        message = "",
    }) => {
        const now = new Date();

        const newNotification = {
            id: Date.now(),
            type,
            title,
            message,
            date: now.toLocaleDateString(
                "en-IN",
                {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                }
            ),
            time: now.toLocaleTimeString(
                "en-IN",
                {
                    hour: "2-digit",
                    minute: "2-digit",
                }
            ),
            read: false,
        };

        setNotifications((previous) => [
            newNotification,
            ...previous,
        ]);
    };

    return (
        <NotificationContext.Provider
            value={{
                notifications,
                unreadCount,
                markAsRead,
                markAsUnread,
                toggleRead,
                markAllAsRead,
                deleteNotification,
                clearAllNotifications,
                addNotification,
            }}
        >
            {children}
        </NotificationContext.Provider>
    );
};

export const useNotifications = () => {
    const context = useContext(
        NotificationContext
    );

    if (!context) {
        throw new Error(
            "useNotifications must be used inside NotificationProvider"
        );
    }

    return context;
};