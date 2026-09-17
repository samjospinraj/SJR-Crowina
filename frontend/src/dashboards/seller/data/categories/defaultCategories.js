/* =========================================================
   DEFAULT SELLER CATEGORIES
   Category → Subcategory → Sub-Subcategory
========================================================= */

export const defaultCategories = [
  {
    id: "electronics",
    name: "Electronics",
    description:
      "Electronic products including mobiles, computers, accessories and other electronic devices.",
    image: "",
    isActive: true,

    subcategories: [
      {
        id: "mobiles",
        name: "Mobiles",
        description:
          "Mobile phones, smartphones, tablets and related mobile communication devices.",
        image: "",
        isActive: true,

        subSubcategories: [
          {
            id: "smartphones",
            name: "Smartphones",
            description:
              "Smartphones with Android and iOS operating systems from different brands and manufacturers.",
            image: "",
            isActive: true,
          },
          {
            id: "feature-phones",
            name: "Feature Phones",
            description:
              "Basic mobile phones designed for calling, messaging and essential functions.",
            image: "",
            isActive: true,
          },
          {
            id: "tablets",
            name: "Tablets",
            description:
              "Portable touchscreen devices for entertainment, communication and productivity.",
            image: "",
            isActive: true,
          },
        ],
      },

      {
        id: "computers",
        name: "Computers",
        description:
          "Desktop computers, laptops and related computing devices.",
        image: "",
        isActive: true,

        subSubcategories: [
          {
            id: "laptops",
            name: "Laptops",
            description:
              "Portable computers for personal, professional and educational use.",
            image: "",
            isActive: true,
          },
          {
            id: "desktops",
            name: "Desktops",
            description:
              "Desktop computers for home, office, gaming and professional use.",
            image: "",
            isActive: true,
          },
          {
            id: "monitors",
            name: "Monitors",
            description:
              "Computer displays for work, entertainment, gaming and professional applications.",
            image: "",
            isActive: true,
          },
        ],
      },

      {
        id: "electronics-accessories",
        name: "Electronics Accessories",
        description:
          "Accessories and supporting products for electronic devices.",
        image: "",
        isActive: true,

        subSubcategories: [
          {
            id: "chargers",
            name: "Chargers",
            description:
              "Power adapters, charging cables and charging accessories.",
            image: "",
            isActive: true,
          },
          {
            id: "power-banks",
            name: "Power Banks",
            description:
              "Portable battery devices for charging electronic products.",
            image: "",
            isActive: true,
          },
          {
            id: "cables",
            name: "Cables",
            description:
              "USB, HDMI, Type-C and other electronic connection cables.",
            image: "",
            isActive: true,
          },
        ],
      },
    ],
  },

  /* =========================================================
     FOOD
  ========================================================= */

  {
    id: "food",
    name: "Food",
    description:
      "Fresh, packaged and ready-to-eat food products.",
    image: "",
    isActive: true,

    subcategories: [
      {
        id: "dairy",
        name: "Dairy",
        description:
          "Fresh dairy products including milk, curd, cheese, butter and cream.",
        image: "",
        isActive: true,

        subSubcategories: [
          {
            id: "milk",
            name: "Milk",
            description:
              "Fresh milk products from different brands and sources.",
            image: "",
            isActive: true,
          },
          {
            id: "curd",
            name: "Curd",
            description:
              "Fresh curd and yogurt products.",
            image: "",
            isActive: true,
          },
          {
            id: "cheese",
            name: "Cheese",
            description:
              "Different varieties of cheese and cheese products.",
            image: "",
            isActive: true,
          },
          {
            id: "butter",
            name: "Butter",
            description:
              "Fresh butter products for cooking and food preparation.",
            image: "",
            isActive: true,
          },
        ],
      },

      {
        id: "fruits",
        name: "Fruits",
        description:
          "Fresh fruits and seasonal fruit products.",
        image: "",
        isActive: true,

        subSubcategories: [
          {
            id: "fresh-fruits",
            name: "Fresh Fruits",
            description:
              "Fresh fruits sourced for everyday consumption.",
            image: "",
            isActive: true,
          },
          {
            id: "dry-fruits",
            name: "Dry Fruits",
            description:
              "Nuts, dried fruits and healthy snack products.",
            image: "",
            isActive: true,
          },
        ],
      },

      {
        id: "vegetables",
        name: "Vegetables",
        description:
          "Fresh vegetables and cooking ingredients.",
        image: "",
        isActive: true,

        subSubcategories: [
          {
            id: "leafy-vegetables",
            name: "Leafy Vegetables",
            description:
              "Fresh leafy greens and vegetables.",
            image: "",
            isActive: true,
          },
          {
            id: "root-vegetables",
            name: "Root Vegetables",
            description:
              "Potatoes, carrots, onions and other root vegetables.",
            image: "",
            isActive: true,
          },
        ],
      },

      {
        id: "snacks",
        name: "Snacks",
        description:
          "Packaged snacks, biscuits and ready-to-eat products.",
        image: "",
        isActive: true,

        subSubcategories: [
          {
            id: "biscuits",
            name: "Biscuits",
            description:
              "Sweet, salty and cream biscuits.",
            image: "",
            isActive: true,
          },
          {
            id: "chips",
            name: "Chips",
            description:
              "Potato chips and other packaged snack products.",
            image: "",
            isActive: true,
          },
        ],
      },
    ],
  },

  /* =========================================================
     FASHION
  ========================================================= */

  {
    id: "fashion",
    name: "Fashion",
    description:
      "Clothing, footwear, accessories and fashion products.",
    image: "",
    isActive: true,

    subcategories: [
      {
        id: "mens-fashion",
        name: "Men's Fashion",
        description:
          "Clothing and fashion products for men.",
        image: "",
        isActive: true,

        subSubcategories: [
          {
            id: "mens-shirts",
            name: "Shirts",
            description:
              "Formal, casual and party shirts for men.",
            image: "",
            isActive: true,
          },
          {
            id: "mens-tshirts",
            name: "T-Shirts",
            description:
              "Casual and printed T-shirts for men.",
            image: "",
            isActive: true,
          },
          {
            id: "mens-trousers",
            name: "Trousers",
            description:
              "Formal and casual trousers for men.",
            image: "",
            isActive: true,
          },
        ],
      },

      {
        id: "womens-fashion",
        name: "Women's Fashion",
        description:
          "Clothing and fashion products for women.",
        image: "",
        isActive: true,

        subSubcategories: [
          {
            id: "womens-dresses",
            name: "Dresses",
            description:
              "Casual, formal and party dresses for women.",
            image: "",
            isActive: true,
          },
          {
            id: "sarees",
            name: "Sarees",
            description:
              "Traditional and designer sarees.",
            image: "",
            isActive: true,
          },
          {
            id: "womens-tops",
            name: "Tops",
            description:
              "Casual and fashionable tops for women.",
            image: "",
            isActive: true,
          },
        ],
      },

      {
        id: "footwear",
        name: "Footwear",
        description:
          "Shoes, sandals, slippers and other footwear.",
        image: "",
        isActive: true,

        subSubcategories: [
          {
            id: "shoes",
            name: "Shoes",
            description:
              "Casual, formal, sports and lifestyle shoes.",
            image: "",
            isActive: true,
          },
          {
            id: "sandals",
            name: "Sandals",
            description:
              "Comfortable sandals for everyday use.",
            image: "",
            isActive: true,
          },
        ],
      },
    ],
  },

  /* =========================================================
     GROCERY
  ========================================================= */

  {
    id: "grocery",
    name: "Grocery",
    description:
      "Daily household grocery and essential products.",
    image: "",
    isActive: true,

    subcategories: [
      {
        id: "staples",
        name: "Staples",
        description:
          "Rice, flour, pulses and other essential food staples.",
        image: "",
        isActive: true,

        subSubcategories: [
          {
            id: "rice",
            name: "Rice",
            description:
              "Different varieties of rice for everyday cooking.",
            image: "",
            isActive: true,
          },
          {
            id: "flour",
            name: "Flour",
            description:
              "Wheat flour, rice flour and other cooking flours.",
            image: "",
            isActive: true,
          },
          {
            id: "pulses",
            name: "Pulses",
            description:
              "Dal, lentils and other pulse products.",
            image: "",
            isActive: true,
          },
        ],
      },

      {
        id: "beverages",
        name: "Beverages",
        description:
          "Tea, coffee, juices and other beverages.",
        image: "",
        isActive: true,

        subSubcategories: [
          {
            id: "tea",
            name: "Tea",
            description:
              "Tea leaves, tea bags and flavored tea products.",
            image: "",
            isActive: true,
          },
          {
            id: "coffee",
            name: "Coffee",
            description:
              "Instant coffee, filter coffee and coffee products.",
            image: "",
            isActive: true,
          },
          {
            id: "juices",
            name: "Juices",
            description:
              "Fruit juices and packaged juice products.",
            image: "",
            isActive: true,
          },
        ],
      },
    ],
  },

  /* =========================================================
     HOME
  ========================================================= */

  {
    id: "home",
    name: "Home",
    description:
      "Home improvement, kitchen and household products.",
    image: "",
    isActive: true,

    subcategories: [
      {
        id: "kitchen",
        name: "Kitchen",
        description:
          "Kitchen appliances, utensils and accessories.",
        image: "",
        isActive: true,

        subSubcategories: [
          {
            id: "cookware",
            name: "Cookware",
            description:
              "Pots, pans and cooking utensils.",
            image: "",
            isActive: true,
          },
          {
            id: "kitchen-tools",
            name: "Kitchen Tools",
            description:
              "Useful tools and accessories for the kitchen.",
            image: "",
            isActive: true,
          },
        ],
      },

      {
        id: "home-decor",
        name: "Home Decor",
        description:
          "Decorative products for homes and living spaces.",
        image: "",
        isActive: true,

        subSubcategories: [
          {
            id: "wall-decor",
            name: "Wall Decor",
            description:
              "Wall art, clocks, frames and decorative items.",
            image: "",
            isActive: true,
          },
          {
            id: "lighting",
            name: "Lighting",
            description:
              "Decorative and functional lighting products.",
            image: "",
            isActive: true,
          },
        ],
      },
    ],
  },
];

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default defaultCategories;