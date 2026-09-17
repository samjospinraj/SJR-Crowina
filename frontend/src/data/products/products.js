// ============================================================
// SJR CROWNIA - PRODUCTS DATA
// ============================================================

export const products = [

    // ============================================================
    // PRODUCT 001 - PREMIUM FRESH MILK
    // ============================================================

    {
        id: "fresh-whole-milk",
        name: "Premium Fresh Milk",

        price: 60,
        oldPrice: 70,

        image: "https://images.unsplash.com/photo-1563636619-e9143da7973b?w=400",

        images: [
            "https://images.unsplash.com/photo-1563636619-e9143da7973b?w=400",
            "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400",
            "https://images.unsplash.com/photo-1578825243318-c5bea27076b8?w=400",
        ],

        video: {
            url: "/images/products/milk/fresh-milk-video.mp4",
            thumbnail:
                "https://images.unsplash.com/photo-1563636619-e9143da7973b?w=400",
            title: "Premium Fresh Milk",
        },

        category: "Milk",
        subcategory: "Fresh Milk",

        rating: 4.8,
        reviewCount: 156,

        seller: "SJR Dairy Farm",
        badge: "Fresh",

        // Maximum stock
        stack: 50,

        manufacturingDate: "August 12, 2026",
        bestBefore: "August 14, 2026",

        description:
            "Pure and fresh cow milk collected from trusted dairy farms. Rich in nutrients and perfect for everyday use.",

        ingredients: [
            "Fresh Cow Milk",
        ],

        benefits: [
            "100% Fresh Cow Milk",
            "Rich in Calcium",
            "No Added Preservatives",
            "Daily Fresh Collection",
            "High Quality Product",
        ],

        usage: [
            "Keep refrigerated.",
            "Boil before consumption if required.",
            "Consume within the recommended period.",
        ],

        usageSteps: [
            "Keep refrigerated.",
            "Boil before consumption if required.",
            "Consume within the recommended period.",
        ],

        variants: [
            {
                name: "500ml",
                price: 30,
                stack: 50,
            },
            {
                name: "1L",
                price: 60,
                stack: 40,
            },
            {
                name: "2L",
                price: 115,
                stack: 25,
            },
            {
                name: "5L",
                price: 280,
                stack: 10,
            },
        ],

        nutrition: {
            servingSize: "100ml",
            energy: "61 kcal",
            protein: "3.2g",
            carbohydrates: "4.8g",
            totalFat: "3.3g",
            saturatedFat: "2.0g",
            transFat: "0g",
            cholesterol: "10mg",
            calcium: "120mg",
            sodium: "43mg",
            potassium: "150mg",
            vitaminA: "46µg",
            vitaminD: "0.5µg",
        },

        sellerInfo: {
            name: "SJR Dairy Farm",
            rating: 4.8,
            totalProducts: 35,
            location: "Kerala, India",
            verified: true,
            responseRate: "98%",
            responseTime: "Within 1 hour",
        },

        shipping: {
            freeShipping: true,
            delivery: "Same Day Delivery",
            earliestDelivery: "Today",
            maximumDelivery: "Tomorrow",
            returnPolicy:
                "No return for fresh dairy products",
            shippingFrom: "Kerala, India",
        },

        reviews: [
            {
                id: 1,
                userName: "Arun Kumar",
                userImage: "",
                rating: 5,
                title: "Excellent product",
                comment:
                    "Very good quality and fast delivery.",
                verified: true,
                date: "August 8, 2026",
            },
            {
                id: 2,
                userName: "Priya",
                userImage: "",
                rating: 4,
                title: "Good quality",
                comment:
                    "Product quality is good. I will buy again.",
                verified: true,
                date: "August 5, 2026",
            },
        ],
    },

    // ============================================================
    // PRODUCT 002 - FULL CREAM MILK
    // ============================================================

    {
        id: "full-cream-milk",
        name: "Full Cream Milk",

        price: 70,
        oldPrice: 80,

        image:
            "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400",

        images: [
            "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400",
            "https://images.unsplash.com/photo-1563636619-e9143da7973b?w=400",
        ],

        video: null,

        category: "Milk",
        subcategory: "Full Cream Milk",

        rating: 4.7,
        reviewCount: 124,

        seller: "SJR Dairy Farm",
        badge: "Popular",

        stack: 35,

        manufacturingDate: "August 12, 2026",
        bestBefore: "August 14, 2026",

        description:
            "Rich and creamy full cream milk with a delicious taste and high nutritional value.",

        ingredients: [
            "Fresh Cow Milk",
        ],

        benefits: [
            "Rich and Creamy",
            "High Calcium",
            "Freshly Packed",
            "No Added Preservatives",
        ],

        usage: [
            "Keep refrigerated.",
            "Consume fresh.",
        ],

        usageSteps: [
            "Keep refrigerated.",
            "Consume fresh.",
        ],

        variants: [
            {
                name: "500ml",
                price: 35,
                stack: 35,
            },
            {
                name: "1L",
                price: 70,
                stack: 25,
            },
            {
                name: "2L",
                price: 135,
                stack: 15,
            },
        ],

        sellerInfo: {
            name: "SJR Dairy Farm",
            rating: 4.7,
            totalProducts: 35,
            location: "Kerala, India",
            verified: true,
            responseRate: "98%",
            responseTime: "Within 1 hour",
        },

        shipping: {
            delivery: "Same Day Delivery",
            earliestDelivery: "Today",
            maximumDelivery: "Tomorrow",
            returnPolicy: "7 Days Replacement",
            freeShipping: true,
            shippingFrom: "Kerala, India",
        },

        reviews: [
            {
                id: 3,
                userName: "Vijay",
                userImage: "",
                rating: 5,
                title: "Very creamy",
                comment:
                    "Very creamy and fresh.",
                verified: true,
                date: "August 2, 2026",
            },
            {
                id: 4,
                userName: "Meena",
                userImage: "",
                rating: 4,
                title: "Good quality",
                comment:
                    "Good quality milk.",
                verified: true,
                date: "August 4, 2026",
            },
        ],
    },

    // ============================================================
    // PRODUCT 003 - LOW FAT MILK
    // ============================================================

    {
        id: "low-fat-milk",
        name: "Low Fat Milk",

        price: 55,
        oldPrice: 65,

        image:
            "https://images.unsplash.com/photo-1598550476439-6847785fcea6?w=400",

        images: [
            "https://images.unsplash.com/photo-1598550476439-6847785fcea6?w=400",
            "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400",
        ],

        video: null,

        category: "Milk",
        subcategory: "Low Fat Milk",

        rating: 4.5,
        reviewCount: 89,

        seller: "SJR Dairy Farm",
        badge: "Healthy",

        stack: 40,

        manufacturingDate: "August 12, 2026",
        bestBefore: "August 14, 2026",

        description:
            "Light and nutritious low fat milk suitable for everyday consumption.",

        ingredients: [
            "Fresh Cow Milk",
        ],

        benefits: [
            "Low Fat",
            "Rich in Calcium",
            "Fresh Milk",
            "Healthy Choice",
        ],

        usage: [
            "Keep refrigerated.",
            "Consume fresh.",
        ],

        usageSteps: [
            "Keep refrigerated.",
            "Consume fresh.",
        ],

        variants: [
            {
                name: "500ml",
                price: 28,
                stack: 40,
            },
            {
                name: "1L",
                price: 55,
                stack: 30,
            },
            {
                name: "2L",
                price: 105,
                stack: 15,
            },
        ],

        sellerInfo: {
            name: "SJR Dairy Farm",
            rating: 4.5,
            totalProducts: 35,
            location: "Kerala, India",
            verified: true,
            responseRate: "98%",
            responseTime: "Within 1 hour",
        },

        shipping: {
            delivery: "Next Day Delivery",
            earliestDelivery: "Tomorrow",
            maximumDelivery: "August 14, 2026",
            returnPolicy: "7 Days Replacement",
            freeShipping: true,
            shippingFrom: "Kerala, India",
        },

        reviews: [
            {
                id: 5,
                userName: "Karthik",
                userImage: "",
                rating: 5,
                title: "Good daily milk",
                comment:
                    "Good for daily use.",
                verified: true,
                date: "August 3, 2026",
            },
        ],
    },

    // ============================================================
    // PRODUCT 004 - ORGANIC FARM MILK
    // ============================================================

    {
        id: "organic-milk",
        name: "Organic Farm Milk",

        price: 80,
        oldPrice: 95,

        image:
            "https://images.unsplash.com/photo-1578825243318-c5bea27076b8?w=400",

        images: [
            "https://images.unsplash.com/photo-1578825243318-c5bea27076b8?w=400",
            "https://images.unsplash.com/photo-1563636619-e9143da7973b?w=400",
        ],

        video: null,

        category: "Milk",
        subcategory: "Organic Milk",

        rating: 4.9,
        reviewCount: 178,

        seller: "Green Valley Dairy",
        badge: "Organic",

        stack: 25,

        manufacturingDate: "August 12, 2026",
        bestBefore: "August 15, 2026",

        description:
            "Fresh organic milk sourced from naturally raised cows and carefully packed for freshness.",

        ingredients: [
            "Organic Cow Milk",
        ],

        benefits: [
            "Organic Milk",
            "Naturally Sourced",
            "Fresh Every Day",
            "No Artificial Additives",
        ],

        usage: [
            "Keep refrigerated.",
            "Consume fresh.",
        ],

        usageSteps: [
            "Keep refrigerated.",
            "Consume fresh.",
        ],

        variants: [
            {
                name: "500ml",
                price: 40,
                stack: 25,
            },
            {
                name: "1L",
                price: 80,
                stack: 18,
            },
            {
                name: "2L",
                price: 155,
                stack: 8,
            },
        ],

        sellerInfo: {
            name: "Green Valley Dairy",
            rating: 4.9,
            totalProducts: 40,
            location: "Kerala, India",
            verified: true,
            responseRate: "97%",
            responseTime: "Within 1 hour",
        },

        shipping: {
            delivery: "Same Day Delivery",
            earliestDelivery: "Today",
            maximumDelivery: "Tomorrow",
            returnPolicy: "7 Days Replacement",
            freeShipping: true,
            shippingFrom: "Kerala, India",
        },

        reviews: [
            {
                id: 6,
                userName: "Anitha",
                userImage: "",
                rating: 5,
                title: "Excellent quality",
                comment:
                    "Excellent quality organic milk.",
                verified: true,
                date: "August 1, 2026",
            },
            {
                id: 7,
                userName: "Suresh",
                userImage: "",
                rating: 5,
                title: "Very fresh",
                comment:
                    "Very fresh and tasty.",
                verified: true,
                date: "August 5, 2026",
            },
        ],
    },

    // ============================================================
    // PRODUCT 005 - FRESH BUFFALO MILK
    // ============================================================

    {
        id: "buffalo-milk",
        name: "Fresh Buffalo Milk",

        price: 75,
        oldPrice: 85,

        image:
            "https://images.unsplash.com/photo-1570829463360-73df53f2b8f5?w=400",

        images: [
            "https://images.unsplash.com/photo-1570829463360-73df53f2b8f5?w=400",
            "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400",
        ],

        video: null,

        category: "Milk",
        subcategory: "Buffalo Milk",

        rating: 4.6,
        reviewCount: 102,

        seller: "SJR Dairy Farm",
        badge: "Fresh",

        stack: 30,

        manufacturingDate: "August 12, 2026",
        bestBefore: "August 14, 2026",

        description:
            "Fresh buffalo milk with naturally rich taste and creamy texture.",

        ingredients: [
            "Fresh Buffalo Milk",
        ],

        benefits: [
            "Rich Taste",
            "Creamy Texture",
            "Freshly Collected",
            "High Nutritional Value",
        ],

        usage: [
            "Keep refrigerated.",
            "Boil before consumption if required.",
        ],

        usageSteps: [
            "Keep refrigerated.",
            "Boil before consumption if required.",
        ],

        variants: [
            {
                name: "500ml",
                price: 38,
                stack: 30,
            },
            {
                name: "1L",
                price: 75,
                stack: 20,
            },
            {
                name: "2L",
                price: 145,
                stack: 10,
            },
        ],

        sellerInfo: {
            name: "SJR Dairy Farm",
            rating: 4.6,
            totalProducts: 35,
            location: "Kerala, India",
            verified: true,
            responseRate: "98%",
            responseTime: "Within 1 hour",
        },

        shipping: {
            delivery: "Same Day Delivery",
            earliestDelivery: "Today",
            maximumDelivery: "Tomorrow",
            returnPolicy: "7 Days Replacement",
            freeShipping: true,
            shippingFrom: "Kerala, India",
        },

        reviews: [
            {
                id: 8,
                userName: "Mohan",
                userImage: "",
                rating: 5,
                title: "Very tasty",
                comment:
                    "Very tasty buffalo milk.",
                verified: true,
                date: "August 4, 2026",
            },
        ],
    },

    // ============================================================
    // PRODUCT 006 - TONED MILK
    // ============================================================

    {
        id: "toned-milk",
        name: "Toned Milk",

        price: 50,
        oldPrice: 60,

        image:
            "https://images.unsplash.com/photo-1563636619-e9143da7973b?w=400",

        images: [
            "https://images.unsplash.com/photo-1563636619-e9143da7973b?w=400",
            "https://images.unsplash.com/photo-1598550476439-6847785fcea6?w=400",
        ],

        video: null,

        category: "Milk",
        subcategory: "Toned Milk",

        rating: 4.4,
        reviewCount: 76,

        seller: "SJR Dairy Farm",
        badge: "Best Value",

        stack: 45,

        manufacturingDate: "August 12, 2026",
        bestBefore: "August 14, 2026",

        description:
            "Fresh toned milk offering a balanced combination of taste and nutrition.",

        ingredients: [
            "Fresh Cow Milk",
        ],

        benefits: [
            "Balanced Nutrition",
            "Fresh Milk",
            "Everyday Choice",
            "Quality Tested",
        ],

        usage: [
            "Keep refrigerated.",
            "Consume fresh.",
        ],

        usageSteps: [
            "Keep refrigerated.",
            "Consume fresh.",
        ],

        variants: [
            {
                name: "500ml",
                price: 25,
                stack: 45,
            },
            {
                name: "1L",
                price: 50,
                stack: 30,
            },
            {
                name: "2L",
                price: 95,
                stack: 15,
            },
        ],

        sellerInfo: {
            name: "SJR Dairy Farm",
            rating: 4.4,
            totalProducts: 35,
            location: "Kerala, India",
            verified: true,
            responseRate: "98%",
            responseTime: "Within 1 hour",
        },

        shipping: {
            delivery: "Next Day Delivery",
            earliestDelivery: "Tomorrow",
            maximumDelivery: "August 14, 2026",
            returnPolicy: "7 Days Replacement",
            freeShipping: false,
            shippingFrom: "Kerala, India",
        },

        reviews: [
            {
                id: 9,
                userName: "Deepak",
                userImage: "",
                rating: 4,
                title: "Good everyday milk",
                comment:
                    "Good everyday milk.",
                verified: true,
                date: "August 6, 2026",
            },
        ],
    },

    // ============================================================
    // PRODUCT 007 - FRESH MILK CREAM
    // ============================================================

    {
        id: "milk-cream",
        name: "Fresh Milk Cream",

        price: 120,
        oldPrice: 140,

        image:
            "https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?w=400",

        images: [
            "https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?w=400",
            "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400",
        ],

        video: null,

        category: "Cream",
        subcategory: "Fresh Cream",

        rating: 4.8,
        reviewCount: 64,

        seller: "SJR Dairy Farm",
        badge: "Premium",

        stack: 20,

        manufacturingDate: "August 12, 2026",
        bestBefore: "August 17, 2026",

        description:
            "Smooth and rich fresh milk cream perfect for desserts, cooking and baking.",

        ingredients: [
            "Fresh Milk Cream",
        ],

        benefits: [
            "Rich and Smooth",
            "Fresh Cream",
            "Perfect for Desserts",
            "Suitable for Cooking",
        ],

        usage: [
            "Keep refrigerated.",
            "Use within the recommended period.",
        ],

        usageSteps: [
            "Keep refrigerated.",
            "Use within the recommended period.",
        ],

        variants: [
            {
                name: "200ml",
                price: 60,
                stack: 20,
            },
            {
                name: "500ml",
                price: 120,
                stack: 15,
            },
            {
                name: "1L",
                price: 230,
                stack: 8,
            },
        ],

        sellerInfo: {
            name: "SJR Dairy Farm",
            rating: 4.8,
            totalProducts: 35,
            location: "Kerala, India",
            verified: true,
            responseRate: "98%",
            responseTime: "Within 1 hour",
        },

        shipping: {
            delivery: "Same Day Delivery",
            earliestDelivery: "Today",
            maximumDelivery: "Tomorrow",
            returnPolicy: "7 Days Replacement",
            freeShipping: true,
            shippingFrom: "Kerala, India",
        },

        reviews: [
            {
                id: 10,
                userName: "Lakshmi",
                userImage: "",
                rating: 5,
                title: "Very smooth",
                comment:
                    "Very smooth and fresh cream.",
                verified: true,
                date: "August 2, 2026",
            },
        ],
    },

    // ============================================================
    // PRODUCT 008 - ORGANIC HONEY
    // ============================================================

    {
        id: "product-002",
        name: "Organic Honey",

        price: 299,
        oldPrice: 349,

        image:
            "https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=400",

        images: [
            "https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=400",
            "https://images.unsplash.com/photo-1587049352851-8d92e7e3b1e9?w=400",
            "https://images.unsplash.com/photo-1587049352851-8d92e7e3b1e9?w=400",
            "https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=400",
        ],

        video: null,

        category: "Food",
        subcategory: "Grocery",

        rating: 4.7,
        reviewCount: 89,

        seller: "Nature Foods",
        badge: "Popular",

        stack: 15,

        manufacturingDate: "July 2026",
        bestBefore: "July 2028",

        description:
            "Pure and natural organic honey collected from trusted sources. A delicious choice for everyday use.",

        ingredients: [
            "100% Natural Honey",
        ],

        benefits: [
            "Natural sweetener",
            "Rich natural taste",
            "No artificial colors",
            "Suitable for daily use",
        ],

        usage: [
            "Use as a natural sweetener",
            "Add to warm drinks",
            "Use with bread or breakfast foods",
            "Store in a cool and dry place",
        ],

        usageSteps: [
            "Use as a natural sweetener",
            "Add to warm drinks",
            "Use with bread or breakfast foods",
            "Store in a cool and dry place",
        ],

        variants: [
            {
                name: "250g",
                price: 159,
                stack: 15,
            },
            {
                name: "500g",
                price: 299,
                stack: 12,
            },
            {
                name: "1kg",
                price: 549,
                stack: 6,
            },
        ],

        nutrition: {
            servingSize: "100g",
            energy: "304 kcal",
            protein: "0.3g",
            carbohydrates: "82.4g",
            totalFat: "0g",
            saturatedFat: "0g",
            transFat: "0g",
            sugars: "82.1g",
            fiber: "0.2g",
            sodium: "4mg",
            potassium: "52mg",
        },

        sellerInfo: {
            name: "Nature Foods",
            rating: 4.7,
            totalProducts: 68,
            location: "Kerala, India",
            verified: true,
            responseRate: "96%",
            responseTime: "Within 2 hours",
        },

        shipping: {
            freeShipping: true,
            delivery: "2-3 business days",
            earliestDelivery: "August 14, 2026",
            maximumDelivery: "August 16, 2026",
            returnPolicy:
                "7 days replacement for damaged products",
            shippingFrom: "Kerala, India",
        },

        reviews: [
            {
                id: 11,
                userName: "Rahul",
                userImage: "",
                rating: 5,
                title: "Pure and tasty",
                comment:
                    "The honey tastes natural and fresh.",
                verified: true,
                date: "August 7, 2026",
            },
            {
                id: 12,
                userName: "Meena",
                userImage: "",
                rating: 4,
                title: "Good honey",
                comment:
                    "Good quality and nicely packed.",
                verified: true,
                date: "August 3, 2026",
            },
        ],
    },

    // ============================================================
    // PRODUCT 009 - SMART PHONE PRO
    // ============================================================

    {
        id: "product-003",
        name: "Smart Phone Pro",

        price: 24999,
        oldPrice: 27999,

        image:
            "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=400",

        images: [
            "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=400",
            "https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=400",
            "https://images.unsplash.com/photo-1580910051074-3eb694886505?w=400",
            "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=400",
        ],

        video: null,

        category: "Electronics",
        subcategory: "Smartphones",

        rating: 4.6,
        reviewCount: 210,

        seller: "Tech World",
        badge: "Hot Deal",

        stack: 10,

        manufacturingDate: "July 2026",
        bestBefore: "Not Applicable",

        description:
            "A powerful smartphone with a modern design, high-performance processor, quality camera and long-lasting battery.",

        ingredients: [],

        benefits: [
            "High-performance processor",
            "Advanced camera system",
            "Long-lasting battery",
            "Large high-quality display",
        ],

        usage: [
            "Charge before first use",
            "Use the included charger",
            "Keep the device protected from water",
            "Use a protective case for better protection",
        ],

        usageSteps: [
            "Charge before first use",
            "Use the included charger",
            "Keep the device protected from water",
            "Use a protective case for better protection",
        ],

        variants: [
            {
                name: "128GB",
                price: 24999,
                stack: 10,
            },
            {
                name: "256GB",
                price: 27999,
                stack: 7,
            },
            {
                name: "512GB",
                price: 31999,
                stack: 4,
            },
        ],

        specifications: {
            display: "6.7-inch AMOLED",
            resolution: "2400 x 1080 pixels",
            processor: "Octa-Core Processor",
            ram: "8GB",
            storage: "128GB / 256GB / 512GB",
            rearCamera: "50MP + 12MP Dual Camera",
            frontCamera: "16MP",
            battery: "5000mAh",
            charging: "67W Fast Charging",
            operatingSystem: "Android",
            connectivity: "5G / Wi-Fi / Bluetooth",
            sim: "Dual SIM",
            waterResistance: "IP68",
            warranty: "1 Year",
            countryOfOrigin: "India",
        },

        sellerInfo: {
            name: "Tech World",
            rating: 4.6,
            totalProducts: 120,
            location: "Chennai, India",
            verified: true,
            responseRate: "97%",
            responseTime: "Within 1 hour",
        },

        shipping: {
            freeShipping: true,
            delivery: "2-4 business days",
            earliestDelivery: "August 14, 2026",
            maximumDelivery: "August 17, 2026",
            returnPolicy: "7 days replacement",
            shippingFrom: "Chennai, India",
        },

        reviews: [
            {
                id: 13,
                userName: "Vijay",
                userImage: "",
                rating: 5,
                title: "Amazing phone",
                comment:
                    "Excellent performance and camera quality.",
                verified: true,
                date: "August 9, 2026",
            },
            {
                id: 14,
                userName: "Sanjay",
                userImage: "",
                rating: 4,
                title: "Worth the price",
                comment:
                    "Good phone with excellent features.",
                verified: true,
                date: "August 4, 2026",
            },
        ],
    },

    // ============================================================
    // PRODUCT 010 - WIRELESS HEADPHONES
    // ============================================================

    {
        id: "product-004",
        name: "Wireless Headphones",

        price: 1999,
        oldPrice: 2499,

        image:
            "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400",

        images: [
            "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400",
            "https://images.unsplash.com/photo-1583394838336-acd977736f90?w=400",
            "https://images.unsplash.com/photo-1487215078519-e21cc028cb29?w=400",
            "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400",
        ],

        video: null,

        category: "Electronics",
        subcategory: "Audio",

        rating: 4.5,
        reviewCount: 154,

        seller: "Electro Hub",
        badge: "Trending",

        stack: 25,

        manufacturingDate: "July 2026",
        bestBefore: "Not Applicable",

        description:
            "Wireless headphones with clear sound, comfortable ear cushions and long battery life.",

        ingredients: [],

        benefits: [
            "Clear audio quality",
            "Long battery life",
            "Comfortable design",
            "Wireless connectivity",
        ],

        usage: [
            "Charge before use",
            "Pair with your Bluetooth device",
            "Store safely after use",
            "Keep away from excessive moisture",
        ],

        usageSteps: [
            "Charge before use",
            "Pair with your Bluetooth device",
            "Store safely after use",
            "Keep away from excessive moisture",
        ],

        variants: [
            {
                name: "Black",
                price: 1999,
                stack: 25,
            },
            {
                name: "Blue",
                price: 2099,
                stack: 15,
            },
            {
                name: "White",
                price: 2099,
                stack: 12,
            },
        ],

        specifications: {
            connectivity: "Bluetooth 5.3",
            batteryLife: "40 Hours",
            chargingTime: "2 Hours",
            driverSize: "40mm",
            microphone: "Built-in Microphone",
            noiseCancellation:
                "Active Noise Cancellation",
            chargingPort: "USB Type-C",
            frequencyResponse: "20Hz - 20kHz",
            impedance: "32Ω",
            wirelessRange: "10 meters",
            controls: "Touch Controls",
            compatibility:
                "Android / iOS / Windows / Mac",
            warranty: "1 Year",
            countryOfOrigin: "India",
        },

        sellerInfo: {
            name: "Electro Hub",
            rating: 4.5,
            totalProducts: 95,
            location: "Bangalore, India",
            verified: true,
            responseRate: "95%",
            responseTime: "Within 2 hours",
        },

        shipping: {
            freeShipping: true,
            delivery: "2-4 business days",
            earliestDelivery: "August 14, 2026",
            maximumDelivery: "August 17, 2026",
            returnPolicy: "7 days replacement",
            shippingFrom: "Bangalore, India",
        },

        reviews: [
            {
                id: 15,
                userName: "Karthik",
                userImage: "",
                rating: 5,
                title: "Great sound",
                comment:
                    "Sound quality is excellent and battery lasts long.",
                verified: true,
                date: "August 6, 2026",
            },
            {
                id: 16,
                userName: "Anjali",
                userImage: "",
                rating: 4,
                title: "Good headphones",
                comment:
                    "Comfortable to wear and good sound quality.",
                verified: true,
                date: "August 2, 2026",
            },
        ],
    },

    // ============================================================
    // PRODUCT 011 - PREMIUM COTTON SHIRT
    // ============================================================

    {
        id: "product-005",
        name: "Premium Cotton Shirt",

        price: 899,
        oldPrice: 1199,

        image:
            "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=400",

        images: [
            "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=400",
            "https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=400",
            "https://images.unsplash.com/photo-1598033129183-c4f50d736b10?w=400",
            "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=400",
        ],

        video: null,

        category: "Fashion",
        subcategory: "Men",

        rating: 4.4,
        reviewCount: 76,

        seller: "Fashion Point",
        badge: "New",

        stack: 30,

        manufacturingDate: "July 2026",
        bestBefore: "Not Applicable",

        description:
            "Premium cotton shirt designed for everyday comfort with a modern and stylish fit.",

        ingredients: [],

        benefits: [
            "Soft cotton fabric",
            "Comfortable for daily wear",
            "Breathable material",
            "Modern design",
        ],

        usage: [
            "Machine wash with similar colors",
            "Do not use harsh bleach",
            "Iron at medium temperature",
            "Follow the care label instructions",
        ],

        usageSteps: [
            "Machine wash with similar colors",
            "Do not use harsh bleach",
            "Iron at medium temperature",
            "Follow the care label instructions",
        ],

        variants: [
            {
                name: "S",
                price: 899,
                stack: 30,
            },
            {
                name: "M",
                price: 899,
                stack: 25,
            },
            {
                name: "L",
                price: 899,
                stack: 20,
            },
            {
                name: "XL",
                price: 949,
                stack: 15,
            },
            {
                name: "XXL",
                price: 999,
                stack: 8,
            },
        ],

        specifications: {
            material: "100% Premium Cotton",
            fit: "Regular Fit",
            sleeve: "Full Sleeve",
            collar: "Spread Collar",
            pattern: "Solid",
            fabric: "Breathable Cotton",
            occasion: "Casual / Office / Daily Wear",
            pocket: "Single Chest Pocket",
            closure: "Button",
            washCare: "Machine Wash",
            countryOfOrigin: "India",
        },

        sellerInfo: {
            name: "Fashion Point",
            rating: 4.4,
            totalProducts: 150,
            location: "Coimbatore, India",
            verified: true,
            responseRate: "94%",
            responseTime: "Within 3 hours",
        },

        shipping: {
            freeShipping: true,
            delivery: "3-5 business days",
            earliestDelivery: "August 15, 2026",
            maximumDelivery: "August 18, 2026",
            returnPolicy: "7 days easy return",
            shippingFrom: "Coimbatore, India",
        },

        reviews: [
            {
                id: 17,
                userName: "Suresh",
                userImage: "",
                rating: 5,
                title: "Excellent shirt",
                comment:
                    "The material is soft and comfortable.",
                verified: true,
                date: "August 7, 2026",
            },
            {
                id: 18,
                userName: "Deepak",
                userImage: "",
                rating: 4,
                title: "Nice quality",
                comment:
                    "Good fitting and nice fabric.",
                verified: true,
                date: "August 1, 2026",
            },
        ],
    },

    // ============================================================
    // PRODUCT 012 - MODERN OFFICE CHAIR
    // ============================================================

    {
        id: "product-006",
        name: "Modern Office Chair",

        price: 5499,
        oldPrice: 6499,

        image:
            "https://images.unsplash.com/photo-1580480055273-228ff5388ef8?w=400",

        images: [
            "https://images.unsplash.com/photo-1580480055273-228ff5388ef8?w=400",
            "https://images.unsplash.com/photo-1596160305061-6d6d77a5a5e2?w=400",
            "https://images.unsplash.com/photo-1592078615290-033ee584e267?w=400",
            "https://images.unsplash.com/photo-1580480055273-228ff5388ef8?w=400",
        ],

        video: null,

        category: "Home",
        subcategory: "Furniture",

        rating: 4.7,
        reviewCount: 63,

        seller: "Home Comfort",
        badge: "Top Rated",

        stack: 12,

        manufacturingDate: "June 2026",
        bestBefore: "Not Applicable",

        description:
            "Modern ergonomic office chair designed to provide comfortable seating and proper support during long working hours.",

        ingredients: [],

        benefits: [
            "Ergonomic design",
            "Comfortable padded seat",
            "Strong construction",
            "Suitable for office and home",
        ],

        usage: [
            "Adjust the seat height according to your comfort",
            "Keep the chair on a flat surface",
            "Clean with a soft cloth",
            "Avoid excessive moisture",
        ],

        usageSteps: [
            "Adjust the seat height according to your comfort",
            "Keep the chair on a flat surface",
            "Clean with a soft cloth",
            "Avoid excessive moisture",
        ],

        variants: [
            {
                name: "Standard",
                price: 5499,
                stack: 12,
            },
            {
                name: "Premium",
                price: 6499,
                stack: 7,
            },
        ],

        specifications: {
            material: "Premium Fabric",
            frame: "Metal Frame",
            seatMaterial: "High Density Foam",
            backSupport: "Ergonomic Back Support",
            heightAdjustable: true,
            armrest: "Adjustable Armrests",
            wheelType:
                "360° Smooth Rolling Wheels",
            baseMaterial: "Heavy Duty Metal",
            weightCapacity: "120kg",
            seatHeight: "45cm - 55cm Adjustable",
            assembly: "Required",
            warranty: "1 Year",
            countryOfOrigin: "India",
        },

        sellerInfo: {
            name: "Home Comfort",
            rating: 4.7,
            totalProducts: 82,
            location: "Kochi, India",
            verified: true,
            responseRate: "97%",
            responseTime: "Within 2 hours",
        },

        shipping: {
            freeShipping: false,
            delivery: "4-7 business days",
            earliestDelivery: "August 16, 2026",
            maximumDelivery: "August 19, 2026",
            returnPolicy: "7 days return",
            shippingFrom: "Kochi, India",
        },

        reviews: [
            {
                id: 19,
                userName: "Mohan",
                userImage: "",
                rating: 5,
                title: "Very comfortable",
                comment:
                    "Very comfortable chair for long working hours.",
                verified: true,
                date: "August 8, 2026",
            },
            {
                id: 20,
                userName: "Ravi",
                userImage: "",
                rating: 4,
                title: "Good chair",
                comment:
                    "Strong build and comfortable seating.",
                verified: true,
                date: "August 3, 2026",
            },
        ],
    },

    // ============================================================
    // PRODUCT 013 - PREMIUM WIRELESS EARBUDS
    // ============================================================

    {
        id: "wireless-earbuds",
        name: "Premium Wireless Earbuds",

        category: "Electronics",
        subcategory: "Audio",

        price: 1499,
        oldPrice: 1999,

        image:
            "https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?w=400",

        images: [
            "https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?w=400",
        ],

        video: [
            {
                url:
                    "https://www.w3schools.com/html/mov_bbb.mp4",
                thumbnail:
                    "https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?w=400",
                title:
                    "Premium Wireless Earbuds - Product Overview",
            },
            {
                url:
                    "https://www.w3schools.com/html/mov_bbb.mp4",
                thumbnail:
                    "https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?w=400",
                title:
                    "Premium Wireless Earbuds - Sound Test",
            },
            {
                url:
                    "https://www.w3schools.com/html/mov_bbb.mp4",
                thumbnail:
                    "https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?w=400",
                title:
                    "Premium Wireless Earbuds - Unboxing",
            },
        ],

        badge: "Best Seller",

        stack: 18,

        manufacturingDate: "July 2026",
        bestBefore: "Not Applicable",

        seller: "Crownia Electronics",

        sellerInfo: {
            name: "Crownia Electronics",
            rating: 4.5,
            totalProducts: 85,
            location: "Chennai, India",
            verified: true,
            responseRate: "97%",
            responseTime: "Within 1 hour",
        },

        rating: 4.5,
        reviewCount: 87,

        description:
            "Wireless earbuds with clear sound, comfortable fit and long battery life.",

        variants: [
            {
                name: "Black",
                price: 1499,
                stack: 18,
            },
            {
                name: "White",
                price: 1499,
                stack: 12,
            },
        ],

        ingredients: [],

        benefits: [
            "Wireless connectivity",
            "Long battery life",
            "Lightweight design",
        ],

        usage: [
            "Charge the earbuds before use.",
            "Connect through Bluetooth.",
            "Keep inside the charging case after use.",
        ],

        usageSteps: [
            "Charge the earbuds before use.",
            "Connect through Bluetooth.",
            "Keep inside the charging case after use.",
        ],

        specifications: {
            Connectivity: "Bluetooth 5.3",
            "Battery Life": "30 Hours",
            Charging: "USB Type-C",
            "Water Resistance": "IPX4",
            Warranty: "1 Year",
        },

        shipping: {
            delivery: "2-4 business days",
            earliestDelivery: "August 14, 2026",
            maximumDelivery: "August 17, 2026",
            freeShipping: true,
            returnPolicy: "7 Days Replacement",
            shippingFrom: "Chennai, India",
        },

        reviews: [],
    },

    // ============================================================
    // PRODUCT 014 - PREMIUM COTTON T-SHIRT
    // ============================================================

    {
        id: "premium-cotton-tshirt",
        name: "Premium Cotton T-Shirt",

        category: "Fashion",
        subcategory: "Men",

        price: 699,
        oldPrice: 999,

        image:
            "https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?w=400",

        images: [
            "https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?w=400",
        ],

        video: null,

        badge: "Trending",

        stack: 30,

        manufacturingDate: "July 2026",
        bestBefore: "Not Applicable",

        seller: "Crownia Fashion",

        sellerInfo: {
            name: "Crownia Fashion",
            rating: 4.4,
            totalProducts: 110,
            location: "Coimbatore, India",
            verified: true,
            responseRate: "94%",
            responseTime: "Within 3 hours",
        },

        rating: 4.4,
        reviewCount: 64,

        description:
            "Comfortable premium cotton T-shirt suitable for everyday wear.",

        variants: [
            {
                name: "S",
                price: 699,
                stack: 30,
            },
            {
                name: "M",
                price: 699,
                stack: 25,
            },
            {
                name: "L",
                price: 699,
                stack: 20,
            },
            {
                name: "XL",
                price: 749,
                stack: 15,
            },
        ],

        ingredients: [],

        benefits: [
            "100% cotton fabric",
            "Soft and comfortable",
            "Easy to wash",
        ],

        usage: [
            "Machine wash with similar colours.",
            "Do not use strong bleach.",
            "Dry in shade.",
        ],

        usageSteps: [
            "Machine wash with similar colours.",
            "Do not use strong bleach.",
            "Dry in shade.",
        ],

        specifications: {
            Material: "100% Cotton",
            Fit: "Regular Fit",
            Pattern: "Solid",
            Sleeve: "Half Sleeve",
            Occasion: "Casual",
        },

        shipping: {
            delivery: "3-5 business days",
            earliestDelivery: "August 15, 2026",
            maximumDelivery: "August 18, 2026",
            freeShipping: true,
            returnPolicy: "7 Days Easy Return",
            shippingFrom: "Coimbatore, India",
        },

        reviews: [],
    },

    // ============================================================
    // PRODUCT 015 - MODERN TABLE LAMP
    // ============================================================

    {
        id: "modern-table-lamp",
        name: "Modern Table Lamp",

        category: "Home",
        subcategory: "Lighting",

        price: 899,
        oldPrice: 1299,

        image:
            "https://images.unsplash.com/photo-1507473885765-e6ed057ab6fe?w=400",

        images: [
            "https://images.unsplash.com/photo-1507473885765-e6ed057ab6fe?w=400",
        ],

        video: null,

        badge: "New",

        stack: 15,

        manufacturingDate: "June 2026",
        bestBefore: "Not Applicable",

        seller: "Crownia Home",

        sellerInfo: {
            name: "Crownia Home",
            rating: 4.6,
            totalProducts: 72,
            location: "Kochi, India",
            verified: true,
            responseRate: "96%",
            responseTime: "Within 2 hours",
        },

        rating: 4.6,
        reviewCount: 42,

        description:
            "Modern decorative table lamp designed for bedrooms, offices and living spaces.",

        variants: [
            {
                name: "White",
                price: 899,
                stack: 15,
            },
            {
                name: "Black",
                price: 949,
                stack: 10,
            },
        ],

        ingredients: [],

        benefits: [
            "Modern design",
            "Energy efficient",
            "Suitable for home and office",
        ],

        usage: [
            "Place the lamp on a stable surface.",
            "Connect to a suitable power supply.",
            "Keep away from water.",
        ],

        usageSteps: [
            "Place the lamp on a stable surface.",
            "Connect to a suitable power supply.",
            "Keep away from water.",
        ],

        specifications: {
            Material: "ABS + Metal",
            "Light Type": "LED",
            Power: "9W",
            Voltage: "220V",
            Usage: "Indoor",
        },

        shipping: {
            delivery: "3-5 business days",
            earliestDelivery: "August 15, 2026",
            maximumDelivery: "August 18, 2026",
            freeShipping: true,
            returnPolicy: "7 Days Replacement",
            shippingFrom: "Kochi, India",
        },

        reviews: [],
    },

    // ============================================================
    // PRODUCT 016 - FRESH FRUIT JUICE
    // ============================================================

    {
        id: "fresh-fruit-juice",
        name: "Fresh Fruit Juice",

        category: "Food",
        subcategory: "Beverages",

        price: 120,
        oldPrice: 150,

        image:
            "https://images.unsplash.com/photo-1622597467836-f3285f2131b8?w=400",

        images: [
            "https://images.unsplash.com/photo-1622597467836-f3285f2131b8?w=400",
            "https://images.unsplash.com/photo-1600271886742-f049cd451bba?w=400",
        ],

        video: null,

        badge: "Fresh",

        stack: 20,

        manufacturingDate: "August 12, 2026",
        bestBefore: "August 15, 2026",

        seller: "Crownia Beverages",

        sellerInfo: {
            name: "Crownia Beverages",
            rating: 4.3,
            totalProducts: 40,
            location: "Kerala, India",
            verified: true,
            responseRate: "95%",
            responseTime: "Within 2 hours",
        },

        rating: 4.3,
        reviewCount: 22,

        description:
            "Refreshing fruit juice made from real fruits, no added sugar or preservatives.",

        variants: [
            {
                name: "250ml",
                price: 50,
                stack: 20,
            },
            {
                name: "500ml",
                price: 90,
                stack: 15,
            },
            {
                name: "1L",
                price: 120,
                stack: 8,
            },
        ],

        ingredients: [
            "Fruit Pulp",
            "Water",
            "Natural Sweetener",
        ],

        benefits: [
            "Rich in vitamins",
            "No artificial colours",
            "Hygienically packed",
        ],

        usage: [
            "Shake well before use.",
            "Keep refrigerated after opening.",
            "Consume within 3 days.",
        ],

        usageSteps: [
            "Shake well before use.",
            "Keep refrigerated after opening.",
            "Consume within 3 days.",
        ],

        specifications: {
            Packaging: "Bottle",
            Storage: "Refrigerated",
            "Shelf Life": "3 Days",
        },

        nutrition: {
            Energy: "45 kcal",
            Carbohydrates: "11 g",
            Sugars: "10 g",
            "Vitamin C": "15 mg",
        },

        shipping: {
            delivery: "Same Day Delivery",
            earliestDelivery: "Today",
            maximumDelivery: "Tomorrow",
            freeShipping: true,
            returnPolicy:
                "No return for fresh items",
            shippingFrom: "Kerala, India",
        },

        reviews: [],
    },

    // ============================================================
    // PRODUCT 017 - PREMIUM YOGA MAT
    // ============================================================

    {
        id: "premium-yoga-mat",
        name: "Premium Yoga Mat",

        category: "Fitness",
        subcategory: "Yoga",

        price: 899,
        oldPrice: 1199,

        image:
            "https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=400",

        images: [
            "https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=400",
            "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=400",
            "https://images.unsplash.com/photo-1575052814086-f385e2e2ad1b?w=400",
        ],

        video: [
            {
                url:
                    "https://www.w3schools.com/html/mov_bbb.mp4",
                thumbnail:
                    "https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=400",
                title:
                    "Premium Yoga Mat - Usage Video",
            },
            {
                url:
                    "https://www.w3schools.com/html/mov_bbb.mp4",
                thumbnail:
                    "https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=400",
                title:
                    "Premium Yoga Mat - Texture Video",
            },
            {
                url:
                    "https://www.w3schools.com/html/mov_bbb.mp4",
                thumbnail:
                    "https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=400",
                title:
                    "Premium Yoga Mat - Unboxing Video",
            },
        ],

        badge: "Trending",

        stack: 15,

        manufacturingDate: "July 2026",
        bestBefore: "Not Applicable",

        seller: "Crownia Fitness",

        sellerInfo: {
            name: "Crownia Fitness",
            rating: 4.6,
            totalProducts: 58,
            location: "Bangalore, India",
            verified: true,
            responseRate: "96%",
            responseTime: "Within 2 hours",
        },

        rating: 4.6,
        reviewCount: 37,

        description:
            "High-density yoga mat with excellent grip and cushioning, ideal for yoga, pilates and home workouts.",

        variants: [
            {
                name: "4mm",
                price: 899,
                stack: 15,
            },
            {
                name: "6mm",
                price: 1099,
                stack: 10,
            },
        ],

        ingredients: [],

        benefits: [
            "Non-slip surface",
            "Lightweight and portable",
            "Easy to clean",
        ],

        usage: [
            "Roll out on a flat surface.",
            "Clean with a damp cloth after use.",
            "Avoid direct sunlight for prolonged periods.",
        ],

        usageSteps: [
            "Roll out on a flat surface.",
            "Clean with a damp cloth after use.",
            "Avoid direct sunlight for prolonged periods.",
        ],

        specifications: {
            Material: "TPE",
            Thickness: "4mm / 6mm",
            Dimensions: "183 x 61 cm",
            Weight: "1.2 kg",
            "Carry Strap": "Included",
        },

        shipping: {
            delivery: "3-5 business days",
            earliestDelivery: "August 15, 2026",
            maximumDelivery: "August 18, 2026",
            freeShipping: true,
            returnPolicy: "7 Days Replacement",
            shippingFrom: "Bangalore, India",
        },

        reviews: [],
    },

    // ============================================================
    // PRODUCT 018 - SMART WATCH
    // ============================================================

    {
        id: "smart-watch",
        name: "Smart Watch",

        category: "Electronics",
        subcategory: "Wearables",

        price: 3499,
        oldPrice: 4499,

        image:
            "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=400",

        images: [
            "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=400",
            "https://images.unsplash.com/photo-1546868871-af0de0ae72be?w=400",
        ],

        video: null,

        badge: "New",

        stack: 10,

        manufacturingDate: "July 2026",
        bestBefore: "Not Applicable",

        seller: "Crownia Gadgets",

        sellerInfo: {
            name: "Crownia Gadgets",
            rating: 4.4,
            totalProducts: 90,
            location: "Chennai, India",
            verified: true,
            responseRate: "97%",
            responseTime: "Within 1 hour",
        },

        rating: 4.4,
        reviewCount: 48,

        description:
            "Feature-rich smart watch with fitness tracking, heart rate monitor and long battery life.",

        variants: [
            {
                name: "Black",
                price: 3499,
                stack: 10,
            },
            {
                name: "Silver",
                price: 3699,
                stack: 6,
            },
        ],

        ingredients: [],

        benefits: [
            "Health monitoring",
            "Notifications on wrist",
            "Water resistant",
        ],

        usage: [
            "Charge fully before first use.",
            "Install companion app on phone.",
            "Sync via Bluetooth.",
        ],

        usageSteps: [
            "Charge fully before first use.",
            "Install companion app on phone.",
            "Sync via Bluetooth.",
        ],

        specifications: {
            Display: "1.4-inch AMOLED",
            Battery: "7 Days",
            "Water Resistance": "IP68",
            Sensors: "Heart Rate, SpO2",
            Warranty: "1 Year",
        },

        shipping: {
            delivery: "2-4 business days",
            earliestDelivery: "August 14, 2026",
            maximumDelivery: "August 17, 2026",
            freeShipping: true,
            returnPolicy: "7 Days Replacement",
            shippingFrom: "Chennai, India",
        },

        reviews: [],
    },
    {
        "basicInformation": {
            "productName": "Premium Organic Basmati Rice",
            "productType": "Food",
            "category": "Grocery",
            "subcategory": "Rice & Grains",
            "brand": "SJR Organics",
            "sku": "SJR-RICE-5KG",
            "seller": "SJR Dairy Farm",
            "productStatus": "Active",
            "price": 499,
            "oldPrice": 599,
            "discount": "17%",
            "taxGst": "5%",
            "stockQuantity": 250,
            "lowStockAlert": 25,
            "unitMeasurement": "kg",
            "minimumOrderQuantity": 1,
            "badge": "Best Seller",
            "tags": ["organic", "basmati", "premium", "rice"],
            "manufacturingDate": "2025-06-15",
            "bestBeforeExpiry": "2026-06-14",
            "returnUntil": "2026-07-14",
            "warranty": "",
            "subDescription": "Aromatic long-grain basmati rice grown in the foothills of the Himalayas.",
            "mainDescription": "Our premium organic basmati rice is aged for 12 months to enhance its aroma and texture. Each grain cooks fluffy and separate, making it perfect for biryanis, pulaos, and everyday meals. Sourced from certified organic farms and packed with care."
        },
        "productMedia": {
            "mainImage": "https://example.com/images/main-rice.jpg",
            "galleryImages": [
                "https://example.com/images/rice-1.jpg",
                "https://example.com/images/rice-2.jpg",
                "https://example.com/images/rice-3.jpg"
            ],
            "videos": [
                {
                    "url": "https://example.com/videos/rice-cooking.mp4",
                    "thumbnail": "https://example.com/images/rice-video-thumb.jpg",
                    "title": "How to cook perfect basmati rice"
                }
            ]
        },
        "productDetails": {
            "ingredients": "100% organic basmati rice",
            "benefits": "Rich in carbohydrates, low in fat, naturally gluten-free, and provides sustained energy.",
            "usage": "Rinse 1 cup rice, soak for 20-30 minutes. Cook with 2 cups water in a pot or rice cooker. Simmer for 15 minutes, then rest covered for 5 minutes.",
            "usageSteps": [
                "Rinse rice until water runs clear.",
                "Soak rice for 20-30 minutes.",
                "Add water in a 1:2 ratio (rice:water).",
                "Bring to boil, then simmer on low heat for 15 minutes.",
                "Turn off heat and let it rest covered for 5 minutes.",
                "Fluff with fork and serve."
            ],
            "careInstructions": "Store in an airtight container in a cool, dry place away from direct sunlight.",
            "safetyWarning": "Contains naturally occurring rice. May contain trace amounts of wheat due to shared processing equipment."
        },
        "variants": [
            {
                "variantName": "1 kg Pack",
                "sku": "SJR-RICE-1KG",
                "price": 129,
                "stock": 500,
                "attributes": {
                    "Size": "1 kg",
                    "Packaging": "Pouch"
                }
            },
            {
                "variantName": "5 kg Pack",
                "sku": "SJR-RICE-5KG",
                "price": 499,
                "stock": 250,
                "attributes": {
                    "Size": "5 kg",
                    "Packaging": "Bag"
                }
            },
            {
                "variantName": "10 kg Pack",
                "sku": "SJR-RICE-10KG",
                "price": 949,
                "stock": 120,
                "attributes": {
                    "Size": "10 kg",
                    "Packaging": "Bag"
                }
            }
        ],
        "specifications": {
            "technicalSpecifications": {
                "Country of Origin": "India",
                "Variety": "Basmati 1121",
                "Average Grain Length": "8.4 mm",
                "Aging": "12 months",
                "Purity": "95%"
            },
            "designSpecifications": {
                "Packaging Type": "Vacuum sealed bag",
                "Bag Material": "Food-grade BPA-free plastic"
            },
            "performanceSpecifications": {
                "Cooking Yield": "1 cup dry yields 3 cups cooked",
                "Shelf Life": "24 months from manufacturing date"
            },
            "additionalSpecifications": {
                "Certification": "India Organic, USDA Organic"
            }
        },
        "foodDairyNutritionInfo": {
            "foodCategory": "Grocery",
            "vegetarian": true,
            "ingredients": "Organic basmati rice",
            "allergens": "May contain traces of wheat",
            "nutrition": [
                {
                    "key": "Energy",
                    "value": "356",
                    "unit": "kcal per 100g"
                },
                {
                    "key": "Carbohydrates",
                    "value": "78",
                    "unit": "g per 100g"
                },
                {
                    "key": "Protein",
                    "value": "8",
                    "unit": "g per 100g"
                },
                {
                    "key": "Fat",
                    "value": "0.6",
                    "unit": "g per 100g"
                },
                {
                    "key": "Fiber",
                    "value": "1.5",
                    "unit": "g per 100g"
                }
            ],
            "servingSize": "100 g",
            "netQuantity": "5 kg",
            "batchNumber": "BATCH-2025-001",
            "fssaiLicenseNumber": "FSSAI-LIC-123456789012345",
            "storageInstructions": "Store in a cool, dry place. Once opened, transfer to an airtight container."
        },
        "sellerInformation": {
            "verifiedSeller": true,
            "sellerRating": 4.8,
            "sellerLocation": "Chennai, Tamil Nadu, India",
            "responseRate": "98%",
            "responseTime": "Within 1 hour",
            "sellerExperience": "10+ years",
            "sellerStoreName": "SJR Dairy Farm & Organics",
            "contactSupport": "support@sjrorganics.com"
        },
        "shippingDelivery": {
            "freeShipping": true,
            "shippingAvailable": true,
            "deliveryInformation": "Dispatched within 24 hours. Delivery in 2-5 business days.",
            "earliestDelivery": "2026-08-24",
            "maximumDelivery": "2026-08-28",
            "shippingFrom": "Chennai, Tamil Nadu",
            "shippingMethod": "Standard",
            "shippingCharge": 0,
            "estimatedShippingTime": "2-5 business days",
            "cashOnDelivery": false,
            "codAvailable": false
        },
        "cancelReturn": {
            "cancellationAvailable": true,
            "cancellationPolicy": "Orders can be cancelled before dispatch. Once shipped, cancellation is not allowed.",
            "returnable": true,
            "returnUntil": "2026-07-14",
            "returnPolicy": "Return within 7 days of delivery. Product must be unopened and in original packaging. Refund will be processed after quality check.",
            "returnConditions": "Unopened, original packaging, invoice required",
            "refundMethod": "Original Payment"
        },
        "warrantyCompliance": {
            "warrantyAvailable": false,
            "warrantyDuration": "",
            "warrantyType": "",
            "warrantyProvider": "",
            "warrantyDescription": "",
            "certificationsLicenses": "India Organic, USDA Organic",
            "countryOfOrigin": "India",
            "manufacturer": "SJR Organics Pvt. Ltd."
        }
    }
];

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default products;