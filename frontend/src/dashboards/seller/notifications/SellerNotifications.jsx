"use strict";

import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

const INITIAL_NOTIFICATIONS = [
  {
    id: "notice-order-10842",
    type: "order",
    title: "New order received",
    message: "Ananya Sharma placed an order for Organic wellness bundle.",
    detail: "Order #CW-10842 · ₹2,499",
    time: "5 min ago",
    unread: true,
    icon: "bag-check",
    tone: "amber",
    action: "View products",
    href: "/seller/products",
  },
  {
    id: "notice-stock-ceramic",
    type: "inventory",
    title: "Low stock alert",
    message: "Handcrafted ceramic set is running low. Review stock before it sells out.",
    detail: "Only 3 units remaining",
    time: "32 min ago",
    unread: true,
    icon: "exclamation-triangle",
    tone: "rose",
    action: "Open inventory",
    href: "/seller/inventory",
  },
  {
    id: "notice-chat-ananya",
    type: "message",
    title: "New customer message",
    message: "Ananya Sharma asked whether the ingredients suit sensitive skin.",
    detail: "Organic wellness bundle",
    time: "1 hour ago",
    unread: true,
    icon: "chat-dots",
    tone: "emerald",
    action: "Reply",
    href: "/seller/chat",
  },
  {
    id: "notice-product-review",
    type: "review",
    title: "A customer left a review",
    message: "Rohan Mehta shared feedback about the Handcrafted ceramic set.",
    detail: "★★★★★ · “The cups are lovely!”",
    time: "3 hours ago",
    unread: false,
    icon: "star",
    tone: "violet",
    action: "View products",
    href: "/seller/products",
  },
  {
    id: "notice-profile",
    type: "account",
    title: "Complete your store profile",
    message: "Add your store details to help customers learn more about your business.",
    detail: "A complete profile builds customer confidence",
    time: "Yesterday",
    unread: false,
    icon: "shop",
    tone: "blue",
    action: "Manage categories",
    href: "/seller/categories",
  },
  {
    id: "notice-delivery",
    type: "delivery",
    title: "Shipment update",
    message: "Your recent order has been marked as shipped.",
    detail: "Order #CW-10821",
    time: "Yesterday",
    unread: false,
    icon: "truck",
    tone: "cyan",
    action: "View inventory",
    href: "/seller/inventory",
  },
];

const FILTERS = [
  { id: "all", label: "All notifications" },
  { id: "unread", label: "Unread" },
  { id: "order", label: "Orders" },
  { id: "message", label: "Messages" },
  { id: "inventory", label: "Inventory" },
];

const TONE_CLASSES = {
  amber: "bg-amber-50 text-amber-700 ring-amber-100",
  rose: "bg-rose-50 text-rose-700 ring-rose-100",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  violet: "bg-violet-50 text-violet-700 ring-violet-100",
  blue: "bg-blue-50 text-blue-700 ring-blue-100",
  cyan: "bg-cyan-50 text-cyan-700 ring-cyan-100",
};

const cx = (...classes) => classes.filter(Boolean).join(" ");

function Icon({ name, className = "" }) {
  return <i className={cx("bi", `bi-${name}`, className)} aria-hidden="true" />;
}

function NotificationCard({ notification, onRead, onDismiss, onNavigate }) {
  return (
    <article
      className={cx(
        "group relative flex gap-3 border-b border-slate-100 px-4 py-4 transition-colors sm:gap-4 sm:px-5",
        notification.unread ? "bg-emerald-50/35 hover:bg-emerald-50/70" : "bg-white hover:bg-slate-50"
      )}
    >
      <span className={cx(
        "grid h-10 w-10 shrink-0 place-items-center rounded-2xl ring-1 sm:h-11 sm:w-11",
        TONE_CLASSES[notification.tone] || TONE_CLASSES.blue
      )}>
        <Icon name={notification.icon} className="text-sm" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <h3 className="min-w-0 flex-1 text-xs font-extrabold leading-5 text-slate-900 sm:text-sm">
            {notification.title}
            {notification.unread && <span className="ml-2 inline-block h-1.5 w-1.5 align-middle rounded-full bg-emerald-500" aria-label="Unread" />}
          </h3>
          <time className="shrink-0 text-[9px] font-medium text-slate-400 sm:text-[10px]">{notification.time}</time>
        </div>
        <p className="mt-1 text-[11px] leading-5 text-slate-600 sm:text-xs">{notification.message}</p>
        <p className="mt-1 text-[10px] font-semibold text-slate-400">{notification.detail}</p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate(notification.href)}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-[9px] font-bold text-white transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
          >
            {notification.action}
            <Icon name="arrow-up-right" className="text-[8px]" />
          </button>
          {notification.unread && (
            <button
              type="button"
              onClick={() => onRead(notification.id)}
              className="min-h-8 rounded-lg px-2.5 py-1.5 text-[9px] font-bold text-slate-500 transition hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              Mark as read
            </button>
          )}
          <button
            type="button"
            onClick={() => onDismiss(notification.id)}
            aria-label={`Dismiss ${notification.title}`}
            className="ml-auto grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-white hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          >
            <Icon name="x-lg" className="text-[10px]" />
          </button>
        </div>
      </div>
    </article>
  );
}

