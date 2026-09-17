import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

/*
=====================================================
AUTH CONTEXT
=====================================================
*/

const AuthContext = createContext(null);

/*
=====================================================
STORAGE KEYS
=====================================================
*/

const AUTH_USER_KEY = "user";
const AUTH_LOGIN_KEY = "isLogin";
const AUTH_TOKEN_KEY = "authToken";
const TOKEN_KEY = "token";

const PENDING_LOGIN_KEY = "pendingLogin";
const PENDING_REGISTER_KEY = "pendingRegistration";
const VERIFICATION_TYPE_KEY = "verificationType";

/*
=====================================================
CREATE USER ID
=====================================================
*/

const createUserId = () => {
  return (
    `user_${Date.now()}_` +
    Math.random()
      .toString(36)
      .substring(2, 10)
  );
};

/*
=====================================================
NORMALIZE USER
=====================================================

Keeps the user object consistent everywhere.

IMPORTANT:

Guest checkout information can later be
merged into this profile after registration/login.
*/

const normalizeUser = (userData = {}) => {
  return {
    id:
      userData.id ||
      userData._id ||
      createUserId(),

    name:
      String(
        userData.name || ""
      ).trim(),

    email:
      String(
        userData.email || ""
      )
        .trim()
        .toLowerCase(),

    phone:
      String(
        userData.phone || ""
      )
        .replace(/\D/g, ""),

    /*
    Optional communication information
    */

    whatsapp:
      String(
        userData.whatsapp || ""
      )
        .replace(/\D/g, ""),

    telegramId:
      String(
        userData.telegramId || ""
      ).trim(),

    /*
    Saved addresses

    Example:

    addresses: [
      {
        id: "address_1",
        address: "Main Street",
        apartment: "12A",
        city: "Chennai",
        state: "Tamil Nadu",
        pincode: "600001",
        landmark: "",
        addressType: "home"
      }
    ]
    */

    addresses:
      Array.isArray(
        userData.addresses
      )
        ? userData.addresses
        : [],

    /*
    Default address
    */

    defaultAddressId:
      userData.defaultAddressId ||
      null,

    /*
    Account creation date
    */

    createdAt:
      userData.createdAt ||
      new Date().toISOString(),

    updatedAt:
      new Date().toISOString(),
  };
};

/*
=====================================================
LOAD SAVED USER
=====================================================
*/

const loadSavedUser = () => {
  try {
    const savedUser =
      localStorage.getItem(
        AUTH_USER_KEY
      );

    if (
      !savedUser ||
      savedUser === "undefined" ||
      savedUser === "null"
    ) {
      return null;
    }

    const parsedUser =
      JSON.parse(savedUser);

    /*
    User must have ID and email
    */

    if (
      !parsedUser ||
      !parsedUser.id ||
      !parsedUser.email
    ) {
      return null;
    }

    return normalizeUser(
      parsedUser
    );
  } catch (error) {
    console.error(
      "AuthContext: Failed to load user:",
      error
    );

    return null;
  }
};

/*
=====================================================
SAVE USER
=====================================================
*/

const saveUser = (userData) => {
  try {
    localStorage.setItem(
      AUTH_USER_KEY,
      JSON.stringify(userData)
    );

    localStorage.setItem(
      AUTH_LOGIN_KEY,
      "true"
    );

    return true;
  } catch (error) {
    console.error(
      "AuthContext: Failed to save user:",
      error
    );

    return false;
  }
};

/*
=====================================================
AUTH PROVIDER
=====================================================
*/

