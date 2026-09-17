
import React from "react";

import TopSellerCard from "./TopSellerCard";

import { topSellers } from "../../data/sellers/topSellers";

const TopSellers = () => {
  return (
    <div className="top-sellers-grid">

      {topSellers.map((seller) => (
        <TopSellerCard
          key={seller.id}
          seller={seller}
        />
      ))}

    </div>
  );
};

export default TopSellers;

