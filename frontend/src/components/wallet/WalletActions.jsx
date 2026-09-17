import React from "react";
import "../../styles/wallet/WalletActions.css";
import "bootstrap-icons/font/bootstrap-icons.css";

const WalletActions = () => {
  const handleComingSoon = (action) => {
    alert(`${action} feature coming soon`);
  };

  return (
    <div className="wallet-actions">

      <button
        className="wallet-action-btn"
        onClick={() => handleComingSoon("Add Money")}
      >
        <i className="bi bi-plus-circle-fill"></i>
        <span>Add Money</span>
      </button>

      <button
        className="wallet-action-btn"
        onClick={() => handleComingSoon("Withdraw")}
      >
        <i className="bi bi-cash-stack"></i>
        <span>Withdraw</span>
      </button>

      <button
        className="wallet-action-btn"
        onClick={() => handleComingSoon("Transfer")}
      >
        <i className="bi bi-arrow-left-right"></i>
        <span>Transfer</span>
      </button>

    </div>
  );
};

export default WalletActions;