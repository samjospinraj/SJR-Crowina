
import React from "react";
import { Link } from "react-router-dom";

const NotificationIcon = () => {
  return (
    <Link
      to="/notifications"
      className="header-action"
      aria-label="Notifications"
    >
      <span className="header-action-icon">🔔</span>

      <span className="header-action-label">
        Notifications
      </span>

      <span className="header-action-count">
        0
      </span>
    </Link>
  );
};

export default NotificationIcon;
