import React from "react";
import "../../styles/category/SearchBar.css";

const SearchBar = ({
  searchTerm,
  onSearchChange,
  onClear,
}) => {
  return (
    <div className="category-search">
      <div className="category-search-box">

        <span className="category-search-icon">
          🔍
        </span>

        <input
          type="text"
          value={searchTerm}
          onChange={(e) =>
            onSearchChange(e.target.value)
          }
          placeholder="Search products..."
          aria-label="Search products"
        />

        {searchTerm && (
          <button
            type="button"
            className="category-search-clear"
            onClick={onClear}
            aria-label="Clear search"
          >
            ×
          </button>
        )}

      </div>
    </div>
  );
};

export default SearchBar;