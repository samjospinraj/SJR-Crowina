const categoryData = [
  {
    id: "food",
    name: "Food",
    image: "https://picsum.photos/seed/food/400/300",
    description: "Food and beverages",
    subcategories: [
      {
        id: "milk",
        name: "Milk",
        image: "https://picsum.photos/seed/food-milk/400/300",
        description: "Fresh milk products",
        subSubcategories: [],
      },
      {
        id: "snacks",
        name: "Snacks",
        image: "https://picsum.photos/seed/food-snacks/400/300",
        description: "Snacks and packaged foods",
        subSubcategories: [],
      },
    ],
  },

  {
    id: "electronics",
    name: "Electronics",
    image: "https://picsum.photos/seed/electronics/400/300",
    description:
      "Electronic products including mobiles, computers, accessories and other electronic devices.",
    subcategories: [
      {
        id: "mobiles",
        name: "Mobiles",
        image: "https://picsum.photos/seed/electronics-mobiles/400/300",
        description:
          "Mobile phones, smartphones, tablets and related communication devices.",
        subSubcategories: [
          {
            id: "smartphones",
            name: "Smartphones",
            image:
              "https://picsum.photos/seed/electronics-mobiles-smartphones/400/300",
            description:
              "Android and iOS smartphones from different brands and manufacturers.",
          },
          {
            id: "feature-phones",
            name: "Feature Phones",
            image:
              "https://picsum.photos/seed/electronics-mobiles-feature-phones/400/300",
            description: "Basic mobile phones and feature phones.",
          },
        ],
      },
      {
        id: "laptops",
        name: "Laptops",
        image: "https://picsum.photos/seed/electronics-laptops/400/300",
        description: "Laptop computers",
        subSubcategories: [],
      },
      {
        id: "tablets",
        name: "Tablets",
        image: "https://picsum.photos/seed/electronics-tablets/400/300",
        description: "Tablet computers",
        subSubcategories: [],
      },
    ],
  },

  {
    id: "clothing",
    name: "Clothing",
    image: "https://picsum.photos/seed/clothing/400/300",
    description: "Fashion and clothing",
    subcategories: [],
  },

  {
    id: "beauty",
    name: "Beauty",
    image: "https://picsum.photos/seed/beauty/400/300",
    description: "Beauty products",
    subcategories: [],
  },

  {
    id: "furniture",
    name: "Furniture",
    image: "https://picsum.photos/seed/furniture/400/300",
    description: "Home furniture",
    subcategories: [],
  },

  {
    id: "grocery",
    name: "Grocery",
    image: "https://picsum.photos/seed/grocery/400/300",
    description: "Daily grocery products",
    subcategories: [],
  },

  {
    id: "sports",
    name: "Sports",
    image: "https://picsum.photos/seed/sports/400/300",
    description: "Sports products",
    subcategories: [],
  },

  {
    id: "automobile",
    name: "Automobile",
    image: "https://picsum.photos/seed/automobile/400/300",
    description: "Automobile products",
    subcategories: [],
  },

  {
    id: "jewellery",
    name: "Jewellery",
    image: "https://picsum.photos/seed/jewellery/400/300",
    description: "Jewellery products",
    subcategories: [],
  },

  {
    id: "books",
    name: "Books",
    image: "https://picsum.photos/seed/books/400/300",
    description: "Books and literature",
    subcategories: [
      {
        id: "fiction",
        name: "Fiction",
        image: "https://picsum.photos/seed/books-fiction/400/300",
        description: "Fictional stories and novels",
        subSubcategories: [
          {
            id: "mystery",
            name: "Mystery",
            image:
              "https://picsum.photos/seed/books-fiction-mystery/400/300",
            description: "Mystery and detective novels",
          },
          {
            id: "romance",
            name: "Romance",
            image:
              "https://picsum.photos/seed/books-fiction-romance/400/300",
            description: "Romantic novels",
          },
          {
            id: "scifi",
            name: "Science Fiction",
            image:
              "https://picsum.photos/seed/books-fiction-scifi/400/300",
            description: "Sci-fi and fantasy books",
          },
        ],
      },
      {
        id: "nonfiction",
        name: "Non-Fiction",
        image: "https://picsum.photos/seed/books-nonfiction/400/300",
        description: "Educational and factual books",
        subSubcategories: [
          {
            id: "biography",
            name: "Biography",
            image:
              "https://picsum.photos/seed/books-nonfiction-biography/400/300",
            description: "Biographies and memoirs",
          },
          {
            id: "selfhelp",
            name: "Self-Help",
            image:
              "https://picsum.photos/seed/books-nonfiction-selfhelp/400/300",
            description: "Personal development books",
          },
        ],
      },
      {
        id: "childrens",
        name: "Children's Books",
        image: "https://picsum.photos/seed/books-childrens/400/300",
        description: "Books for children",
        subSubcategories: [],
      },
    ],
  },

  {
    id: "toys",
    name: "Toys & Games",
    image: "https://picsum.photos/seed/toys/400/300",
    description: "Toys and games for all ages",
    subcategories: [
      {
        id: "action-figures",
        name: "Action Figures",
        image: "https://picsum.photos/seed/toys-action-figures/400/300",
        description: "Collectible action figures",
        subSubcategories: [],
      },
      {
        id: "board-games",
        name: "Board Games",
        image: "https://picsum.photos/seed/toys-board-games/400/300",
        description: "Board games and puzzles",
        subSubcategories: [
          {
            id: "strategy",
            name: "Strategy Games",
            image:
              "https://picsum.photos/seed/toys-board-games-strategy/400/300",
            description: "Strategic board games",
          },
          {
            id: "puzzles",
            name: "Puzzles",
            image:
              "https://picsum.photos/seed/toys-board-games-puzzles/400/300",
            description: "Jigsaw and brain teasers",
          },
        ],
      },
      {
        id: "outdoor-toys",
        name: "Outdoor Toys",
        image: "https://picsum.photos/seed/toys-outdoor/400/300",
        description: "Toys for outdoor play",
        subSubcategories: [],
      },
    ],
  },

  {
    id: "health",
    name: "Health & Personal Care",
    image: "https://picsum.photos/seed/health/400/300",
    description: "Health and personal care products",
    subcategories: [
      {
        id: "skincare",
        name: "Skincare",
        image: "https://picsum.photos/seed/health-skincare/400/300",
        description: "Skincare products and treatments",
        subSubcategories: [],
      },
      {
        id: "vitamins",
        name: "Vitamins & Supplements",
        image: "https://picsum.photos/seed/health-vitamins/400/300",
        description: "Vitamins and dietary supplements",
        subSubcategories: [],
      },
      {
        id: "medical-supplies",
        name: "Medical Supplies",
        image: "https://picsum.photos/seed/health-medical/400/300",
        description: "Basic medical supplies",
        subSubcategories: [],
      },
    ],
  },

  {
    id: "pet-supplies",
    name: "Pet Supplies",
    image: "https://picsum.photos/seed/pets/400/300",
    description: "Products for pets",
    subcategories: [
      {
        id: "dog-supplies",
        name: "Dog Supplies",
        image: "https://picsum.photos/seed/pets-dog/400/300",
        description: "Food and accessories for dogs",
        subSubcategories: [
          {
            id: "dog-food",
            name: "Dog Food",
            image: "https://picsum.photos/seed/pets-dog-food/400/300",
            description: "Food for dogs",
          },
          {
            id: "dog-toys",
            name: "Dog Toys",
            image: "https://picsum.photos/seed/pets-dog-toys/400/300",
            description: "Toys for dogs",
          },
        ],
      },
      {
        id: "cat-supplies",
        name: "Cat Supplies",
        image: "https://picsum.photos/seed/pets-cat/400/300",
        description: "Food and accessories for cats",
        subSubcategories: [],
      },
      {
        id: "fish-supplies",
        name: "Fish Supplies",
        image: "https://picsum.photos/seed/pets-fish/400/300",
        description: "Aquarium and fish care",
        subSubcategories: [],
      },
    ],
  },

  {
    id: "office-supplies",
    name: "Office Supplies",
    image: "https://picsum.photos/seed/office/400/300",
    description: "Office and stationery products",
    subcategories: [
      {
        id: "stationery",
        name: "Stationery",
        image: "https://picsum.photos/seed/office-stationery/400/300",
        description: "Pens, paper, and writing materials",
        subSubcategories: [],
      },
      {
        id: "desks",
        name: "Desks & Furniture",
        image: "https://picsum.photos/seed/office-desks/400/300",
        description: "Desks and office furniture",
        subSubcategories: [],
      },
      {
        id: "office-electronics",
        name: "Office Electronics",
        image: "https://picsum.photos/seed/office-electronics/400/300",
        description: "Printers, shredders, etc.",
        subSubcategories: [],
      },
    ],
  },

  {
    id: "garden",
    name: "Garden & Outdoors",
    image: "https://picsum.photos/seed/garden/400/300",
    description: "Garden and outdoor living",
    subcategories: [
      {
        id: "plants",
        name: "Plants & Seeds",
        image: "https://picsum.photos/seed/garden-plants/400/300",
        description: "Plants, seeds, and gardening",
        subSubcategories: [],
      },
      {
        id: "tools",
        name: "Garden Tools",
        image: "https://picsum.photos/seed/garden-tools/400/300",
        description: "Tools for gardening",
        subSubcategories: [],
      },
      {
        id: "outdoor-furniture",
        name: "Outdoor Furniture",
        image: "https://picsum.photos/seed/garden-furniture/400/300",
        description: "Patio and garden furniture",
        subSubcategories: [],
      },
    ],
  },

  {
    id: "musical-instruments",
    name: "Musical Instruments",
    image: "https://picsum.photos/seed/music/400/300",
    description: "Instruments and musical accessories",
    subcategories: [
      {
        id: "guitars",
        name: "Guitars",
        image: "https://picsum.photos/seed/music-guitars/400/300",
        description: "Acoustic and electric guitars",
        subSubcategories: [],
      },
      {
        id: "keyboards",
        name: "Keyboards & Pianos",
        image: "https://picsum.photos/seed/music-keyboards/400/300",
        description: "Keyboards and digital pianos",
        subSubcategories: [],
      },
      {
        id: "drums",
        name: "Drums & Percussion",
        image: "https://picsum.photos/seed/music-drums/400/300",
        description: "Drums and percussion instruments",
        subSubcategories: [],
      },
    ],
  },

  {
    id: "arts-crafts",
    name: "Arts & Crafts",
    image: "https://picsum.photos/seed/arts/400/300",
    description: "Art and craft supplies",
    subcategories: [
      {
        id: "painting",
        name: "Painting",
        image: "https://picsum.photos/seed/arts-painting/400/300",
        description: "Paints, brushes, and canvases",
        subSubcategories: [],
      },
      {
        id: "drawing",
        name: "Drawing",
        image: "https://picsum.photos/seed/arts-drawing/400/300",
        description: "Sketching and drawing supplies",
        subSubcategories: [],
      },
      {
        id: "beading",
        name: "Beading & Jewelry Making",
        image: "https://picsum.photos/seed/arts-beading/400/300",
        description: "Beads and jewelry making kits",
        subSubcategories: [],
      },
    ],
  },
];

export default categoryData;