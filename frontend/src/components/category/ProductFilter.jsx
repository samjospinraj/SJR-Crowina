import React from "react";
import "../../styles/category/ProductFilter.css";

const ProductFilter = ({
  filters,
  onFilterChange,
  onReset,
}) => {
  const {
    minPrice,
    maxPrice,
    rating,
    availability,
    sort,
  } = filters;

  return (
    <div className="product-filter">

      {/* PRICE */}
      <div className="filter-group">
        <label>Price</label>

        <div className="price-inputs">
          <input
            type="number"
            placeholder="Min"
            value={minPrice}
            min="0"
            onChange={(e) =>
              onFilterChange("minPrice", e.target.value)
            }
          />

          <span>—</span>

          <input
            type="number"
            placeholder="Max"
            value={maxPrice}
            min="0"
            onChange={(e) =>
              onFilterChange("maxPrice", e.target.value)
            }
          />
        </div>
      </div>

      {/* RATING */}
      <div className="filter-group">
        <label>Rating</label>

        <select
          value={rating}
          onChange={(e) =>
            onFilterChange("rating", e.target.value)
          }
        >
          <option value="">All Ratings</option>
          <option value="4">4★ & above</option>
          <option value="3">3★ & above</option>
          <option value="2">2★ & above</option>
          <option value="1">1★ & above</option>
        </select>
      </div>

      {/* AVAILABILITY */}
      <div className="filter-group">
        <label>Availability</label>

        <select
          value={availability}
          onChange={(e) =>
            onFilterChange(
              "availability",
              e.target.value
            )
          }
        >
          <option value="">All</option>
          <option value="in-stock">In Stock</option>
          <option value="out-of-stock">
            Out of Stock
          </option>
        </select>
      </div>

      {/* SORT */}
      <div className="filter-group">
        <label>Sort By</label>

        <select
          value={sort}
          onChange={(e) =>
            onFilterChange("sort", e.target.value)
          }
        >
          <option value="">Default</option>
          <option value="price-low">
            Price: Low to High
          </option>
          <option value="price-high">
            Price: High to Low
          </option>
          <option value="rating-high">
            Rating: High to Low
          </option>
          <option value="name-az">
            Name: A-Z
          </option>
        </select>
      </div>

      {/* RESET */}
      <button
        type="button"
        className="reset-filter-btn"
        onClick={onReset}
      >
        Reset Filters
      </button>

    </div>
  );
};

export default ProductFilter;