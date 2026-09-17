import React from "react";
import "../../styles/category/Subcategory.css";

const Subcategory = ({
  subcategories = [],
  selectedSubcategory,
  onSubcategoryChange,
}) => {
  return (
    <div className="subcategory-wrapper">
      <div className="subcategory-list">

        <button
          type="button"
          className={`subcategory-btn ${
            selectedSubcategory === "" ? "active" : ""
          }`}
          onClick={() => onSubcategoryChange("")}
        >
          All
        </button>

        {subcategories.map((subcategory) => (
          <button
            type="button"
            key={subcategory}
            className={`subcategory-btn ${
              selectedSubcategory === subcategory ? "active" : ""
            }`}
            onClick={() =>
              onSubcategoryChange(subcategory)
            }
          >
            {subcategory}
          </button>
        ))}

      </div>
    </div>
  );
};

export default Subcategory;