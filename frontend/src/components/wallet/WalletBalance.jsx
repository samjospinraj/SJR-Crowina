import React from "react";
import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/wallet/WalletBalance.css";

const WalletBalance = ({ balance = 0, updatedAt = null }) => {
  const formattedBalance = Number(balance || 0).toFixed(2);

  return (
    <div className="wallet-balance-card">
      <div className="wallet-balance-top">
        <div>
          <p className="wallet-label">Available Balance</p>
          <h1 className="wallet-amount">₹{formattedBalance}</h1>
        </div>

        <div className="wallet-icon">
          <i className="bi bi-wallet2"></i>
        </div>
      </div>

      <div className="wallet-divider"></div>

      <div className="wallet-footer">
        <span className="wallet-status">
          <i className="bi bi-check-circle-fill"></i>
          Active Wallet
        </span>

        <span className="wallet-time">
          {updatedAt ? updatedAt : "Updated just now"}
        </span>
      </div>
    </div>
  );
};

export default WalletBalance;