"use strict";

/* =========================================================
   SJR CROWNIA
   SOCKET PROVIDER

   FILE:
   src/providers/SocketProvider.jsx

   PURPOSE
   ---------------------------------------------------------
   • Connect authenticated seller to Socket.IO
   • Maintain one seller socket connection
   • Handle reconnect
   • Handle seller authentication changes
   • Handle cross-tab token changes
   • Receive real-time category events
   • Receive Sub Category events
   • Receive Sub Sub Category events
   • Dispatch events into Redux Category Slice
   • Resync categories after reconnect
   • Keep existing socket API backward compatible

   CATEGORY SOCKET EVENTS
   ---------------------------------------------------------

   CATEGORY
   • category:created
   • category:updated
   • category:deleted

   SUB CATEGORY
   • subcategory:created
   • subcategory:updated
   • subcategory:deleted

   SUB SUB CATEGORY
   • subsubcategory:created
   • subsubcategory:updated
   • subsubcategory:deleted
========================================================= */


/* =========================================================
   REACT
========================================================= */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";


/* =========================================================
   REDUX
========================================================= */

import { useDispatch } from "react-redux";


/* =========================================================
   SOCKET.IO CLIENT
========================================================= */

import { io } from "socket.io-client";


/* =========================================================
   SELLER CONTEXT
========================================================= */

import SellerContext from "../../contexts/seller/SellerContext";


/* =========================================================
   CATEGORY REDUX
========================================================= */

import {
  fetchCategories,

  socketCategoryCreated,
  socketCategoryUpdated,
  socketCategoryDeleted,
} from "../../redux/seller/categorySlice";


/* =========================================================
   SOCKET CONFIG
========================================================= */

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  "http://localhost:5000";


/* =========================================================
   DEBUG
   ---------------------------------------------------------
   Set false in production if required.
========================================================= */

const SOCKET_DEBUG = true;


/* =========================================================
   LOGGER
========================================================= */

const socketLog = (...args) => {
  if (!SOCKET_DEBUG) return;

  console.log(
    "%c[SJR CROWNIA SOCKET]",
    "color:#d4af37;font-weight:700;",
    ...args
  );
};


const socketSuccess = (...args) => {
  if (!SOCKET_DEBUG) return;

  console.log(
    "%c[SJR CROWNIA SOCKET] ✓",
    "color:#16a34a;font-weight:700;",
    ...args
  );
};


const socketWarn = (...args) => {
  if (!SOCKET_DEBUG) return;

  console.warn(
    "%c[SJR CROWNIA SOCKET] ⚠",
    "color:#d97706;font-weight:700;",
    ...args
  );
};


const socketErrorLog = (...args) => {
  if (!SOCKET_DEBUG) return;

  console.error(
    "%c[SJR CROWNIA SOCKET] ✕",
    "color:#dc2626;font-weight:700;",
    ...args
  );
};


/* =========================================================
   STRICT MODE GUARD
========================================================= */

const CLEANUP_DELAY = 400;


/* =========================================================
   TOKEN STORAGE KEYS
========================================================= */

const TOKEN_KEYS = [
  "sjr_crownia_seller_token",
  "sellerToken",
  "seller_token",
  "token",
];


/* =========================================================
   SAME TAB AUTH EVENT
========================================================= */

const SELLER_AUTH_CHANGED_EVENT =
  "sjr-crownia:seller-auth-changed";


/* =========================================================
   SOCKET CONTEXT
========================================================= */

const SocketContext =
  createContext(null);


/* =========================================================
   GET SELLER TOKEN
========================================================= */

const getSellerToken = () => {

  if (
    typeof window === "undefined"
  ) {
    return null;
  }


  /* -------------------------------------------------------
     LOCAL STORAGE
  ------------------------------------------------------- */

  for (
    const key of TOKEN_KEYS
  ) {

    const token =
      window.localStorage.getItem(
        key
      );


    if (
      typeof token === "string" &&
      token.trim()
    ) {

      return token.trim();
    }
  }


  /* -------------------------------------------------------
     SESSION STORAGE
  ------------------------------------------------------- */

  for (
    const key of TOKEN_KEYS
  ) {

    const token =
      window.sessionStorage.getItem(
        key
      );


    if (
      typeof token === "string" &&
      token.trim()
    ) {

      return token.trim();
    }
  }


  return null;
};


/* =========================================================
   SOCKET PROVIDER
========================================================= */

