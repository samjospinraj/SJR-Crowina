// // ============================================================
// // SJR CROWNIA - PRODUCTS DATA
// // ============================================================

// export const products = [
//   {
//     id: 'product-001',
//     basic: {
//       productName: 'Premium Fresh Whole Milk',
//       productType: 'Dairy',
//       category: 'Food & Dairy',
//       subcategory: 'Milk',
//       brand: 'Fresh Dairy',
//       sku: 'FD-MILK-001',
//       seller: 'Fresh Dairy Store',
//       productStatus: 'Active',
//       price: 60,
//       oldPrice: 70,
//       discount: 14.29,
//       tax: 5,
//       stockQuantity: 250,
//       lowStockAlert: 25,
//       unit: '1 L',
//       minimumOrderQuantity: 1,
//       badge: 'Best Seller',
//       tags: ['milk', 'fresh', 'dairy', 'whole milk'],
//       manufacturingDate: '2026-08-21',
//       expiryDate: '2026-08-24',
//       returnUntil: 0,
//       warranty: 'Not Applicable',
//       countryOfOrigin: 'India',
//       manufacturer: 'Fresh Dairy Foods Pvt Ltd',
//       subDescription: 'Fresh full-cream milk delivered daily.',
//       description:
//         'Premium fresh whole milk sourced from quality dairy farms and processed under hygienic conditions.'
//     },
//     media: {
//       mainImage: {
//         id: 'img-main-001',
//         url: 'https://example.com/products/milk-main.jpg',
//         name: 'milk-main.jpg',
//         type: 'image/jpeg'
//       },
//       galleryImages: [
//         {
//           id: 'img-001',
//           url: 'https://example.com/products/milk-1.jpg'
//         },
//         {
//           id: 'img-002',
//           url: 'https://example.com/products/milk-2.jpg'
//         }
//       ],
//       videos: [
//         {
//           id: 'video-001',
//           url: 'https://example.com/videos/milk.mp4',
//           thumbnail: 'https://example.com/products/milk-video.jpg',
//           title: 'Fresh Milk Processing'
//         }
//       ]
//     },
//     details: {
//       ingredients: ['Fresh Cow Milk'],
//       benefits: ['Rich in calcium', 'Good source of protein', 'Fresh daily'],
//       usage: 'Consume directly after refrigeration or use for cooking.',
//       usageSteps: [
//         {
//           id: 'usage-001',
//           value: 'Keep refrigerated.'
//         },
//         {
//           id: 'usage-002',
//           value: 'Consume within the recommended period.'
//         }
//       ],
//       careInstructions: 'Keep refrigerated.',
//       safetyWarning: 'Do not consume if the package is damaged.',
//       whatsInTheBox: '1 litre milk pack'
//     },
//     variants: [
//       {
//         id: 'variant-001',
//         variantName: '1 Litre',
//         sku: 'FD-MILK-1L',
//         price: 60,
//         stock: 250,
//         color: '',
//         size: '1 L',
//         material: 'Milk',
//         weight: '1 kg',
//         attributes: [
//           {
//             name: 'Fat',
//             value: '4.5%'
//           }
//         ],
//         active: true
//       },
//       {
//         id: 'variant-002',
//         variantName: '500 ML',
//         sku: 'FD-MILK-500',
//         price: 32,
//         stock: 180,
//         color: '',
//         size: '500 ml',
//         material: 'Milk',
//         weight: '500 g',
//         attributes: [
//           {
//             name: 'Fat',
//             value: '4.5%'
//           }
//         ],
//         active: true
//       }
//     ],
//     specifications: {
//       technical: [
//         {
//           id: 'spec-001',
//           name: 'Fat',
//           value: '4.5%'
//         },
//         {
//           id: 'spec-002',
//           name: 'Protein',
//           value: '3.2 g'
//         }
//       ],
//       design: [],
//       performance: [],
//       additional: [
//         {
//           id: 'spec-003',
//           name: 'Storage',
//           value: 'Refrigerated'
//         }
//       ]
//     },
//     nutrition: {
//       foodCategory: 'Dairy',
//       vegType: 'Vegetarian',
//       ingredients: ['Milk'],
//       allergens: ['Milk'],
//       nutritionValues: [
//         {
//           id: 'nut-001',
//           name: 'Energy',
//           value: '62 kcal',
//           unit: 'per 100 ml'
//         },
//         {
//           id: 'nut-002',
//           name: 'Protein',
//           value: '3.2 g',
//           unit: 'per 100 ml'
//         }
//       ],
//       servingSize: '200 ml',
//       netQuantity: '1 L',
//       batchNumber: 'FD20260821A',
//       fssaiLicense: '10000000000000',
//       storageInstructions: 'Keep refrigerated at 2-8°C.'
//     },
//     sellerInformation: {
//       verifiedSeller: true,
//       storeName: 'Fresh Dairy Store',
//       sellerRating: 4.8,
//       location: 'Chennai, Tamil Nadu',
//       responseRate: '98%',
//       responseTime: 'Within 1 hour',
//       customerSupport: 'Available 9 AM - 9 PM'
//     },
//     shipping: {
//       freeShipping: true,
//       shippingAvailable: true,
//       deliveryInformation: 'Same day delivery available.',
//       shippingMethod: 'Local Delivery',
//       shippingCharge: 0,
//       earliestDelivery: 'Same Day',
//       maximumDelivery: '1 Day',
//       shippingFrom: 'Chennai',
//       codAvailable: true
//     },
//     offers: {
//       enabled: true,
//       title: 'Fresh Milk Special Offer',
//       type: 'percentage',
//       value: 10,
//       startDate: '2026-08-21',
//       endDate: '2026-08-31'
//     },
//     coupons: {
//       enabled: true,
//       code: 'MILK10',
//       minimumOrderValue: 300,
//       discount: 10,
//       maximumDiscount: 50
//     },
//     rewardCoins: {
//       coinsEarnedAfterPurchase: 5,
//       coinsRequiredToRedeem: 100,
//       maximumCoinsRedeemable: 50
//     },
//     cancelReturn: {
//       cancellationAvailable: true,
//       cancellationPolicy: 'Cancel before dispatch.',
//       returnable: false,
//       returnUntil: 0,
//       returnPolicy: 'Perishable product cannot be returned.',
//       returnConditions: 'Damaged product must be reported immediately.',
//       refundMethod: 'Original Payment Method',
//       replacementAvailable: true
//     },
//     warrantyDetails: {
//       available: false,
//       duration: '',
//       type: '',
//       provider: '',
//       description: ''
//     },
//     compliance: {
//       certifications: ['FSSAI'],
//       bis: false,
//       isi: false,
//       ce: false,
//       rohs: false,
//       fssai: true,
//       countryOfOrigin: 'India'
//     },
//     seo: {
//       metaTitle: 'Premium Fresh Whole Milk 1L',
//       metaDescription: 'Buy fresh premium whole milk online.',
//       keywords: ['fresh milk', 'whole milk', 'dairy milk', 'milk 1 litre'],
//       slug: 'premium-fresh-whole-milk-1l'
//     }
//   },

//   {
//     id: 'product-002',
//     basic: {
//       productName: 'Organic Basmati Rice',
//       productType: 'Grocery',
//       category: 'Grocery',
//       subcategory: 'Rice',
//       brand: 'Nature Basket',
//       sku: 'NB-RICE-005',
//       seller: 'Nature Basket Store',
//       productStatus: 'Active',
//       price: 499,
//       oldPrice: 599,
//       discount: 16.69,
//       tax: 5,
//       stockQuantity: 120,
//       lowStockAlert: 15,
//       unit: '5 kg',
//       minimumOrderQuantity: 1,
//       badge: 'Organic',
//       tags: ['rice', 'basmati', 'organic', 'grocery'],
//       manufacturingDate: '2026-07-15',
//       expiryDate: '2027-07-15',
//       returnUntil: 7,
//       warranty: 'Not Applicable',
//       countryOfOrigin: 'India',
//       manufacturer: 'Nature Basket Foods',
//       subDescription: 'Premium long-grain organic basmati rice.',
//       description:
//         'Aromatic long-grain basmati rice suitable for biryani, pulao and everyday meals.'
//     },
//     media: {
//       mainImage: {
//         id: 'img-main-002',
//         url: 'https://example.com/products/rice-main.jpg'
//       },
//       galleryImages: [
//         {
//           id: 'img-003',
//           url: 'https://example.com/products/rice-1.jpg'
//         },
//         {
//           id: 'img-004',
//           url: 'https://example.com/products/rice-2.jpg'
//         }
//       ],
//       videos: []
//     },
//     details: {
//       ingredients: ['Organic Basmati Rice'],
//       benefits: ['Long grain', 'Aromatic', 'Organic'],
//       usage: 'Wash and cook with appropriate water.',
//       usageSteps: [
//         {
//           id: 'usage-002',
//           value: 'Wash rice thoroughly.'
//         },
//         {
//           id: 'usage-003',
//           value: 'Soak for 20 minutes.'
//         },
//         {
//           id: 'usage-004',
//           value: 'Cook until soft.'
//         }
//       ],
//       careInstructions: 'Store in a cool and dry place.',
//       safetyWarning: '',
//       whatsInTheBox: '5 kg rice bag'
//     },
//     variants: [
//       {
//         id: 'variant-003',
//         variantName: '5 KG',
//         sku: 'NB-RICE-5KG',
//         price: 499,
//         stock: 120,
//         color: '',
//         size: '5 KG',
//         material: 'Rice',
//         weight: '5 KG',
//         attributes: [],
//         active: true
//       }
//     ],
//     specifications: {
//       technical: [
//         {
//           id: 'spec-004',
//           name: 'Rice Type',
//           value: 'Basmati'
//         },
//         {
//           id: 'spec-005',
//           name: 'Grain Length',
//           value: 'Long Grain'
//         }
//       ],
//       design: [],
//       performance: [],
//       additional: [
//         {
//           id: 'spec-006',
//           name: 'Organic',
//           value: 'Yes'
//         }
//       ]
//     },
//     nutrition: {
//       foodCategory: 'Grains',
//       vegType: 'Vegetarian',
//       ingredients: ['Rice'],
//       allergens: [],
//       nutritionValues: [
//         {
//           id: 'nut-003',
//           name: 'Energy',
//           value: '350 kcal',
//           unit: 'per 100 g'
//         },
//         {
//           id: 'nut-004',
//           name: 'Carbohydrates',
//           value: '78 g',
//           unit: 'per 100 g'
//         }
//       ],
//       servingSize: '100 g',
//       netQuantity: '5 kg',
//       batchNumber: 'NB20260715',
//       fssaiLicense: '10000000000001',
//       storageInstructions: 'Store in a cool, dry place.'
//     },
//     sellerInformation: {
//       verifiedSeller: true,
//       storeName: 'Nature Basket Store',
//       sellerRating: 4.7,
//       location: 'Bengaluru, Karnataka',
//       responseRate: '97%',
//       responseTime: 'Within 2 hours',
//       customerSupport: 'Available 9 AM - 8 PM'
//     },
//     shipping: {
//       freeShipping: true,
//       shippingAvailable: true,
//       deliveryInformation: 'Standard delivery.',
//       shippingMethod: 'Standard',
//       shippingCharge: 0,
//       earliestDelivery: '2 Days',
//       maximumDelivery: '5 Days',
//       shippingFrom: 'Bengaluru',
//       codAvailable: true
//     },
//     offers: {
//       enabled: true,
//       title: 'Rice Festival Offer',
//       type: 'flat',
//       value: 50,
//       startDate: '2026-08-21',
//       endDate: '2026-09-05'
//     },
//     coupons: {
//       enabled: true,
//       code: 'RICE50',
//       minimumOrderValue: 999,
//       discount: 50,
//       maximumDiscount: 50
//     },
//     rewardCoins: {
//       coinsEarnedAfterPurchase: 20,
//       coinsRequiredToRedeem: 100,
//       maximumCoinsRedeemable: 100
//     },
//     cancelReturn: {
//       cancellationAvailable: true,
//       cancellationPolicy: 'Cancel before dispatch.',
//       returnable: true,
//       returnUntil: 7,
//       returnPolicy: 'Return within 7 days.',
//       returnConditions: 'Product must remain unopened.',
//       refundMethod: 'Original Payment Method',
//       replacementAvailable: true
//     },
//     warrantyDetails: {
//       available: false,
//       duration: '',
//       type: '',
//       provider: '',
//       description: ''
//     },
//     compliance: {
//       certifications: ['FSSAI', 'Organic Certification'],
//       bis: false,
//       isi: false,
//       ce: false,
//       rohs: false,
//       fssai: true,
//       countryOfOrigin: 'India'
//     },
//     seo: {
//       metaTitle: 'Organic Basmati Rice 5KG',
//       metaDescription: 'Buy premium organic basmati rice online.',
//       keywords: ['basmati rice', 'organic rice', 'rice 5kg'],
//       slug: 'organic-basmati-rice-5kg'
//     }
//   },

//   {
//     id: 'product-003',
//     basic: {
//       productName: 'Smartphone Pro 5G',
//       productType: 'Mobile',
//       category: 'Electronics',
//       subcategory: 'Mobiles',
//       brand: 'TechPro',
//       sku: 'TP-MOB-1001',
//       seller: 'Tech World',
//       productStatus: 'Active',
//       price: 32999,
//       oldPrice: 36999,
//       discount: 10.81,
//       tax: 18,
//       stockQuantity: 75,
//       lowStockAlert: 10,
//       unit: 'pcs',
//       minimumOrderQuantity: 1,
//       badge: 'New',
//       tags: ['mobile', '5g', 'smartphone', 'android'],
//       manufacturingDate: '2026-08-01',
//       expiryDate: '',
//       returnUntil: 7,
//       warranty: '1 Year',
//       countryOfOrigin: 'India',
//       manufacturer: 'TechPro Electronics',
//       subDescription: 'Powerful 5G smartphone with AMOLED display.',
//       description:
//         'Premium smartphone featuring a high refresh-rate AMOLED display, powerful processor and advanced camera system.'
//     },
//     media: {
//       mainImage: {
//         id: 'img-main-003',
//         url: 'https://example.com/products/mobile-main.jpg'
//       },
//       galleryImages: [
//         {
//           id: 'img-005',
//           url: 'https://example.com/products/mobile-front.jpg'
//         },
//         {
//           id: 'img-006',
//           url: 'https://example.com/products/mobile-back.jpg'
//         },
//         {
//           id: 'img-007',
//           url: 'https://example.com/products/mobile-camera.jpg'
//         }
//       ],
//       videos: [
//         {
//           id: 'video-002',
//           url: 'https://example.com/videos/mobile.mp4',
//           thumbnail: 'https://example.com/products/mobile-video.jpg',
//           title: 'Smartphone Product Overview'
//         }
//       ]
//     },
//     details: {
//       ingredients: [],
//       benefits: ['5G connectivity', 'AMOLED display', 'Fast charging'],
//       usage: 'Use for communication, entertainment and productivity.',
//       usageSteps: [],
//       careInstructions: 'Keep away from water and extreme temperatures.',
//       safetyWarning: 'Use only the supplied or compatible charger.',
//       whatsInTheBox: 'Smartphone, Charger, USB Cable, SIM Tool, Documentation'
//     },
//     variants: [
//       {
//         id: 'variant-004',
//         variantName: '8GB / 128GB Black',
//         sku: 'TP-MOB-8-128-BLK',
//         price: 32999,
//         stock: 40,
//         color: 'Black',
//         size: '128 GB',
//         material: 'Glass / Aluminium',
//         weight: '195 g',
//         attributes: [
//           {
//             name: 'RAM',
//             value: '8 GB'
//           },
//           {
//             name: 'Storage',
//             value: '128 GB'
//           }
//         ],
//         active: true
//       },
//       {
//         id: 'variant-005',
//         variantName: '12GB / 256GB Blue',
//         sku: 'TP-MOB-12-256-BLU',
//         price: 36999,
//         stock: 35,
//         color: 'Blue',
//         size: '256 GB',
//         material: 'Glass / Aluminium',
//         weight: '195 g',
//         attributes: [
//           {
//             name: 'RAM',
//             value: '12 GB'
//           },
//           {
//             name: 'Storage',
//             value: '256 GB'
//           }
//         ],
//         active: true
//       }
//     ],
//     specifications: {
//       technical: [
//         {
//           id: 'spec-007',
//           name: 'Display',
//           value: '6.7 inch AMOLED'
//         },
//         {
//           id: 'spec-008',
//           name: 'Processor',
//           value: 'Octa Core'
//         },
//         {
//           id: 'spec-009',
//           name: 'Battery',
//           value: '5000 mAh'
//         }
//       ],
//       design: [
//         {
//           id: 'spec-010',
//           name: 'Body',
//           value: 'Glass Aluminium'
//         }
//       ],
//       performance: [
//         {
//           id: 'spec-011',
//           name: 'Refresh Rate',
//           value: '120 Hz'
//         }
//       ],
//       additional: [
//         {
//           id: 'spec-012',
//           name: 'Operating System',
//           value: 'Android'
//         }
//       ]
//     },
//     nutrition: {
//       foodCategory: '',
//       vegType: '',
//       ingredients: [],
//       allergens: [],
//       nutritionValues: [],
//       servingSize: '',
//       netQuantity: '',
//       batchNumber: '',
//       fssaiLicense: '',
//       storageInstructions: ''
//     },
//     sellerInformation: {
//       verifiedSeller: true,
//       storeName: 'Tech World',
//       sellerRating: 4.6,
//       location: 'Chennai, Tamil Nadu',
//       responseRate: '99%',
//       responseTime: 'Within 1 hour',
//       customerSupport: '24/7 Support'
//     },
//     shipping: {
//       freeShipping: true,
//       shippingAvailable: true,
//       deliveryInformation: 'Fast doorstep delivery.',
//       shippingMethod: 'Express',
//       shippingCharge: 0,
//       earliestDelivery: '1 Day',
//       maximumDelivery: '3 Days',
//       shippingFrom: 'Chennai',
//       codAvailable: true
//     },
//     offers: {
//       enabled: true,
//       title: 'Smartphone Launch Offer',
//       type: 'percentage',
//       value: 8,
//       startDate: '2026-08-21',
//       endDate: '2026-09-10'
//     },
//     coupons: {
//       enabled: true,
//       code: 'PHONE1000',
//       minimumOrderValue: 20000,
//       discount: 1000,
//       maximumDiscount: 1000
//     },
//     rewardCoins: {
//       coinsEarnedAfterPurchase: 300,
//       coinsRequiredToRedeem: 500,
//       maximumCoinsRedeemable: 1000
//     },
//     cancelReturn: {
//       cancellationAvailable: true,
//       cancellationPolicy: 'Cancel before dispatch.',
//       returnable: true,
//       returnUntil: 7,
//       returnPolicy: '7-day replacement/return subject to terms.',
//       returnConditions: 'Device must not have physical damage.',
//       refundMethod: 'Original Payment Method',
//       replacementAvailable: true
//     },
//     warrantyDetails: {
//       available: true,
//       duration: '1 Year',
//       type: 'Manufacturer Warranty',
//       provider: 'TechPro',
//       description: 'One year limited manufacturer warranty.'
//     },
//     compliance: {
//       certifications: ['BIS', 'CE', 'RoHS'],
//       bis: true,
//       isi: false,
//       ce: true,
//       rohs: true,
//       fssai: false,
//       countryOfOrigin: 'India'
//     },
//     seo: {
//       metaTitle: 'Smartphone Pro 5G 8GB 128GB',
//       metaDescription: 'Buy Smartphone Pro 5G with AMOLED display.',
//       keywords: ['5g mobile', 'smartphone', 'android mobile'],
//       slug: 'smartphone-pro-5g'
//     }
//   },

