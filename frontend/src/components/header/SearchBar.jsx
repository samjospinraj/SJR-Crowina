
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

const Search = () => {
  const [searchText, setSearchText] = useState("");
  const navigate = useNavigate();

  const handleSearch = (event) => {
    event.preventDefault();

    const value = searchText.trim();

    if (!value) return;

    navigate(`/search?q=${encodeURIComponent(value)}`);
  };

  return (
    <form
      className="header-search"
      onSubmit={handleSearch}
    >
      <input
        type="text"
        placeholder="Search products, brands and sellers..."
        value={searchText}
        onChange={(event) =>
          setSearchText(event.target.value)
        }
      />

      <button type="submit" aria-label="Search">
        🔍
      </button>
    </form>
  );
};

export default Search;