export const SocketProvider = ({
  children,
}) => {

  const dispatch =
    useDispatch();


  /* =======================================================
     SELLER CONTEXT
  ======================================================= */

  const sellerContext =
    useContext(
      SellerContext
    );


  const sellerContextToken =
    sellerContext?.token ?? null;


  /* =======================================================
     SOCKET REF
  ======================================================= */

  const socketRef =
    useRef(null);


  /* =======================================================
     TOKEN REF
  ======================================================= */

  const tokenRef =
    useRef(null);


  /* =======================================================
     CONNECTION ID
  ======================================================= */

  const connectionIdRef =
    useRef(0);


  /* =======================================================
     STRICT MODE REFS
  ======================================================= */

  const isMountedRef =
    useRef(false);


  const cleanupTimerRef =
    useRef(null);


  /* =======================================================
     STATE
  ======================================================= */

  const [
    connected,
    setConnected,
  ] = useState(false);


  const [
    connecting,
    setConnecting,
  ] = useState(false);


  const [
    error,
    setError,
  ] = useState(null);


  const [
    socketId,
    setSocketId,
  ] = useState(null);


  const [
    socketInstance,
    setSocketInstance,
  ] = useState(null);


  /* =======================================================
     DISCONNECT SOCKET
  ======================================================= */

  const disconnectSocket =
    useCallback(() => {

      connectionIdRef.current += 1;


      const socket =
        socketRef.current;


      socketLog(
        "Disconnect requested."
      );


      if (socket) {

        socketLog(
          "Disconnecting socket:",
          socket.id
        );


        socket.removeAllListeners();


        if (socket.io) {

          socket.io.removeAllListeners(
            "reconnect_attempt"
          );


          socket.io.removeAllListeners(
            "reconnect"
          );


          socket.io.removeAllListeners(
            "reconnect_error"
          );
        }


        socket.disconnect();
      }


      socketRef.current = null;

      tokenRef.current = null;


      setSocketInstance(null);

      setConnected(false);

      setConnecting(false);

      setSocketId(null);

      setError(null);


      socketLog(
        "Socket completely disconnected."
      );

    }, []);


  /* =======================================================
     CONNECT SOCKET
  ======================================================= */

  const connectSocket =
    useCallback(
      (explicitToken) => {

        const token =
          explicitToken ??
          getSellerToken();


        /* ---------------------------------------------------
           NO TOKEN
        --------------------------------------------------- */

        if (!token) {

          socketWarn(
            "No seller token found. Socket will not connect."
          );


          disconnectSocket();


          return null;
        }


        socketLog(
          "Trying to connect...",
          `URL: ${SOCKET_URL}`
        );


        socketLog(
          "Seller token:",
          `${token.slice(0, 10)}...`
        );


        /* ---------------------------------------------------
           REUSE EXISTING SOCKET
        --------------------------------------------------- */

        if (
          socketRef.current &&
          tokenRef.current === token
        ) {

          const existingSocket =
            socketRef.current;


          if (
            existingSocket.connected
          ) {

            socketSuccess(
              "Existing socket is already connected.",
              existingSocket.id
            );


            return existingSocket;
          }


          if (
            existingSocket.active
          ) {

            socketLog(
              "Existing socket is already attempting connection."
            );


            return existingSocket;
          }
        }


        /* ---------------------------------------------------
           REMOVE OLD SOCKET
        --------------------------------------------------- */

        if (
          socketRef.current
        ) {

          socketLog(
            "Removing previous socket before creating new one."
          );


          const oldSocket =
            socketRef.current;


          oldSocket.removeAllListeners();


          if (oldSocket.io) {

            oldSocket.io.removeAllListeners(
              "reconnect_attempt"
            );


            oldSocket.io.removeAllListeners(
              "reconnect"
            );


            oldSocket.io.removeAllListeners(
              "reconnect_error"
            );
          }


          oldSocket.disconnect();


          socketRef.current = null;
        }


        /* ---------------------------------------------------
           NEW CONNECTION ID
        --------------------------------------------------- */

        connectionIdRef.current += 1;


        const connectionId =
          connectionIdRef.current;


        tokenRef.current =
          token;


        setConnecting(true);

        setConnected(false);

        setSocketId(null);

        setError(null);


        /* ===================================================
           CREATE SOCKET
        =================================================== */

        const socket =
          io(
            SOCKET_URL,
            {
              auth: {
                token,
              },

              withCredentials: true,

              transports: [
                "websocket",
                "polling",
              ],

              upgrade: true,

              reconnection: true,

              reconnectionAttempts:
                Infinity,

              reconnectionDelay:
                500,

              reconnectionDelayMax:
                3000,

              randomizationFactor:
                0.5,

              timeout:
                8000,

              autoConnect:
                true,
            }
          );


        socketRef.current =
          socket;


        setSocketInstance(
          socket
        );


        socketLog(
          "Socket instance created.",
          socket
        );


        /* ===================================================
           CONNECT
        =================================================== */

        socket.on(
          "connect",
          () => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            if (
              socketRef.current !==
              socket
            ) {
              return;
            }


            setConnected(true);

            setConnecting(false);

            setError(null);

            setSocketId(
              socket.id || null
            );


            socketSuccess(
              "SOCKET CONNECTED",
              {
                id:
                  socket.id,

                url:
                  SOCKET_URL,

                transport:
                  socket.io
                    .engine
                    ?.transport
                    ?.name,
              }
            );
          }
        );


        /* ===================================================
           DISCONNECT
        =================================================== */

        socket.on(
          "disconnect",
          (reason) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            setConnected(false);

            setSocketId(null);


            socketWarn(
              "SOCKET DISCONNECTED",
              `Reason: ${reason}`
            );


            if (
              reason ===
              "io client disconnect"
            ) {

              setConnecting(false);
            }
          }
        );


        /* ===================================================
           CONNECTION ERROR
        =================================================== */

        socket.on(
          "connect_error",
          (socketError) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            setConnected(false);

            setConnecting(false);

            setSocketId(null);


            const message =
              socketError?.message ||
              "Socket connection failed.";


            setError(message);


            socketErrorLog(
              "SOCKET CONNECTION ERROR",
              message,
              socketError
            );
          }
        );


        /* ===================================================
           SOCKET ERROR
        =================================================== */

        socket.on(
          "error",
          (socketError) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            const message =
              socketError?.message ||
              "Socket server error.";


            setError(message);


            socketErrorLog(
              "SOCKET ERROR",
              message,
              socketError
            );
          }
        );


        /* ===================================================
           RECONNECT ATTEMPT
        =================================================== */

        socket.io.on(
          "reconnect_attempt",
          (attemptNumber) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            setConnecting(true);


            socketLog(
              "RECONNECT ATTEMPT",
              attemptNumber
            );
          }
        );


        /* ===================================================
           RECONNECTED
        =================================================== */

        socket.io.on(
          "reconnect",
          (attemptNumber) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            setConnected(true);

            setConnecting(false);

            setError(null);

            setSocketId(
              socket.id || null
            );


            socketSuccess(
              "SOCKET RECONNECTED",
              {
                id:
                  socket.id,

                attempts:
                  attemptNumber,
              }
            );


            /* -----------------------------------------------
               RESYNC CATEGORIES
            ------------------------------------------------ */

            try {

              socketLog(
                "Resyncing categories after reconnect..."
              );


              dispatch(
                fetchCategories({
                  force: true,
                })
              );

            } catch (
              resyncError
            ) {

              socketErrorLog(
                "Category resync failed.",
                resyncError
              );
            }
          }
        );


        /* ===================================================
           RECONNECT ERROR
        =================================================== */

        socket.io.on(
          "reconnect_error",
          (reconnectError) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            const message =
              reconnectError?.message ||
              "Socket reconnection failed.";


            setError(message);


            socketErrorLog(
              "RECONNECT ERROR",
              message
            );
          }
        );


        /* ===================================================
           SELLER JOINED
        =================================================== */

        socket.on(
          "seller:joined",
          (payload) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            socketSuccess(
              "SELLER ROOM JOINED",
              payload
            );
          }
        );


        /* ===================================================
           CATEGORY CREATED
           ---------------------------------------------------
           Level 0
        =================================================== */

        socket.on(
          "category:created",
          (payload) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            socketSuccess(
              "CATEGORY CREATED EVENT",
              payload
            );


            dispatch(
              socketCategoryCreated(
                payload
              )
            );
          }
        );


        /* ===================================================
           CATEGORY UPDATED
           ---------------------------------------------------
           Level 0
        =================================================== */

        socket.on(
          "category:updated",
          (payload) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            socketSuccess(
              "CATEGORY UPDATED EVENT",
              payload
            );


            dispatch(
              socketCategoryUpdated(
                payload
              )
            );
          }
        );


        /* ===================================================
           CATEGORY DELETED
           ---------------------------------------------------
           Level 0
        =================================================== */

        socket.on(
          "category:deleted",
          (payload) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            socketSuccess(
              "CATEGORY DELETED EVENT",
              payload
            );


            dispatch(
              socketCategoryDeleted(
                payload
              )
            );
          }
        );


        /* ===================================================
           SUBCATEGORY CREATED
           ---------------------------------------------------
           Level 1
        =================================================== */

        socket.on(
          "subcategory:created",
          (payload) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            socketSuccess(
              "SUBCATEGORY CREATED EVENT",
              payload
            );


            /*
             * Same Redux category action is intentionally
             * used here.
             *
             * categorySlice should merge the returned
             * category into:
             *
             * • categories
             * • categoryById
             * • childrenMap[parentId]
             */

            dispatch(
              socketCategoryCreated(
                payload
              )
            );
          }
        );


        /* ===================================================
           SUBCATEGORY UPDATED
           ---------------------------------------------------
           Level 1
        =================================================== */

        socket.on(
          "subcategory:updated",
          (payload) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            socketSuccess(
              "SUBCATEGORY UPDATED EVENT",
              payload
            );


            dispatch(
              socketCategoryUpdated(
                payload
              )
            );
          }
        );


        /* ===================================================
           SUBCATEGORY DELETED
           ---------------------------------------------------
           Level 1
        =================================================== */

        socket.on(
          "subcategory:deleted",
          (payload) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            socketSuccess(
              "SUBCATEGORY DELETED EVENT",
              payload
            );


            dispatch(
              socketCategoryDeleted(
                payload
              )
            );
          }
        );


        /* ===================================================
           SUBSUBCATEGORY CREATED
           ---------------------------------------------------
           Level 2
        =================================================== */

        socket.on(
          "subsubcategory:created",
          (payload) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            socketSuccess(
              "SUBSUBCATEGORY CREATED EVENT",
              payload
            );


            /*
             * Same Redux category action.
             *
             * IMPORTANT:
             *
             * categorySlice must correctly identify
             * parentSubcategoryId before parentCategoryId
             * when building childrenMap.
             */

            dispatch(
              socketCategoryCreated(
                payload
              )
            );
          }
        );


        /* ===================================================
           SUBSUBCATEGORY UPDATED
           ---------------------------------------------------
           Level 2
        =================================================== */

        socket.on(
          "subsubcategory:updated",
          (payload) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            socketSuccess(
              "SUBSUBCATEGORY UPDATED EVENT",
              payload
            );


            dispatch(
              socketCategoryUpdated(
                payload
              )
            );
          }
        );


        /* ===================================================
           SUBSUBCATEGORY DELETED
           ---------------------------------------------------
           Level 2
        =================================================== */

        socket.on(
          "subsubcategory:deleted",
          (payload) => {

            if (
              connectionId !==
              connectionIdRef.current
            ) {
              return;
            }


            socketSuccess(
              "SUBSUBCATEGORY DELETED EVENT",
              payload
            );


            dispatch(
              socketCategoryDeleted(
                payload
              )
            );
          }
        );


        /* ===================================================
           RETURN SOCKET
        =================================================== */

        return socket;
      },
      [
        dispatch,
        disconnectSocket,
      ]
    );


  /* =======================================================
     MOUNT LIFECYCLE
  ======================================================= */

  useEffect(() => {

    isMountedRef.current =
      true;


    socketLog(
      "SocketProvider mounted."
    );


    /* -----------------------------------------------------
       CANCEL PENDING CLEANUP
    ----------------------------------------------------- */

    if (
      cleanupTimerRef.current
    ) {

      clearTimeout(
        cleanupTimerRef.current
      );


      cleanupTimerRef.current =
        null;


      socketLog(
        "Pending socket cleanup cancelled."
      );
    }


    /* -----------------------------------------------------
       FALLBACK CONNECTION
    ----------------------------------------------------- */

    if (
      !sellerContext
    ) {

      socketLog(
        "SellerContext not available. Using storage token."
      );


      connectSocket();
    }


    /* -----------------------------------------------------
       CLEANUP
    ----------------------------------------------------- */

    return () => {

      isMountedRef.current =
        false;


      socketLog(
        "SocketProvider cleanup requested."
      );


      cleanupTimerRef.current =
        setTimeout(
          () => {

            cleanupTimerRef.current =
              null;


            if (
              !isMountedRef.current
            ) {

              socketLog(
                "Real unmount detected. Disconnecting socket."
              );


              disconnectSocket();
            }

          },
          CLEANUP_DELAY
        );
    };

  }, [
    sellerContext,
    connectSocket,
    disconnectSocket,
  ]);


  /* =======================================================
     SELLER CONTEXT TOKEN WATCHER
  ======================================================= */

  useEffect(() => {

    if (
      !sellerContext
    ) {
      return;
    }


    /* -----------------------------------------------------
       SELLER LOGGED IN
    ----------------------------------------------------- */

    if (
      sellerContextToken
    ) {

      socketSuccess(
        "SellerContext token detected. Connecting socket..."
      );


      connectSocket(
        sellerContextToken
      );


      return;
    }


    /* -----------------------------------------------------
       SELLER LOGGED OUT
    ----------------------------------------------------- */

    socketWarn(
      "SellerContext token is empty. Disconnecting socket."
    );


    disconnectSocket();

  }, [
    sellerContextToken,
    sellerContext,
    connectSocket,
    disconnectSocket,
  ]);


  /* =======================================================
     SAME TAB AUTH EVENT
  ======================================================= */

  useEffect(() => {

    if (
      typeof window === "undefined"
    ) {

      return undefined;
    }


    const handleAuthChange =
      () => {

        socketLog(
          "Seller auth changed event received."
        );


        const token =
          getSellerToken();


        if (!token) {

          socketWarn(
            "Auth changed but no token exists."
          );


          disconnectSocket();


          return;
        }


        socketLog(
          "Auth changed. Reconnecting with new token."
        );


        connectSocket(
          token
        );
      };


    window.addEventListener(
      SELLER_AUTH_CHANGED_EVENT,
      handleAuthChange
    );


    return () => {

      window.removeEventListener(
        SELLER_AUTH_CHANGED_EVENT,
        handleAuthChange
      );
    };

  }, [
    connectSocket,
    disconnectSocket,
  ]);


  /* =======================================================
     CROSS TAB TOKEN CHANGE
  ======================================================= */

  useEffect(() => {

    if (
      typeof window === "undefined"
    ) {

      return undefined;
    }


    const handleStorageChange =
      (event) => {

        if (
          event.storageArea !==
          window.localStorage
        ) {
          return;
        }


        if (
          event.key !== null &&
          !TOKEN_KEYS.includes(
            event.key
          )
        ) {
          return;
        }


        socketLog(
          "LocalStorage token change detected.",
          event.key
        );


        const token =
          getSellerToken();


        if (!token) {

          socketWarn(
            "Token removed from storage. Disconnecting."
          );


          disconnectSocket();


          return;
        }


        socketLog(
          "New token detected. Connecting socket."
        );


        connectSocket(
          token
        );
      };


    window.addEventListener(
      "storage",
      handleStorageChange
    );


    return () => {

      window.removeEventListener(
        "storage",
        handleStorageChange
      );
    };

  }, [
    connectSocket,
    disconnectSocket,
  ]);


  /* =======================================================
     MANUAL RECONNECT
  ======================================================= */

  const reconnect =
    useCallback(() => {

      socketLog(
        "Manual reconnect requested."
      );


      disconnectSocket();


      return connectSocket();

    }, [
      connectSocket,
      disconnectSocket,
    ]);


  /* =======================================================
     EMIT
  ======================================================= */

  const emit =
    useCallback(
      (
        eventName,
        payload
      ) => {

        const socket =
          socketRef.current;


        if (
          !socket ||
          !socket.connected
        ) {

          socketWarn(
            "Emit failed. Socket is not connected.",
            eventName
          );


          return false;
        }


        socketLog(
          "EMIT",
          eventName,
          payload
        );


        socket.emit(
          eventName,
          payload
        );


        return true;
      },
      []
    );


  /* =======================================================
     IS CONNECTED
  ======================================================= */

  const isConnected =
    useCallback(
      () =>
        Boolean(
          socketRef.current
            ?.connected
        ),
      []
    );


  /* =======================================================
     GET SOCKET
  ======================================================= */

  const getSocket =
    useCallback(
      () =>
        socketRef.current,
      []
    );


  /* =======================================================
     CONTEXT VALUE
  ======================================================= */

  const contextValue =
    useMemo(
      () => ({
        socket:
          socketInstance,

        connected,

        connecting,

        error,

        socketId,

        connect:
          connectSocket,

        disconnect:
          disconnectSocket,

        reconnect,

        emit,

        isConnected,

        getSocket,
      }),
      [
        socketInstance,
        connected,
        connecting,
        error,
        socketId,
        connectSocket,
        disconnectSocket,
        reconnect,
        emit,
        isConnected,
        getSocket,
      ]
    );


  /* =======================================================
     PROVIDER
  ======================================================= */

  return (
    <SocketContext.Provider
      value={contextValue}
    >
      {children}
    </SocketContext.Provider>
  );
};


/* =========================================================
   USE SOCKET
========================================================= */

export const useSocket = () => {

  const context =
    useContext(
      SocketContext
    );


  if (!context) {

    throw new Error(
      "useSocket must be used inside SocketProvider."
    );
  }


  return context;
};


/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default SocketProvider;