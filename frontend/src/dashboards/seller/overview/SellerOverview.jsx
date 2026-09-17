"use strict";

import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useSeller } from "../../../contexts/seller/SellerContext";


/* =========================================================
   SJR CROWNIA
   SELLER OVERVIEW
   ---------------------------------------------------------
   Responsive:
   320px → 4K

   Mode:
   Light only

   Brand:
   Navy + Gold + Cream

   Semantic:
   Emerald = success
   Amber   = pending
   Rose    = danger / low stock

   Styling:
   Tailwind CSS v4
========================================================= */


const SellerOverview = () => {
  const navigate = useNavigate();
  const { seller } = useSeller();


  /* =======================================================
     SELLER INFORMATION
  ======================================================= */

  const storeName =
    typeof seller?.storeName === "string" &&
    seller.storeName.trim()
      ? seller.storeName.trim()
      : "SJR Store";

  const owner =
    typeof seller?.owner === "string" &&
    seller.owner.trim()
      ? seller.owner.trim()
      : typeof seller?.name === "string" &&
        seller.name.trim()
        ? seller.name.trim()
        : "Seller";


  /* =======================================================
     DASHBOARD STATS
  ======================================================= */

  const stats = useMemo(
    () => [
      {
        title: "Total Sales",
        value: "₹1,24,580",
        change: "+12.5%",
        icon: "bi-currency-rupee",
        description: "vs last month",
        route: "/seller/earnings",
        iconStyle:
          "bg-seller-gold/10 text-seller-gold-deep",
      },
      {
        title: "Total Orders",
        value: "248",
        change: "+8.2%",
        icon: "bi-bag-check",
        description: "vs last month",
        route: "/seller/orders",
        iconStyle:
          "bg-seller-navy/5 text-seller-navy",
      },
      {
        title: "Total Products",
        value: "86",
        change: "+5.0%",
        icon: "bi-box-seam",
        description: "vs last month",
        route: "/seller/products",
        iconStyle:
          "bg-seller-gold/10 text-seller-gold-deep",
      },
      {
        title: "Customers",
        value: "1,248",
        change: "+14.8%",
        icon: "bi-people",
        description: "vs last month",
        route: "/seller/customers",
        iconStyle:
          "bg-seller-navy/5 text-seller-navy",
      },
    ],
    []
  );


  /* =======================================================
     RECENT ORDERS
  ======================================================= */

  const recentOrders = useMemo(
    () => [
      {
        id: "#SJR1008",
        customer: "Arun Kumar",
        date: "21 Aug 2026",
        amount: "₹1,250",
        status: "Delivered",
      },
      {
        id: "#SJR1007",
        customer: "Priya S",
        date: "21 Aug 2026",
        amount: "₹860",
        status: "Processing",
      },
      {
        id: "#SJR1006",
        customer: "Rahul M",
        date: "20 Aug 2026",
        amount: "₹2,450",
        status: "Shipped",
      },
      {
        id: "#SJR1005",
        customer: "Meena R",
        date: "20 Aug 2026",
        amount: "₹720",
        status: "Pending",
      },
      {
        id: "#SJR1004",
        customer: "Vijay K",
        date: "19 Aug 2026",
        amount: "₹1,890",
        status: "Delivered",
      },
    ],
    []
  );


  /* =======================================================
     TOP PRODUCTS
  ======================================================= */

  const topProducts = useMemo(
    () => [
      {
        rank: 1,
        name: "Premium Fresh Milk",
        category: "Dairy",
        sold: 148,
        revenue: "₹8,880",
        stock: 32,
        icon: "bi-cup-straw",
      },
      {
        rank: 2,
        name: "Fresh Cream",
        category: "Dairy",
        sold: 96,
        revenue: "₹7,680",
        stock: 18,
        icon: "bi-box-seam",
      },
      {
        rank: 3,
        name: "Organic Butter",
        category: "Dairy",
        sold: 82,
        revenue: "₹6,560",
        stock: 8,
        icon: "bi-basket",
      },
      {
        rank: 4,
        name: "Paneer 500g",
        category: "Dairy",
        sold: 64,
        revenue: "₹5,120",
        stock: 5,
        icon: "bi-box",
      },
    ],
    []
  );


  /* =======================================================
     ACTIVITIES
  ======================================================= */

  const activities = useMemo(
    () => [
      {
        title: "New order received",
        detail: "#SJR1008",
        time: "10 min",
        icon: "bi-bag-check",
        style:
          "bg-seller-gold/10 text-seller-gold-deep",
      },
      {
        title: "New review",
        detail: "Arun Kumar · 5 stars",
        time: "35 min",
        icon: "bi-star-fill",
        style:
          "bg-seller-gold/10 text-seller-gold-deep",
      },
      {
        title: "Low stock alert",
        detail: "Organic Butter · 8 units",
        time: "1 hour",
        icon: "bi-exclamation-triangle",
        style:
          "bg-rose-50 text-rose-600",
      },
      {
        title: "Payment received",
        detail: "₹1,250 completed",
        time: "2 hours",
        icon: "bi-credit-card",
        style:
          "bg-emerald-50 text-emerald-600",
      },
    ],
    []
  );


  /* =======================================================
     SALES DATA
  ======================================================= */

  const salesData = useMemo(
    () => [
      {
        day: "Mon",
        value: 35,
        amount: "₹3,500",
      },
      {
        day: "Tue",
        value: 48,
        amount: "₹4,800",
      },
      {
        day: "Wed",
        value: 42,
        amount: "₹4,200",
      },
      {
        day: "Thu",
        value: 67,
        amount: "₹6,700",
      },
      {
        day: "Fri",
        value: 56,
        amount: "₹5,600",
      },
      {
        day: "Sat",
        value: 79,
        amount: "₹7,900",
      },
      {
        day: "Sun",
        value: 92,
        amount: "₹9,200",
      },
    ],
    []
  );


  /* =======================================================
     CARD CLASS
  ======================================================= */

  const cardClass = [
    "relative",
    "min-w-0",
    "overflow-hidden",
    "rounded-2xl",
    "border",
    "border-seller-border",
    "bg-white",
    "shadow-seller",
    "transition-all",
    "duration-300",
    "motion-reduce:transition-none",
  ].join(" ");


  /* =======================================================
     STATUS CONFIG
  ======================================================= */

  const getStatusConfig = (status) => {
    switch (status) {
      case "Delivered":
        return {
          icon: "bi-check-circle-fill",
          className:
            "border-emerald-200 bg-emerald-50 text-emerald-700",
        };

      case "Processing":
        return {
          icon: "bi-arrow-repeat",
          className:
            "border-seller-gold/30 bg-seller-gold/10 text-seller-gold-deep",
        };

      case "Shipped":
        return {
          icon: "bi-truck",
          className:
            "border-seller-navy/10 bg-seller-navy/5 text-seller-navy",
        };

      case "Pending":
        return {
          icon: "bi-clock-fill",
          className:
            "border-amber-200 bg-amber-50 text-amber-700",
        };

      default:
        return {
          icon: "bi-circle",
          className:
            "border-seller-border bg-seller-cream text-seller-muted",
        };
    }
  };


  /* =======================================================
     ORDER NAVIGATION
  ======================================================= */

  const openOrder = (orderId) => {
    const cleanId = String(orderId)
      .replace("#", "")
      .trim();

    if (!cleanId) {
      return;
    }

    navigate(`/seller/orders/${cleanId}`);
  };


  const handleOrderKeyDown = (
    event,
    orderId
  ) => {
    if (
      event.key === "Enter" ||
      event.key === " "
    ) {
      event.preventDefault();
      openOrder(orderId);
    }
  };


  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <section
      aria-label="Seller overview"
      className="
        relative
        min-h-full
        w-full
        min-w-0
        overflow-x-clip

        bg-seller-cream
        text-seller-text
      "
    >

      {/* ===================================================
          AMBIENT BACKGROUND
      =================================================== */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-x-0
          top-0
          z-0
          h-[420px]
          overflow-hidden

          sm:h-[500px]

          lg:h-[560px]

          2xl:h-[640px]
        "
      >

        {/* Gold glow */}

        <div
          className="
            absolute
            -right-32
            -top-40

            h-80
            w-80

            rounded-full

            bg-seller-gold/8
            blur-3xl

            sm:h-96
            sm:w-96

            lg:h-[28rem]
            lg:w-[28rem]

            2xl:h-[34rem]
            2xl:w-[34rem]

            motion-safe:animate-seller-bg-one
            motion-reduce:animate-none
          "
        />


        {/* Navy glow */}

        <div
          className="
            absolute
            -left-40
            top-56

            h-64
            w-64

            rounded-full

            bg-seller-navy/4
            blur-3xl

            sm:h-80
            sm:w-80

            lg:h-96
            lg:w-96

            motion-safe:animate-seller-bg-two
            motion-reduce:animate-none
          "
        />


        {/* Gold line */}

        <div
          className="
            absolute
            inset-x-0
            top-0
            h-px

            bg-gradient-to-r
            from-transparent
            via-seller-gold/40
            to-transparent
          "
        />


        {/* Bottom fade */}

        <div
          className="
            absolute
            inset-x-0
            bottom-0
            h-40

            bg-gradient-to-b
            from-transparent
            to-seller-cream
          "
        />

      </div>


      {/* ===================================================
          MAIN CONTENT
      =================================================== */}

      <div
        className="
          relative
          z-10
          mx-auto

          w-full
          min-w-0
          max-w-[2200px]

          px-3
          py-4

          min-[360px]:px-4
          min-[360px]:py-5

          min-[375px]:px-4

          sm:px-5
          sm:py-6

          md:px-6
          md:py-7

          lg:px-8
          lg:py-8

          xl:px-10

          2xl:px-12
          2xl:py-10

          3xl:px-14

          4xl:px-20
          4xl:py-14

          5xl:px-24
          5xl:py-16
        "
      >

        {/* =================================================
            HEADER
        ================================================= */}

        <header
          className="
            mb-5
            flex
            min-w-0
            flex-col
            gap-4

            motion-safe:animate-seller-fade-up
            motion-reduce:animate-none

            sm:mb-6

            lg:mb-8
            lg:flex-row
            lg:items-end
            lg:justify-between
          "
        >

          {/* Header text */}

          <div className="min-w-0 flex-1">

            <div
              className="
                mb-2
                flex
                items-center
                gap-2

                text-[10px]
                font-black
                uppercase
                tracking-[0.18em]
                text-seller-gold-deep

                sm:text-[11px]
              "
            >
              <span
                aria-hidden="true"
                className="
                  h-1.5
                  w-1.5
                  shrink-0
                  rounded-full
                  bg-seller-gold
                  shadow-seller-gold

                  motion-safe:animate-seller-pulse-soft
                  motion-reduce:animate-none
                "
              />

              Seller Center
            </div>


            <h1
              className="
                break-words

                text-2xl
                font-black
                leading-tight
                tracking-tight
                text-seller-navy

                sm:text-3xl

                lg:text-4xl

                2xl:text-5xl
              "
            >
              Seller Overview
            </h1>


            <p
              className="
                mt-2
                max-w-2xl

                text-xs
                leading-5
                text-seller-muted

                sm:text-sm
                sm:leading-6
              "
            >
              Monitor your store performance, orders,
              products and customer activity from one place.
            </p>

          </div>


          {/* Store shortcut */}

          <button
            type="button"
            onClick={() =>
              navigate("/seller/settings")
            }
            aria-label={`Open settings for ${storeName}`}
            className="
              group

              inline-flex
              min-h-11
              w-full
              shrink-0
              items-center
              justify-center
              gap-2

              rounded-xl

              border
              border-seller-border

              bg-white

              px-4
              py-2.5

              text-sm
              font-bold
              text-seller-navy

              shadow-sm

              transition-all
              duration-300

              hover:-translate-y-0.5
              hover:border-seller-gold
              hover:shadow-seller-gold

              active:translate-y-0

              focus-visible:outline-none
              focus-visible:ring-4
              focus-visible:ring-seller-gold/20

              motion-reduce:transition-none

              sm:w-auto
              sm:max-w-[260px]
            "
          >

            <i
              aria-hidden="true"
              className="
                bi
                bi-shop
                shrink-0
                text-seller-gold-deep

                transition-transform
                duration-300

                group-hover:scale-110

                motion-reduce:transition-none
              "
            />

            <span className="min-w-0 truncate">
              {storeName}
            </span>

            <i
              aria-hidden="true"
              className="
                bi
                bi-arrow-up-right
                shrink-0
                text-xs
                text-seller-muted
              "
            />

          </button>

        </header>


        {/* =================================================
            WELCOME BANNER
        ================================================= */}

        <section
          className="
            group
            relative
            mb-5
            overflow-hidden

            rounded-2xl

            border
            border-seller-gold/30

            bg-gradient-to-br
            from-seller-navy
            via-seller-navy-light
            to-seller-navy-deep

            p-4

            shadow-seller-lg

            motion-safe:animate-seller-fade-up
            motion-reduce:animate-none

            min-[360px]:p-5

            sm:mb-6
            sm:p-6

            lg:mb-8
            lg:p-8

            2xl:p-10
          "
          style={{
            animationDelay: "80ms",
          }}
        >

          {/* Gold glow */}

          <div
            aria-hidden="true"
            className="
              pointer-events-none
              absolute
              -right-20
              -top-24

              h-64
              w-64

              rounded-full
              bg-seller-gold/15
              blur-3xl

              transition-transform
              duration-700

              group-hover:scale-110

              motion-reduce:transition-none
            "
          />


          {/* White glow */}

          <div
            aria-hidden="true"
            className="
              pointer-events-none
              absolute
              -bottom-24
              -left-20

              h-56
              w-56

              rounded-full
              bg-white/5
              blur-3xl
            "
          />


          {/* Decorative ring */}

          <div
            aria-hidden="true"
            className="
              pointer-events-none
              absolute
              right-5
              top-5

              hidden

              h-28
              w-28

              rounded-full

              border
              border-seller-gold/20

              sm:block

              lg:h-36
              lg:w-36
            "
          />


          <div
            className="
              relative
              z-10

              flex
              flex-col
              gap-6

              lg:flex-row
              lg:items-center
              lg:justify-between
            "
          >

            {/* Banner content */}

            <div
              className="
                min-w-0
                max-w-3xl
              "
            >

              <div
                className="
                  mb-3
                  inline-flex
                  max-w-full
                  items-center
                  gap-2

                  rounded-full

                  border
                  border-seller-gold/30

                  bg-seller-gold/10

                  px-2.5
                  py-1.5

                  text-[10px]
                  font-black
                  uppercase
                  tracking-wider

                  text-seller-gold

                  sm:px-3
                  sm:text-[11px]
                "
              >

                <i
                  aria-hidden="true"
                  className="
                    bi
                    bi-stars
                    shrink-0
                  "
                />

                <span className="truncate">
                  Store performance
                </span>

              </div>


              <h2
                className="
                  break-words

                  text-xl
                  font-black
                  leading-tight

                  text-white

                  min-[360px]:text-2xl

                  sm:text-3xl

                  lg:text-4xl

                  2xl:text-5xl
                "
              >
                Welcome back,{" "}

                <span className="text-seller-gold">
                  {owner}
                </span>
              </h2>


              <p
                className="
                  mt-3
                  max-w-2xl

                  text-xs
                  leading-5
                  text-white/70

                  sm:text-sm
                  sm:leading-6
                "
              >
                Your store is active and ready for business.
                Keep an eye on your orders, products and sales
                to grow your store.
              </p>


              {/* CTA */}

              <div
                className="
                  mt-5

                  grid
                  grid-cols-1
                  gap-2.5

                  min-[420px]:grid-cols-2

                  sm:flex
                  sm:flex-wrap
                "
              >

                <button
                  type="button"
                  onClick={() =>
                    navigate("/seller/products/add")
                  }
                  className="
                    group

                    inline-flex
                    min-h-11
                    items-center
                    justify-center
                    gap-2

                    rounded-xl

                    bg-seller-gold

                    px-5
                    py-2.5

                    text-sm
                    font-extrabold

                    text-seller-navy-deep

                    shadow-seller-gold

                    transition-all
                    duration-300

                    hover:-translate-y-0.5
                    hover:shadow-seller-button-hover

                    active:translate-y-0

                    focus-visible:outline-none
                    focus-visible:ring-4
                    focus-visible:ring-seller-gold/30

                    motion-reduce:transition-none
                  "
                >

                  <i
                    aria-hidden="true"
                    className="
                      bi
                      bi-plus-lg
                      text-xs

                      transition-transform
                      duration-300

                      group-hover:rotate-90

                      motion-reduce:transition-none
                    "
                  />

                  Add Product

                </button>


                <button
                  type="button"
                  onClick={() =>
                    navigate("/seller/orders")
                  }
                  className="
                    inline-flex
                    min-h-11
                    items-center
                    justify-center
                    gap-2

                    rounded-xl

                    border
                    border-white/20

                    bg-white/5

                    px-5
                    py-2.5

                    text-sm
                    font-bold
                    text-white

                    backdrop-blur-sm

                    transition-all
                    duration-300

                    hover:-translate-y-0.5
                    hover:border-seller-gold/60
                    hover:bg-seller-gold/10

                    active:translate-y-0

                    focus-visible:outline-none
                    focus-visible:ring-4
                    focus-visible:ring-white/30

                    motion-reduce:transition-none
                  "
                >
                  View Orders

                  <i
                    aria-hidden="true"
                    className="
                      bi
                      bi-arrow-right
                      text-xs
                    "
                  />
                </button>

              </div>

            </div>


            {/* Desktop icon */}

            <div
              aria-hidden="true"
              className="
                hidden
                shrink-0
                items-center
                justify-center

                rounded-3xl

                border
                border-seller-gold/30

                bg-seller-gold/10

                shadow-seller-gold

                lg:flex
                lg:h-28
                lg:w-28

                xl:h-32
                xl:w-32

                2xl:h-36
                2xl:w-36

                motion-safe:animate-seller-logo
                motion-reduce:animate-none
              "
            >
              <i
                className="
                  bi
                  bi-shop-window

                  text-5xl
                  text-seller-gold

                  xl:text-6xl

                  2xl:text-7xl
                "
              />
            </div>

          </div>

        </section>


        {/* =================================================
            STATISTICS
        ================================================= */}

        <section
          aria-label="Store statistics"
          className="
            mb-5

            grid
            grid-cols-1
            gap-3

            min-[420px]:grid-cols-2

            sm:gap-4

            xl:grid-cols-4

            lg:mb-8
          "
        >

          {stats.map((stat, index) => (
            <button
              key={stat.title}
              type="button"
              onClick={() =>
                navigate(stat.route)
              }
              aria-label={`${stat.title}: ${stat.value}`}
              className="
                group
                relative
                min-w-0
                overflow-hidden

                rounded-2xl

                border
                border-seller-border

                bg-white

                p-4

                text-left

                shadow-seller

                transition-all
                duration-300

                hover:-translate-y-1
                hover:border-seller-gold/50
                hover:shadow-seller-lg

                focus-visible:outline-none
                focus-visible:ring-4
                focus-visible:ring-seller-gold/20

                motion-safe:animate-seller-fade-up
                motion-reduce:transition-none
                motion-reduce:animate-none

                sm:p-5

                2xl:p-6
              "
              style={{
                animationDelay: `${120 + index * 70}ms`,
              }}
            >

              {/* Top hover line */}

              <span
                aria-hidden="true"
                className="
                  absolute
                  left-0
                  right-0
                  top-0

                  h-0.5

                  origin-left
                  scale-x-0

                  bg-gradient-to-r
                  from-seller-gold
                  to-transparent

                  transition-transform
                  duration-500

                  group-hover:scale-x-100

                  motion-reduce:transition-none
                "
              />


              <div
                className="
                  flex
                  items-start
                  justify-between
                  gap-3
                "
              >

                <div
                  className={[
                    "flex",
                    "h-11",
                    "w-11",
                    "shrink-0",
                    "items-center",
                    "justify-center",
                    "rounded-xl",
                    stat.iconStyle,
                    "transition-transform",
                    "duration-300",
                    "group-hover:scale-105",
                    "motion-reduce:transition-none",
                    "sm:h-12",
                    "sm:w-12",
                  ].join(" ")}
                >
                  <i
                    aria-hidden="true"
                    className={[
                      "bi",
                      stat.icon,
                      "text-lg",
                    ].join(" ")}
                  />
                </div>


                <span
                  className="
                    inline-flex
                    shrink-0
                    items-center
                    gap-1

                    rounded-full

                    border
                    border-emerald-200

                    bg-emerald-50

                    px-2
                    py-1

                    text-[10px]
                    font-black

                    text-emerald-700
                  "
                >
                  <i
                    aria-hidden="true"
                    className="
                      bi
                      bi-arrow-up-short
                      text-xs
                    "
                  />

                  {stat.change}
                </span>

              </div>


              <div className="mt-4 min-w-0">

                <p
                  className="
                    truncate

                    text-[11px]
                    font-bold

                    text-seller-muted

                    sm:text-xs
                  "
                >
                  {stat.title}
                </p>


                <div
                  className="
                    mt-1

                    flex
                    items-baseline
                    justify-between
                    gap-2
                  "
                >

                  <p
                    className="
                      min-w-0
                      truncate

                      text-xl
                      font-black
                      tracking-tight

                      text-seller-navy

                      sm:text-2xl
                    "
                  >
                    {stat.value}
                  </p>


                  <i
                    aria-hidden="true"
                    className="
                      bi
                      bi-arrow-up-right

                      shrink-0

                      text-xs

                      text-seller-muted/50

                      transition-all
                      duration-300

                      group-hover:-translate-y-0.5
                      group-hover:translate-x-0.5
                      group-hover:text-seller-gold-deep

                      motion-reduce:transition-none
                    "
                  />

                </div>


                <p
                  className="
                    mt-1

                    text-[10px]

                    text-seller-muted

                    sm:text-[11px]
                  "
                >
                  {stat.description}
                </p>

              </div>

            </button>
          ))}

        </section>


        {/* =================================================
            PERFORMANCE + ACTIVITY
        ================================================= */}

        <section
          className="
            mb-5

            grid
            grid-cols-1
            gap-4

            xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.85fr)]

            lg:mb-8
          "
        >

          {/* =================================================
              SALES OVERVIEW
          ================================================= */}

          <div
            className={[
              cardClass,
              "p-4",
              "sm:p-5",
              "lg:p-6",
              "2xl:p-7",
              "motion-safe:animate-seller-fade-up",
              "motion-reduce:animate-none",
            ].join(" ")}
            style={{
              animationDelay: "260ms",
            }}
          >

            {/* Header */}

            <div
              className="
                flex
                flex-col
                gap-4

                sm:flex-row
                sm:items-start
                sm:justify-between
              "
            >

              <div className="min-w-0">

                <div
                  className="
                    flex
                    items-center
                    gap-2

                    text-[10px]
                    font-black
                    uppercase
                    tracking-[0.14em]

                    text-seller-gold-deep

                    sm:text-[11px]
                  "
                >
                  <span
                    aria-hidden="true"
                    className="
                      h-1.5
                      w-1.5
                      shrink-0
                      rounded-full
                      bg-seller-gold
                    "
                  />

                  Performance
                </div>


                <h3
                  className="
                    mt-1.5

                    text-lg
                    font-extrabold

                    text-seller-navy

                    sm:text-xl
                  "
                >
                  Sales Overview
                </h3>


                <p
                  className="
                    mt-1

                    text-[11px]

                    text-seller-muted

                    sm:text-xs
                  "
                >
                  Your sales activity for this week
                </p>

              </div>


              {/* Period select */}

              <label
                className="
                  relative
                  block
                  w-full
                  shrink-0

                  sm:w-auto
                "
              >
                <span className="sr-only">
                  Select sales period
                </span>

                <select
                  aria-label="Sales period"
                  defaultValue="week"
                  className="
                    min-h-10
                    w-full

                    appearance-none

                    rounded-xl

                    border
                    border-seller-border

                    bg-seller-cream

                    px-3
                    pr-9

                    text-xs
                    font-bold

                    text-seller-navy

                    outline-none

                    transition-colors
                    duration-200

                    focus:border-seller-gold
                    focus:ring-4
                    focus:ring-seller-gold/10

                    sm:w-auto
                  "
                >
                  <option value="week">
                    This week
                  </option>

                  <option value="month">
                    This month
                  </option>

                  <option value="year">
                    This year
                  </option>
                </select>

                <i
                  aria-hidden="true"
                  className="
                    bi
                    bi-chevron-down

                    pointer-events-none

                    absolute
                    right-3
                    top-1/2

                    -translate-y-1/2

                    text-[10px]
                    text-seller-muted
                  "
                />

              </label>

            </div>


            {/* Sales total */}

            <div
              className="
                mt-5

                flex
                flex-wrap
                items-end
                gap-x-4
                gap-y-2
              "
            >

              <div>

                <p
                  className="
                    text-2xl
                    font-black
                    tracking-tight

                    text-seller-navy

                    sm:text-3xl
                  "
                >
                  ₹42,580
                </p>

                <p
                  className="
                    mt-1

                    text-[10px]
                    text-seller-muted

                    sm:text-xs
                  "
                >
                  Total sales
                </p>

              </div>


              <span
                className="
                  mb-1

                  inline-flex
                  items-center
                  gap-1

                  rounded-full

                  border
                  border-emerald-200

                  bg-emerald-50

                  px-2.5
                  py-1

                  text-xs
                  font-bold

                  text-emerald-700
                "
              >
                <i
                  aria-hidden="true"
                  className="
                    bi
                    bi-arrow-up-short
                  "
                />

                12.5%
              </span>

            </div>


            {/* =================================================
                SALES CHART
            ================================================= */}

            <div
              className="
                mt-6
                overflow-x-auto
                overscroll-x-contain
                pb-2

                scrollbar-thin
              "
            >
              <div
                className="
                  grid

                  h-52

                  min-w-[440px]

                  grid-cols-7
                  gap-2

                  sm:h-60
                  sm:min-w-0
                  sm:gap-3

                  lg:h-64

                  xl:gap-4
                "
              >

                {salesData.map((item, index) => (
                  <div
                    key={item.day}
                    className="
                      group

                      flex
                      min-w-0
                      flex-col
                      justify-end
                    "
                  >

                    {/* Chart bar area */}

                    <div
                      className="
                        relative

                        flex
                        min-h-0
                        flex-1

                        items-end
                        justify-center

                        rounded-t-xl

                        border-b
                        border-seller-border/70

                        bg-gradient-to-t
                        from-seller-gold/10
                        to-transparent
                      "
                    >

                      {/* Tooltip */}

                      <div
                        role="tooltip"
                        className="
                          pointer-events-none

                          absolute
                          bottom-full
                          left-1/2

                          z-20

                          mb-2

                          -translate-x-1/2
                          translate-y-1

                          scale-95

                          whitespace-nowrap

                          rounded-lg

                          bg-seller-navy

                          px-2.5
                          py-1.5

                          text-[10px]
                          font-bold

                          text-white

                          opacity-0

                          shadow-seller-button

                          transition-all
                          duration-200

                          group-hover:translate-y-0
                          group-hover:scale-100
                          group-hover:opacity-100

                          motion-reduce:transition-none
                        "
                      >
                        {item.amount}

                        <span
                          aria-hidden="true"
                          className="
                            absolute
                            left-1/2
                            top-full

                            -translate-x-1/2

                            border-[4px]
                            border-transparent
                            border-t-seller-navy
                          "
                        />

                      </div>


                      {/* Bar */}

                      <div
                        className="
                          relative

                          w-full
                          max-w-7

                          overflow-hidden

                          rounded-t-lg

                          bg-gradient-to-t
                          from-seller-navy
                          via-seller-navy-light
                          to-seller-gold

                          shadow-sm

                          transition-all
                          duration-500

                          group-hover:scale-x-110
                          group-hover:shadow-seller-gold

                          motion-reduce:transition-none

                          sm:max-w-8
                        "
                        style={{
                          height: `${item.value}%`,
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className="
                            absolute
                            inset-x-0
                            top-0
                            h-1
                            bg-seller-gold
                          "
                        />
                      </div>

                    </div>


                    {/* Day */}

                    <div
                      className="
                        pt-2

                        text-center

                        text-[9px]
                        font-bold

                        text-seller-muted

                        sm:text-[10px]
                      "
                    >
                      {item.day}
                    </div>

                  </div>
                ))}

              </div>
            </div>

          </div>


          {/* =================================================
              RECENT ACTIVITY
          ================================================= */}

          <div
            className={[
              cardClass,
              "p-4",
              "sm:p-5",
              "lg:p-6",
              "2xl:p-7",
              "motion-safe:animate-seller-fade-up",
              "motion-reduce:animate-none",
            ].join(" ")}
            style={{
              animationDelay: "330ms",
            }}
          >

            <div
              className="
                flex
                items-center
                justify-between
                gap-3
              "
            >

              <div className="min-w-0">

                <div
                  className="
                    flex
                    items-center
                    gap-2

                    text-[10px]
                    font-black
                    uppercase
                    tracking-[0.14em]

                    text-seller-gold-deep

                    sm:text-[11px]
                  "
                >
                  <span
                    aria-hidden="true"
                    className="
                      h-1.5
                      w-1.5
                      shrink-0
                      rounded-full
                      bg-seller-gold
                    "
                  />

                  Live updates
                </div>


                <h3
                  className="
                    mt-1.5

                    text-lg
                    font-extrabold

                    text-seller-navy

                    sm:text-xl
                  "
                >
                  Recent Activity
                </h3>

              </div>


              <button
                type="button"
                onClick={() =>
                  navigate("/seller/notifications")
                }
                className="
                  inline-flex
                  min-h-9
                  shrink-0
                  items-center
                  gap-1

                  rounded-lg

                  px-2

                  text-xs
                  font-bold

                  text-seller-gold-deep

                  transition-colors
                  duration-200

                  hover:bg-seller-gold/10

                  focus-visible:outline-none
                  focus-visible:ring-4
                  focus-visible:ring-seller-gold/15

                  motion-reduce:transition-none
                "
              >
                View all

                <i
                  aria-hidden="true"
                  className="bi bi-arrow-right"
                />
              </button>

            </div>


            {/* Activity list */}

            <div className="mt-5">

              {activities.map(
                (activity, index) => (
                  <div
                    key={`${activity.title}-${index}`}
                    className="
                      group
                      relative

                      flex
                      gap-3

                      py-3

                      first:pt-0
                      last:pb-0
                    "
                  >

                    {/* Connector */}

                    {index !==
                      activities.length - 1 && (
                      <span
                        aria-hidden="true"
                        className="
                          absolute

                          left-[19px]
                          top-11
                          bottom-0

                          w-px

                          bg-seller-border
                        "
                      />
                    )}


                    {/* Activity icon */}

                    <div
                      className={[
                        "relative",
                        "z-10",
                        "flex",
                        "h-10",
                        "w-10",
                        "shrink-0",
                        "items-center",
                        "justify-center",
                        "rounded-xl",
                        activity.style,
                        "transition-transform",
                        "duration-300",
                        "group-hover:scale-105",
                        "motion-reduce:transition-none",
                      ].join(" ")}
                    >
                      <i
                        aria-hidden="true"
                        className={[
                          "bi",
                          activity.icon,
                        ].join(" ")}
                      />
                    </div>


                    {/* Content */}

                    <div className="min-w-0 flex-1">

                      <p
                        className="
                          truncate

                          text-sm
                          font-bold

                          text-seller-navy
                        "
                      >
                        {activity.title}
                      </p>

                      <p
                        className="
                          mt-0.5

                          truncate

                          text-xs

                          text-seller-muted
                        "
                      >
                        {activity.detail}
                      </p>

                    </div>


                    <time
                      className="
                        shrink-0
                        pt-0.5

                        text-[10px]
                        font-semibold

                        text-seller-muted
                      "
                    >
                      {activity.time}
                    </time>

                  </div>
                )
              )}

            </div>

          </div>

        </section>


        {/* =================================================
            RECENT ORDERS
        ================================================= */}

        <section
          className={[
            cardClass,
            "mb-5",
            "motion-safe:animate-seller-fade-up",
            "motion-reduce:animate-none",
            "lg:mb-8",
          ].join(" ")}
          style={{
            animationDelay: "390ms",
          }}
          aria-label="Recent orders"
        >

          {/* Orders header */}

          <div
            className="
              flex
              flex-col
              gap-3

              border-b
              border-seller-border

              p-4

              sm:flex-row
              sm:items-center
              sm:justify-between
              sm:p-5

              lg:p-6
            "
          >

            <div className="min-w-0">

              <div
                className="
                  flex
                  items-center
                  gap-2

                  text-[10px]
                  font-black
                  uppercase
                  tracking-[0.14em]

                  text-seller-gold-deep

                  sm:text-[11px]
                "
              >
                <span
                  aria-hidden="true"
                  className="
                    h-1.5
                    w-1.5
                    rounded-full
                    bg-seller-gold
                  "
                />

                Orders
              </div>


              <h3
                className="
                  mt-1.5

                  text-lg
                  font-extrabold

                  text-seller-navy

                  sm:text-xl
                "
              >
                Recent Orders
              </h3>

            </div>


            <button
              type="button"
              onClick={() =>
                navigate("/seller/orders")
              }
              className="
                inline-flex
                min-h-10

                items-center
                justify-center
                gap-1.5

                rounded-xl

                border
                border-seller-border

                px-3.5

                text-xs
                font-bold

                text-seller-navy

                transition-all
                duration-200

                hover:border-seller-gold
                hover:bg-seller-gold/10

                focus-visible:outline-none
                focus-visible:ring-4
                focus-visible:ring-seller-gold/15

                motion-reduce:transition-none

                sm:w-auto
              "
            >
              View all

              <i
                aria-hidden="true"
                className="bi bi-arrow-right"
              />
            </button>

          </div>


          {/* =================================================
              DESKTOP TABLE
          ================================================= */}

          <div className="hidden md:block">

            <div className="overflow-x-auto">

              <table className="w-full min-w-[700px]">

                <thead>

                  <tr
                    className="
                      border-b
                      border-seller-border

                      bg-seller-cream/70
                    "
                  >

                    <th
                      scope="col"
                      className="
                        px-5
                        py-3

                        text-left

                        text-[10px]
                        font-black
                        uppercase
                        tracking-wider

                        text-seller-muted

                        lg:px-6
                      "
                    >
                      Order
                    </th>


                    <th
                      scope="col"
                      className="
                        px-5
                        py-3

                        text-left

                        text-[10px]
                        font-black
                        uppercase
                        tracking-wider

                        text-seller-muted
                      "
                    >
                      Customer
                    </th>


                    <th
                      scope="col"
                      className="
                        px-5
                        py-3

                        text-left

                        text-[10px]
                        font-black
                        uppercase
                        tracking-wider

                        text-seller-muted
                      "
                    >
                      Date
                    </th>


                    <th
                      scope="col"
                      className="
                        px-5
                        py-3

                        text-right

                        text-[10px]
                        font-black
                        uppercase
                        tracking-wider

                        text-seller-muted
                      "
                    >
                      Amount
                    </th>


                    <th
                      scope="col"
                      className="
                        px-5
                        py-3

                        text-right

                        text-[10px]
                        font-black
                        uppercase
                        tracking-wider

                        text-seller-muted
                      "
                    >
                      Status
                    </th>

                  </tr>

                </thead>


                <tbody>

                  {recentOrders.map(
                    (order) => {
                      const status =
                        getStatusConfig(
                          order.status
                        );

                      return (
                        <tr
                          key={order.id}
                          role="button"
                          tabIndex={0}
                          aria-label={`Open order ${order.id}`}
                          onClick={() =>
                            openOrder(
                              order.id
                            )
                          }
                          onKeyDown={(event) =>
                            handleOrderKeyDown(
                              event,
                              order.id
                            )
                          }
                          className="
                            group
                            cursor-pointer

                            border-b
                            border-seller-border/70

                            transition-colors
                            duration-200

                            last:border-b-0

                            hover:bg-seller-gold/5

                            focus-visible:bg-seller-gold/10
                            focus-visible:outline-none

                            motion-reduce:transition-none
                          "
                        >

                          <td
                            className="
                              px-5
                              py-4

                              lg:px-6
                            "
                          >
                            <span
                              className="
                                text-sm
                                font-extrabold
                                text-seller-navy
                              "
                            >
                              {order.id}
                            </span>
                          </td>


                          <td className="px-5 py-4">

                            <span
                              className="
                                text-sm
                                font-semibold
                                text-seller-text
                              "
                            >
                              {order.customer}
                            </span>

                          </td>


                          <td className="px-5 py-4">

                            <span
                              className="
                                text-xs
                                text-seller-muted
                              "
                            >
                              {order.date}
                            </span>

                          </td>


                          <td
                            className="
                              px-5
                              py-4
                              text-right
                            "
                          >

                            <span
                              className="
                                text-sm
                                font-extrabold
                                text-seller-navy
                              "
                            >
                              {order.amount}
                            </span>

                          </td>


                          <td
                            className="
                              px-5
                              py-4
                              text-right
                            "
                          >

                            <span
                              className={[
                                "inline-flex",
                                "items-center",
                                "gap-1.5",
                                "rounded-full",
                                "border",
                                "px-2.5",
                                "py-1",
                                "text-[10px]",
                                "font-bold",
                                status.className,
                              ].join(" ")}
                            >
                              <i
                                aria-hidden="true"
                                className={[
                                  "bi",
                                  status.icon,
                                ].join(" ")}
                              />

                              {order.status}
                            </span>

                          </td>

                        </tr>
                      );
                    }
                  )}

                </tbody>

              </table>

            </div>

          </div>


          {/* =================================================
              MOBILE ORDER CARDS
          ================================================= */}

          <div
            className="
              space-y-2.5

              p-3

              sm:p-4

              md:hidden
            "
          >

            {recentOrders.map(
              (order) => {
                const status =
                  getStatusConfig(
                    order.status
                  );

                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() =>
                      openOrder(
                        order.id
                      )
                    }
                    aria-label={`Open order ${order.id} for ${order.customer}`}
                    className="
                      group

                      flex
                      w-full
                      min-h-[92px]

                      flex-col
                      gap-3

                      rounded-xl

                      border
                      border-seller-border

                      bg-seller-cream/50

                      p-3

                      text-left

                      transition-all
                      duration-200

                      hover:border-seller-gold/50
                      hover:bg-seller-gold/10

                      active:scale-[0.99]

                      focus-visible:outline-none
                      focus-visible:ring-4
                      focus-visible:ring-seller-gold/15

                      motion-reduce:transition-none
                    "
                  >

                    <div
                      className="
                        flex
                        min-w-0
                        items-center
                        justify-between
                        gap-3
                      "
                    >

                      <div className="min-w-0">

                        <p
                          className="
                            truncate

                            text-sm
                            font-extrabold

                            text-seller-navy
                          "
                        >
                          {order.id}
                        </p>

                        <p
                          className="
                            mt-0.5

                            truncate

                            text-xs
                            font-semibold

                            text-seller-muted
                          "
                        >
                          {order.customer}
                        </p>

                      </div>


                      <span
                        className={[
                          "inline-flex",
                          "max-w-[120px]",
                          "shrink-0",
                          "items-center",
                          "gap-1.5",
                          "rounded-full",
                          "border",
                          "px-2",
                          "py-1",
                          "text-[9px]",
                          "font-bold",
                          status.className,
                        ].join(" ")}
                      >
                        <i
                          aria-hidden="true"
                          className={[
                            "bi",
                            status.icon,
                          ].join(" ")}
                        />

                        <span className="truncate">
                          {order.status}
                        </span>

                      </span>

                    </div>


                    <div
                      className="
                        flex
                        items-center
                        justify-between
                        gap-3
                      "
                    >

                      <span
                        className="
                          truncate
                          text-[10px]
                          text-seller-muted
                        "
                      >
                        {order.date}
                      </span>


                      <span
                        className="
                          shrink-0
                          text-sm
                          font-black
                          text-seller-navy
                        "
                      >
                        {order.amount}
                      </span>

                    </div>

                  </button>
                );
              }
            )}

          </div>

        </section>


        {/* =================================================
            TOP SELLING PRODUCTS
        ================================================= */}

        <section
          className={[
            cardClass,
            "motion-safe:animate-seller-fade-up",
            "motion-reduce:animate-none",
          ].join(" ")}
          style={{
            animationDelay: "450ms",
          }}
          aria-label="Top selling products"
        >

          {/* Header */}

          <div
            className="
              flex
              flex-col
              gap-3

              border-b
              border-seller-border

              p-4

              sm:flex-row
              sm:items-center
              sm:justify-between
              sm:p-5

              lg:p-6
            "
          >

            <div className="min-w-0">

              <div
                className="
                  flex
                  items-center
                  gap-2

                  text-[10px]
                  font-black
                  uppercase
                  tracking-[0.14em]

                  text-seller-gold-deep

                  sm:text-[11px]
                "
              >
                <span
                  aria-hidden="true"
                  className="
                    h-1.5
                    w-1.5
                    rounded-full
                    bg-seller-gold
                  "
                />

                Product performance
              </div>


              <h3
                className="
                  mt-1.5

                  text-lg
                  font-extrabold

                  text-seller-navy

                  sm:text-xl
                "
              >
                Top Selling Products
              </h3>

            </div>


            <button
              type="button"
              onClick={() =>
                navigate("/seller/products")
              }
              className="
                inline-flex
                min-h-10

                items-center
                justify-center
                gap-1.5

                rounded-xl

                border
                border-seller-border

                px-3.5

                text-xs
                font-bold

                text-seller-navy

                transition-all
                duration-200

                hover:border-seller-gold
                hover:bg-seller-gold/10

                focus-visible:outline-none
                focus-visible:ring-4
                focus-visible:ring-seller-gold/15

                motion-reduce:transition-none
              "
            >
              View products

              <i
                aria-hidden="true"
                className="bi bi-arrow-right"
              />
            </button>

          </div>


          {/* Product list */}

          <div
            className="
              divide-y
              divide-seller-border
            "
          >

            {topProducts.map(
              (product) => {
                const lowStock =
                  product.stock <= 8;

                return (
                  <div
                    key={product.name}
                    className="
                      group

                      grid

                      min-w-0

                      grid-cols-[auto_minmax(0,1fr)]

                      gap-3

                      p-4

                      transition-colors
                      duration-200

                      hover:bg-seller-gold/5

                      sm:grid-cols-[auto_minmax(0,1fr)_auto]
                      sm:items-center
                      sm:gap-4
                      sm:p-5

                      lg:grid-cols-[auto_minmax(220px,1.4fr)_minmax(90px,0.5fr)_minmax(100px,0.5fr)_auto]
                      lg:px-6

                      2xl:px-8

                      motion-reduce:transition-none
                    "
                  >

                    {/* Rank */}

                    <div
                      className="
                        flex
                        h-8
                        w-8
                        shrink-0

                        items-center
                        justify-center

                        rounded-lg

                        bg-seller-navy

                        text-xs
                        font-black

                        text-seller-gold

                        shadow-sm

                        sm:h-9
                        sm:w-9
                      "
                    >
                      {product.rank}
                    </div>


                    {/* Product */}

                    <div
                      className="
                        flex
                        min-w-0
                        items-center
                        gap-3
                      "
                    >

                      <div
                        className="
                          flex
                          h-10
                          w-10
                          shrink-0

                          items-center
                          justify-center

                          rounded-xl

                          border
                          border-seller-gold/20

                          bg-seller-gold/10

                          text-seller-gold-deep

                          transition-transform
                          duration-300

                          group-hover:scale-105

                          motion-reduce:transition-none

                          sm:h-11
                          sm:w-11
                        "
                      >
                        <i
                          aria-hidden="true"
                          className={[
                            "bi",
                            product.icon,
                            "text-lg",
                          ].join(" ")}
                        />
                      </div>


                      <div className="min-w-0">

                        <p
                          className="
                            truncate

                            text-sm
                            font-extrabold

                            text-seller-navy
                          "
                          title={product.name}
                        >
                          {product.name}
                        </p>

                        <p
                          className="
                            mt-0.5

                            truncate

                            text-xs

                            text-seller-muted
                          "
                        >
                          {product.category}
                        </p>

                      </div>

                    </div>


                    {/* Sold */}

                    <div
                      className="
                        hidden

                        sm:block

                        lg:text-center
                      "
                    >

                      <p
                        className="
                          text-sm
                          font-extrabold
                          text-seller-navy
                        "
                      >
                        {product.sold}
                      </p>

                      <p
                        className="
                          mt-0.5
                          text-[10px]
                          text-seller-muted
                        "
                      >
                        Sold
                      </p>

                    </div>


                    {/* Revenue */}

                    <div
                      className="
                        hidden

                        sm:block

                        lg:text-center
                      "
                    >

                      <p
                        className="
                          text-sm
                          font-extrabold
                          text-seller-navy
                        "
                      >
                        {product.revenue}
                      </p>

                      <p
                        className="
                          mt-0.5
                          text-[10px]
                          text-seller-muted
                        "
                      >
                        Revenue
                      </p>

                    </div>


                    {/* Stock */}

                    <div
                      className="
                        col-span-2

                        flex
                        items-center
                        justify-between
                        gap-3

                        sm:col-span-1
                      "
                    >

                      {/* Mobile summary */}

                      <div
                        className="
                          min-w-0

                          sm:hidden
                        "
                      >
                        <p
                          className="
                            truncate

                            text-[10px]

                            text-seller-muted
                          "
                        >
                          {product.sold} sold ·{" "}
                          {product.revenue}
                        </p>
                      </div>


                      <div
                        className={[
                          "inline-flex",
                          "shrink-0",
                          "items-center",
                          "gap-1.5",
                          "rounded-full",
                          "border",
                          "px-2.5",
                          "py-1.5",
                          "text-[10px]",
                          "font-bold",
                          lowStock
                            ? "border-rose-200 bg-rose-50 text-rose-600"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700",
                        ].join(" ")}
                      >

                        <span
                          aria-hidden="true"
                          className={[
                            "h-1.5",
                            "w-1.5",
                            "rounded-full",
                            lowStock
                              ? "bg-rose-500"
                              : "bg-emerald-500",
                            lowStock
                              ? "motion-safe:animate-seller-pulse-soft"
                              : "",
                            "motion-reduce:animate-none",
                          ].join(" ")}
                        />

                        {product.stock} in stock

                      </div>

                    </div>

                  </div>
                );
              }
            )}

          </div>

        </section>


        {/* =================================================
            BOTTOM SPACE
        ================================================= */}

        <div
          aria-hidden="true"
          className="
            h-3

            sm:h-5

            lg:h-8

            2xl:h-10
          "
        />

      </div>

    </section>
  );
};


export default SellerOverview;