//   {
//     id: 'product-004',
//     basic: {
//       productName: 'Premium Cotton Casual Shirt',
//       productType: 'Fashion',
//       category: 'Fashion',
//       subcategory: 'Men Shirts',
//       brand: 'Urban Wear',
//       sku: 'UW-SHIRT-101',
//       seller: 'Urban Fashion Store',
//       productStatus: 'Active',
//       price: 1299,
//       oldPrice: 1799,
//       discount: 27.79,
//       tax: 12,
//       stockQuantity: 200,
//       lowStockAlert: 20,
//       unit: 'pcs',
//       minimumOrderQuantity: 1,
//       badge: 'Trending',
//       tags: ['shirt', 'cotton', 'fashion', 'men'],
//       manufacturingDate: '2026-07-01',
//       expiryDate: '',
//       returnUntil: 10,
//       warranty: 'Not Applicable',
//       countryOfOrigin: 'India',
//       manufacturer: 'Urban Wear Pvt Ltd',
//       subDescription: 'Comfortable premium cotton casual shirt.',
//       description:
//         'Stylish breathable cotton casual shirt designed for everyday wear.'
//     },
//     media: {
//       mainImage: {
//         id: 'img-main-004',
//         url: 'https://example.com/products/shirt-main.jpg'
//       },
//       galleryImages: [
//         {
//           id: 'img-008',
//           url: 'https://example.com/products/shirt-front.jpg'
//         },
//         {
//           id: 'img-009',
//           url: 'https://example.com/products/shirt-back.jpg'
//         }
//       ],
//       videos: []
//     },
//     details: {
//       ingredients: [],
//       benefits: ['Breathable fabric', 'Comfortable fit', 'Easy maintenance'],
//       usage: 'Suitable for casual and semi-casual occasions.',
//       usageSteps: [],
//       careInstructions: 'Machine wash cold.',
//       safetyWarning: '',
//       whatsInTheBox: '1 Shirt'
//     },
//     variants: [
//       {
//         id: 'variant-006',
//         variantName: 'Blue / M',
//         sku: 'UW-SHIRT-BLU-M',
//         price: 1299,
//         stock: 50,
//         color: 'Blue',
//         size: 'M',
//         material: 'Cotton',
//         weight: '250 g',
//         attributes: [],
//         active: true
//       },
//       {
//         id: 'variant-007',
//         variantName: 'Blue / L',
//         sku: 'UW-SHIRT-BLU-L',
//         price: 1299,
//         stock: 70,
//         color: 'Blue',
//         size: 'L',
//         material: 'Cotton',
//         weight: '270 g',
//         attributes: [],
//         active: true
//       }
//     ],
//     specifications: {
//       technical: [
//         {
//           id: 'spec-013',
//           name: 'Fabric',
//           value: '100% Cotton'
//         }
//       ],
//       design: [
//         {
//           id: 'spec-014',
//           name: 'Pattern',
//           value: 'Solid'
//         },
//         {
//           id: 'spec-015',
//           name: 'Fit',
//           value: 'Regular'
//         }
//       ],
//       performance: [
//         {
//           id: 'spec-016',
//           name: 'Breathability',
//           value: 'High'
//         }
//       ],
//       additional: []
//     },
//     nutrition: {
//       foodCategory: '',
//       vegType: '',
//       ingredients: [],
//       allergens: [],
//       nutritionValues: [],
//       servingSize: '',
//       netQuantity: '',
//       batchNumber: '',
//       fssaiLicense: '',
//       storageInstructions: ''
//     },
//     sellerInformation: {
//       verifiedSeller: true,
//       storeName: 'Urban Fashion Store',
//       sellerRating: 4.5,
//       location: 'Mumbai, Maharashtra',
//       responseRate: '96%',
//       responseTime: 'Within 3 hours',
//       customerSupport: '10 AM - 8 PM'
//     },
//     shipping: {
//       freeShipping: true,
//       shippingAvailable: true,
//       deliveryInformation: 'Standard fashion delivery.',
//       shippingMethod: 'Standard',
//       shippingCharge: 0,
//       earliestDelivery: '2 Days',
//       maximumDelivery: '6 Days',
//       shippingFrom: 'Mumbai',
//       codAvailable: true
//     },
//     offers: {
//       enabled: true,
//       title: 'Fashion Sale',
//       type: 'percentage',
//       value: 15,
//       startDate: '2026-08-21',
//       endDate: '2026-09-15'
//     },
//     coupons: {
//       enabled: true,
//       code: 'STYLE200',
//       minimumOrderValue: 999,
//       discount: 200,
//       maximumDiscount: 200
//     },
//     rewardCoins: {
//       coinsEarnedAfterPurchase: 25,
//       coinsRequiredToRedeem: 100,
//       maximumCoinsRedeemable: 100
//     },
//     cancelReturn: {
//       cancellationAvailable: true,
//       cancellationPolicy: 'Cancel before dispatch.',
//       returnable: true,
//       returnUntil: 10,
//       returnPolicy: '10-day return.',
//       returnConditions: 'Tags must be attached and product unused.',
//       refundMethod: 'Original Payment Method',
//       replacementAvailable: true
//     },
//     warrantyDetails: {
//       available: false,
//       duration: '',
//       type: '',
//       provider: '',
//       description: ''
//     },
//     compliance: {
//       certifications: [],
//       bis: false,
//       isi: false,
//       ce: false,
//       rohs: false,
//       fssai: false,
//       countryOfOrigin: 'India'
//     },
//     seo: {
//       metaTitle: 'Premium Cotton Casual Shirt',
//       metaDescription: 'Buy premium cotton casual shirt online.',
//       keywords: ['cotton shirt', 'mens shirt', 'casual shirt'],
//       slug: 'premium-cotton-casual-shirt'
//     }
//   },

//   {
//     id: 'product-005',
//     basic: {
//       productName: 'Modern Wooden Study Table',
//       productType: 'Furniture',
//       category: 'Furniture',
//       subcategory: 'Study Tables',
//       brand: 'HomeCraft',
//       sku: 'HC-TABLE-200',
//       seller: 'HomeCraft Furniture',
//       productStatus: 'Active',
//       price: 8999,
//       oldPrice: 10999,
//       discount: 18.18,
//       tax: 18,
//       stockQuantity: 25,
//       lowStockAlert: 5,
//       unit: 'pcs',
//       minimumOrderQuantity: 1,
//       badge: 'Premium',
//       tags: ['table', 'study table', 'wooden furniture'],
//       manufacturingDate: '2026-06-01',
//       expiryDate: '',
//       returnUntil: 7,
//       warranty: '2 Years',
//       countryOfOrigin: 'India',
//       manufacturer: 'HomeCraft Furniture',
//       subDescription: 'Solid wood study table with storage.',
//       description:
//         'Modern study table crafted from durable engineered wood with spacious storage.'
//     },
//     media: {
//       mainImage: {
//         id: 'img-main-005',
//         url: 'https://example.com/products/table-main.jpg'
//       },
//       galleryImages: [
//         {
//           id: 'img-010',
//           url: 'https://example.com/products/table-front.jpg'
//         },
//         {
//           id: 'img-011',
//           url: 'https://example.com/products/table-side.jpg'
//         },
//         {
//           id: 'img-012',
//           url: 'https://example.com/products/table-storage.jpg'
//         }
//       ],
//       videos: []
//     },
//     details: {
//       ingredients: [],
//       benefits: ['Spacious tabletop', 'Storage drawer', 'Durable construction'],
//       usage: 'Suitable for study rooms and home offices.',
//       usageSteps: [],
//       careInstructions: 'Clean using a dry soft cloth.',
//       safetyWarning: 'Do not exceed recommended weight capacity.',
//       whatsInTheBox: 'Study Table, Assembly Hardware, Manual'
//     },
//     variants: [
//       {
//         id: 'variant-008',
//         variantName: 'Walnut',
//         sku: 'HC-TABLE-WAL',
//         price: 8999,
//         stock: 15,
//         color: 'Walnut',
//         size: '120 x 60 cm',
//         material: 'Engineered Wood',
//         weight: '28 kg',
//         attributes: [],
//         active: true
//       }
//     ],
//     specifications: {
//       technical: [
//         {
//           id: 'spec-017',
//           name: 'Material',
//           value: 'Engineered Wood'
//         },
//         {
//           id: 'spec-018',
//           name: 'Dimensions',
//           value: '120 x 60 x 75 cm'
//         }
//       ],
//       design: [
//         {
//           id: 'spec-019',
//           name: 'Finish',
//           value: 'Walnut Finish'
//         }
//       ],
//       performance: [
//         {
//           id: 'spec-020',
//           name: 'Weight Capacity',
//           value: '80 kg'
//         }
//       ],
//       additional: []
//     },
//     nutrition: {
//       foodCategory: '',
//       vegType: '',
//       ingredients: [],
//       allergens: [],
//       nutritionValues: [],
//       servingSize: '',
//       netQuantity: '',
//       batchNumber: '',
//       fssaiLicense: '',
//       storageInstructions: ''
//     },
//     sellerInformation: {
//       verifiedSeller: true,
//       storeName: 'HomeCraft Furniture',
//       sellerRating: 4.7,
//       location: 'Bengaluru, Karnataka',
//       responseRate: '95%',
//       responseTime: 'Within 4 hours',
//       customerSupport: '9 AM - 7 PM'
//     },
//     shipping: {
//       freeShipping: false,
//       shippingAvailable: true,
//       deliveryInformation: 'Large-item doorstep delivery.',
//       shippingMethod: 'Furniture Delivery',
//       shippingCharge: 499,
//       earliestDelivery: '4 Days',
//       maximumDelivery: '10 Days',
//       shippingFrom: 'Bengaluru',
//       codAvailable: true
//     },
//     offers: {
//       enabled: true,
//       title: 'Home Furniture Sale',
//       type: 'flat',
//       value: 1000,
//       startDate: '2026-08-21',
//       endDate: '2026-09-20'
//     },
//     coupons: {
//       enabled: true,
//       code: 'HOME500',
//       minimumOrderValue: 5000,
//       discount: 500,
//       maximumDiscount: 500
//     },
//     rewardCoins: {
//       coinsEarnedAfterPurchase: 150,
//       coinsRequiredToRedeem: 500,
//       maximumCoinsRedeemable: 1000
//     },
//     cancelReturn: {
//       cancellationAvailable: true,
//       cancellationPolicy: 'Cancel before dispatch.',
//       returnable: true,
//       returnUntil: 7,
//       returnPolicy: '7-day return for manufacturing defects.',
//       returnConditions: 'Product must not be damaged by customer.',
//       refundMethod: 'Original Payment Method',
//       replacementAvailable: true
//     },
//     warrantyDetails: {
//       available: true,
//       duration: '2 Years',
//       type: 'Manufacturer Warranty',
//       provider: 'HomeCraft',
//       description: 'Two-year warranty against manufacturing defects.'
//     },
//     compliance: {
//       certifications: [],
//       bis: false,
//       isi: false,
//       ce: false,
//       rohs: false,
//       fssai: false,
//       countryOfOrigin: 'India'
//     },
//     seo: {
//       metaTitle: 'Modern Wooden Study Table',
//       metaDescription: 'Buy modern wooden study table for home office.',
//       keywords: ['study table', 'wooden table', 'home furniture'],
//       slug: 'modern-wooden-study-table'
//     }
//   },

//   {
//     id: 'product-006',
//     basic: {
//       productName: 'Herbal Face Wash',
//       productType: 'Beauty',
//       category: 'Beauty',
//       subcategory: 'Face Wash',
//       brand: 'Nature Glow',
//       sku: 'NG-FW-100',
//       seller: 'Nature Glow Store',
//       productStatus: 'Active',
//       price: 299,
//       oldPrice: 399,
//       discount: 25.06,
//       tax: 18,
//       stockQuantity: 300,
//       lowStockAlert: 30,
//       unit: '100 ml',
//       minimumOrderQuantity: 1,
//       badge: 'Natural',
//       tags: ['face wash', 'herbal', 'beauty', 'skincare'],
//       manufacturingDate: '2026-07-10',
//       expiryDate: '2028-07-10',
//       returnUntil: 7,
//       warranty: 'Not Applicable',
//       countryOfOrigin: 'India',
//       manufacturer: 'Nature Glow Labs',
//       subDescription: 'Gentle herbal face wash for daily cleansing.',
//       description:
//         'A gentle herbal face wash formulated with natural extracts to cleanse and refresh the skin.'
//     },
//     media: {
//       mainImage: {
//         id: 'img-main-006',
//         url: 'https://example.com/products/facewash-main.jpg'
//       },
//       galleryImages: [
//         {
//           id: 'img-013',
//           url: 'https://example.com/products/facewash-1.jpg'
//         },
//         {
//           id: 'img-014',
//           url: 'https://example.com/products/facewash-2.jpg'
//         }
//       ],
//       videos: []
//     },
//     details: {
//       ingredients: ['Aloe Vera', 'Neem Extract', 'Green Tea Extract'],
//       benefits: ['Removes excess oil', 'Cleanses skin', 'Refreshing feel'],
//       usage: 'Apply a small amount to wet face and rinse.',
//       usageSteps: [
//         {
//           id: 'usage-005',
//           value: 'Wet your face.'
//         },
//         {
//           id: 'usage-006',
//           value: 'Apply face wash.'
//         },
//         {
//           id: 'usage-007',
//           value: 'Massage gently and rinse.'
//         }
//       ],
//       careInstructions: 'Store below 30°C.',
//       safetyWarning: 'For external use only.',
//       whatsInTheBox: '100 ml Face Wash'
//     },
//     variants: [
//       {
//         id: 'variant-009',
//         variantName: '100 ML',
//         sku: 'NG-FW-100ML',
//         price: 299,
//         stock: 300,
//         color: '',
//         size: '100 ml',
//         material: 'Cosmetic',
//         weight: '120 g',
//         attributes: [],
//         active: true
//       }
//     ],
//     specifications: {
//       technical: [
//         {
//           id: 'spec-021',
//           name: 'Skin Type',
//           value: 'Normal to Oily'
//         }
//       ],
//       design: [],
//       performance: [
//         {
//           id: 'spec-022',
//           name: 'Formula',
//           value: 'Herbal'
//         }
//       ],
//       additional: [
//         {
//           id: 'spec-023',
//           name: 'Paraben Free',
//           value: 'Yes'
//         }
//       ]
//     },
//     nutrition: {
//       foodCategory: '',
//       vegType: '',
//       ingredients: [],
//       allergens: [],
//       nutritionValues: [],
//       servingSize: '',
//       netQuantity: '',
//       batchNumber: '',
//       fssaiLicense: '',
//       storageInstructions: ''
//     },
//     sellerInformation: {
//       verifiedSeller: true,
//       storeName: 'Nature Glow Store',
//       sellerRating: 4.6,
//       location: 'Hyderabad, Telangana',
//       responseRate: '98%',
//       responseTime: 'Within 2 hours',
//       customerSupport: '9 AM - 8 PM'
//     },
//     shipping: {
//       freeShipping: true,
//       shippingAvailable: true,
//       deliveryInformation: 'Standard beauty product delivery.',
//       shippingMethod: 'Standard',
//       shippingCharge: 0,
//       earliestDelivery: '2 Days',
//       maximumDelivery: '5 Days',
//       shippingFrom: 'Hyderabad',
//       codAvailable: true
//     },
//     offers: {
//       enabled: true,
//       title: 'Beauty Care Offer',
//       type: 'percentage',
//       value: 12,
//       startDate: '2026-08-21',
//       endDate: '2026-09-10'
//     },
//     coupons: {
//       enabled: true,
//       code: 'GLOW50',
//       minimumOrderValue: 499,
//       discount: 50,
//       maximumDiscount: 50
//     },
//     rewardCoins: {
//       coinsEarnedAfterPurchase: 10,
//       coinsRequiredToRedeem: 100,
//       maximumCoinsRedeemable: 50
//     },
//     cancelReturn: {
//       cancellationAvailable: true,
//       cancellationPolicy: 'Cancel before dispatch.',
//       returnable: true,
//       returnUntil: 7,
//       returnPolicy: 'Return within 7 days if unopened.',
//       returnConditions: 'Seal must remain intact.',
//       refundMethod: 'Original Payment Method',
//       replacementAvailable: true
//     },
//     warrantyDetails: {
//       available: false,
//       duration: '',
//       type: '',
//       provider: '',
//       description: ''
//     },
//     compliance: {
//       certifications: ['Cosmetic Compliance'],
//       bis: false,
//       isi: false,
//       ce: false,
//       rohs: false,
//       fssai: false,
//       countryOfOrigin: 'India'
//     },
//     seo: {
//       metaTitle: 'Herbal Face Wash 100ml',
//       metaDescription: 'Buy herbal face wash with aloe vera and neem.',
//       keywords: ['face wash', 'herbal face wash', 'skincare'],
//       slug: 'herbal-face-wash-100ml'
//     }
//   },

//   {
//     id: 'product-007',
//     basic: {
//       productName: 'Professional Football',
//       productType: 'Sports',
//       category: 'Sports',
//       subcategory: 'Football',
//       brand: 'SportMax',
//       sku: 'SM-FOOT-500',
//       seller: 'SportMax Store',
//       productStatus: 'Active',
//       price: 899,
//       oldPrice: 1199,
//       discount: 25.02,
//       tax: 12,
//       stockQuantity: 100,
//       lowStockAlert: 15,
//       unit: 'pcs',
//       minimumOrderQuantity: 1,
//       badge: 'Sports Choice',
//       tags: ['football', 'sports', 'training'],
//       manufacturingDate: '2026-05-01',
//       expiryDate: '',
//       returnUntil: 7,
//       warranty: '6 Months',
//       countryOfOrigin: 'India',
//       manufacturer: 'SportMax India',
//       subDescription: 'Professional training football.',
//       description:
//         'Durable football designed for training, practice and recreational matches.'
//     },
//     media: {
//       mainImage: {
//         id: 'img-main-007',
//         url: 'https://example.com/products/football-main.jpg'
//       },
//       galleryImages: [
//         {
//           id: 'img-015',
//           url: 'https://example.com/products/football-1.jpg'
//         }
//       ],
//       videos: []
//     },
//     details: {
//       ingredients: [],
//       benefits: ['Durable outer layer', 'Good grip', 'Suitable for training'],
//       usage: 'Inflate to recommended pressure.',
//       usageSteps: [],
//       careInstructions: 'Store away from sharp objects.',
//       safetyWarning: 'Do not overinflate.',
//       whatsInTheBox: '1 Football'
//     },
//     variants: [
//       {
//         id: 'variant-010',
//         variantName: 'Size 5',
//         sku: 'SM-FOOT-S5',
//         price: 899,
//         stock: 100,
//         color: 'White/Blue',
//         size: '5',
//         material: 'Synthetic Leather',
//         weight: '430 g',
//         attributes: [],
//         active: true
//       }
//     ],
//     specifications: {
//       technical: [
//         {
//           id: 'spec-024',
//           name: 'Size',
//           value: '5'
//         },
//         {
//           id: 'spec-025',
//           name: 'Material',
//           value: 'Synthetic Leather'
//         }
//       ],
//       design: [
//         {
//           id: 'spec-026',
//           name: 'Pattern',
//           value: 'Printed'
//         }
//       ],
//       performance: [
//         {
//           id: 'spec-027',
//           name: 'Use',
//           value: 'Training / Match'
//         }
//       ],
//       additional: []
//     },
//     nutrition: {
//       foodCategory: '',
//       vegType: '',
//       ingredients: [],
//       allergens: [],
//       nutritionValues: [],
//       servingSize: '',
//       netQuantity: '',
//       batchNumber: '',
//       fssaiLicense: '',
//       storageInstructions: ''
//     },
//     sellerInformation: {
//       verifiedSeller: true,
//       storeName: 'SportMax Store',
//       sellerRating: 4.5,
//       location: 'Pune, Maharashtra',
//       responseRate: '96%',
//       responseTime: 'Within 3 hours',
//       customerSupport: '10 AM - 8 PM'
//     },
//     shipping: {
//       freeShipping: true,
//       shippingAvailable: true,
//       deliveryInformation: 'Standard sports delivery.',
//       shippingMethod: 'Standard',
//       shippingCharge: 0,
//       earliestDelivery: '2 Days',
//       maximumDelivery: '6 Days',
//       shippingFrom: 'Pune',
//       codAvailable: true
//     },
//     offers: {
//       enabled: true,
//       title: 'Sports Week Offer',
//       type: 'percentage',
//       value: 10,
//       startDate: '2026-08-21',
//       endDate: '2026-09-01'
//     },
//     coupons: {
//       enabled: false,
//       code: '',
//       minimumOrderValue: 0,
//       discount: 0,
//       maximumDiscount: 0
//     },
//     rewardCoins: {
//       coinsEarnedAfterPurchase: 10,
//       coinsRequiredToRedeem: 100,
//       maximumCoinsRedeemable: 50
//     },
//     cancelReturn: {
//       cancellationAvailable: true,
//       cancellationPolicy: 'Cancel before dispatch.',
//       returnable: true,
//       returnUntil: 7,
//       returnPolicy: '7-day return.',
//       returnConditions: 'Product must be unused.',
//       refundMethod: 'Original Payment Method',
//       replacementAvailable: true
//     },
//     warrantyDetails: {
//       available: true,
//       duration: '6 Months',
//       type: 'Manufacturer Warranty',
//       provider: 'SportMax',
//       description: 'Manufacturing defect warranty.'
//     },
//     compliance: {
//       certifications: [],
//       bis: false,
//       isi: false,
//       ce: false,
//       rohs: false,
//       fssai: false,
//       countryOfOrigin: 'India'
//     },
//     seo: {
//       metaTitle: 'Professional Football Size 5',
//       metaDescription: 'Buy professional football for training and matches.',
//       keywords: ['football', 'size 5 football', 'sports'],
//       slug: 'professional-football-size-5'
//     }
//   },

