
import React from "react";
import { Link } from "react-router-dom";

const Footer = () => {
  return (
    <footer className="main-footer">

      {/* ================= FOOTER TOP ================= */}
      <div className="footer-container">

        {/* Brand */}
        <div className="footer-column footer-brand">

          <Link to="/" className="footer-logo">
            <img
              src="/logo.png"
              alt="SJR CROWNIA"
            />

            <span>SJR CROWNIA</span>
          </Link>

          <p>
            Your trusted marketplace for quality products
            from trusted sellers.
          </p>

          <div className="footer-socials">
            <a href="#" aria-label="Facebook">f</a>
            <a href="#" aria-label="Instagram">◎</a>
            <a href="#" aria-label="YouTube">▶</a>
            <a href="#" aria-label="Twitter">𝕏</a>
          </div>

        </div>

        {/* Shop */}
        <div className="footer-column">

          <h3>Shop</h3>

          <Link to="/category/food">
            Food
          </Link>

          <Link to="/category/mobile">
            Mobile
          </Link>

          <Link to="/category/electronics">
            Electronics
          </Link>

          <Link to="/category/fashion">
            Fashion
          </Link>

          <Link to="/category/home">
            Home
          </Link>

        </div>

        {/* Customer */}
        <div className="footer-column">

          <h3>Customer Service</h3>

          <Link to="/orders">
            Track Order
          </Link>

          <Link to="/returns">
            Returns
          </Link>

          <Link to="/refunds">
            Refunds
          </Link>

          <Link to="/support">
            Help & Support
          </Link>

          <Link to="/contact">
            Contact Us
          </Link>

        </div>

        {/* Company */}
        <div className="footer-column">

          <h3>Company</h3>

          <Link to="/about">
            About SJR CROWNIA
          </Link>

          <Link to="/sellers">
            Become a Seller
          </Link>

          <Link to="/privacy">
            Privacy Policy
          </Link>

          <Link to="/terms">
            Terms & Conditions
          </Link>

          <Link to="/shipping">
            Shipping Policy
          </Link>

        </div>

        {/* Contact */}
        <div className="footer-column">

          <h3>Contact</h3>

          <p>📍 India</p>

          <p>📞 +91 XXXXX XXXXX</p>

          <p>✉️ support@sjrcrownia.com</p>

          <p>
            Monday - Saturday
            <br />
            9:00 AM - 6:00 PM
          </p>

        </div>

      </div>

      {/* ================= FOOTER BOTTOM ================= */}
      <div className="footer-bottom">

        <div className="footer-bottom-container">

          <p>
            © {new Date().getFullYear()} SJR CROWNIA.
            All rights reserved.
          </p>

          <div className="footer-bottom-links">

            <Link to="/privacy">
              Privacy
            </Link>

            <Link to="/terms">
              Terms
            </Link>

            <Link to="/cookies">
              Cookies
            </Link>

          </div>

        </div>

      </div>

    </footer>
  );
};

export default Footer;

