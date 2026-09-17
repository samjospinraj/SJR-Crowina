

import React from "react";
import { Link } from "react-router-dom";
import logo from "../../../public/images/sjr-crownia.png";

const Logo = () => {
  return (
    <Link to="/" className="logo">
      <img src={logo} alt="SJR CROWNIA" />
      {/* <span>SJR CROWNIA</span> */}
    </Link>
  );
};

export default Logo;