//   {
//     id: 'product-008',
//     basic: {
//       productName: 'Gold Plated Elegant Necklace',
//       productType: 'Jewellery',
//       category: 'Jewellery',
//       subcategory: 'Necklaces',
//       brand: 'Royal Jewels',
//       sku: 'RJ-NECK-700',
//       seller: 'Royal Jewels',
//       productStatus: 'Active',
//       price: 2499,
//       oldPrice: 3299,
//       discount: 24.25,
//       tax: 3,
//       stockQuantity: 40,
//       lowStockAlert: 5,
//       unit: 'pcs',
//       minimumOrderQuantity: 1,
//       badge: 'Elegant',
//       tags: ['necklace', 'jewellery', 'gold plated'],
//       manufacturingDate: '2026-07-20',
//       expiryDate: '',
//       returnUntil: 7,
//       warranty: '1 Year',
//       countryOfOrigin: 'India',
//       manufacturer: 'Royal Jewels Pvt Ltd',
//       subDescription: 'Elegant gold-plated necklace for special occasions.',
//       description:
//         'Beautiful gold-plated necklace featuring a traditional-inspired elegant design.'
//     },
//     media: {
//       mainImage: {
//         id: 'img-main-008',
//         url: 'https://example.com/products/necklace-main.jpg'
//       },
//       galleryImages: [
//         {
//           id: 'img-016',
//           url: 'https://example.com/products/necklace-1.jpg'
//         },
//         {
//           id: 'img-017',
//           url: 'https://example.com/products/necklace-2.jpg'
//         }
//       ],
//       videos: []
//     },
//     details: {
//       ingredients: [],
//       benefits: ['Elegant design', 'Lightweight', 'Suitable for occasions'],
//       usage: 'Wear for casual or special occasions.',
//       usageSteps: [],
//       careInstructions: 'Store in a dry jewellery box.',
//       safetyWarning: 'Keep away from chemicals and perfumes.',
//       whatsInTheBox: '1 Necklace, Jewellery Box'
//     },
//     variants: [
//       {
//         id: 'variant-011',
//         variantName: 'Gold Plated',
//         sku: 'RJ-NECK-GOLD',
//         price: 2499,
//         stock: 40,
//         color: 'Gold',
//         size: '18 inch',
//         material: 'Gold Plated Alloy',
//         weight: '18 g',
//         attributes: [],
//         active: true
//       }
//     ],
//     specifications: {
//       technical: [
//         {
//           id: 'spec-028',
//           name: 'Material',
//           value: 'Gold Plated Alloy'
//         },
//         {
//           id: 'spec-029',
//           name: 'Length',
//           value: '18 inch'
//         }
//       ],
//       design: [
//         {
//           id: 'spec-030',
//           name: 'Style',
//           value: 'Traditional'
//         }
//       ],
//       performance: [],
//       additional: [
//         {
//           id: 'spec-031',
//           name: 'Plating',
//           value: 'Gold'
//         }
//       ]
//     },
//     nutrition: {
//       foodCategory: '',
//       vegType: '',
//       ingredients: [],
//       allergens: [],
//       nutritionValues: [],
//       servingSize: '',
//       netQuantity: '',
//       batchNumber: '',
//       fssaiLicense: '',
//       storageInstructions: ''
//     },
//     sellerInformation: {
//       verifiedSeller: true,
//       storeName: 'Royal Jewels',
//       sellerRating: 4.8,
//       location: 'Jaipur, Rajasthan',
//       responseRate: '99%',
//       responseTime: 'Within 1 hour',
//       customerSupport: '10 AM - 9 PM'
//     },
//     shipping: {
//       freeShipping: true,
//       shippingAvailable: true,
//       deliveryInformation: 'Secure jewellery delivery.',
//       shippingMethod: 'Insured Delivery',
//       shippingCharge: 0,
//       earliestDelivery: '3 Days',
//       maximumDelivery: '7 Days',
//       shippingFrom: 'Jaipur',
//       codAvailable: false
//     },
//     offers: {
//       enabled: true,
//       title: 'Jewellery Special',
//       type: 'percentage',
//       value: 10,
//       startDate: '2026-08-21',
//       endDate: '2026-09-15'
//     },
//     coupons: {
//       enabled: true,
//       code: 'JEWEL100',
//       minimumOrderValue: 2000,
//       discount: 100,
//       maximumDiscount: 100
//     },
//     rewardCoins: {
//       coinsEarnedAfterPurchase: 50,
//       coinsRequiredToRedeem: 200,
//       maximumCoinsRedeemable: 250
//     },
//     cancelReturn: {
//       cancellationAvailable: true,
//       cancellationPolicy: 'Cancel before dispatch.',
//       returnable: true,
//       returnUntil: 7,
//       returnPolicy: '7-day return.',
//       returnConditions: 'Product must be returned unused and undamaged.',
//       refundMethod: 'Original Payment Method',
//       replacementAvailable: false
//     },
//     warrantyDetails: {
//       available: true,
//       duration: '1 Year',
//       type: 'Seller Warranty',
//       provider: 'Royal Jewels',
//       description: 'Warranty against manufacturing defects.'
//     },
//     compliance: {
//       certifications: [],
//       bis: false,
//       isi: false,
//       ce: false,
//       rohs: false,
//       fssai: false,
//       countryOfOrigin: 'India'
//     },
//     seo: {
//       metaTitle: 'Gold Plated Elegant Necklace',
//       metaDescription: 'Shop elegant gold plated necklace online.',
//       keywords: ['gold necklace', 'jewellery', 'gold plated necklace'],
//       slug: 'gold-plated-elegant-necklace'
//     }
//   },

//   {
//     id: 'product-009',
//     basic: {
//       productName: 'Premium Dog Food Chicken & Rice',
//       productType: 'Pet',
//       category: 'Pet',
//       subcategory: 'Dog Food',
//       brand: 'PetCare',
//       sku: 'PC-DOG-10KG',
//       seller: 'PetCare Store',
//       productStatus: 'Active',
//       price: 1899,
//       oldPrice: 2199,
//       discount: 13.64,
//       tax: 5,
//       stockQuantity: 80,
//       lowStockAlert: 10,
//       unit: '10 kg',
//       minimumOrderQuantity: 1,
//       badge: 'Pet Favourite',
//       tags: ['dog food', 'pet food', 'chicken'],
//       manufacturingDate: '2026-07-01',
//       expiryDate: '2027-07-01',
//       returnUntil: 3,
//       warranty: 'Not Applicable',
//       countryOfOrigin: 'India',
//       manufacturer: 'PetCare Nutrition Pvt Ltd',
//       subDescription: 'Complete chicken and rice nutrition for adult dogs.',
//       description:
//         'Balanced dog food formulated with chicken, rice, vitamins and minerals for adult dogs.'
//     },
//     media: {
//       mainImage: {
//         id: 'img-main-009',
//         url: 'https://example.com/products/dog-food-main.jpg'
//       },
//       galleryImages: [
//         {
//           id: 'img-018',
//           url: 'https://example.com/products/dog-food-1.jpg'
//         },
//         {
//           id: 'img-019',
//           url: 'https://example.com/products/dog-food-2.jpg'
//         }
//       ],
//       videos: []
//     },
//     details: {
//       ingredients: ['Chicken', 'Rice', 'Vitamins', 'Minerals'],
//       benefits: [
//         'High protein',
//         'Balanced nutrition',
//         'Supports healthy digestion'
//       ],
//       usage: "Feed according to the dog's weight and activity level.",
//       usageSteps: [
//         {
//           id: 'usage-008',
//           value: 'Measure the recommended daily quantity.'
//         },
//         {
//           id: 'usage-009',
//           value: 'Provide fresh drinking water.'
//         }
//       ],
//       careInstructions: 'Store in a cool, dry place after opening.',
//       safetyWarning: 'Not suitable for human consumption.',
//       whatsInTheBox: '10 kg Dog Food Bag'
//     },
//     variants: [
//       {
//         id: 'variant-012',
//         variantName: '10 KG',
//         sku: 'PC-DOG-10KG',
//         price: 1899,
//         stock: 80,
//         color: '',
//         size: '10 KG',
//         material: 'Dry Food',
//         weight: '10 KG',
//         attributes: [],
//         active: true
//       }
//     ],
//     specifications: {
//       technical: [
//         {
//           id: 'spec-032',
//           name: 'Food Type',
//           value: 'Dry Food'
//         },
//         {
//           id: 'spec-033',
//           name: 'Life Stage',
//           value: 'Adult'
//         }
//       ],
//       design: [],
//       performance: [
//         {
//           id: 'spec-034',
//           name: 'Protein',
//           value: '25%'
//         }
//       ],
//       additional: []
//     },
//     nutrition: {
//       foodCategory: 'Pet Food',
//       vegType: 'Non-Vegetarian',
//       ingredients: ['Chicken', 'Rice'],
//       allergens: ['Chicken'],
//       nutritionValues: [
//         {
//           id: 'nut-005',
//           name: 'Protein',
//           value: '25%',
//           unit: 'per 100 g'
//         },
//         {
//           id: 'nut-006',
//           name: 'Fat',
//           value: '12%',
//           unit: 'per 100 g'
//         }
//       ],
//       servingSize: 'Based on dog weight',
//       netQuantity: '10 kg',
//       batchNumber: 'PC20260701',
//       fssaiLicense: '10000000000002',
//       storageInstructions: 'Store in a cool dry place.'
//     },
//     sellerInformation: {
//       verifiedSeller: true,
//       storeName: 'PetCare Store',
//       sellerRating: 4.7,
//       location: 'Chennai, Tamil Nadu',
//       responseRate: '97%',
//       responseTime: 'Within 2 hours',
//       customerSupport: '9 AM - 8 PM'
//     },
//     shipping: {
//       freeShipping: true,
//       shippingAvailable: true,
//       deliveryInformation: 'Pet product delivery.',
//       shippingMethod: 'Standard',
//       shippingCharge: 0,
//       earliestDelivery: '2 Days',
//       maximumDelivery: '5 Days',
//       shippingFrom: 'Chennai',
//       codAvailable: true
//     },
//     offers: {
//       enabled: true,
//       title: 'Pet Care Offer',
//       type: 'flat',
//       value: 150,
//       startDate: '2026-08-21',
//       endDate: '2026-09-10'
//     },
//     coupons: {
//       enabled: true,
//       code: 'PET100',
//       minimumOrderValue: 999,
//       discount: 100,
//       maximumDiscount: 100
//     },
//     rewardCoins: {
//       coinsEarnedAfterPurchase: 30,
//       coinsRequiredToRedeem: 100,
//       maximumCoinsRedeemable: 100
//     },
//     cancelReturn: {
//       cancellationAvailable: true,
//       cancellationPolicy: 'Cancel before dispatch.',
//       returnable: false,
//       returnUntil: 0,
//       returnPolicy: 'Opened pet food cannot be returned.',
//       returnConditions: 'Damaged sealed packages should be reported.',
//       refundMethod: 'Original Payment Method',
//       replacementAvailable: true
//     },
//     warrantyDetails: {
//       available: false,
//       duration: '',
//       type: '',
//       provider: '',
//       description: ''
//     },
//     compliance: {
//       certifications: ['FSSAI'],
//       bis: false,
//       isi: false,
//       ce: false,
//       rohs: false,
//       fssai: true,
//       countryOfOrigin: 'India'
//     },
//     seo: {
//       metaTitle: 'Premium Dog Food Chicken Rice 10KG',
//       metaDescription: 'Buy premium chicken and rice dog food.',
//       keywords: ['dog food', 'pet food', 'chicken dog food'],
//       slug: 'premium-dog-food-chicken-rice-10kg'
//     }
//   },

//   {
//     id: 'product-010',
//     basic: {
//       productName: 'Digital Photo Editing Software License',
//       productType: 'Digital',
//       category: 'Digital',
//       subcategory: 'Software',
//       brand: 'CreativePro',
//       sku: 'CP-SOFT-1YR',
//       seller: 'CreativePro Official',
//       productStatus: 'Active',
//       price: 4999,
//       oldPrice: 6999,
//       discount: 28.58,
//       tax: 18,
//       stockQuantity: 999,
//       lowStockAlert: 50,
//       unit: 'license',
//       minimumOrderQuantity: 1,
//       badge: 'Digital Download',
//       tags: ['software', 'photo editing', 'digital license'],
//       manufacturingDate: '',
//       expiryDate: '',
//       returnUntil: 0,
//       warranty: '1 Year',
//       countryOfOrigin: 'India',
//       manufacturer: 'CreativePro Software',
//       subDescription: 'Professional photo editing software license.',
//       description:
//         'A professional photo editing software license with advanced editing, retouching and export tools.'
//     },
//     media: {
//       mainImage: {
//         id: 'img-main-010',
//         url: 'https://example.com/products/software-main.jpg'
//       },
//       galleryImages: [
//         {
//           id: 'img-020',
//           url: 'https://example.com/products/software-ui.jpg'
//         }
//       ],
//       videos: [
//         {
//           id: 'video-003',
//           url: 'https://example.com/videos/software-demo.mp4',
//           thumbnail: 'https://example.com/products/software-video.jpg',
//           title: 'Software Demo'
//         }
//       ]
//     },
//     details: {
//       ingredients: [],
//       benefits: [
//         'Advanced photo editing',
//         'Professional tools',
//         'Cloud support'
//       ],
//       usage: 'Download and activate using the supplied license key.',
//       usageSteps: [
//         {
//           id: 'usage-010',
//           value: 'Download the software.'
//         },
//         {
//           id: 'usage-011',
//           value: 'Install the application.'
//         },
//         {
//           id: 'usage-012',
//           value: 'Enter your license key.'
//         }
//       ],
//       careInstructions: 'Keep your license key secure.',
//       safetyWarning: 'Do not share the license key publicly.',
//       whatsInTheBox: 'Digital License Key and Installation Instructions'
//     },
//     variants: [
//       {
//         id: 'variant-013',
//         variantName: '1 Year License',
//         sku: 'CP-SOFT-1YEAR',
//         price: 4999,
//         stock: 999,
//         color: '',
//         size: '1 Year',
//         material: 'Digital',
//         weight: '0',
//         attributes: [
//           {
//             name: 'Platform',
//             value: 'Windows / macOS'
//           }
//         ],
//         active: true
//       }
//     ],
//     specifications: {
//       technical: [
//         {
//           id: 'spec-035',
//           name: 'Platform',
//           value: 'Windows / macOS'
//         },
//         {
//           id: 'spec-036',
//           name: 'License',
//           value: '1 Year'
//         }
//       ],
//       design: [],
//       performance: [
//         {
//           id: 'spec-037',
//           name: 'Export',
//           value: '4K'
//         }
//       ],
//       additional: [
//         {
//           id: 'spec-038',
//           name: 'Activation',
//           value: 'Online'
//         }
//       ]
//     },
//     nutrition: {
//       foodCategory: '',
//       vegType: '',
//       ingredients: [],
//       allergens: [],
//       nutritionValues: [],
//       servingSize: '',
//       netQuantity: '',
//       batchNumber: '',
//       fssaiLicense: '',
//       storageInstructions: ''
//     },
//     sellerInformation: {
//       verifiedSeller: true,
//       storeName: 'CreativePro Official',
//       sellerRating: 4.9,
//       location: 'Bengaluru, Karnataka',
//       responseRate: '100%',
//       responseTime: 'Within 30 minutes',
//       customerSupport: '24/7 Digital Support'
//     },
//     shipping: {
//       freeShipping: true,
//       shippingAvailable: true,
//       deliveryInformation: 'Instant digital delivery.',
//       shippingMethod: 'Digital Delivery',
//       shippingCharge: 0,
//       earliestDelivery: 'Instant',
//       maximumDelivery: '10 Minutes',
//       shippingFrom: 'Digital',
//       codAvailable: false
//     },
//     offers: {
//       enabled: true,
//       title: 'Software Launch Discount',
//       type: 'percentage',
//       value: 20,
//       startDate: '2026-08-21',
//       endDate: '2026-09-30'
//     },
//     coupons: {
//       enabled: true,
//       code: 'SOFT500',
//       minimumOrderValue: 3000,
//       discount: 500,
//       maximumDiscount: 500
//     },
//     rewardCoins: {
//       coinsEarnedAfterPurchase: 100,
//       coinsRequiredToRedeem: 300,
//       maximumCoinsRedeemable: 500
//     },
//     cancelReturn: {
//       cancellationAvailable: true,
//       cancellationPolicy: 'Cancel before license key delivery.',
//       returnable: false,
//       returnUntil: 0,
//       returnPolicy: 'Digital licenses cannot be returned after activation.',
//       returnConditions:
//         'Unactivated licenses may be reviewed for cancellation.',
//       refundMethod: 'Original Payment Method',
//       replacementAvailable: false
//     },
//     warrantyDetails: {
//       available: true,
//       duration: '1 Year',
//       type: 'Software License Support',
//       provider: 'CreativePro',
//       description: 'One year technical support and license coverage.'
//     },
//     compliance: {
//       certifications: [],
//       bis: false,
//       isi: false,
//       ce: true,
//       rohs: false,
//       fssai: false,
//       countryOfOrigin: 'India'
//     },
//     seo: {
//       metaTitle: 'Professional Photo Editing Software License',
//       metaDescription: 'Buy professional photo editing software license.',
//       keywords: [
//         'photo editing software',
//         'software license',
//         'digital software'
//       ],
//       slug: 'digital-photo-editing-software-license'
//     }
//   }
// ]

// export default products



// ============================================================
// SJR CROWNIA - PRODUCTS DATA (20 Sample Products)
// ============================================================