export const AuthProvider = ({
  children,
}) => {
  /*
  =====================================================
  USER
  =====================================================
  */

  const [
    user,
    setUser,
  ] = useState(null);

  /*
  =====================================================
  LOADING
  =====================================================
  */

  const [
    isLoading,
    setIsLoading,
  ] = useState(true);

  /*
  =====================================================
  LOAD AUTHENTICATION
  =====================================================
  */

  useEffect(() => {
    const initializeAuth = () => {
      try {
        const savedLogin =
          localStorage.getItem(
            AUTH_LOGIN_KEY
          );

        const savedUser =
          loadSavedUser();

        /*
        ===============================================
        NO USER
        ===============================================
        */

        if (!savedUser) {
          localStorage.removeItem(
            AUTH_LOGIN_KEY
          );

          setUser(null);

          return;
        }

        /*
        ===============================================
        USER EXISTS
        ===============================================
        */

        /*
        Even if isLogin is missing,
        a valid saved user can restore
        the login session.
        */

        if (
          savedLogin !== "true"
        ) {
          localStorage.setItem(
            AUTH_LOGIN_KEY,
            "true"
          );
        }

        setUser(savedUser);
      } catch (error) {
        console.error(
          "AuthContext: Authentication initialization failed:",
          error
        );

        localStorage.removeItem(
          AUTH_USER_KEY
        );

        localStorage.removeItem(
          AUTH_LOGIN_KEY
        );

        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();
  }, []);

  /*
  =====================================================
  LOGIN
  =====================================================

  Called after successful login / OTP verification.

  Example:

  login({
    id,
    name,
    email,
    phone
  });
  */

  const login = (
    userData = {}
  ) => {
    try {
      /*
      ===============================================
      VALIDATE
      ===============================================
      */

      if (!userData) {
        console.error(
          "Login failed: user data is missing."
        );

        return false;
      }

      /*
      ===============================================
      GET EXISTING USER
      ===============================================
      */

      const existingUser =
        loadSavedUser();

      /*
      ===============================================
      NORMALIZE NEW USER
      ===============================================
      */

      const newUser =
        normalizeUser(
          userData
        );

      /*
      ===============================================
      MERGE EXISTING INFORMATION
      ===============================================

      This is important for your requirement.

      If Sam already has:

      name
      email
      phone
      addresses

      and login only returns:

      id
      email

      we DON'T delete the existing information.
      */

      const authenticatedUser = {
        ...(existingUser || {}),
        ...newUser,

        /*
        Keep existing name if login
        does not provide one.
        */

        name:
          newUser.name ||
          existingUser?.name ||
          "",

        /*
        Keep existing phone.
        */

        phone:
          newUser.phone ||
          existingUser?.phone ||
          "",

        /*
        Keep existing WhatsApp.
        */

        whatsapp:
          newUser.whatsapp ||
          existingUser?.whatsapp ||
          "",

        /*
        Keep existing Telegram.
        */

        telegramId:
          newUser.telegramId ||
          existingUser?.telegramId ||
          "",

        /*
        IMPORTANT:
        Never delete saved addresses
        during login.
        */

        addresses:
          newUser.addresses?.length
            ? newUser.addresses
            : existingUser?.addresses ||
              [],

        defaultAddressId:
          newUser.defaultAddressId ||
          existingUser?.defaultAddressId ||
          null,

        createdAt:
          existingUser?.createdAt ||
          newUser.createdAt,

        updatedAt:
          new Date().toISOString(),
      };

      /*
      ===============================================
      REQUIRED VALIDATION
      ===============================================
      */

      if (
        !authenticatedUser.id
      ) {
        console.error(
          "Login failed: user ID is missing."
        );

        return false;
      }

      if (
        !authenticatedUser.email
      ) {
        console.error(
          "Login failed: email is missing."
        );

        return false;
      }

      /*
      ===============================================
      SAVE
      ===============================================
      */

      const saved =
        saveUser(
          authenticatedUser
        );

      if (!saved) {
        return false;
      }

      /*
      ===============================================
      UPDATE REACT STATE
      ===============================================
      */

      setUser(
        authenticatedUser
      );

      return true;
    } catch (error) {
      console.error(
        "AuthContext: Login error:",
        error
      );

      return false;
    }
  };

  /*
  =====================================================
  REGISTER
  =====================================================

  Registration can use the same login mechanism.

  Example:

  register({
    name: "Sam",
    email: "sam@gmail.com",
    phone: "9876543210"
  });

  */

  const register = (
    userData = {}
  ) => {
    try {
      if (!userData) {
        return false;
      }

      /*
      Create a new user ID if
      registration does not have one.
      */

      const registrationData = {
        ...userData,

        id:
          userData.id ||
          userData._id ||
          createUserId(),
      };

      return login(
        registrationData
      );
    } catch (error) {
      console.error(
        "AuthContext: Registration error:",
        error
      );

      return false;
    }
  };

  /*
  =====================================================
  UPDATE USER
  =====================================================

  Used when the user intentionally
  changes profile information.

  Checkout should NOT call this automatically
  unless you specifically want to save changes.
  */

  const updateUser = (
    updates = {}
  ) => {
    try {
      if (!user) {
        return false;
      }

      const updatedUser = {
        ...user,
        ...updates,

        id:
          user.id,

        email:
          updates.email !== undefined
            ? String(
                updates.email
              )
                .trim()
                .toLowerCase()
            : user.email,

        phone:
          updates.phone !== undefined
            ? String(
                updates.phone
              ).replace(/\D/g, "")
            : user.phone,

        updatedAt:
          new Date().toISOString(),
      };

      /*
      Save
      */

      const saved =
        saveUser(
          updatedUser
        );

      if (!saved) {
        return false;
      }

      /*
      React state
      */

      setUser(
        updatedUser
      );

      return true;
    } catch (error) {
      console.error(
        "AuthContext: Update user error:",
        error
      );

      return false;
    }
  };

  /*
  =====================================================
  UPDATE ADDRESS
  =====================================================

  This allows DeliveryAddress.jsx
  to save an address to the logged-in user.
  */

  const addAddress = (
    address
  ) => {
    try {
      if (
        !user ||
        !address
      ) {
        return null;
      }

      const newAddress = {
        ...address,

        id:
          address.id ||
          address._id ||
          `address_${Date.now()}`,

        createdAt:
          address.createdAt ||
          new Date().toISOString(),
      };

      const addresses = [
        ...(user.addresses || []),
        newAddress,
      ];

      const updatedUser = {
        ...user,

        addresses,

        /*
        If this is the first address,
        automatically make it default.
        */

        defaultAddressId:
          user.defaultAddressId ||
          newAddress.id,

        updatedAt:
          new Date().toISOString(),
      };

      const saved =
        saveUser(
          updatedUser
        );

      if (!saved) {
        return null;
      }

      setUser(
        updatedUser
      );

      return newAddress;
    } catch (error) {
      console.error(
        "AuthContext: Add address error:",
        error
      );

      return null;
    }
  };

  /*
  =====================================================
  UPDATE ADDRESS
  =====================================================
  */

  const updateAddress = (
    addressId,
    updates = {}
  ) => {
    try {
      if (
        !user ||
        !addressId
      ) {
        return false;
      }

      const addresses =
        (user.addresses || [])
          .map(
            (address) => {
              if (
                String(
                  address.id
                ) !==
                String(addressId)
              ) {
                return address;
              }

              return {
                ...address,
                ...updates,
                id:
                  address.id,
              };
            }
          );

      const updatedUser = {
        ...user,
        addresses,
        updatedAt:
          new Date().toISOString(),
      };

      const saved =
        saveUser(
          updatedUser
        );

      if (!saved) {
        return false;
      }

      setUser(
        updatedUser
      );

      return true;
    } catch (error) {
      console.error(
        "AuthContext: Update address error:",
        error
      );

      return false;
    }
  };

  /*
  =====================================================
  DELETE ADDRESS
  =====================================================
  */

  const deleteAddress = (
    addressId
  ) => {
    try {
      if (
        !user ||
        !addressId
      ) {
        return false;
      }

      const addresses =
        (user.addresses || [])
          .filter(
            (address) =>
              String(
                address.id
              ) !==
              String(addressId)
          );

      let defaultAddressId =
        user.defaultAddressId;

      /*
      If deleted address was default,
      choose another address.
      */

      if (
        String(
          defaultAddressId
        ) ===
        String(addressId)
      ) {
        defaultAddressId =
          addresses[0]?.id ||
          null;
      }

      const updatedUser = {
        ...user,

        addresses,

        defaultAddressId,

        updatedAt:
          new Date().toISOString(),
      };

      const saved =
        saveUser(
          updatedUser
        );

      if (!saved) {
        return false;
      }

      setUser(
        updatedUser
      );

      return true;
    } catch (error) {
      console.error(
        "AuthContext: Delete address error:",
        error
      );

      return false;
    }
  };

  /*
  =====================================================
  SET DEFAULT ADDRESS
  =====================================================
  */

  const setDefaultAddress = (
    addressId
  ) => {
    try {
      if (
        !user ||
        !addressId
      ) {
        return false;
      }

      const exists =
        (user.addresses || [])
          .some(
            (address) =>
              String(
                address.id
              ) ===
              String(addressId)
          );

      if (!exists) {
        return false;
      }

      const updatedUser = {
        ...user,

        defaultAddressId:
          addressId,

        updatedAt:
          new Date().toISOString(),
      };

      const saved =
        saveUser(
          updatedUser
        );

      if (!saved) {
        return false;
      }

      setUser(
        updatedUser
      );

      return true;
    } catch (error) {
      console.error(
        "AuthContext: Set default address error:",
        error
      );

      return false;
    }
  };

  /*
  =====================================================
  GET DEFAULT ADDRESS
  =====================================================
  */

  const getDefaultAddress = () => {
    if (!user) {
      return null;
    }

    return (
      (user.addresses || [])
        .find(
          (address) =>
            String(
              address.id
            ) ===
            String(
              user.defaultAddressId
            )
        ) ||
      user.addresses?.[0] ||
      null
    );
  };

  /*
  =====================================================
  LOGOUT
  =====================================================
  */

  const logout = () => {
    try {
      /*
      ===============================================
      REMOVE LOGIN SESSION
      ===============================================
      */

      localStorage.removeItem(
        AUTH_LOGIN_KEY
      );

      localStorage.removeItem(
        AUTH_USER_KEY
      );

      /*
      ===============================================
      REMOVE TEMPORARY AUTH DATA
      ===============================================
      */

      localStorage.removeItem(
        PENDING_LOGIN_KEY
      );

      localStorage.removeItem(
        PENDING_REGISTER_KEY
      );

      localStorage.removeItem(
        VERIFICATION_TYPE_KEY
      );

      /*
      ===============================================
      REMOVE TOKENS
      ===============================================
      */

      localStorage.removeItem(
        AUTH_TOKEN_KEY
      );

      localStorage.removeItem(
        TOKEN_KEY
      );

      /*
      ===============================================
      CLEAR REACT STATE
      ===============================================
      */

      setUser(null);
    } catch (error) {
      console.error(
        "AuthContext: Logout error:",
        error
      );

      /*
      Even if localStorage fails,
      force logout in React.
      */

      setUser(null);
    }
  };

  /*
  =====================================================
  IS LOGGED IN
  =====================================================
  */

  const isLoggedIn =
    Boolean(user);

  /*
  =====================================================
  CONTEXT VALUE
  =====================================================
  */

  const contextValue = {
    /*
    User
    */

    user,

    /*
    Authentication
    */

    login,
    register,
    logout,

    isLoggedIn,
    isLoading,

    /*
    Profile
    */

    updateUser,

    /*
    Address management
    */

    addAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
    getDefaultAddress,
  };

  /*
  =====================================================
  PROVIDER
  =====================================================
  */

  return (
    <AuthContext.Provider
      value={contextValue}
    >
      {children}
    </AuthContext.Provider>
  );
};

/*
=====================================================
USE AUTH HOOK
=====================================================
*/

export const useAuth = () => {
  const context =
    useContext(
      AuthContext
    );

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider"
    );
  }

  return context;
};

/*
=====================================================
DEFAULT EXPORT
=====================================================
*/

export default AuthContext;