export default function SellerNotifications() {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const [activeFilter, setActiveFilter] = useState("all");
  const [query, setQuery] = useState("");

  const unreadCount = notifications.filter((notification) => notification.unread).length;
  const filteredNotifications = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return notifications.filter((notification) => {
      const matchesFilter =
        activeFilter === "all" ||
        (activeFilter === "unread" ? notification.unread : notification.type === activeFilter);
      const matchesSearch = !normalizedQuery ||
        `${notification.title} ${notification.message} ${notification.detail}`.toLowerCase().includes(normalizedQuery);
      return matchesFilter && matchesSearch;
    });
  }, [notifications, activeFilter, query]);

  const markRead = (id) => {
    setNotifications((current) => current.map((notification) =>
      notification.id === id ? { ...notification, unread: false } : notification
    ));
  };

  const markAllRead = () => {
    setNotifications((current) => current.map((notification) => ({ ...notification, unread: false })));
  };

  const dismissNotification = (id) => {
    setNotifications((current) => current.filter((notification) => notification.id !== id));
  };

  return (
    <main className="min-h-screen bg-[#f5f7f8] px-3 py-4 text-slate-900 sm:px-5 sm:py-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-6xl">
        <header className="relative mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-[#071d49] via-[#0b2c68] to-[#075e54] p-5 text-white shadow-[0_18px_45px_rgba(7,29,73,.16)] sm:mb-6 sm:p-7 lg:p-8">
          <div aria-hidden="true" className="absolute -right-12 -top-20 h-64 w-64 rounded-full border border-white/10 bg-white/5" />
          <div aria-hidden="true" className="absolute -bottom-24 right-28 h-56 w-56 rounded-full border border-emerald-200/10" />
          <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-emerald-100/20 bg-white/10 text-emerald-100 sm:h-14 sm:w-14">
                <Icon name="bell-fill" className="text-xl" />
              </span>
              <div className="min-w-0">
                <p className="text-[9px] font-extrabold uppercase tracking-[.18em] text-emerald-100 sm:text-[10px]">Seller updates</p>
                <h1 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl" style={{ color: "#fff" }}>Notifications</h1>
                <p className="mt-1 max-w-xl text-[11px] leading-5 text-white/75 sm:text-sm">Stay up to date on orders, stock, customer messages, and your store.</p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-start rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2.5 sm:self-auto">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-white/10 text-emerald-100"><Icon name="envelope-open" /></span>
              <div><p className="text-lg font-black leading-none">{unreadCount}</p><p className="mt-1 text-[9px] font-semibold text-white/70">unread</p></div>
            </div>
          </div>
        </header>

        <div role="note" className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[10px] leading-4 text-amber-900 sm:text-[11px]">
          <Icon name="info-circle-fill" className="mt-0.5 shrink-0 text-amber-600" />
          <p><strong>Preview data:</strong> These sample notifications and read/dismiss actions are stored in page state only. Connect a notifications API for live seller updates.</p>
        </div>

        <section aria-label="Seller notifications" className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_12px_35px_rgba(15,23,42,.06)]">
          <div className="border-b border-slate-100 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-black text-slate-900 sm:text-base">Your activity</h2>
                <p className="mt-1 text-[10px] text-slate-500">{filteredNotifications.length} {filteredNotifications.length === 1 ? "notification" : "notifications"}</p>
              </div>
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-400 focus-within:border-emerald-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-50 sm:w-64 sm:flex-none">
                  <Icon name="search" className="text-xs" />
                  <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search notifications" placeholder="Search notifications" className="min-w-0 flex-1 bg-transparent text-[11px] text-slate-800 outline-none placeholder:text-slate-400" />
                  {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="hover:text-slate-700"><Icon name="x" /></button>}
                </label>
                <button type="button" onClick={markAllRead} disabled={unreadCount === 0} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-[9px] font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:text-[10px]">
                  <Icon name="check2-all" /><span className="hidden min-[420px]:inline">Mark all read</span><span className="min-[420px]:hidden">Read all</span>
                </button>
              </div>
            </div>
            <div className="mt-4 flex gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Filter notifications">
              {FILTERS.map((filter) => {
                const count = filter.id === "unread"
                  ? unreadCount
                  : filter.id === "all"
                    ? notifications.length
                    : notifications.filter((notification) => notification.type === filter.id).length;
                return (
                  <button key={filter.id} type="button" onClick={() => setActiveFilter(filter.id)} aria-pressed={activeFilter === filter.id} className={cx("inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[9px] font-bold transition sm:text-[10px]", activeFilter === filter.id ? "bg-[#d9fdd3] text-[#075e54]" : "bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800")}>
                    {filter.label}<span className={cx("rounded-full px-1.5 py-0.5 text-[8px]", activeFilter === filter.id ? "bg-white/70" : "bg-white")}>{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {filteredNotifications.length > 0 ? (
            <div>
              {filteredNotifications.map((notification) => (
                <NotificationCard
                  key={notification.id}
                  notification={notification}
                  onRead={markRead}
                  onDismiss={dismissNotification}
                  onNavigate={navigate}
                />
              ))}
            </div>
          ) : (
            <div className="px-5 py-14 text-center sm:py-16">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400"><Icon name={query ? "search" : "bell-slash"} className="text-xl" /></span>
              <h3 className="mt-4 text-sm font-extrabold text-slate-800">{query ? "No matching notifications" : activeFilter === "unread" ? "You’re all caught up" : "Nothing to show here"}</h3>
              <p className="mx-auto mt-1 max-w-sm text-[10px] leading-5 text-slate-500">{query ? "Try another search term." : "New seller activity will appear here when available."}</p>
              {(query || activeFilter !== "all") && <button type="button" onClick={() => { setQuery(""); setActiveFilter("all"); }} className="mt-4 rounded-xl border border-slate-200 px-4 py-2 text-[10px] font-bold text-slate-600 transition hover:bg-slate-50">Clear filters</button>}
            </div>
          )}
          <footer className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-center text-[9px] text-slate-400">
            You’re viewing the latest notifications available in this preview.
          </footer>
        </section>
      </div>
    </main>
  );
}