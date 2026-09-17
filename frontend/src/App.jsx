"use strict";

import React from "react";

import {
  BrowserRouter,
} from "react-router-dom";

/* =========================================================
   GLOBAL CONTEXTS
========================================================= */

import {
  AuthProvider,
} from "./contexts/AuthContext";

import {
  CartProvider,
} from "./contexts/CartContext";

import {
  OrderProvider,
} from "./contexts/OrderContext";

import {
  WalletProvider,
} from "./contexts/WalletContext";

import {
  CoinProvider,
} from "./contexts/CoinContext";

import {
  GiftCardProvider,
} from "./contexts/GiftCardContext";

import {
  NotificationProvider,
} from "./contexts/NotificationContext";

/* =========================================================
   SELLER CONTEXT
========================================================= */

import {
  SellerProvider,
} from "./contexts/seller/SellerContext";

/* =========================================================
   SOCKET CONTEXT
========================================================= */

import {
  SocketProvider,
} from "./contexts/socket/SocketProvider";

/* =========================================================
   ROUTER
========================================================= */

import AppRouter from "./routes/AppRouter";

/* =========================================================
   SJR CROWNIA
   APPLICATION ROOT

   PROVIDER HIERARCHY
   ---------------------------------------------------------

   main.jsx
      │
      └── Redux Provider
             │
             └── App
                    │
                    └── BrowserRouter
                           │
                           └── AuthProvider
                                  │
                                  └── CartProvider
                                         │
                                         └── OrderProvider
                                                │
                                                └── WalletProvider
                                                       │
                                                       └── CoinProvider
                                                              │
                                                              └── GiftCardProvider
                                                                     │
                                                                     └── NotificationProvider
                                                                            │
                                                                            └── SellerProvider
                                                                                   │
                                                                                   └── SocketProvider
                                                                                          │
                                                                                          └── AppRouter


   =========================================================
   REDUX CATEGORY ARCHITECTURE
   =========================================================

   CategoryContext
   CategoryProvider
   ----------------
   NOT USED.

   Category state is handled by Redux Toolkit.

   Redux:
      state.categories


   =========================================================
   SELLER ARCHITECTURE
   =========================================================

   SellerProvider
   --------------
   - Seller authentication
   - Seller information
   - Seller role
   - Seller permissions
   - Admin permissions
   - Seller JWT


   SocketProvider
   --------------
   - Socket.IO connection
   - JWT authentication
   - Automatic seller room joining
   - Category realtime events
   - Seller realtime communication
   - Admin realtime communication
   - Redux dispatch


   =========================================================
   SOCKET ROOM ARCHITECTURE
   =========================================================

   Backend authenticates JWT.

   Backend automatically joins:

      sellers

      seller:${sellerId}

   Admin / Super Admin:

      admins


   Client does NOT manually send:

      seller:join
      admin:join

   This prevents client-controlled room access.


   =========================================================
   REALTIME CATEGORY FLOW
   =========================================================

   Seller A creates category
             │
             ▼
       POST Category API
             │
             ▼
       Backend / MySQL
             │
             ▼
       category:created
             │
             ▼
       io.to("sellers")
             │
       ┌─────┼─────┬─────┐
       ▼     ▼     ▼     ▼
       A     B     C     D
       │     │     │     │
       └─────┼─────┼─────┘
             │
             ▼
        SocketProvider
             │
             ▼
        Redux dispatch
             │
             ▼
       categorySlice
             │
             ▼
          UI update


   =========================================================
   RESULT
   =========================================================

   Seller A creates
      → Seller A sees it
      → Seller B sees it
      → Seller C sees it
      → Seller D sees it


   Seller B creates
      → Seller A sees it
      → Seller B sees it
      → Seller C sees it
      → Seller D sees it


   Seller C updates
      → All authenticated sellers receive update


   Seller D deletes
      → All authenticated sellers receive delete


   No page refresh required.
========================================================= */

const App = () => {
  return (
    <BrowserRouter>

      {/* ===================================================
          GLOBAL AUTHENTICATION
      =================================================== */}

      <AuthProvider>

        {/* =================================================
            CART
        ================================================= */}

        <CartProvider>

          {/* ===============================================
              ORDERS
          =============================================== */}

          <OrderProvider>

            {/* =============================================
                WALLET
            ============================================= */}

            <WalletProvider>

              {/* ===========================================
                  COINS
              =========================================== */}

              <CoinProvider>

                {/* =========================================
                    GIFT CARDS
                ========================================= */}

                <GiftCardProvider>

                  {/* =======================================
                      NOTIFICATIONS
                  ======================================= */}

                  <NotificationProvider>

                    {/* =====================================
                        SELLER
                        -------------------------------------
                        SellerProvider must be above
                        SocketProvider.
                    ===================================== */}

                    <SellerProvider>

                      {/* ===================================
                          SOCKET.IO
                          -----------------------------------
                          SocketProvider is intentionally
                          inside SellerProvider.

                          This allows the socket layer to
                          work with seller authentication.

                          Backend authenticates the JWT
                          and automatically joins the
                          appropriate rooms.
                      =================================== */}

                      <SocketProvider>

                        {/* =================================
                            APPLICATION ROUTER
                        ================================= */}

                        <AppRouter />

                      </SocketProvider>

                    </SellerProvider>

                  </NotificationProvider>

                </GiftCardProvider>

              </CoinProvider>

            </WalletProvider>

          </OrderProvider>

        </CartProvider>

      </AuthProvider>

    </BrowserRouter>
  );
};

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default App;