export const products = [
  {
    id: 'product-001',
    basic: {
      productName: 'Premium Fresh Whole Milk',
      productType: 'Dairy',
      category: 'Food & Dairy',
      subcategory: 'Milk',
      brand: 'Fresh Dairy',
      sku: 'FD-MILK-001',
      seller: 'Fresh Dairy Store',
      productStatus: 'Active',
      price: 60,
      oldPrice: 70,
      discount: 14.29,
      tax: 5,
      stockQuantity: 250,
      lowStockAlert: 25,
      unit: '1 L',
      minimumOrderQuantity: 1,
      badge: 'Best Seller',
      tags: ['milk', 'fresh', 'dairy', 'whole milk'],
      manufacturingDate: '2026-08-21',
      expiryDate: '2026-08-24',
      returnUntil: 0,
      warranty: 'Not Applicable',
      countryOfOrigin: 'India',
      manufacturer: 'Fresh Dairy Foods Pvt Ltd',
      subDescription: 'Fresh full-cream milk delivered daily.',
      description:
        'Premium fresh whole milk sourced from quality dairy farms and processed under hygienic conditions.'
    },
    media: {
      mainImage: {
        id: 'img-main-001',
        url: 'https://picsum.photos/seed/milk-main/800/600',
        name: 'milk-main.jpg',
        type: 'image/jpeg'
      },
      galleryImages: [
        {
          id: 'img-001',
          url: 'https://picsum.photos/seed/milk-1/800/600'
        },
        {
          id: 'img-002',
          url: 'https://picsum.photos/seed/milk-2/800/600'
        }
      ],
      videos: [
        {
          id: 'video-001',
          url: 'https://www.w3schools.com/html/mov_bbb.mp4',
          thumbnail: 'https://picsum.photos/seed/milk-video/800/600',
          title: 'Fresh Milk Processing'
        }
      ]
    },
    details: {
      ingredients: ['Fresh Cow Milk'],
      benefits: ['Rich in calcium', 'Good source of protein', 'Fresh daily'],
      usage: 'Consume directly after refrigeration or use for cooking.',
      usageSteps: [
        { id: 'usage-001', value: 'Keep refrigerated.' },
        { id: 'usage-002', value: 'Consume within the recommended period.' }
      ],
      careInstructions: 'Keep refrigerated.',
      safetyWarning: 'Do not consume if the package is damaged.',
      whatsInTheBox: '1 litre milk pack'
    },
    variants: [
      {
        id: 'variant-001',
        variantName: '1 Litre',
        sku: 'FD-MILK-1L',
        price: 60,
        stock: 250,
        color: '',
        size: '1 L',
        material: 'Milk',
        weight: '1 kg',
        attributes: [{ name: 'Fat', value: '4.5%' }],
        active: true
      },
      {
        id: 'variant-002',
        variantName: '500 ML',
        sku: 'FD-MILK-500',
        price: 32,
        stock: 180,
        color: '',
        size: '500 ml',
        material: 'Milk',
        weight: '500 g',
        attributes: [{ name: 'Fat', value: '4.5%' }],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-001', name: 'Fat', value: '4.5%' },
        { id: 'spec-002', name: 'Protein', value: '3.2 g' }
      ],
      design: [],
      performance: [],
      additional: [
        { id: 'spec-003', name: 'Storage', value: 'Refrigerated' }
      ]
    },
    nutrition: {
      foodCategory: 'Dairy',
      vegType: 'Vegetarian',
      ingredients: ['Milk'],
      allergens: ['Milk'],
      nutritionValues: [
        { id: 'nut-001', name: 'Energy', value: '62 kcal', unit: 'per 100 ml' },
        { id: 'nut-002', name: 'Protein', value: '3.2 g', unit: 'per 100 ml' }
      ],
      servingSize: '200 ml',
      netQuantity: '1 L',
      batchNumber: 'FD20260821A',
      fssaiLicense: '10000000000000',
      storageInstructions: 'Keep refrigerated at 2-8°C.'
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'Fresh Dairy Store',
      sellerRating: 4.8,
      location: 'Chennai, Tamil Nadu',
      responseRate: '98%',
      responseTime: 'Within 1 hour',
      customerSupport: 'Available 9 AM - 9 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Same day delivery available.',
      shippingMethod: 'Local Delivery',
      shippingCharge: 0,
      earliestDelivery: 'Same Day',
      maximumDelivery: '1 Day',
      shippingFrom: 'Chennai',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Fresh Milk Special Offer',
      type: 'percentage',
      value: 10,
      startDate: '2026-08-21',
      endDate: '2026-08-31'
    },
    coupons: {
      enabled: true,
      code: 'MILK10',
      minimumOrderValue: 300,
      discount: 10,
      maximumDiscount: 50
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 5,
      coinsRequiredToRedeem: 100,
      maximumCoinsRedeemable: 50
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: false,
      returnUntil: 0,
      returnPolicy: 'Perishable product cannot be returned.',
      returnConditions: 'Damaged product must be reported immediately.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: false,
      duration: '',
      type: '',
      provider: '',
      description: ''
    },
    compliance: {
      certifications: ['FSSAI'],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: true,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Premium Fresh Whole Milk 1L',
      metaDescription: 'Buy fresh premium whole milk online.',
      keywords: ['fresh milk', 'whole milk', 'dairy milk', 'milk 1 litre'],
      slug: 'premium-fresh-whole-milk-1l'
    }
  },

  {
    id: 'product-002',
    basic: {
      productName: 'Organic Basmati Rice',
      productType: 'Grocery',
      category: 'Grocery',
      subcategory: 'Rice',
      brand: 'Nature Basket',
      sku: 'NB-RICE-005',
      seller: 'Nature Basket Store',
      productStatus: 'Active',
      price: 499,
      oldPrice: 599,
      discount: 16.69,
      tax: 5,
      stockQuantity: 120,
      lowStockAlert: 15,
      unit: '5 kg',
      minimumOrderQuantity: 1,
      badge: 'Organic',
      tags: ['rice', 'basmati', 'organic', 'grocery'],
      manufacturingDate: '2026-07-15',
      expiryDate: '2027-07-15',
      returnUntil: 7,
      warranty: 'Not Applicable',
      countryOfOrigin: 'India',
      manufacturer: 'Nature Basket Foods',
      subDescription: 'Premium long-grain organic basmati rice.',
      description:
        'Aromatic long-grain basmati rice suitable for biryani, pulao and everyday meals.'
    },
    media: {
      mainImage: {
        id: 'img-main-002',
        url: 'https://picsum.photos/seed/rice-main/800/600'
      },
      galleryImages: [
        { id: 'img-003', url: 'https://picsum.photos/seed/rice-1/800/600' },
        { id: 'img-004', url: 'https://picsum.photos/seed/rice-2/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: ['Organic Basmati Rice'],
      benefits: ['Long grain', 'Aromatic', 'Organic'],
      usage: 'Wash and cook with appropriate water.',
      usageSteps: [
        { id: 'usage-003', value: 'Wash rice thoroughly.' },
        { id: 'usage-004', value: 'Soak for 20 minutes.' },
        { id: 'usage-005', value: 'Cook until soft.' }
      ],
      careInstructions: 'Store in a cool and dry place.',
      safetyWarning: '',
      whatsInTheBox: '5 kg rice bag'
    },
    variants: [
      {
        id: 'variant-003',
        variantName: '5 KG',
        sku: 'NB-RICE-5KG',
        price: 499,
        stock: 120,
        color: '',
        size: '5 KG',
        material: 'Rice',
        weight: '5 KG',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-004', name: 'Rice Type', value: 'Basmati' },
        { id: 'spec-005', name: 'Grain Length', value: 'Long Grain' }
      ],
      design: [],
      performance: [],
      additional: [{ id: 'spec-006', name: 'Organic', value: 'Yes' }]
    },
    nutrition: {
      foodCategory: 'Grains',
      vegType: 'Vegetarian',
      ingredients: ['Rice'],
      allergens: [],
      nutritionValues: [
        { id: 'nut-003', name: 'Energy', value: '350 kcal', unit: 'per 100 g' },
        { id: 'nut-004', name: 'Carbohydrates', value: '78 g', unit: 'per 100 g' }
      ],
      servingSize: '100 g',
      netQuantity: '5 kg',
      batchNumber: 'NB20260715',
      fssaiLicense: '10000000000001',
      storageInstructions: 'Store in a cool, dry place.'
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'Nature Basket Store',
      sellerRating: 4.7,
      location: 'Bengaluru, Karnataka',
      responseRate: '97%',
      responseTime: 'Within 2 hours',
      customerSupport: 'Available 9 AM - 8 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Standard delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 0,
      earliestDelivery: '2 Days',
      maximumDelivery: '5 Days',
      shippingFrom: 'Bengaluru',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Rice Festival Offer',
      type: 'flat',
      value: 50,
      startDate: '2026-08-21',
      endDate: '2026-09-05'
    },
    coupons: {
      enabled: true,
      code: 'RICE50',
      minimumOrderValue: 999,
      discount: 50,
      maximumDiscount: 50
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 20,
      coinsRequiredToRedeem: 100,
      maximumCoinsRedeemable: 100
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: 'Return within 7 days.',
      returnConditions: 'Product must remain unopened.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: false,
      duration: '',
      type: '',
      provider: '',
      description: ''
    },
    compliance: {
      certifications: ['FSSAI', 'Organic Certification'],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: true,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Organic Basmati Rice 5KG',
      metaDescription: 'Buy premium organic basmati rice online.',
      keywords: ['basmati rice', 'organic rice', 'rice 5kg'],
      slug: 'organic-basmati-rice-5kg'
    }
  },

  {
    id: 'product-003',
    basic: {
      productName: 'Smartphone Pro 5G',
      productType: 'Mobile',
      category: 'Electronics',
      subcategory: 'Mobiles',
      brand: 'TechPro',
      sku: 'TP-MOB-1001',
      seller: 'Tech World',
      productStatus: 'Active',
      price: 32999,
      oldPrice: 36999,
      discount: 10.81,
      tax: 18,
      stockQuantity: 75,
      lowStockAlert: 10,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'New',
      tags: ['mobile', '5g', 'smartphone', 'android'],
      manufacturingDate: '2026-08-01',
      expiryDate: '',
      returnUntil: 7,
      warranty: '1 Year',
      countryOfOrigin: 'India',
      manufacturer: 'TechPro Electronics',
      subDescription: 'Powerful 5G smartphone with AMOLED display.',
      description:
        'Premium smartphone featuring a high refresh-rate AMOLED display, powerful processor and advanced camera system.'
    },
    media: {
      mainImage: {
        id: 'img-main-003',
        url: 'https://picsum.photos/seed/mobile-main/800/600'
      },
      galleryImages: [
        { id: 'img-005', url: 'https://picsum.photos/seed/mobile-front/800/600' },
        { id: 'img-006', url: 'https://picsum.photos/seed/mobile-back/800/600' },
        { id: 'img-007', url: 'https://picsum.photos/seed/mobile-camera/800/600' }
      ],
      videos: [
        {
          id: 'video-002',
          url: 'https://www.w3schools.com/html/mov_bbb.mp4',
          thumbnail: 'https://picsum.photos/seed/mobile-video/800/600',
          title: 'Smartphone Product Overview'
        }
      ]
    },
    details: {
      ingredients: [],
      benefits: ['5G connectivity', 'AMOLED display', 'Fast charging'],
      usage: 'Use for communication, entertainment and productivity.',
      usageSteps: [],
      careInstructions: 'Keep away from water and extreme temperatures.',
      safetyWarning: 'Use only the supplied or compatible charger.',
      whatsInTheBox: 'Smartphone, Charger, USB Cable, SIM Tool, Documentation'
    },
    variants: [
      {
        id: 'variant-004',
        variantName: '8GB / 128GB Black',
        sku: 'TP-MOB-8-128-BLK',
        price: 32999,
        stock: 40,
        color: 'Black',
        size: '128 GB',
        material: 'Glass / Aluminium',
        weight: '195 g',
        attributes: [
          { name: 'RAM', value: '8 GB' },
          { name: 'Storage', value: '128 GB' }
        ],
        active: true
      },
      {
        id: 'variant-005',
        variantName: '12GB / 256GB Blue',
        sku: 'TP-MOB-12-256-BLU',
        price: 36999,
        stock: 35,
        color: 'Blue',
        size: '256 GB',
        material: 'Glass / Aluminium',
        weight: '195 g',
        attributes: [
          { name: 'RAM', value: '12 GB' },
          { name: 'Storage', value: '256 GB' }
        ],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-007', name: 'Display', value: '6.7 inch AMOLED' },
        { id: 'spec-008', name: 'Processor', value: 'Octa Core' },
        { id: 'spec-009', name: 'Battery', value: '5000 mAh' }
      ],
      design: [{ id: 'spec-010', name: 'Body', value: 'Glass Aluminium' }],
      performance: [{ id: 'spec-011', name: 'Refresh Rate', value: '120 Hz' }],
      additional: [
        { id: 'spec-012', name: 'Operating System', value: 'Android' }
      ]
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'Tech World',
      sellerRating: 4.6,
      location: 'Chennai, Tamil Nadu',
      responseRate: '99%',
      responseTime: 'Within 1 hour',
      customerSupport: '24/7 Support'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Fast doorstep delivery.',
      shippingMethod: 'Express',
      shippingCharge: 0,
      earliestDelivery: '1 Day',
      maximumDelivery: '3 Days',
      shippingFrom: 'Chennai',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Smartphone Launch Offer',
      type: 'percentage',
      value: 8,
      startDate: '2026-08-21',
      endDate: '2026-09-10'
    },
    coupons: {
      enabled: true,
      code: 'PHONE1000',
      minimumOrderValue: 20000,
      discount: 1000,
      maximumDiscount: 1000
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 300,
      coinsRequiredToRedeem: 500,
      maximumCoinsRedeemable: 1000
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day replacement/return subject to terms.',
      returnConditions: 'Device must not have physical damage.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: true,
      duration: '1 Year',
      type: 'Manufacturer Warranty',
      provider: 'TechPro',
      description: 'One year limited manufacturer warranty.'
    },
    compliance: {
      certifications: ['BIS', 'CE', 'RoHS'],
      bis: true,
      isi: false,
      ce: true,
      rohs: true,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Smartphone Pro 5G 8GB 128GB',
      metaDescription: 'Buy Smartphone Pro 5G with AMOLED display.',
      keywords: ['5g mobile', 'smartphone', 'android mobile'],
      slug: 'smartphone-pro-5g'
    }
  },

  {
    id: 'product-004',
    basic: {
      productName: 'Premium Cotton Casual Shirt',
      productType: 'Fashion',
      category: 'Fashion',
      subcategory: 'Men Shirts',
      brand: 'Urban Wear',
      sku: 'UW-SHIRT-101',
      seller: 'Urban Fashion Store',
      productStatus: 'Active',
      price: 1299,
      oldPrice: 1799,
      discount: 27.79,
      tax: 12,
      stockQuantity: 200,
      lowStockAlert: 20,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'Trending',
      tags: ['shirt', 'cotton', 'fashion', 'men'],
      manufacturingDate: '2026-07-01',
      expiryDate: '',
      returnUntil: 10,
      warranty: 'Not Applicable',
      countryOfOrigin: 'India',
      manufacturer: 'Urban Wear Pvt Ltd',
      subDescription: 'Comfortable premium cotton casual shirt.',
      description:
        'Stylish breathable cotton casual shirt designed for everyday wear.'
    },
    media: {
      mainImage: {
        id: 'img-main-004',
        url: 'https://picsum.photos/seed/shirt-main/800/600'
      },
      galleryImages: [
        { id: 'img-008', url: 'https://picsum.photos/seed/shirt-front/800/600' },
        { id: 'img-009', url: 'https://picsum.photos/seed/shirt-back/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: [],
      benefits: ['Breathable fabric', 'Comfortable fit', 'Easy maintenance'],
      usage: 'Suitable for casual and semi-casual occasions.',
      usageSteps: [],
      careInstructions: 'Machine wash cold.',
      safetyWarning: '',
      whatsInTheBox: '1 Shirt'
    },
    variants: [
      {
        id: 'variant-006',
        variantName: 'Blue / M',
        sku: 'UW-SHIRT-BLU-M',
        price: 1299,
        stock: 50,
        color: 'Blue',
        size: 'M',
        material: 'Cotton',
        weight: '250 g',
        attributes: [],
        active: true
      },
      {
        id: 'variant-007',
        variantName: 'Blue / L',
        sku: 'UW-SHIRT-BLU-L',
        price: 1299,
        stock: 70,
        color: 'Blue',
        size: 'L',
        material: 'Cotton',
        weight: '270 g',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [{ id: 'spec-013', name: 'Fabric', value: '100% Cotton' }],
      design: [
        { id: 'spec-014', name: 'Pattern', value: 'Solid' },
        { id: 'spec-015', name: 'Fit', value: 'Regular' }
      ],
      performance: [{ id: 'spec-016', name: 'Breathability', value: 'High' }],
      additional: []
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'Urban Fashion Store',
      sellerRating: 4.5,
      location: 'Mumbai, Maharashtra',
      responseRate: '96%',
      responseTime: 'Within 3 hours',
      customerSupport: '10 AM - 8 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Standard fashion delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 0,
      earliestDelivery: '2 Days',
      maximumDelivery: '6 Days',
      shippingFrom: 'Mumbai',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Fashion Sale',
      type: 'percentage',
      value: 15,
      startDate: '2026-08-21',
      endDate: '2026-09-15'
    },
    coupons: {
      enabled: true,
      code: 'STYLE200',
      minimumOrderValue: 999,
      discount: 200,
      maximumDiscount: 200
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 25,
      coinsRequiredToRedeem: 100,
      maximumCoinsRedeemable: 100
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 10,
      returnPolicy: '10-day return.',
      returnConditions: 'Tags must be attached and product unused.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: false,
      duration: '',
      type: '',
      provider: '',
      description: ''
    },
    compliance: {
      certifications: [],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Premium Cotton Casual Shirt',
      metaDescription: 'Buy premium cotton casual shirt online.',
      keywords: ['cotton shirt', 'mens shirt', 'casual shirt'],
      slug: 'premium-cotton-casual-shirt'
    }
  },

  {
    id: 'product-005',
    basic: {
      productName: 'Modern Wooden Study Table',
      productType: 'Furniture',
      category: 'Furniture',
      subcategory: 'Study Tables',
      brand: 'HomeCraft',
      sku: 'HC-TABLE-200',
      seller: 'HomeCraft Furniture',
      productStatus: 'Active',
      price: 8999,
      oldPrice: 10999,
      discount: 18.18,
      tax: 18,
      stockQuantity: 25,
      lowStockAlert: 5,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'Premium',
      tags: ['table', 'study table', 'wooden furniture'],
      manufacturingDate: '2026-06-01',
      expiryDate: '',
      returnUntil: 7,
      warranty: '2 Years',
      countryOfOrigin: 'India',
      manufacturer: 'HomeCraft Furniture',
      subDescription: 'Solid wood study table with storage.',
      description:
        'Modern study table crafted from durable engineered wood with spacious storage.'
    },
    media: {
      mainImage: {
        id: 'img-main-005',
        url: 'https://picsum.photos/seed/table-main/800/600'
      },
      galleryImages: [
        { id: 'img-010', url: 'https://picsum.photos/seed/table-front/800/600' },
        { id: 'img-011', url: 'https://picsum.photos/seed/table-side/800/600' },
        { id: 'img-012', url: 'https://picsum.photos/seed/table-storage/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: [],
      benefits: ['Spacious tabletop', 'Storage drawer', 'Durable construction'],
      usage: 'Suitable for study rooms and home offices.',
      usageSteps: [],
      careInstructions: 'Clean using a dry soft cloth.',
      safetyWarning: 'Do not exceed recommended weight capacity.',
      whatsInTheBox: 'Study Table, Assembly Hardware, Manual'
    },
    variants: [
      {
        id: 'variant-008',
        variantName: 'Walnut',
        sku: 'HC-TABLE-WAL',
        price: 8999,
        stock: 15,
        color: 'Walnut',
        size: '120 x 60 cm',
        material: 'Engineered Wood',
        weight: '28 kg',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-017', name: 'Material', value: 'Engineered Wood' },
        { id: 'spec-018', name: 'Dimensions', value: '120 x 60 x 75 cm' }
      ],
      design: [{ id: 'spec-019', name: 'Finish', value: 'Walnut Finish' }],
      performance: [{ id: 'spec-020', name: 'Weight Capacity', value: '80 kg' }],
      additional: []
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'HomeCraft Furniture',
      sellerRating: 4.7,
      location: 'Bengaluru, Karnataka',
      responseRate: '95%',
      responseTime: 'Within 4 hours',
      customerSupport: '9 AM - 7 PM'
    },
    shipping: {
      freeShipping: false,
      shippingAvailable: true,
      deliveryInformation: 'Large-item doorstep delivery.',
      shippingMethod: 'Furniture Delivery',
      shippingCharge: 499,
      earliestDelivery: '4 Days',
      maximumDelivery: '10 Days',
      shippingFrom: 'Bengaluru',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Home Furniture Sale',
      type: 'flat',
      value: 1000,
      startDate: '2026-08-21',
      endDate: '2026-09-20'
    },
    coupons: {
      enabled: true,
      code: 'HOME500',
      minimumOrderValue: 5000,
      discount: 500,
      maximumDiscount: 500
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 150,
      coinsRequiredToRedeem: 500,
      maximumCoinsRedeemable: 1000
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day return for manufacturing defects.',
      returnConditions: 'Product must not be damaged by customer.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: true,
      duration: '2 Years',
      type: 'Manufacturer Warranty',
      provider: 'HomeCraft',
      description: 'Two-year warranty against manufacturing defects.'
    },
    compliance: {
      certifications: [],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Modern Wooden Study Table',
      metaDescription: 'Buy modern wooden study table for home office.',
      keywords: ['study table', 'wooden table', 'home furniture'],
      slug: 'modern-wooden-study-table'
    }
  },

  {
    id: 'product-006',
    basic: {
      productName: 'Herbal Face Wash',
      productType: 'Beauty',
      category: 'Beauty',
      subcategory: 'Face Wash',
      brand: 'Nature Glow',
      sku: 'NG-FW-100',
      seller: 'Nature Glow Store',
      productStatus: 'Active',
      price: 299,
      oldPrice: 399,
      discount: 25.06,
      tax: 18,
      stockQuantity: 300,
      lowStockAlert: 30,
      unit: '100 ml',
      minimumOrderQuantity: 1,
      badge: 'Natural',
      tags: ['face wash', 'herbal', 'beauty', 'skincare'],
      manufacturingDate: '2026-07-10',
      expiryDate: '2028-07-10',
      returnUntil: 7,
      warranty: 'Not Applicable',
      countryOfOrigin: 'India',
      manufacturer: 'Nature Glow Labs',
      subDescription: 'Gentle herbal face wash for daily cleansing.',
      description:
        'A gentle herbal face wash formulated with natural extracts to cleanse and refresh the skin.'
    },
    media: {
      mainImage: {
        id: 'img-main-006',
        url: 'https://picsum.photos/seed/facewash-main/800/600'
      },
      galleryImages: [
        { id: 'img-013', url: 'https://picsum.photos/seed/facewash-1/800/600' },
        { id: 'img-014', url: 'https://picsum.photos/seed/facewash-2/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: ['Aloe Vera', 'Neem Extract', 'Green Tea Extract'],
      benefits: ['Removes excess oil', 'Cleanses skin', 'Refreshing feel'],
      usage: 'Apply a small amount to wet face and rinse.',
      usageSteps: [
        { id: 'usage-006', value: 'Wet your face.' },
        { id: 'usage-007', value: 'Apply face wash.' },
        { id: 'usage-008', value: 'Massage gently and rinse.' }
      ],
      careInstructions: 'Store below 30°C.',
      safetyWarning: 'For external use only.',
      whatsInTheBox: '100 ml Face Wash'
    },
    variants: [
      {
        id: 'variant-009',
        variantName: '100 ML',
        sku: 'NG-FW-100ML',
        price: 299,
        stock: 300,
        color: '',
        size: '100 ml',
        material: 'Cosmetic',
        weight: '120 g',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [{ id: 'spec-021', name: 'Skin Type', value: 'Normal to Oily' }],
      design: [],
      performance: [{ id: 'spec-022', name: 'Formula', value: 'Herbal' }],
      additional: [{ id: 'spec-023', name: 'Paraben Free', value: 'Yes' }]
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'Nature Glow Store',
      sellerRating: 4.6,
      location: 'Hyderabad, Telangana',
      responseRate: '98%',
      responseTime: 'Within 2 hours',
      customerSupport: '9 AM - 8 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Standard beauty product delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 0,
      earliestDelivery: '2 Days',
      maximumDelivery: '5 Days',
      shippingFrom: 'Hyderabad',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Beauty Care Offer',
      type: 'percentage',
      value: 12,
      startDate: '2026-08-21',
      endDate: '2026-09-10'
    },
    coupons: {
      enabled: true,
      code: 'GLOW50',
      minimumOrderValue: 499,
      discount: 50,
      maximumDiscount: 50
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 10,
      coinsRequiredToRedeem: 100,
      maximumCoinsRedeemable: 50
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: 'Return within 7 days if unopened.',
      returnConditions: 'Seal must remain intact.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: false,
      duration: '',
      type: '',
      provider: '',
      description: ''
    },
    compliance: {
      certifications: ['Cosmetic Compliance'],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Herbal Face Wash 100ml',
      metaDescription: 'Buy herbal face wash with aloe vera and neem.',
      keywords: ['face wash', 'herbal face wash', 'skincare'],
      slug: 'herbal-face-wash-100ml'
    }
  },

  {
    id: 'product-007',
    basic: {
      productName: 'Professional Football',
      productType: 'Sports',
      category: 'Sports',
      subcategory: 'Football',
      brand: 'SportMax',
      sku: 'SM-FOOT-500',
      seller: 'SportMax Store',
      productStatus: 'Active',
      price: 899,
      oldPrice: 1199,
      discount: 25.02,
      tax: 12,
      stockQuantity: 100,
      lowStockAlert: 15,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'Sports Choice',
      tags: ['football', 'sports', 'training'],
      manufacturingDate: '2026-05-01',
      expiryDate: '',
      returnUntil: 7,
      warranty: '6 Months',
      countryOfOrigin: 'India',
      manufacturer: 'SportMax India',
      subDescription: 'Professional training football.',
      description:
        'Durable football designed for training, practice and recreational matches.'
    },
    media: {
      mainImage: {
        id: 'img-main-007',
        url: 'https://picsum.photos/seed/football-main/800/600'
      },
      galleryImages: [
        { id: 'img-015', url: 'https://picsum.photos/seed/football-1/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: [],
      benefits: ['Durable outer layer', 'Good grip', 'Suitable for training'],
      usage: 'Inflate to recommended pressure.',
      usageSteps: [],
      careInstructions: 'Store away from sharp objects.',
      safetyWarning: 'Do not overinflate.',
      whatsInTheBox: '1 Football'
    },
    variants: [
      {
        id: 'variant-010',
        variantName: 'Size 5',
        sku: 'SM-FOOT-S5',
        price: 899,
        stock: 100,
        color: 'White/Blue',
        size: '5',
        material: 'Synthetic Leather',
        weight: '430 g',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-024', name: 'Size', value: '5' },
        { id: 'spec-025', name: 'Material', value: 'Synthetic Leather' }
      ],
      design: [{ id: 'spec-026', name: 'Pattern', value: 'Printed' }],
      performance: [{ id: 'spec-027', name: 'Use', value: 'Training / Match' }],
      additional: []
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'SportMax Store',
      sellerRating: 4.5,
      location: 'Pune, Maharashtra',
      responseRate: '96%',
      responseTime: 'Within 3 hours',
      customerSupport: '10 AM - 8 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Standard sports delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 0,
      earliestDelivery: '2 Days',
      maximumDelivery: '6 Days',
      shippingFrom: 'Pune',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Sports Week Offer',
      type: 'percentage',
      value: 10,
      startDate: '2026-08-21',
      endDate: '2026-09-01'
    },
    coupons: {
      enabled: false,
      code: '',
      minimumOrderValue: 0,
      discount: 0,
      maximumDiscount: 0
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 10,
      coinsRequiredToRedeem: 100,
      maximumCoinsRedeemable: 50
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day return.',
      returnConditions: 'Product must be unused.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: true,
      duration: '6 Months',
      type: 'Manufacturer Warranty',
      provider: 'SportMax',
      description: 'Manufacturing defect warranty.'
    },
    compliance: {
      certifications: [],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Professional Football Size 5',
      metaDescription: 'Buy professional football for training and matches.',
      keywords: ['football', 'size 5 football', 'sports'],
      slug: 'professional-football-size-5'
    }
  },

  {
    id: 'product-008',
    basic: {
      productName: 'Gold Plated Elegant Necklace',
      productType: 'Jewellery',
      category: 'Jewellery',
      subcategory: 'Necklaces',
      brand: 'Royal Jewels',
      sku: 'RJ-NECK-700',
      seller: 'Royal Jewels',
      productStatus: 'Active',
      price: 2499,
      oldPrice: 3299,
      discount: 24.25,
      tax: 3,
      stockQuantity: 40,
      lowStockAlert: 5,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'Elegant',
      tags: ['necklace', 'jewellery', 'gold plated'],
      manufacturingDate: '2026-07-20',
      expiryDate: '',
      returnUntil: 7,
      warranty: '1 Year',
      countryOfOrigin: 'India',
      manufacturer: 'Royal Jewels Pvt Ltd',
      subDescription: 'Elegant gold-plated necklace for special occasions.',
      description:
        'Beautiful gold-plated necklace featuring a traditional-inspired elegant design.'
    },
    media: {
      mainImage: {
        id: 'img-main-008',
        url: 'https://picsum.photos/seed/necklace-main/800/600'
      },
      galleryImages: [
        { id: 'img-016', url: 'https://picsum.photos/seed/necklace-1/800/600' },
        { id: 'img-017', url: 'https://picsum.photos/seed/necklace-2/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: [],
      benefits: ['Elegant design', 'Lightweight', 'Suitable for occasions'],
      usage: 'Wear for casual or special occasions.',
      usageSteps: [],
      careInstructions: 'Store in a dry jewellery box.',
      safetyWarning: 'Keep away from chemicals and perfumes.',
      whatsInTheBox: '1 Necklace, Jewellery Box'
    },
    variants: [
      {
        id: 'variant-011',
        variantName: 'Gold Plated',
        sku: 'RJ-NECK-GOLD',
        price: 2499,
        stock: 40,
        color: 'Gold',
        size: '18 inch',
        material: 'Gold Plated Alloy',
        weight: '18 g',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-028', name: 'Material', value: 'Gold Plated Alloy' },
        { id: 'spec-029', name: 'Length', value: '18 inch' }
      ],
      design: [{ id: 'spec-030', name: 'Style', value: 'Traditional' }],
      performance: [],
      additional: [{ id: 'spec-031', name: 'Plating', value: 'Gold' }]
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'Royal Jewels',
      sellerRating: 4.8,
      location: 'Jaipur, Rajasthan',
      responseRate: '99%',
      responseTime: 'Within 1 hour',
      customerSupport: '10 AM - 9 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Secure jewellery delivery.',
      shippingMethod: 'Insured Delivery',
      shippingCharge: 0,
      earliestDelivery: '3 Days',
      maximumDelivery: '7 Days',
      shippingFrom: 'Jaipur',
      codAvailable: false
    },
    offers: {
      enabled: true,
      title: 'Jewellery Special',
      type: 'percentage',
      value: 10,
      startDate: '2026-08-21',
      endDate: '2026-09-15'
    },
    coupons: {
      enabled: true,
      code: 'JEWEL100',
      minimumOrderValue: 2000,
      discount: 100,
      maximumDiscount: 100
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 50,
      coinsRequiredToRedeem: 200,
      maximumCoinsRedeemable: 250
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day return.',
      returnConditions: 'Product must be returned unused and undamaged.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: false
    },
    warrantyDetails: {
      available: true,
      duration: '1 Year',
      type: 'Seller Warranty',
      provider: 'Royal Jewels',
      description: 'Warranty against manufacturing defects.'
    },
    compliance: {
      certifications: [],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Gold Plated Elegant Necklace',
      metaDescription: 'Shop elegant gold plated necklace online.',
      keywords: ['gold necklace', 'jewellery', 'gold plated necklace'],
      slug: 'gold-plated-elegant-necklace'
    }
  },

  {
    id: 'product-009',
    basic: {
      productName: 'Premium Dog Food Chicken & Rice',
      productType: 'Pet',
      category: 'Pet',
      subcategory: 'Dog Food',
      brand: 'PetCare',
      sku: 'PC-DOG-10KG',
      seller: 'PetCare Store',
      productStatus: 'Active',
      price: 1899,
      oldPrice: 2199,
      discount: 13.64,
      tax: 5,
      stockQuantity: 80,
      lowStockAlert: 10,
      unit: '10 kg',
      minimumOrderQuantity: 1,
      badge: 'Pet Favourite',
      tags: ['dog food', 'pet food', 'chicken'],
      manufacturingDate: '2026-07-01',
      expiryDate: '2027-07-01',
      returnUntil: 3,
      warranty: 'Not Applicable',
      countryOfOrigin: 'India',
      manufacturer: 'PetCare Nutrition Pvt Ltd',
      subDescription: 'Complete chicken and rice nutrition for adult dogs.',
      description:
        'Balanced dog food formulated with chicken, rice, vitamins and minerals for adult dogs.'
    },
    media: {
      mainImage: {
        id: 'img-main-009',
        url: 'https://picsum.photos/seed/dogfood-main/800/600'
      },
      galleryImages: [
        { id: 'img-018', url: 'https://picsum.photos/seed/dogfood-1/800/600' },
        { id: 'img-019', url: 'https://picsum.photos/seed/dogfood-2/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: ['Chicken', 'Rice', 'Vitamins', 'Minerals'],
      benefits: [
        'High protein',
        'Balanced nutrition',
        'Supports healthy digestion'
      ],
      usage: "Feed according to the dog's weight and activity level.",
      usageSteps: [
        { id: 'usage-009', value: 'Measure the recommended daily quantity.' },
        { id: 'usage-010', value: 'Provide fresh drinking water.' }
      ],
      careInstructions: 'Store in a cool, dry place after opening.',
      safetyWarning: 'Not suitable for human consumption.',
      whatsInTheBox: '10 kg Dog Food Bag'
    },
    variants: [
      {
        id: 'variant-012',
        variantName: '10 KG',
        sku: 'PC-DOG-10KG',
        price: 1899,
        stock: 80,
        color: '',
        size: '10 KG',
        material: 'Dry Food',
        weight: '10 KG',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-032', name: 'Food Type', value: 'Dry Food' },
        { id: 'spec-033', name: 'Life Stage', value: 'Adult' }
      ],
      design: [],
      performance: [{ id: 'spec-034', name: 'Protein', value: '25%' }],
      additional: []
    },
    nutrition: {
      foodCategory: 'Pet Food',
      vegType: 'Non-Vegetarian',
      ingredients: ['Chicken', 'Rice'],
      allergens: ['Chicken'],
      nutritionValues: [
        { id: 'nut-005', name: 'Protein', value: '25%', unit: 'per 100 g' },
        { id: 'nut-006', name: 'Fat', value: '12%', unit: 'per 100 g' }
      ],
      servingSize: 'Based on dog weight',
      netQuantity: '10 kg',
      batchNumber: 'PC20260701',
      fssaiLicense: '10000000000002',
      storageInstructions: 'Store in a cool dry place.'
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'PetCare Store',
      sellerRating: 4.7,
      location: 'Chennai, Tamil Nadu',
      responseRate: '97%',
      responseTime: 'Within 2 hours',
      customerSupport: '9 AM - 8 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Pet product delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 0,
      earliestDelivery: '2 Days',
      maximumDelivery: '5 Days',
      shippingFrom: 'Chennai',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Pet Care Offer',
      type: 'flat',
      value: 150,
      startDate: '2026-08-21',
      endDate: '2026-09-10'
    },
    coupons: {
      enabled: true,
      code: 'PET100',
      minimumOrderValue: 999,
      discount: 100,
      maximumDiscount: 100
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 30,
      coinsRequiredToRedeem: 100,
      maximumCoinsRedeemable: 100
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: false,
      returnUntil: 0,
      returnPolicy: 'Opened pet food cannot be returned.',
      returnConditions: 'Damaged sealed packages should be reported.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: false,
      duration: '',
      type: '',
      provider: '',
      description: ''
    },
    compliance: {
      certifications: ['FSSAI'],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: true,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Premium Dog Food Chicken Rice 10KG',
      metaDescription: 'Buy premium chicken and rice dog food.',
      keywords: ['dog food', 'pet food', 'chicken dog food'],
      slug: 'premium-dog-food-chicken-rice-10kg'
    }
  },

  {
    id: 'product-010',
    basic: {
      productName: 'Digital Photo Editing Software License',
      productType: 'Digital',
      category: 'Digital',
      subcategory: 'Software',
      brand: 'CreativePro',
      sku: 'CP-SOFT-1YR',
      seller: 'CreativePro Official',
      productStatus: 'Active',
      price: 4999,
      oldPrice: 6999,
      discount: 28.58,
      tax: 18,
      stockQuantity: 999,
      lowStockAlert: 50,
      unit: 'license',
      minimumOrderQuantity: 1,
      badge: 'Digital Download',
      tags: ['software', 'photo editing', 'digital license'],
      manufacturingDate: '',
      expiryDate: '',
      returnUntil: 0,
      warranty: '1 Year',
      countryOfOrigin: 'India',
      manufacturer: 'CreativePro Software',
      subDescription: 'Professional photo editing software license.',
      description:
        'A professional photo editing software license with advanced editing, retouching and export tools.'
    },
    media: {
      mainImage: {
        id: 'img-main-010',
        url: 'https://picsum.photos/seed/software-main/800/600'
      },
      galleryImages: [
        { id: 'img-020', url: 'https://picsum.photos/seed/software-ui/800/600' }
      ],
      videos: [
        {
          id: 'video-003',
          url: 'https://www.w3schools.com/html/mov_bbb.mp4',
          thumbnail: 'https://picsum.photos/seed/software-video/800/600',
          title: 'Software Demo'
        }
      ]
    },
    details: {
      ingredients: [],
      benefits: [
        'Advanced photo editing',
        'Professional tools',
        'Cloud support'
      ],
      usage: 'Download and activate using the supplied license key.',
      usageSteps: [
        { id: 'usage-011', value: 'Download the software.' },
        { id: 'usage-012', value: 'Install the application.' },
        { id: 'usage-013', value: 'Enter your license key.' }
      ],
      careInstructions: 'Keep your license key secure.',
      safetyWarning: 'Do not share the license key publicly.',
      whatsInTheBox: 'Digital License Key and Installation Instructions'
    },
    variants: [
      {
        id: 'variant-013',
        variantName: '1 Year License',
        sku: 'CP-SOFT-1YEAR',
        price: 4999,
        stock: 999,
        color: '',
        size: '1 Year',
        material: 'Digital',
        weight: '0',
        attributes: [{ name: 'Platform', value: 'Windows / macOS' }],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-035', name: 'Platform', value: 'Windows / macOS' },
        { id: 'spec-036', name: 'License', value: '1 Year' }
      ],
      design: [],
      performance: [{ id: 'spec-037', name: 'Export', value: '4K' }],
      additional: [{ id: 'spec-038', name: 'Activation', value: 'Online' }]
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'CreativePro Official',
      sellerRating: 4.9,
      location: 'Bengaluru, Karnataka',
      responseRate: '100%',
      responseTime: 'Within 30 minutes',
      customerSupport: '24/7 Digital Support'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Instant digital delivery.',
      shippingMethod: 'Digital Delivery',
      shippingCharge: 0,
      earliestDelivery: 'Instant',
      maximumDelivery: '10 Minutes',
      shippingFrom: 'Digital',
      codAvailable: false
    },
    offers: {
      enabled: true,
      title: 'Software Launch Discount',
      type: 'percentage',
      value: 20,
      startDate: '2026-08-21',
      endDate: '2026-09-30'
    },
    coupons: {
      enabled: true,
      code: 'SOFT500',
      minimumOrderValue: 3000,
      discount: 500,
      maximumDiscount: 500
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 100,
      coinsRequiredToRedeem: 300,
      maximumCoinsRedeemable: 500
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before license key delivery.',
      returnable: false,
      returnUntil: 0,
      returnPolicy: 'Digital licenses cannot be returned after activation.',
      returnConditions:
        'Unactivated licenses may be reviewed for cancellation.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: false
    },
    warrantyDetails: {
      available: true,
      duration: '1 Year',
      type: 'Software License Support',
      provider: 'CreativePro',
      description: 'One year technical support and license coverage.'
    },
    compliance: {
      certifications: [],
      bis: false,
      isi: false,
      ce: true,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Professional Photo Editing Software License',
      metaDescription: 'Buy professional photo editing software license.',
      keywords: [
        'photo editing software',
        'software license',
        'digital software'
      ],
      slug: 'digital-photo-editing-software-license'
    }
  },

  // ============================================================
  // Products 11-20 (additional samples)
  // ============================================================

  {
    id: 'product-011',
    basic: {
      productName: 'Bluetooth Wireless Headphones',
      productType: 'Electronics',
      category: 'Electronics',
      subcategory: 'Audio',
      brand: 'SoundWave',
      sku: 'SW-HP-300',
      seller: 'SoundWave Store',
      productStatus: 'Active',
      price: 2499,
      oldPrice: 3499,
      discount: 28.58,
      tax: 18,
      stockQuantity: 150,
      lowStockAlert: 15,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'Best Seller',
      tags: ['headphones', 'bluetooth', 'wireless', 'audio'],
      manufacturingDate: '2026-06-15',
      expiryDate: '',
      returnUntil: 7,
      warranty: '1 Year',
      countryOfOrigin: 'India',
      manufacturer: 'SoundWave Electronics',
      subDescription: 'Wireless over-ear headphones with deep bass.',
      description:
        'Comfortable wireless headphones featuring active noise cancellation and 30-hour battery life.'
    },
    media: {
      mainImage: {
        id: 'img-main-011',
        url: 'https://picsum.photos/seed/headphones-main/800/600'
      },
      galleryImages: [
        { id: 'img-021', url: 'https://picsum.photos/seed/headphones-1/800/600' },
        { id: 'img-022', url: 'https://picsum.photos/seed/headphones-2/800/600' }
      ],
      videos: [
        {
          id: 'video-004',
          url: 'https://www.w3schools.com/html/mov_bbb.mp4',
          thumbnail: 'https://picsum.photos/seed/headphones-video/800/600',
          title: 'Headphones Review'
        }
      ]
    },
    details: {
      ingredients: [],
      benefits: ['Noise cancellation', 'Long battery life', 'Comfortable fit'],
      usage: 'Pair with devices via Bluetooth.',
      usageSteps: [],
      careInstructions: 'Keep away from moisture.',
      safetyWarning: 'Avoid listening at high volumes.',
      whatsInTheBox: 'Headphones, USB Cable, Aux Cable, Carry Pouch'
    },
    variants: [
      {
        id: 'variant-014',
        variantName: 'Black',
        sku: 'SW-HP-BLK',
        price: 2499,
        stock: 100,
        color: 'Black',
        size: 'One Size',
        material: 'Plastic / Foam',
        weight: '250 g',
        attributes: [{ name: 'Battery', value: '30 hours' }],
        active: true
      },
      {
        id: 'variant-015',
        variantName: 'White',
        sku: 'SW-HP-WHT',
        price: 2599,
        stock: 50,
        color: 'White',
        size: 'One Size',
        material: 'Plastic / Foam',
        weight: '250 g',
        attributes: [{ name: 'Battery', value: '30 hours' }],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-039', name: 'Driver', value: '40mm' },
        { id: 'spec-040', name: 'Bluetooth', value: '5.3' },
        { id: 'spec-041', name: 'Battery', value: '30 hours' }
      ],
      design: [{ id: 'spec-042', name: 'Type', value: 'Over-Ear' }],
      performance: [{ id: 'spec-043', name: 'Frequency', value: '20Hz-20kHz' }],
      additional: [{ id: 'spec-044', name: 'ANC', value: 'Yes' }]
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'SoundWave Store',
      sellerRating: 4.7,
      location: 'Delhi',
      responseRate: '98%',
      responseTime: 'Within 1 hour',
      customerSupport: '10 AM - 9 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Fast delivery.',
      shippingMethod: 'Express',
      shippingCharge: 0,
      earliestDelivery: '1 Day',
      maximumDelivery: '3 Days',
      shippingFrom: 'Delhi',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Audio Week Sale',
      type: 'percentage',
      value: 15,
      startDate: '2026-08-21',
      endDate: '2026-09-05'
    },
    coupons: {
      enabled: true,
      code: 'AUDIO200',
      minimumOrderValue: 1999,
      discount: 200,
      maximumDiscount: 200
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 80,
      coinsRequiredToRedeem: 300,
      maximumCoinsRedeemable: 500
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day replacement/return.',
      returnConditions: 'Product must be unused.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: true,
      duration: '1 Year',
      type: 'Manufacturer Warranty',
      provider: 'SoundWave',
      description: 'One-year warranty.'
    },
    compliance: {
      certifications: ['BIS', 'CE'],
      bis: true,
      isi: false,
      ce: true,
      rohs: true,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Bluetooth Wireless Headphones',
      metaDescription: 'Buy wireless headphones with ANC.',
      keywords: ['wireless headphones', 'bluetooth headphones', 'ANC'],
      slug: 'bluetooth-wireless-headphones'
    }
  },

  {
    id: 'product-012',
    basic: {
      productName: 'Stainless Steel Water Bottle',
      productType: 'Home & Kitchen',
      category: 'Home & Kitchen',
      subcategory: 'Bottles',
      brand: 'EcoLife',
      sku: 'EL-BTL-001',
      seller: 'EcoLife Store',
      productStatus: 'Active',
      price: 799,
      oldPrice: 999,
      discount: 20.02,
      tax: 12,
      stockQuantity: 500,
      lowStockAlert: 50,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'Eco Friendly',
      tags: ['water bottle', 'steel', 'eco-friendly'],
      manufacturingDate: '2026-07-01',
      expiryDate: '',
      returnUntil: 7,
      warranty: '1 Year',
      countryOfOrigin: 'India',
      manufacturer: 'EcoLife Products',
      subDescription: 'Insulated stainless steel bottle.',
      description:
        'Double-walled vacuum insulated bottle that keeps liquids hot or cold for hours.'
    },
    media: {
      mainImage: {
        id: 'img-main-012',
        url: 'https://picsum.photos/seed/bottle-main/800/600'
      },
      galleryImages: [
        { id: 'img-023', url: 'https://picsum.photos/seed/bottle-1/800/600' },
        { id: 'img-024', url: 'https://picsum.photos/seed/bottle-2/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: [],
      benefits: ['Keeps cold 24h', 'Keeps hot 12h', 'Leak proof'],
      usage: 'Fill with water or beverages.',
      usageSteps: [],
      careInstructions: 'Hand wash recommended.',
      safetyWarning: 'Not suitable for microwave.',
      whatsInTheBox: '1 Water Bottle'
    },
    variants: [
      {
        id: 'variant-016',
        variantName: 'Silver 750ml',
        sku: 'EL-BTL-SIL-750',
        price: 799,
        stock: 500,
        color: 'Silver',
        size: '750 ml',
        material: 'Stainless Steel',
        weight: '350 g',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-045', name: 'Capacity', value: '750 ml' },
        { id: 'spec-046', name: 'Insulation', value: 'Double Wall' }
      ],
      design: [{ id: 'spec-047', name: 'Finish', value: 'Brushed Steel' }],
      performance: [{ id: 'spec-048', name: 'Cold Retention', value: '24 hours' }],
      additional: [{ id: 'spec-049', name: 'Leak Proof', value: 'Yes' }]
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'EcoLife Store',
      sellerRating: 4.6,
      location: 'Chennai',
      responseRate: '97%',
      responseTime: 'Within 2 hours',
      customerSupport: '9 AM - 8 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Standard delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 0,
      earliestDelivery: '2 Days',
      maximumDelivery: '5 Days',
      shippingFrom: 'Chennai',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Kitchen Essentials',
      type: 'flat',
      value: 50,
      startDate: '2026-08-21',
      endDate: '2026-09-10'
    },
    coupons: {
      enabled: false,
      code: '',
      minimumOrderValue: 0,
      discount: 0,
      maximumDiscount: 0
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 10,
      coinsRequiredToRedeem: 100,
      maximumCoinsRedeemable: 50
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day return.',
      returnConditions: 'Product must be unused.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: true,
      duration: '1 Year',
      type: 'Manufacturer Warranty',
      provider: 'EcoLife',
      description: 'Warranty against manufacturing defects.'
    },
    compliance: {
      certifications: [],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Stainless Steel Water Bottle 750ml',
      metaDescription: 'Buy insulated stainless steel water bottle.',
      keywords: ['water bottle', 'steel bottle', 'insulated bottle'],
      slug: 'stainless-steel-water-bottle-750ml'
    }
  },

  {
    id: 'product-013',
    basic: {
      productName: 'Wireless Mouse',
      productType: 'Electronics',
      category: 'Electronics',
      subcategory: 'Accessories',
      brand: 'TechPro',
      sku: 'TP-MSE-500',
      seller: 'Tech World',
      productStatus: 'Active',
      price: 599,
      oldPrice: 999,
      discount: 40.04,
      tax: 18,
      stockQuantity: 400,
      lowStockAlert: 40,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'Best Value',
      tags: ['mouse', 'wireless', 'accessories'],
      manufacturingDate: '2026-06-10',
      expiryDate: '',
      returnUntil: 7,
      warranty: '1 Year',
      countryOfOrigin: 'India',
      manufacturer: 'TechPro',
      subDescription: 'Ergonomic wireless mouse.',
      description:
        'Silent-click wireless mouse with adjustable DPI and long battery life.'
    },
    media: {
      mainImage: {
        id: 'img-main-013',
        url: 'https://picsum.photos/seed/mouse-main/800/600'
      },
      galleryImages: [
        { id: 'img-025', url: 'https://picsum.photos/seed/mouse-1/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: [],
      benefits: ['Wireless freedom', 'Silent clicks', 'Adjustable DPI'],
      usage: 'Insert USB receiver and use.',
      usageSteps: [],
      careInstructions: 'Keep away from dust.',
      safetyWarning: '',
      whatsInTheBox: 'Wireless Mouse, USB Receiver, Batteries'
    },
    variants: [
      {
        id: 'variant-017',
        variantName: 'Black',
        sku: 'TP-MSE-BLK',
        price: 599,
        stock: 400,
        color: 'Black',
        size: 'Standard',
        material: 'Plastic',
        weight: '80 g',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-050', name: 'DPI', value: '1600' },
        { id: 'spec-051', name: 'Connection', value: '2.4GHz Wireless' }
      ],
      design: [{ id: 'spec-052', name: 'Buttons', value: '3' }],
      performance: [{ id: 'spec-053', name: 'Battery Life', value: '12 months' }],
      additional: []
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'Tech World',
      sellerRating: 4.6,
      location: 'Chennai',
      responseRate: '99%',
      responseTime: 'Within 1 hour',
      customerSupport: '24/7'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Express delivery.',
      shippingMethod: 'Express',
      shippingCharge: 0,
      earliestDelivery: '1 Day',
      maximumDelivery: '2 Days',
      shippingFrom: 'Chennai',
      codAvailable: true
    },
    offers: {
      enabled: false,
      title: '',
      type: 'percentage',
      value: 0,
      startDate: '',
      endDate: ''
    },
    coupons: {
      enabled: false,
      code: '',
      minimumOrderValue: 0,
      discount: 0,
      maximumDiscount: 0
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 10,
      coinsRequiredToRedeem: 100,
      maximumCoinsRedeemable: 50
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day return.',
      returnConditions: 'Product must be unused.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: true,
      duration: '1 Year',
      type: 'Manufacturer Warranty',
      provider: 'TechPro',
      description: 'One-year warranty.'
    },
    compliance: {
      certifications: ['BIS', 'CE', 'RoHS'],
      bis: true,
      isi: false,
      ce: true,
      rohs: true,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Wireless Mouse',
      metaDescription: 'Buy wireless mouse for laptop and PC.',
      keywords: ['wireless mouse', 'computer mouse', 'silent mouse'],
      slug: 'wireless-mouse'
    }
  },

  {
    id: 'product-014',
    basic: {
      productName: 'Cotton Bedsheet - King Size',
      productType: 'Home & Kitchen',
      category: 'Home & Kitchen',
      subcategory: 'Bedding',
      brand: 'ComfortHome',
      sku: 'CH-BED-KING',
      seller: 'ComfortHome Store',
      productStatus: 'Active',
      price: 1499,
      oldPrice: 1999,
      discount: 25.01,
      tax: 12,
      stockQuantity: 80,
      lowStockAlert: 10,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'Premium',
      tags: ['bedsheet', 'cotton', 'king size'],
      manufacturingDate: '2026-05-20',
      expiryDate: '',
      returnUntil: 7,
      warranty: 'Not Applicable',
      countryOfOrigin: 'India',
      manufacturer: 'ComfortHome Textiles',
      subDescription: 'Soft cotton bedsheet with pillow covers.',
      description:
        'Breathable 100% cotton king-size bedsheet with matching pillow covers.'
    },
    media: {
      mainImage: {
        id: 'img-main-014',
        url: 'https://picsum.photos/seed/bedsheet-main/800/600'
      },
      galleryImages: [
        { id: 'img-026', url: 'https://picsum.photos/seed/bedsheet-1/800/600' },
        { id: 'img-027', url: 'https://picsum.photos/seed/bedsheet-2/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: [],
      benefits: ['Soft fabric', 'Breathable', 'Fade resistant'],
      usage: 'Fit onto king-size mattress.',
      usageSteps: [],
      careInstructions: 'Machine wash warm.',
      safetyWarning: '',
      whatsInTheBox: '1 Bedsheet, 2 Pillow Covers'
    },
    variants: [
      {
        id: 'variant-018',
        variantName: 'Blue King',
        sku: 'CH-BED-KING-BLU',
        price: 1499,
        stock: 80,
        color: 'Blue',
        size: 'King',
        material: 'Cotton',
        weight: '800 g',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-054', name: 'Thread Count', value: '300' },
        { id: 'spec-055', name: 'Material', value: '100% Cotton' }
      ],
      design: [{ id: 'spec-056', name: 'Pattern', value: 'Floral' }],
      performance: [{ id: 'spec-057', name: 'Breathability', value: 'High' }],
      additional: []
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'ComfortHome Store',
      sellerRating: 4.5,
      location: 'Surat, Gujarat',
      responseRate: '95%',
      responseTime: 'Within 3 hours',
      customerSupport: '10 AM - 8 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Standard delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 0,
      earliestDelivery: '3 Days',
      maximumDelivery: '7 Days',
      shippingFrom: 'Surat',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Home Comfort Sale',
      type: 'percentage',
      value: 18,
      startDate: '2026-08-21',
      endDate: '2026-09-15'
    },
    coupons: {
      enabled: true,
      code: 'COMFORT150',
      minimumOrderValue: 999,
      discount: 150,
      maximumDiscount: 150
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 30,
      coinsRequiredToRedeem: 200,
      maximumCoinsRedeemable: 200
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day return.',
      returnConditions: 'Product must be unused.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: false,
      duration: '',
      type: '',
      provider: '',
      description: ''
    },
    compliance: {
      certifications: [],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Cotton Bedsheet King Size',
      metaDescription: 'Buy soft cotton bedsheet king size.',
      keywords: ['bedsheet', 'cotton bedsheet', 'king size bedsheet'],
      slug: 'cotton-bedsheet-king-size'
    }
  },

  {
    id: 'product-015',
    basic: {
      productName: 'Stainless Steel Cookware Set',
      productType: 'Home & Kitchen',
      category: 'Home & Kitchen',
      subcategory: 'Cookware',
      brand: 'KitchenPro',
      sku: 'KP-CKW-SET',
      seller: 'KitchenPro Store',
      productStatus: 'Active',
      price: 4999,
      oldPrice: 6999,
      discount: 28.58,
      tax: 12,
      stockQuantity: 60,
      lowStockAlert: 10,
      unit: 'set',
      minimumOrderQuantity: 1,
      badge: 'Premium',
      tags: ['cookware', 'steel', 'kitchen'],
      manufacturingDate: '2026-06-01',
      expiryDate: '',
      returnUntil: 7,
      warranty: '5 Years',
      countryOfOrigin: 'India',
      manufacturer: 'KitchenPro Industries',
      subDescription: 'Complete stainless steel cookware set.',
      description:
        'Durable stainless steel cookware set with tri-ply bottom and ergonomic handles.'
    },
    media: {
      mainImage: {
        id: 'img-main-015',
        url: 'https://picsum.photos/seed/cookware-main/800/600'
      },
      galleryImages: [
        { id: 'img-028', url: 'https://picsum.photos/seed/cookware-1/800/600' },
        { id: 'img-029', url: 'https://picsum.photos/seed/cookware-2/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: [],
      benefits: ['Tri-ply bottom', 'Even heating', 'Dishwasher safe'],
      usage: 'Suitable for all stovetops including induction.',
      usageSteps: [],
      careInstructions: 'Wash with mild detergent.',
      safetyWarning: 'Handles may become hot during cooking.',
      whatsInTheBox: '3 Pots, 2 Pans, 1 Lid, 1 Spatula'
    },
    variants: [
      {
        id: 'variant-019',
        variantName: 'Silver Set',
        sku: 'KP-CKW-SIL',
        price: 4999,
        stock: 60,
        color: 'Silver',
        size: 'Multiple',
        material: 'Stainless Steel',
        weight: '6 kg',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-058', name: 'Material', value: 'Stainless Steel' },
        { id: 'spec-059', name: 'Bottom', value: 'Tri-Ply' }
      ],
      design: [{ id: 'spec-060', name: 'Handle', value: 'Ergonomic' }],
      performance: [{ id: 'spec-061', name: 'Compatibility', value: 'All Stovetops' }],
      additional: [{ id: 'spec-062', name: 'Dishwasher Safe', value: 'Yes' }]
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'KitchenPro Store',
      sellerRating: 4.8,
      location: 'Mumbai',
      responseRate: '98%',
      responseTime: 'Within 2 hours',
      customerSupport: '10 AM - 8 PM'
    },
    shipping: {
      freeShipping: false,
      shippingAvailable: true,
      deliveryInformation: 'Heavy item delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 199,
      earliestDelivery: '3 Days',
      maximumDelivery: '7 Days',
      shippingFrom: 'Mumbai',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Kitchen Upgrade Sale',
      type: 'flat',
      value: 750,
      startDate: '2026-08-21',
      endDate: '2026-09-20'
    },
    coupons: {
      enabled: true,
      code: 'COOK300',
      minimumOrderValue: 4000,
      discount: 300,
      maximumDiscount: 300
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 100,
      coinsRequiredToRedeem: 500,
      maximumCoinsRedeemable: 750
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day return.',
      returnConditions: 'Product must be unused.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: true,
      duration: '5 Years',
      type: 'Manufacturer Warranty',
      provider: 'KitchenPro',
      description: 'Five-year warranty against manufacturing defects.'
    },
    compliance: {
      certifications: ['BIS'],
      bis: true,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Stainless Steel Cookware Set',
      metaDescription: 'Buy stainless steel cookware set for kitchen.',
      keywords: ['cookware set', 'steel cookware', 'kitchen set'],
      slug: 'stainless-steel-cookware-set'
    }
  },

  {
    id: 'product-016',
    basic: {
      productName: 'Kids Building Blocks Set',
      productType: 'Toys',
      category: 'Toys',
      subcategory: 'Building Blocks',
      brand: 'ToyMagic',
      sku: 'TM-BLK-500',
      seller: 'ToyMagic Store',
      productStatus: 'Active',
      price: 999,
      oldPrice: 1499,
      discount: 33.36,
      tax: 12,
      stockQuantity: 200,
      lowStockAlert: 20,
      unit: 'set',
      minimumOrderQuantity: 1,
      badge: 'Kids Favourite',
      tags: ['toys', 'building blocks', 'kids'],
      manufacturingDate: '2026-05-15',
      expiryDate: '',
      returnUntil: 7,
      warranty: 'Not Applicable',
      countryOfOrigin: 'India',
      manufacturer: 'ToyMagic Pvt Ltd',
      subDescription: 'Creative building blocks for kids.',
      description:
        'Colourful building block set that encourages creativity and motor skills in children.'
    },
    media: {
      mainImage: {
        id: 'img-main-016',
        url: 'https://picsum.photos/seed/blocks-main/800/600'
      },
      galleryImages: [
        { id: 'img-030', url: 'https://picsum.photos/seed/blocks-1/800/600' },
        { id: 'img-031', url: 'https://picsum.photos/seed/blocks-2/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: [],
      benefits: ['Enhances creativity', 'Improves motor skills', 'Safe material'],
      usage: 'Let children build various structures.',
      usageSteps: [],
      careInstructions: 'Wipe clean with damp cloth.',
      safetyWarning: 'Contains small parts, not suitable for children under 3 years.',
      whatsInTheBox: '500 Blocks, Storage Box'
    },
    variants: [
      {
        id: 'variant-020',
        variantName: '500 Pieces',
        sku: 'TM-BLK-500',
        price: 999,
        stock: 200,
        color: 'Multicolour',
        size: '500 pcs',
        material: 'ABS Plastic',
        weight: '1.2 kg',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-063', name: 'Pieces', value: '500' },
        { id: 'spec-064', name: 'Material', value: 'ABS Plastic' }
      ],
      design: [{ id: 'spec-065', name: 'Colours', value: 'Multicolour' }],
      performance: [{ id: 'spec-066', name: 'Age Group', value: '3-10 years' }],
      additional: []
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'ToyMagic Store',
      sellerRating: 4.6,
      location: 'Delhi',
      responseRate: '96%',
      responseTime: 'Within 3 hours',
      customerSupport: '10 AM - 7 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Standard delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 0,
      earliestDelivery: '2 Days',
      maximumDelivery: '5 Days',
      shippingFrom: 'Delhi',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Toy Festival',
      type: 'percentage',
      value: 20,
      startDate: '2026-08-21',
      endDate: '2026-09-10'
    },
    coupons: {
      enabled: true,
      code: 'TOY100',
      minimumOrderValue: 799,
      discount: 100,
      maximumDiscount: 100
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 20,
      coinsRequiredToRedeem: 100,
      maximumCoinsRedeemable: 100
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day return.',
      returnConditions: 'Product must be unused and in original packaging.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: false,
      duration: '',
      type: '',
      provider: '',
      description: ''
    },
    compliance: {
      certifications: [],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Kids Building Blocks Set 500 Pieces',
      metaDescription: 'Buy building blocks for kids.',
      keywords: ['building blocks', 'kids toys', 'blocks set'],
      slug: 'kids-building-blocks-set-500'
    }
  },

  {
    id: 'product-017',
    basic: {
      productName: 'Yoga Mat - Non-Slip',
      productType: 'Sports',
      category: 'Sports',
      subcategory: 'Yoga',
      brand: 'FitLife',
      sku: 'FL-YOGA-6MM',
      seller: 'FitLife Store',
      productStatus: 'Active',
      price: 899,
      oldPrice: 1299,
      discount: 30.79,
      tax: 12,
      stockQuantity: 150,
      lowStockAlert: 15,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'Fitness Choice',
      tags: ['yoga mat', 'fitness', 'exercise'],
      manufacturingDate: '2026-06-01',
      expiryDate: '',
      returnUntil: 7,
      warranty: 'Not Applicable',
      countryOfOrigin: 'India',
      manufacturer: 'FitLife Products',
      subDescription: 'Non-slip yoga mat with carry strap.',
      description:
        'High-density non-slip yoga mat that provides cushioning and stability during workouts.'
    },
    media: {
      mainImage: {
        id: 'img-main-017',
        url: 'https://picsum.photos/seed/yogamat-main/800/600'
      },
      galleryImages: [
        { id: 'img-032', url: 'https://picsum.photos/seed/yogamat-1/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: [],
      benefits: ['Non-slip surface', 'Cushioning', 'Lightweight'],
      usage: 'Use for yoga, exercise and stretching.',
      usageSteps: [],
      careInstructions: 'Wipe with damp cloth after use.',
      safetyWarning: 'Ensure mat is dry before rolling.',
      whatsInTheBox: 'Yoga Mat, Carry Strap'
    },
    variants: [
      {
        id: 'variant-021',
        variantName: 'Purple 6mm',
        sku: 'FL-YOGA-PUR-6MM',
        price: 899,
        stock: 150,
        color: 'Purple',
        size: '6 mm',
        material: 'TPE',
        weight: '1 kg',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-067', name: 'Thickness', value: '6 mm' },
        { id: 'spec-068', name: 'Material', value: 'TPE' }
      ],
      design: [{ id: 'spec-069', name: 'Texture', value: 'Non-Slip' }],
      performance: [{ id: 'spec-070', name: 'Weight Capacity', value: '200 kg' }],
      additional: []
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'FitLife Store',
      sellerRating: 4.5,
      location: 'Chennai',
      responseRate: '97%',
      responseTime: 'Within 2 hours',
      customerSupport: '9 AM - 8 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Standard delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 0,
      earliestDelivery: '2 Days',
      maximumDelivery: '5 Days',
      shippingFrom: 'Chennai',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Fitness Week',
      type: 'percentage',
      value: 15,
      startDate: '2026-08-21',
      endDate: '2026-09-05'
    },
    coupons: {
      enabled: false,
      code: '',
      minimumOrderValue: 0,
      discount: 0,
      maximumDiscount: 0
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 15,
      coinsRequiredToRedeem: 100,
      maximumCoinsRedeemable: 50
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day return.',
      returnConditions: 'Product must be unused.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: false,
      duration: '',
      type: '',
      provider: '',
      description: ''
    },
    compliance: {
      certifications: [],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Non-Slip Yoga Mat 6mm',
      metaDescription: 'Buy non-slip yoga mat for fitness.',
      keywords: ['yoga mat', 'non slip mat', 'exercise mat'],
      slug: 'non-slip-yoga-mat-6mm'
    }
  },

  {
    id: 'product-018',
    basic: {
      productName: 'Acoustic Guitar',
      productType: 'Musical Instruments',
      category: 'Musical Instruments',
      subcategory: 'Guitars',
      brand: 'Melody',
      sku: 'ML-AGT-100',
      seller: 'Melody Music Store',
      productStatus: 'Active',
      price: 6999,
      oldPrice: 8999,
      discount: 22.23,
      tax: 18,
      stockQuantity: 30,
      lowStockAlert: 5,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'Musician Choice',
      tags: ['guitar', 'acoustic', 'musical instrument'],
      manufacturingDate: '2026-07-01',
      expiryDate: '',
      returnUntil: 7,
      warranty: '1 Year',
      countryOfOrigin: 'India',
      manufacturer: 'Melody Instruments',
      subDescription: 'Beginner-friendly acoustic guitar.',
      description:
        'Full-size acoustic guitar with spruce top and mahogany neck, ideal for beginners.'
    },
    media: {
      mainImage: {
        id: 'img-main-018',
        url: 'https://picsum.photos/seed/guitar-main/800/600'
      },
      galleryImages: [
        { id: 'img-033', url: 'https://picsum.photos/seed/guitar-1/800/600' },
        { id: 'img-034', url: 'https://picsum.photos/seed/guitar-2/800/600' }
      ],
      videos: [
        {
          id: 'video-005',
          url: 'https://www.w3schools.com/html/mov_bbb.mp4',
          thumbnail: 'https://picsum.photos/seed/guitar-video/800/600',
          title: 'Guitar Demo'
        }
      ]
    },
    details: {
      ingredients: [],
      benefits: ['Warm tone', 'Comfortable neck', 'Durable build'],
      usage: 'Strum chords or play melodies.',
      usageSteps: [],
      careInstructions: 'Store in a dry place, avoid extreme temperatures.',
      safetyWarning: 'Strings under tension, tune carefully.',
      whatsInTheBox: 'Guitar, Picks, Carry Bag, Strap'
    },
    variants: [
      {
        id: 'variant-022',
        variantName: 'Natural',
        sku: 'ML-AGT-NAT',
        price: 6999,
        stock: 30,
        color: 'Natural',
        size: 'Full Size',
        material: 'Spruce / Mahogany',
        weight: '2.5 kg',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-071', name: 'Size', value: 'Full Size' },
        { id: 'spec-072', name: 'Top Wood', value: 'Spruce' },
        { id: 'spec-073', name: 'Fretboard', value: 'Rosewood' }
      ],
      design: [{ id: 'spec-074', name: 'Finish', value: 'Satin' }],
      performance: [{ id: 'spec-075', name: 'Tuning', value: 'Standard' }],
      additional: []
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'Melody Music Store',
      sellerRating: 4.7,
      location: 'Kolkata, West Bengal',
      responseRate: '96%',
      responseTime: 'Within 3 hours',
      customerSupport: '11 AM - 7 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Fragile item delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 0,
      earliestDelivery: '3 Days',
      maximumDelivery: '7 Days',
      shippingFrom: 'Kolkata',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Music Festival',
      type: 'flat',
      value: 800,
      startDate: '2026-08-21',
      endDate: '2026-09-15'
    },
    coupons: {
      enabled: true,
      code: 'MUSIC200',
      minimumOrderValue: 5000,
      discount: 200,
      maximumDiscount: 200
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 200,
      coinsRequiredToRedeem: 1000,
      maximumCoinsRedeemable: 1000
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day return.',
      returnConditions: 'Product must be unused and in original packaging.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: true,
      duration: '1 Year',
      type: 'Manufacturer Warranty',
      provider: 'Melody',
      description: 'One-year warranty against manufacturing defects.'
    },
    compliance: {
      certifications: [],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Acoustic Guitar Full Size',
      metaDescription: 'Buy acoustic guitar for beginners.',
      keywords: ['acoustic guitar', 'guitar', 'musical instrument'],
      slug: 'acoustic-guitar-full-size'
    }
  },

  {
    id: 'product-019',
    basic: {
      productName: 'Backpack - Laptop 15.6 inch',
      productType: 'Fashion',
      category: 'Fashion',
      subcategory: 'Bags',
      brand: 'Urban Wear',
      sku: 'UW-BAG-LAP',
      seller: 'Urban Fashion Store',
      productStatus: 'Active',
      price: 1899,
      oldPrice: 2499,
      discount: 24.00,
      tax: 12,
      stockQuantity: 120,
      lowStockAlert: 15,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'Trending',
      tags: ['backpack', 'laptop bag', 'fashion'],
      manufacturingDate: '2026-06-01',
      expiryDate: '',
      returnUntil: 10,
      warranty: '1 Year',
      countryOfOrigin: 'India',
      manufacturer: 'Urban Wear',
      subDescription: 'Water-resistant laptop backpack.',
      description:
        'Spacious and stylish laptop backpack with multiple compartments and water-resistant fabric.'
    },
    media: {
      mainImage: {
        id: 'img-main-019',
        url: 'https://picsum.photos/seed/backpack-main/800/600'
      },
      galleryImages: [
        { id: 'img-035', url: 'https://picsum.photos/seed/backpack-1/800/600' },
        { id: 'img-036', url: 'https://picsum.photos/seed/backpack-2/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: [],
      benefits: ['Water resistant', 'Padded laptop sleeve', 'Multiple pockets'],
      usage: 'Carry laptop and daily essentials.',
      usageSteps: [],
      careInstructions: 'Wipe with damp cloth.',
      safetyWarning: 'Do not overload beyond capacity.',
      whatsInTheBox: '1 Backpack'
    },
    variants: [
      {
        id: 'variant-023',
        variantName: 'Grey',
        sku: 'UW-BAG-GRY',
        price: 1899,
        stock: 120,
        color: 'Grey',
        size: '15.6 inch',
        material: 'Polyester',
        weight: '600 g',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-076', name: 'Laptop Size', value: '15.6 inch' },
        { id: 'spec-077', name: 'Material', value: 'Polyester' }
      ],
      design: [{ id: 'spec-078', name: 'Colour', value: 'Grey' }],
      performance: [{ id: 'spec-079', name: 'Water Resistance', value: 'Yes' }],
      additional: [{ id: 'spec-080', name: 'Padded', value: 'Yes' }]
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'Urban Fashion Store',
      sellerRating: 4.5,
      location: 'Mumbai',
      responseRate: '96%',
      responseTime: 'Within 3 hours',
      customerSupport: '10 AM - 8 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Standard fashion delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 0,
      earliestDelivery: '2 Days',
      maximumDelivery: '6 Days',
      shippingFrom: 'Mumbai',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Fashion Sale',
      type: 'percentage',
      value: 12,
      startDate: '2026-08-21',
      endDate: '2026-09-15'
    },
    coupons: {
      enabled: true,
      code: 'BAG150',
      minimumOrderValue: 1499,
      discount: 150,
      maximumDiscount: 150
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 40,
      coinsRequiredToRedeem: 200,
      maximumCoinsRedeemable: 200
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 10,
      returnPolicy: '10-day return.',
      returnConditions: 'Tags must be attached and product unused.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: true,
      duration: '1 Year',
      type: 'Manufacturer Warranty',
      provider: 'Urban Wear',
      description: 'One-year warranty against manufacturing defects.'
    },
    compliance: {
      certifications: [],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Laptop Backpack 15.6 inch',
      metaDescription: 'Buy water-resistant laptop backpack.',
      keywords: ['laptop backpack', 'backpack', 'laptop bag'],
      slug: 'laptop-backpack-15-6-inch'
    }
  },

  {
    id: 'product-020',
    basic: {
      productName: 'Bluetooth Speaker Portable',
      productType: 'Electronics',
      category: 'Electronics',
      subcategory: 'Speakers',
      brand: 'SoundWave',
      sku: 'SW-SPK-200',
      seller: 'SoundWave Store',
      productStatus: 'Active',
      price: 1999,
      oldPrice: 2999,
      discount: 33.34,
      tax: 18,
      stockQuantity: 90,
      lowStockAlert: 10,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'Best Seller',
      tags: ['speaker', 'bluetooth', 'portable'],
      manufacturingDate: '2026-07-01',
      expiryDate: '',
      returnUntil: 7,
      warranty: '1 Year',
      countryOfOrigin: 'India',
      manufacturer: 'SoundWave Electronics',
      subDescription: 'Portable Bluetooth speaker with 12-hour battery.',
      description:
        'Powerful portable speaker with deep bass, waterproof design, and 12-hour battery life.'
    },
    media: {
      mainImage: {
        id: 'img-main-020',
        url: 'https://picsum.photos/seed/speaker-main/800/600'
      },
      galleryImages: [
        { id: 'img-037', url: 'https://picsum.photos/seed/speaker-1/800/600' },
        { id: 'img-038', url: 'https://picsum.photos/seed/speaker-2/800/600' }
      ],
      videos: [
        {
          id: 'video-006',
          url: 'https://www.w3schools.com/html/mov_bbb.mp4',
          thumbnail: 'https://picsum.photos/seed/speaker-video/800/600',
          title: 'Speaker Sound Test'
        }
      ]
    },
    details: {
      ingredients: [],
      benefits: ['Waterproof', '12-hour battery', 'Deep bass'],
      usage: 'Connect via Bluetooth and play music.',
      usageSteps: [],
      careInstructions: 'Wipe clean after use.',
      safetyWarning: 'Do not expose to extreme heat.',
      whatsInTheBox: 'Speaker, USB Cable, User Manual'
    },
    variants: [
      {
        id: 'variant-024',
        variantName: 'Black',
        sku: 'SW-SPK-BLK',
        price: 1999,
        stock: 90,
        color: 'Black',
        size: 'Portable',
        material: 'Plastic / Fabric',
        weight: '450 g',
        attributes: [{ name: 'Battery', value: '12 hours' }],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-081', name: 'Output', value: '20W' },
        { id: 'spec-082', name: 'Battery', value: '12 hours' },
        { id: 'spec-083', name: 'Waterproof', value: 'IPX7' }
      ],
      design: [{ id: 'spec-084', name: 'Type', value: 'Portable' }],
      performance: [{ id: 'spec-085', name: 'Frequency', value: '80Hz-20kHz' }],
      additional: [{ id: 'spec-086', name: 'Bluetooth', value: '5.0' }]
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'SoundWave Store',
      sellerRating: 4.7,
      location: 'Delhi',
      responseRate: '98%',
      responseTime: 'Within 1 hour',
      customerSupport: '10 AM - 9 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Express delivery.',
      shippingMethod: 'Express',
      shippingCharge: 0,
      earliestDelivery: '1 Day',
      maximumDelivery: '3 Days',
      shippingFrom: 'Delhi',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Audio Week Sale',
      type: 'percentage',
      value: 15,
      startDate: '2026-08-21',
      endDate: '2026-09-05'
    },
    coupons: {
      enabled: true,
      code: 'SPEAKER200',
      minimumOrderValue: 1499,
      discount: 200,
      maximumDiscount: 200
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 60,
      coinsRequiredToRedeem: 300,
      maximumCoinsRedeemable: 500
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day replacement/return.',
      returnConditions: 'Product must be unused.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: true,
      duration: '1 Year',
      type: 'Manufacturer Warranty',
      provider: 'SoundWave',
      description: 'One-year warranty.'
    },
    compliance: {
      certifications: ['BIS', 'CE'],
      bis: true,
      isi: false,
      ce: true,
      rohs: true,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Portable Bluetooth Speaker',
      metaDescription: 'Buy waterproof portable Bluetooth speaker.',
      keywords: ['bluetooth speaker', 'portable speaker', 'waterproof speaker'],
      slug: 'portable-bluetooth-speaker'
    }
  },
    {
    id: 'product-021',
    basic: {
      productName: 'Smart Fitness Watch',
      productType: 'Electronics',
      category: 'Electronics',
      subcategory: 'Wearables',
      brand: 'FitTrack',
      sku: 'FT-WATCH-100',
      seller: 'FitTrack Official',
      productStatus: 'Active',
      price: 3999,
      oldPrice: 5999,
      discount: 33.34,
      tax: 18,
      stockQuantity: 120,
      lowStockAlert: 15,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'New',
      tags: ['smartwatch', 'fitness', 'wearable', 'health'],
      manufacturingDate: '2026-07-01',
      expiryDate: '',
      returnUntil: 7,
      warranty: '1 Year',
      countryOfOrigin: 'India',
      manufacturer: 'FitTrack Electronics',
      subDescription: 'Smart fitness watch with health tracking.',
      description:
        'Advanced fitness watch with heart‑rate monitoring, GPS, sleep tracking and 7‑day battery life.'
    },
    media: {
      mainImage: {
        id: 'img-main-021',
        url: 'https://picsum.photos/seed/watch-main/800/600'
      },
      galleryImages: [
        { id: 'img-039', url: 'https://picsum.photos/seed/watch-1/800/600' },
        { id: 'img-040', url: 'https://picsum.photos/seed/watch-2/800/600' }
      ],
      videos: [
        {
          id: 'video-007',
          url: 'https://www.w3schools.com/html/mov_bbb.mp4',
          thumbnail: 'https://picsum.photos/seed/watch-video/800/600',
          title: 'Smart Watch Overview'
        }
      ]
    },
    details: {
      ingredients: [],
      benefits: ['Heart rate monitor', 'GPS tracking', '7-day battery'],
      usage: 'Wear on wrist and pair with smartphone.',
      usageSteps: [],
      careInstructions: 'Keep away from extreme heat.',
      safetyWarning: 'Not suitable for medical diagnosis.',
      whatsInTheBox: 'Smart Watch, Charging Cable, User Manual'
    },
    variants: [
      {
        id: 'variant-025',
        variantName: 'Black',
        sku: 'FT-WATCH-BLK',
        price: 3999,
        stock: 120,
        color: 'Black',
        size: 'One Size',
        material: 'Silicone / Aluminium',
        weight: '45 g',
        attributes: [{ name: 'Battery', value: '7 days' }],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-087', name: 'Display', value: '1.4 inch AMOLED' },
        { id: 'spec-088', name: 'Battery', value: '300 mAh' },
        { id: 'spec-089', name: 'Waterproof', value: '5 ATM' }
      ],
      design: [{ id: 'spec-090', name: 'Strap', value: 'Silicone' }],
      performance: [{ id: 'spec-091', name: 'Sensors', value: 'Heart rate, SpO2' }],
      additional: [{ id: 'spec-092', name: 'Compatibility', value: 'iOS / Android' }]
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'FitTrack Official',
      sellerRating: 4.7,
      location: 'Bengaluru',
      responseRate: '99%',
      responseTime: 'Within 1 hour',
      customerSupport: '24/7'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Express delivery.',
      shippingMethod: 'Express',
      shippingCharge: 0,
      earliestDelivery: '1 Day',
      maximumDelivery: '3 Days',
      shippingFrom: 'Bengaluru',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Fitness Week Sale',
      type: 'percentage',
      value: 15,
      startDate: '2026-08-21',
      endDate: '2026-09-05'
    },
    coupons: {
      enabled: true,
      code: 'FIT300',
      minimumOrderValue: 2999,
      discount: 300,
      maximumDiscount: 300
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 120,
      coinsRequiredToRedeem: 500,
      maximumCoinsRedeemable: 600
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day replacement/return.',
      returnConditions: 'Product must be unused.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: true,
      duration: '1 Year',
      type: 'Manufacturer Warranty',
      provider: 'FitTrack',
      description: 'One-year warranty.'
    },
    compliance: {
      certifications: ['BIS', 'CE'],
      bis: true,
      isi: false,
      ce: true,
      rohs: true,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Smart Fitness Watch',
      metaDescription: 'Buy smart fitness watch with GPS.',
      keywords: ['smart watch', 'fitness watch', 'wearable'],
      slug: 'smart-fitness-watch'
    }
  },

  {
    id: 'product-022',
    basic: {
      productName: 'Ergonomic Office Chair',
      productType: 'Furniture',
      category: 'Furniture',
      subcategory: 'Office Chairs',
      brand: 'WorkComfort',
      sku: 'WC-CHAIR-100',
      seller: 'WorkComfort Store',
      productStatus: 'Active',
      price: 7999,
      oldPrice: 9999,
      discount: 20.00,
      tax: 18,
      stockQuantity: 40,
      lowStockAlert: 5,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'Premium',
      tags: ['office chair', 'ergonomic', 'furniture'],
      manufacturingDate: '2026-06-01',
      expiryDate: '',
      returnUntil: 7,
      warranty: '3 Years',
      countryOfOrigin: 'India',
      manufacturer: 'WorkComfort',
      subDescription: 'Ergonomic office chair with lumbar support.',
      description:
        'Adjustable ergonomic office chair with breathable mesh back, lumbar support and smooth castors.'
    },
    media: {
      mainImage: {
        id: 'img-main-022',
        url: 'https://picsum.photos/seed/chair-main/800/600'
      },
      galleryImages: [
        { id: 'img-041', url: 'https://picsum.photos/seed/chair-1/800/600' },
        { id: 'img-042', url: 'https://picsum.photos/seed/chair-2/800/600' }
      ],
      videos: [
        {
          id: 'video-008',
          url: 'https://www.w3schools.com/html/mov_bbb.mp4',
          thumbnail: 'https://picsum.photos/seed/chair-video/800/600',
          title: 'Office Chair Assembly'
        }
      ]
    },
    details: {
      ingredients: [],
      benefits: ['Lumbar support', 'Breathable mesh', 'Adjustable height'],
      usage: 'Suitable for home or office use.',
      usageSteps: [],
      careInstructions: 'Wipe clean with dry cloth.',
      safetyWarning: 'Do not exceed 150 kg weight capacity.',
      whatsInTheBox: 'Office Chair, Assembly Kit, Manual'
    },
    variants: [
      {
        id: 'variant-026',
        variantName: 'Black',
        sku: 'WC-CHAIR-BLK',
        price: 7999,
        stock: 40,
        color: 'Black',
        size: 'Standard',
        material: 'Mesh / Nylon',
        weight: '15 kg',
        attributes: [{ name: 'Lumbar Support', value: 'Yes' }],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-093', name: 'Material', value: 'Mesh / Nylon' },
        { id: 'spec-094', name: 'Weight Capacity', value: '150 kg' }
      ],
      design: [{ id: 'spec-095', name: 'Style', value: 'Ergonomic' }],
      performance: [{ id: 'spec-096', name: 'Tilt', value: '120 degrees' }],
      additional: [{ id: 'spec-097', name: 'Assembly', value: 'Required' }]
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'WorkComfort Store',
      sellerRating: 4.6,
      location: 'Mumbai',
      responseRate: '96%',
      responseTime: 'Within 4 hours',
      customerSupport: '10 AM - 8 PM'
    },
    shipping: {
      freeShipping: false,
      shippingAvailable: true,
      deliveryInformation: 'Heavy item delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 299,
      earliestDelivery: '4 Days',
      maximumDelivery: '8 Days',
      shippingFrom: 'Mumbai',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Office Furniture Sale',
      type: 'flat',
      value: 1000,
      startDate: '2026-08-21',
      endDate: '2026-09-20'
    },
    coupons: {
      enabled: true,
      code: 'CHAIR200',
      minimumOrderValue: 6000,
      discount: 200,
      maximumDiscount: 200
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 200,
      coinsRequiredToRedeem: 800,
      maximumCoinsRedeemable: 1000
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day return.',
      returnConditions: 'Product must be unused.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: true,
      duration: '3 Years',
      type: 'Manufacturer Warranty',
      provider: 'WorkComfort',
      description: 'Three-year warranty.'
    },
    compliance: {
      certifications: [],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Ergonomic Office Chair',
      metaDescription: 'Buy ergonomic office chair for comfortable work.',
      keywords: ['office chair', 'ergonomic chair', 'work chair'],
      slug: 'ergonomic-office-chair'
    }
  },

  {
    id: 'product-023',
    basic: {
      productName: "Women's Running Shoes",
      productType: 'Footwear',
      category: 'Footwear',
      subcategory: 'Running Shoes',
      brand: 'ActiveStep',
      sku: 'AS-RUN-W-100',
      seller: 'ActiveStep Store',
      productStatus: 'Active',
      price: 2499,
      oldPrice: 3499,
      discount: 28.58,
      tax: 12,
      stockQuantity: 150,
      lowStockAlert: 20,
      unit: 'pairs',
      minimumOrderQuantity: 1,
      badge: 'Trending',
      tags: ['running shoes', 'women footwear', 'sports shoes'],
      manufacturingDate: '2026-07-01',
      expiryDate: '',
      returnUntil: 10,
      warranty: 'Not Applicable',
      countryOfOrigin: 'India',
      manufacturer: 'ActiveStep Footwear',
      subDescription: 'Lightweight running shoes for women.',
      description:
        'Breathable and lightweight running shoes with cushioned sole and comfortable fit.'
    },
    media: {
      mainImage: {
        id: 'img-main-023',
        url: 'https://picsum.photos/seed/runningshoes-main/800/600'
      },
      galleryImages: [
        { id: 'img-043', url: 'https://picsum.photos/seed/runningshoes-1/800/600' },
        { id: 'img-044', url: 'https://picsum.photos/seed/runningshoes-2/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: [],
      benefits: ['Lightweight', 'Cushioned sole', 'Breathable mesh'],
      usage: 'Ideal for running and jogging.',
      usageSteps: [],
      careInstructions: 'Wipe clean with damp cloth.',
      safetyWarning: 'Ensure proper fit before running.',
      whatsInTheBox: 'Pair of Running Shoes'
    },
    variants: [
      {
        id: 'variant-027',
        variantName: 'Pink / UK5',
        sku: 'AS-RUN-W-PNK-5',
        price: 2499,
        stock: 80,
        color: 'Pink',
        size: 'UK5',
        material: 'Mesh / Rubber',
        weight: '220 g',
        attributes: [],
        active: true
      },
      {
        id: 'variant-028',
        variantName: 'Black / UK6',
        sku: 'AS-RUN-W-BLK-6',
        price: 2499,
        stock: 70,
        color: 'Black',
        size: 'UK6',
        material: 'Mesh / Rubber',
        weight: '220 g',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-098', name: 'Material', value: 'Mesh / Rubber' },
        { id: 'spec-099', name: 'Sole', value: 'EVA' }
      ],
      design: [{ id: 'spec-100', name: 'Closure', value: 'Lace-up' }],
      performance: [{ id: 'spec-101', name: 'Shock Absorption', value: 'High' }],
      additional: []
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'ActiveStep Store',
      sellerRating: 4.5,
      location: 'Mumbai',
      responseRate: '96%',
      responseTime: 'Within 3 hours',
      customerSupport: '10 AM - 8 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Standard delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 0,
      earliestDelivery: '2 Days',
      maximumDelivery: '6 Days',
      shippingFrom: 'Mumbai',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Sports Week Offer',
      type: 'percentage',
      value: 18,
      startDate: '2026-08-21',
      endDate: '2026-09-10'
    },
    coupons: {
      enabled: false,
      code: '',
      minimumOrderValue: 0,
      discount: 0,
      maximumDiscount: 0
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 50,
      coinsRequiredToRedeem: 200,
      maximumCoinsRedeemable: 250
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 10,
      returnPolicy: '10-day return.',
      returnConditions: 'Shoes must be unworn and in original packaging.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: false,
      duration: '',
      type: '',
      provider: '',
      description: ''
    },
    compliance: {
      certifications: [],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: "Women's Running Shoes",
      metaDescription: 'Buy lightweight running shoes for women.',
      keywords: ['running shoes', 'women shoes', 'sports shoes'],
      slug: 'womens-running-shoes'
    }
  },

  {
    id: 'product-024',
    basic: {
      productName: 'Automatic Coffee Maker',
      productType: 'Home & Kitchen',
      category: 'Home & Kitchen',
      subcategory: 'Coffee Makers',
      brand: 'BrewMaster',
      sku: 'BM-CM-200',
      seller: 'BrewMaster Store',
      productStatus: 'Active',
      price: 4999,
      oldPrice: 6999,
      discount: 28.58,
      tax: 18,
      stockQuantity: 60,
      lowStockAlert: 10,
      unit: 'pcs',
      minimumOrderQuantity: 1,
      badge: 'Premium',
      tags: ['coffee maker', 'appliance', 'kitchen'],
      manufacturingDate: '2026-06-01',
      expiryDate: '',
      returnUntil: 7,
      warranty: '2 Years',
      countryOfOrigin: 'India',
      manufacturer: 'BrewMaster Appliances',
      subDescription: 'Automatic drip coffee maker with timer.',
      description:
        'Programmable coffee maker with 1.5‑litre capacity, digital display and automatic shut‑off.'
    },
    media: {
      mainImage: {
        id: 'img-main-024',
        url: 'https://picsum.photos/seed/coffeemaker-main/800/600'
      },
      galleryImages: [
        { id: 'img-045', url: 'https://picsum.photos/seed/coffeemaker-1/800/600' },
        { id: 'img-046', url: 'https://picsum.photos/seed/coffeemaker-2/800/600' }
      ],
      videos: [
        {
          id: 'video-009',
          url: 'https://www.w3schools.com/html/mov_bbb.mp4',
          thumbnail: 'https://picsum.photos/seed/coffeemaker-video/800/600',
          title: 'Coffee Maker Demo'
        }
      ]
    },
    details: {
      ingredients: [],
      benefits: ['Programmable timer', 'Auto shut-off', 'Large capacity'],
      usage: 'Add water and coffee grounds, then select brew time.',
      usageSteps: [
        { id: 'usage-014', value: 'Fill water reservoir.' },
        { id: 'usage-015', value: 'Add coffee grounds to filter.' },
        { id: 'usage-016', value: 'Press start.' }
      ],
      careInstructions: 'Clean regularly with descaling solution.',
      safetyWarning: 'Do not touch hot surfaces during operation.',
      whatsInTheBox: 'Coffee Maker, Carafe, Measuring Spoon, Manual'
    },
    variants: [
      {
        id: 'variant-029',
        variantName: 'Black 1.5L',
        sku: 'BM-CM-BLK',
        price: 4999,
        stock: 60,
        color: 'Black',
        size: '1.5 L',
        material: 'Plastic / Stainless Steel',
        weight: '2 kg',
        attributes: [{ name: 'Power', value: '900 W' }],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-102', name: 'Capacity', value: '1.5 L' },
        { id: 'spec-103', name: 'Power', value: '900 W' }
      ],
      design: [{ id: 'spec-104', name: 'Type', value: 'Drip' }],
      performance: [{ id: 'spec-105', name: 'Brewing Time', value: '10 minutes' }],
      additional: [{ id: 'spec-106', name: 'Display', value: 'Digital' }]
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'BrewMaster Store',
      sellerRating: 4.7,
      location: 'Bengaluru',
      responseRate: '98%',
      responseTime: 'Within 2 hours',
      customerSupport: '9 AM - 8 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Standard delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 0,
      earliestDelivery: '2 Days',
      maximumDelivery: '5 Days',
      shippingFrom: 'Bengaluru',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Kitchen Appliance Sale',
      type: 'percentage',
      value: 12,
      startDate: '2026-08-21',
      endDate: '2026-09-15'
    },
    coupons: {
      enabled: true,
      code: 'COFFEE200',
      minimumOrderValue: 4000,
      discount: 200,
      maximumDiscount: 200
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 150,
      coinsRequiredToRedeem: 600,
      maximumCoinsRedeemable: 800
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day return.',
      returnConditions: 'Product must be unused and in original packaging.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: true,
      duration: '2 Years',
      type: 'Manufacturer Warranty',
      provider: 'BrewMaster',
      description: 'Two-year warranty.'
    },
    compliance: {
      certifications: ['BIS'],
      bis: true,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Automatic Coffee Maker 1.5L',
      metaDescription: 'Buy programmable coffee maker online.',
      keywords: ['coffee maker', 'kitchen appliance', 'drip coffee'],
      slug: 'automatic-coffee-maker-15l'
    }
  },

  {
    id: 'product-025',
    basic: {
      productName: 'Children Story Books Set (10 Books)',
      productType: 'Books',
      category: 'Books',
      subcategory: 'Children Books',
      brand: 'LittleReaders',
      sku: 'LR-BOOKS-10',
      seller: 'LittleReaders Store',
      productStatus: 'Active',
      price: 999,
      oldPrice: 1499,
      discount: 33.36,
      tax: 0,
      stockQuantity: 200,
      lowStockAlert: 20,
      unit: 'set',
      minimumOrderQuantity: 1,
      badge: 'Kids Favourite',
      tags: ['books', 'kids books', 'story books'],
      manufacturingDate: '',
      expiryDate: '',
      returnUntil: 7,
      warranty: 'Not Applicable',
      countryOfOrigin: 'India',
      manufacturer: 'LittleReaders Publications',
      subDescription: 'Illustrated story books for young readers.',
      description:
        'A collection of 10 beautifully illustrated story books that help develop reading skills and imagination.'
    },
    media: {
      mainImage: {
        id: 'img-main-025',
        url: 'https://picsum.photos/seed/storybooks-main/800/600'
      },
      galleryImages: [
        { id: 'img-047', url: 'https://picsum.photos/seed/storybooks-1/800/600' },
        { id: 'img-048', url: 'https://picsum.photos/seed/storybooks-2/800/600' }
      ],
      videos: []
    },
    details: {
      ingredients: [],
      benefits: ['Improves vocabulary', 'Encourages imagination', 'Durable hardcover'],
      usage: 'Read aloud to children or let them read independently.',
      usageSteps: [],
      careInstructions: 'Store in a dry place.',
      safetyWarning: '',
      whatsInTheBox: '10 Hardback Books'
    },
    variants: [
      {
        id: 'variant-030',
        variantName: 'Set of 10',
        sku: 'LR-BOOKS-SET',
        price: 999,
        stock: 200,
        color: '',
        size: '10 books',
        material: 'Paper / Hardcover',
        weight: '1.5 kg',
        attributes: [],
        active: true
      }
    ],
    specifications: {
      technical: [
        { id: 'spec-107', name: 'Number of Books', value: '10' },
        { id: 'spec-108', name: 'Language', value: 'English' }
      ],
      design: [{ id: 'spec-109', name: 'Cover', value: 'Hardcover' }],
      performance: [{ id: 'spec-110', name: 'Age Group', value: '3-8 years' }],
      additional: []
    },
    nutrition: {
      foodCategory: '',
      vegType: '',
      ingredients: [],
      allergens: [],
      nutritionValues: [],
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: ''
    },
    sellerInformation: {
      verifiedSeller: true,
      storeName: 'LittleReaders Store',
      sellerRating: 4.8,
      location: 'Chennai',
      responseRate: '98%',
      responseTime: 'Within 2 hours',
      customerSupport: '9 AM - 7 PM'
    },
    shipping: {
      freeShipping: true,
      shippingAvailable: true,
      deliveryInformation: 'Standard delivery.',
      shippingMethod: 'Standard',
      shippingCharge: 0,
      earliestDelivery: '3 Days',
      maximumDelivery: '7 Days',
      shippingFrom: 'Chennai',
      codAvailable: true
    },
    offers: {
      enabled: true,
      title: 'Book Festival',
      type: 'percentage',
      value: 20,
      startDate: '2026-08-21',
      endDate: '2026-09-10'
    },
    coupons: {
      enabled: true,
      code: 'BOOK50',
      minimumOrderValue: 799,
      discount: 50,
      maximumDiscount: 50
    },
    rewardCoins: {
      coinsEarnedAfterPurchase: 30,
      coinsRequiredToRedeem: 200,
      maximumCoinsRedeemable: 150
    },
    cancelReturn: {
      cancellationAvailable: true,
      cancellationPolicy: 'Cancel before dispatch.',
      returnable: true,
      returnUntil: 7,
      returnPolicy: '7-day return.',
      returnConditions: 'Books must be unused and in original condition.',
      refundMethod: 'Original Payment Method',
      replacementAvailable: true
    },
    warrantyDetails: {
      available: false,
      duration: '',
      type: '',
      provider: '',
      description: ''
    },
    compliance: {
      certifications: [],
      bis: false,
      isi: false,
      ce: false,
      rohs: false,
      fssai: false,
      countryOfOrigin: 'India'
    },
    seo: {
      metaTitle: 'Children Story Books Set of 10',
      metaDescription: 'Buy illustrated story books for kids.',
      keywords: ['kids books', 'story books', 'children books set'],
      slug: 'children-story-books-set-10'
    }
  }
];

export default products;