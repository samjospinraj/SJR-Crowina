
import React from "react";
import { Link } from "react-router-dom";

const UserMenu = () => {
  const isLoggedIn = false;

  if (!isLoggedIn) {
    return (
      <Link
        to="/login"
        className="login-button"
      >
        👤 Login
      </Link>
    );
  }

  return (
    <div className="user-menu">

      <button className="user-menu-button">
        👤 My Account
      </button>

      <div className="user-dropdown">

        <Link to="/dashboard">
          Dashboard
        </Link>

        <Link to="/profile">
          Profile
        </Link>

        <Link to="/orders">
          Orders
        </Link>

        <Link to="/wishlist">
          Wishlist
        </Link>

        <Link to="/settings">
          Settings
        </Link>

        <button>
          Logout
        </button>

      </div>

    </div>
  );
};

export default UserMenu;

