import React from "react";
import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/profile/ProfileSidebar.css";

const menuItems = [
  {
    id: "personal",
    label: "Personal Info",
    description: "Your personal details",
    icon: "bi-person-circle",
  },
  {
    id: "address",
    label: "Address Book",
    description: "Manage your addresses",
    icon: "bi-geo-alt",
  },
  {
    id: "summary",
    label: "Account Summary",
    description: "Your account activity",
    icon: "bi-bar-chart-line",
  },
  {
    id: "security",
    label: "Security",
    description: "Password & security",
    icon: "bi-shield-lock",
  },
];

const ProfileSidebar = ({
  activeTab,
  setActiveTab,
}) => {
  return (
    <aside className="profile-sidebar">

      {/* =================================================
          HEADER
      ================================================= */}

      <div className="profile-sidebar-title">

        <div className="sidebar-title-icon">
          <i className="bi bi-person-gear"></i>
        </div>

        <div className="sidebar-title-text">
          <h3>Account Settings</h3>

          <span>
            Manage your account
          </span>
        </div>

      </div>


      {/* =================================================
          DIVIDER
      ================================================= */}

      <div className="sidebar-divider"></div>


      {/* =================================================
          MENU
      ================================================= */}

      <nav
        className="profile-sidebar-menu"
        aria-label="Profile settings"
      >

        {menuItems.map((item) => {

          const isActive =
            activeTab === item.id;

          return (
            <button
              key={item.id}
              type="button"
              className={`sidebar-item ${
                isActive ? "active" : ""
              }`}
              onClick={() =>
                setActiveTab(item.id)
              }
              aria-current={
                isActive
                  ? "page"
                  : undefined
              }
            >

              {/* ICON */}

              <span className="sidebar-item-icon">
                <i
                  className={`bi ${item.icon}`}
                  aria-hidden="true"
                ></i>
              </span>


              {/* CONTENT */}

              <span className="sidebar-item-content">

                <strong>
                  {item.label}
                </strong>

                <small>
                  {item.description}
                </small>

              </span>


              {/* ARROW */}

              <span className="sidebar-arrow">
                <i
                  className="bi bi-chevron-right"
                  aria-hidden="true"
                ></i>
              </span>

            </button>
          );
        })}

      </nav>


      {/* =================================================
          SPACER
      ================================================= */}

      <div className="sidebar-spacer"></div>


      {/* =================================================
          HELP
      ================================================= */}

      <div className="sidebar-help">

        <div className="sidebar-help-icon">
          <i className="bi bi-headset"></i>
        </div>

        <div className="sidebar-help-content">

          <strong>
            Need Help?
          </strong>

          <span>
            Contact our support team
          </span>

        </div>

        <i className="bi bi-arrow-up-right sidebar-help-arrow"></i>

      </div>

    </aside>
  );
};

export default ProfileSidebar;