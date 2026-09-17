
import React from "react";
import { Link } from "react-router-dom";

import { categories } from "../../data/categories/categories";

// import "../../styles/category/CategoryMenu.css";

const CategoryMenu = () => {
  return (
    <nav className="category-menu">
      {/* All Categories */}
      <Link
        to="/category"
        className="category-menu-all"
      >
        All Categories
      </Link>

      {/* Categories */}
      {categories.map((category) => (
        <Link
          key={category.id}
          to={`/category/${encodeURIComponent(category.id)}`}
          className="category-menu-item"
        >
          {category.name}
        </Link>
      ))}
    </nav>
  );
};

export default CategoryMenu;

