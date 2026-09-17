// "use strict";

// import React, {
//   useMemo,
//   useState,
// } from "react";

// import "bootstrap-icons/font/bootstrap-icons.css";

// /* =========================================================
//    SJR CROWNIA
//    CATEGORY CARD
//    ---------------------------------------------------------
//    RESPONSIVE
//    ---------------------------------------------------------
//    320px  → 4K
//    Mobile → Tablet → Desktop → Large Desktop

//    DESIGN
//    ---------------------------------------------------------
//    • Navy / Gold / Cream brand system
//    • Semantic status colors only
//    • Touch friendly
//    • Keyboard accessible
//    • Smooth micro-interactions
//    • Reduced-motion friendly
//    • No CategoryContext
//    • No Redux
//    • No custom CSS
//    • Tailwind only
// ========================================================= */

// const TYPE_CONFIG = {
//   category: {
//     label: "Category",
//     shortLabel: "Category",
//     icon: "bi-grid-3x3-gap-fill",
//   },

//   subcategory: {
//     label: "Subcategory",
//     shortLabel: "Subcategory",
//     icon: "bi-diagram-3-fill",
//   },

//   "sub-subcategory": {
//     label: "Sub-Subcategory",
//     shortLabel: "Sub-category",
//     icon: "bi-diagram-2-fill",
//   },
// };

// const CategoryCard = ({
//   category,
//   type = "category",
//   onEdit,
//   onDelete,
//   onView,
// }) => {
//   /* =======================================================
//      IMAGE FALLBACK STATE
//   ======================================================= */

//   const [imageError, setImageError] =
//     useState(false);

//   /* =======================================================
//      SAFETY
//   ======================================================= */

//   if (!category) {
//     return null;
//   }

//   /* =======================================================
//      NORMALIZE DATA
//   ======================================================= */

//   const {
//     id,
//     name = "Unnamed Category",

//     description = "",
//     shortDescription = "",

//     image = "",
//     imageUrl = "",
//     icon = "",

//     active = true,
//     isActive,

//     productCount = 0,
//     productsCount,

//     children = [],
//     subcategories = [],

//     createdAt,
//     updatedAt,

//     isLocked = false,
//   } = category;

//   /* =======================================================
//      TYPE
//   ======================================================= */

//   const currentType =
//     TYPE_CONFIG[type] ||
//     TYPE_CONFIG.category;

//   /* =======================================================
//      IMAGE
//   ======================================================= */

//   const finalImage =
//     image ||
//     imageUrl ||
//     "";

//   const shouldShowImage =
//     Boolean(finalImage) &&
//     !imageError;

//   /* =======================================================
//      ACTIVE STATUS
//   ======================================================= */

//   const finalActive =
//     typeof isActive === "boolean"
//       ? isActive
//       : active !== false;

//   /* =======================================================
//      PRODUCT COUNT
//   ======================================================= */

//   const finalProductCount =
//     useMemo(() => {
//       const value =
//         typeof productsCount === "number"
//           ? productsCount
//           : Number(productCount);

//       return Number.isFinite(value) &&
//         value >= 0
//         ? value
//         : 0;
//     }, [
//       productsCount,
//       productCount,
//     ]);

//   /* =======================================================
//      CHILDREN
//   ======================================================= */

//   const childItems =
//     useMemo(() => {
//       if (
//         Array.isArray(subcategories)
//       ) {
//         return subcategories;
//       }

//       if (
//         Array.isArray(children)
//       ) {
//         return children;
//       }

//       return [];
//     }, [
//       subcategories,
//       children,
//     ]);

//   /* =======================================================
//      DESCRIPTION
//   ======================================================= */

//   const displayDescription =
//     shortDescription?.trim() ||
//     description?.trim() ||
//     "No description available.";

//   /* =======================================================
//      DATE
//   ======================================================= */

//   const formattedDate =
//     useMemo(() => {
//       const dateValue =
//         updatedAt ||
//         createdAt;

//       if (!dateValue) {
//         return null;
//       }

//       const parsedDate =
//         new Date(dateValue);

//       if (
//         Number.isNaN(
//           parsedDate.getTime()
//         )
//       ) {
//         return null;
//       }

//       return parsedDate.toLocaleDateString(
//         "en-IN",
//         {
//           day: "2-digit",
//           month: "short",
//           year: "numeric",
//         }
//       );
//     }, [
//       updatedAt,
//       createdAt,
//     ]);

//   const dateLabel =
//     updatedAt
//       ? "Updated"
//       : "Created";

//   /* =======================================================
//      HANDLERS
//   ======================================================= */

//   const handleView = () => {
//     if (
//       typeof onView === "function"
//     ) {
//       onView(category);
//     }
//   };

//   const handleEdit = () => {
//     if (
//       typeof onEdit === "function"
//     ) {
//       onEdit(category);
//     }
//   };

//   const handleDelete = () => {
//     if (
//       typeof onDelete === "function"
//     ) {
//       onDelete(category);
//     }
//   };

//   /* =======================================================
//      KEYBOARD
//   ======================================================= */

//   const handleCardKeyDown = (
//     event
//   ) => {
//     if (
//       event.key !== "Enter" &&
//       event.key !== " "
//     ) {
//       return;
//     }

//     if (
//       event.target !==
//       event.currentTarget
//     ) {
//       return;
//     }

//     if (
//       typeof onView !==
//       "function"
//     ) {
//       return;
//     }

//     event.preventDefault();

//     handleView();
//   };

//   /* =======================================================
//      IMAGE ERROR
//   ======================================================= */

//   const handleImageError = () => {
//     setImageError(true);
//   };

//   /* =======================================================
//      RENDER
//   ======================================================= */

//   return (
//     <article
//       tabIndex={
//         typeof onView ===
//         "function"
//           ? 0
//           : undefined
//       }
//       onKeyDown={
//         handleCardKeyDown
//       }
//       aria-label={`${currentType.label}: ${name}`}
//       className="
//         group
//         relative
//         flex
//         h-full
//         min-w-0
//         flex-col
//         overflow-hidden

//         rounded-2xl
//         border
//         border-seller-border

//         bg-seller-white

//         shadow-seller

//         transition-all
//         duration-300
//         ease-out

//         hover:-translate-y-1
//         hover:border-seller-gold/40
//         hover:shadow-seller-lg

//         focus:outline-none
//         focus:ring-2
//         focus:ring-seller-gold
//         focus:ring-offset-2
//         focus:ring-offset-seller-cream

//         motion-reduce:transform-none
//         motion-reduce:transition-none

//         dark:border-white/10
//         dark:bg-seller-navy-deep
//         dark:focus:ring-offset-seller-navy-deep
//       "
//     >

//       {/* =================================================
//           TOP GOLD ACCENT
//       ================================================= */}

//       <span
//         aria-hidden="true"
//         className="
//           pointer-events-none
//           absolute
//           left-0
//           right-0
//           top-0
//           z-30
//           h-0.5
//           origin-left
//           scale-x-0
//           bg-gradient-to-r
//           from-seller-gold
//           via-seller-gold-300
//           to-transparent
//           transition-transform
//           duration-500
//           group-hover:scale-x-100
//           motion-reduce:transition-none
//         "
//       />

//       {/* =================================================
//           IMAGE / VISUAL HEADER
//       ================================================= */}

//       <div
//         className="
//           relative
//           h-44
//           w-full
//           shrink-0
//           overflow-hidden

//           bg-seller-navy-deep

//           sm:h-48
//           lg:h-52
//           xl:h-56
//         "
//       >

//         {/* ===============================================
//             IMAGE
//         =============================================== */}

//         {shouldShowImage ? (
//           <img
//             src={finalImage}
//             alt={name}
//             loading="lazy"
//             decoding="async"
//             onError={
//               handleImageError
//             }
//             className="
//               h-full
//               w-full
//               object-cover

//               transition-transform
//               duration-700
//               ease-out

//               group-hover:scale-105

//               motion-reduce:transition-none
//               motion-reduce:transform-none
//             "
//           />
//         ) : (
//           /* =============================================
//              FALLBACK
//           ============================================= */

//           <div
//             className="
//               relative
//               flex
//               h-full
//               w-full
//               items-center
//               justify-center
//               overflow-hidden

//               bg-gradient-to-br
//               from-seller-navy
//               via-seller-navy-light
//               to-seller-navy-deep
//             "
//           >

//             {/* Background glow */}

//             <div
//               aria-hidden="true"
//               className="
//                 absolute
//                 -right-10
//                 -top-10
//                 h-32
//                 w-32
//                 rounded-full
//                 bg-seller-gold/20
//                 blur-3xl

//                 animate-seller-bg-one
//                 motion-reduce:animate-none
//               "
//             />

//             <div
//               aria-hidden="true"
//               className="
//                 absolute
//                 -bottom-16
//                 -left-10
//                 h-32
//                 w-32
//                 rounded-full
//                 bg-white/5
//                 blur-3xl
//               "
//             />

//             {/* Icon */}

//             <div
//               className="
//                 relative
//                 flex
//                 h-20
//                 w-20
//                 items-center
//                 justify-center

//                 rounded-2xl

//                 border
//                 border-seller-gold/40

//                 bg-white/5

//                 text-seller-gold

//                 shadow-seller-gold

//                 backdrop-blur-md

//                 transition-all
//                 duration-500

//                 group-hover:scale-105
//                 group-hover:border-seller-gold/70
//                 group-hover:bg-seller-gold/10

//                 motion-reduce:transition-none
//               "
//             >
//               <i
//                 className={`
//                   bi
//                   ${
//                     icon ||
//                     currentType.icon
//                   }
//                   text-4xl
//                 `}
//                 aria-hidden="true"
//               />
//             </div>
//           </div>
//         )}

//         {/* ===============================================
//             IMAGE OVERLAY
//         =============================================== */}

//         <div
//           aria-hidden="true"
//           className="
//             pointer-events-none
//             absolute
//             inset-0

//             bg-gradient-to-t
//             from-seller-navy-deep/90
//             via-seller-navy-deep/10
//             to-transparent
//           "
//         />

//         {/* ===============================================
//             STATUS
//         =============================================== */}

//         <div
//           className="
//             absolute
//             left-3
//             top-3
//             z-10

//             sm:left-4
//             sm:top-4
//           "
//         >
//           <span
//             className={`
//               inline-flex
//               min-h-8
//               items-center
//               gap-1.5

//               rounded-full

//               border

//               px-2.5
//               py-1

//               text-[10px]
//               font-bold

//               shadow-md
//               backdrop-blur-md

//               sm:px-3
//               sm:text-xs

//               ${
//                 finalActive
//                   ? `
//                     border-emerald-200/80
//                     bg-white/95
//                     text-emerald-700

//                     dark:border-emerald-400/20
//                     dark:bg-seller-navy-deep/90
//                     dark:text-emerald-300
//                   `
//                   : `
//                     border-slate-200/80
//                     bg-white/95
//                     text-slate-600

//                     dark:border-white/10
//                     dark:bg-seller-navy-deep/90
//                     dark:text-white/50
//                   `
//               }
//             `}
//           >
//             <span
//               className={`
//                 h-1.5
//                 w-1.5
//                 shrink-0
//                 rounded-full

//                 sm:h-2
//                 sm:w-2

//                 ${
//                   finalActive
//                     ? "bg-emerald-500"
//                     : "bg-slate-400"
//                 }
//               `}
//             />

//             {finalActive
//               ? "Active"
//               : "Inactive"}
//           </span>
//         </div>

//         {/* ===============================================
//             LOCK
//         =============================================== */}

//         {isLocked && (
//           <div
//             className="
//               absolute
//               right-3
//               top-3
//               z-10

//               sm:right-4
//               sm:top-4
//             "
//           >
//             <span
//               title="This category is locked because it is being used by a product."
//               className="
//                 inline-flex
//                 min-h-8
//                 items-center
//                 gap-1.5

//                 rounded-lg

//                 border
//                 border-white/20

//                 bg-seller-navy-deep/90

//                 px-2.5
//                 py-1

//                 text-[10px]
//                 font-bold
//                 text-white

//                 shadow-md
//                 backdrop-blur-md

//                 sm:px-3
//                 sm:text-xs
//               "
//             >
//               <i
//                 className="
//                   bi
//                   bi-lock-fill
//                   text-seller-gold
//                 "
//                 aria-hidden="true"
//               />

//               <span className="hidden min-[360px]:inline">
//                 Locked
//               </span>
//             </span>
//           </div>
//         )}

//         {/* ===============================================
//             TYPE
//         =============================================== */}

//         <div
//           className="
//             absolute
//             bottom-3
//             left-3
//             z-10

//             sm:bottom-4
//             sm:left-4
//           "
//         >
//           <span
//             className="
//               inline-flex
//               min-h-8
//               items-center
//               gap-1.5

//               rounded-lg

//               border
//               border-seller-gold/40

//               bg-seller-navy-deep/90

//               px-2.5
//               py-1.5

//               text-[10px]
//               font-bold

//               text-seller-gold

//               shadow-md

//               backdrop-blur-md

//               sm:px-3
//               sm:text-xs
//             "
//           >
//             <i
//               className={`bi ${currentType.icon}`}
//               aria-hidden="true"
//             />

//             <span>
//               {currentType.shortLabel}
//             </span>
//           </span>
//         </div>
//       </div>

//       {/* =================================================
//           CONTENT
//       ================================================= */}

//       <div
//         className="
//           flex
//           min-w-0
//           flex-1
//           flex-col
//         "
//       >

//         {/* =================================================
//             MAIN INFORMATION
//         ================================================= */}

//         <div
//           className="
//             min-w-0
//             flex-1

//             p-4

//             sm:p-5
//           "
//         >

//           {/* TITLE */}

//           <div
//             className="
//               flex
//               min-w-0
//               items-start
//               gap-3
//             "
//           >
//             <div className="min-w-0 flex-1">
//               <h3
//                 title={name}
//                 className="
//                   truncate

//                   text-base
//                   font-extrabold
//                   tracking-tight

//                   text-seller-navy

//                   transition-colors
//                   duration-200

//                   group-hover:text-seller-gold-deep

//                   sm:text-lg

//                   dark:text-white
//                   dark:group-hover:text-seller-gold-300
//                 "
//               >
//                 {name}
//               </h3>

//               <p
//                 className="
//                   mt-1

//                   text-[10px]
//                   font-semibold
//                   uppercase
//                   tracking-wider

//                   text-seller-gold-deep

//                   dark:text-seller-gold-300
//                 "
//               >
//                 {currentType.label}
//               </p>
//             </div>

//             {/* Small type icon */}

//             <span
//               className="
//                 flex
//                 h-9
//                 w-9
//                 shrink-0
//                 items-center
//                 justify-center

//                 rounded-xl

//                 bg-seller-cream

//                 text-seller-gold-deep

//                 transition-all
//                 duration-300

//                 group-hover:rotate-3
//                 group-hover:bg-seller-gold-50

//                 motion-reduce:transition-none

//                 dark:bg-white/5
//                 dark:text-seller-gold-300
//               "
//               aria-hidden="true"
//             >
//               <i
//                 className={`bi ${currentType.icon}`}
//               />
//             </span>
//           </div>

//           {/* DESCRIPTION */}

//           <p
//             title={displayDescription}
//             className="
//               mt-3

//               line-clamp-3

//               min-h-[60px]

//               text-xs
//               leading-5

//               text-seller-muted

//               sm:text-sm
//               sm:leading-6

//               dark:text-white/55
//             "
//           >
//             {displayDescription}
//           </p>

//           {/* =================================================
//               OPTIONAL FULL DESCRIPTION
//           ================================================= */}

//           {description &&
//             description.trim() &&
//             description.trim() !==
//               shortDescription.trim() && (
//               <div
//                 className="
//                   mt-4

//                   rounded-xl

//                   border
//                   border-seller-border

//                   bg-seller-cream/60

//                   p-3

//                   dark:border-white/10
//                   dark:bg-white/[0.03]
//                 "
//               >
//                 <div
//                   className="
//                     flex
//                     items-center
//                     gap-2

//                     text-[10px]
//                     font-extrabold
//                     uppercase
//                     tracking-wider

//                     text-seller-gold-deep

//                     dark:text-seller-gold-300
//                   "
//                 >
//                   <i
//                     className="bi bi-info-circle"
//                     aria-hidden="true"
//                   />

//                   Description
//                 </div>

//                 <p
//                   className="
//                     mt-1.5
//                     line-clamp-3

//                     text-xs
//                     leading-5

//                     text-seller-text

//                     dark:text-white/60
//                   "
//                 >
//                   {description}
//                 </p>
//               </div>
//             )}
//         </div>

//         {/* =================================================
//             STATISTICS
//         ================================================= */}

//         <div
//           className="
//             border-y
//             border-seller-border

//             bg-seller-cream/50

//             px-4
//             py-3

//             sm:px-5
//             sm:py-4

//             dark:border-white/10
//             dark:bg-white/[0.025]
//           "
//         >

//           <div
//             className="
//               grid
//               grid-cols-2
//               gap-2
//               sm:gap-3
//             "
//           >

//             {/* =============================================
//                 PRODUCTS
//             ============================================= */}

//             <div
//               className="
//                 flex
//                 min-w-0
//                 items-center
//                 gap-2.5

//                 rounded-xl

//                 border
//                 border-transparent

//                 px-2
//                 py-2

//                 transition-colors
//                 duration-200

//                 hover:border-seller-gold/20
//                 hover:bg-seller-white

//                 motion-reduce:transition-none

//                 dark:hover:bg-white/5
//               "
//             >
//               <span
//                 className="
//                   flex
//                   h-8
//                   w-8
//                   shrink-0
//                   items-center
//                   justify-center

//                   rounded-lg

//                   bg-seller-navy

//                   text-seller-gold

//                   sm:h-9
//                   sm:w-9
//                 "
//               >
//                 <i
//                   className="bi bi-box-seam"
//                   aria-hidden="true"
//                 />
//               </span>

//               <div
//                 className="
//                   min-w-0
//                 "
//               >
//                 <strong
//                   className="
//                     block
//                     truncate

//                     text-sm
//                     font-extrabold

//                     text-seller-navy

//                     dark:text-white
//                   "
//                 >
//                   {finalProductCount.toLocaleString(
//                     "en-IN"
//                   )}
//                 </strong>

//                 <span
//                   className="
//                     block
//                     truncate

//                     text-[10px]
//                     font-medium

//                     text-seller-muted

//                     sm:text-[11px]

//                     dark:text-white/40
//                   "
//                 >
//                   Products
//                 </span>
//               </div>
//             </div>

//             {/* =============================================
//                 CHILDREN
//             ============================================= */}

//             {type !==
//               "sub-subcategory" && (
//               <div
//                 className="
//                   flex
//                   min-w-0
//                   items-center
//                   gap-2.5

//                   rounded-xl

//                   border
//                   border-transparent

//                   px-2
//                   py-2

//                   transition-colors
//                   duration-200

//                   hover:border-seller-gold/20
//                   hover:bg-seller-white

//                   motion-reduce:transition-none

//                   dark:hover:bg-white/5
//                 "
//               >
//                 <span
//                   className="
//                     flex
//                     h-8
//                     w-8
//                     shrink-0
//                     items-center
//                     justify-center

//                     rounded-lg

//                     bg-seller-gold/15

//                     text-seller-gold-deep

//                     sm:h-9
//                     sm:w-9

//                     dark:text-seller-gold-300
//                   "
//                 >
//                   <i
//                     className="bi bi-diagram-3"
//                     aria-hidden="true"
//                   />
//                 </span>

//                 <div
//                   className="
//                     min-w-0
//                   "
//                 >
//                   <strong
//                     className="
//                       block
//                       truncate

//                       text-sm
//                       font-extrabold

//                       text-seller-navy

//                       dark:text-white
//                     "
//                   >
//                     {childItems.length.toLocaleString(
//                       "en-IN"
//                     )}
//                   </strong>

//                   <span
//                     className="
//                       block
//                       truncate

//                       text-[10px]
//                       font-medium

//                       text-seller-muted

//                       sm:text-[11px]

//                       dark:text-white/40
//                     "
//                   >
//                     {type === "category"
//                       ? "Subcategories"
//                       : "Sub-subcategories"}
//                   </span>
//                 </div>
//               </div>
//             )}

//           </div>

//           {/* =================================================
//               DATE
//           ================================================= */}

//           {formattedDate && (
//             <div
//               className="
//                 mt-3

//                 flex
//                 min-w-0
//                 items-center
//                 gap-2

//                 border-t
//                 border-seller-border/70

//                 pt-3

//                 text-[10px]
//                 font-medium

//                 text-seller-muted

//                 sm:text-xs

//                 dark:border-white/10
//                 dark:text-white/40
//               "
//             >
//               <i
//                 className="
//                   bi
//                   bi-calendar3
//                   shrink-0
//                   text-seller-gold-deep

//                   dark:text-seller-gold-300
//                 "
//                 aria-hidden="true"
//               />

//               <span className="truncate">
//                 {dateLabel}{" "}
//                 <strong
//                   className="
//                     font-bold
//                     text-seller-text

//                     dark:text-white/70
//                   "
//                 >
//                   {formattedDate}
//                 </strong>
//               </span>
//             </div>
//           )}
//         </div>

//         {/* =================================================
//             ACTIONS
//         ================================================= */}

//         <div
//           className="
//             grid
//             grid-cols-3
//             gap-1.5

//             p-3

//             sm:gap-2
//             sm:p-4
//           "
//         >

//           {/* =============================================
//               VIEW
//           ============================================= */}

//           <button
//             type="button"
//             onClick={handleView}
//             disabled={
//               typeof onView !==
//               "function"
//             }
//             aria-label={`View ${name}`}
//             className="
//               group/action

//               inline-flex
//               min-h-10
//               min-w-0

//               items-center
//               justify-center
//               gap-1.5

//               rounded-xl

//               border
//               border-seller-border

//               bg-seller-white

//               px-2
//               py-2

//               text-[10px]
//               font-bold

//               text-seller-navy

//               transition-all
//               duration-200

//               hover:border-seller-navy
//               hover:bg-seller-navy
//               hover:text-white

//               active:scale-[0.97]

//               focus:outline-none
//               focus:ring-2
//               focus:ring-seller-gold
//               focus:ring-offset-1

//               disabled:cursor-not-allowed
//               disabled:opacity-40

//               sm:text-xs

//               motion-reduce:transition-none

//               dark:border-white/10
//               dark:bg-transparent
//               dark:text-white
//               dark:hover:bg-white
//               dark:hover:text-seller-navy
//             "
//           >
//             <i
//               className="
//                 bi
//                 bi-eye
//                 shrink-0
//                 transition-transform
//                 duration-200
//                 group-hover/action:scale-110
//                 motion-reduce:transition-none
//               "
//               aria-hidden="true"
//             />

//             <span className="hidden min-[360px]:inline">
//               View
//             </span>
//           </button>

//           {/* =============================================
//               EDIT
//           ============================================= */}

//           <button
//             type="button"
//             onClick={handleEdit}
//             disabled={
//               typeof onEdit !==
//               "function"
//             }
//             aria-label={`Edit ${name}`}
//             className="
//               group/action

//               inline-flex
//               min-h-10
//               min-w-0

//               items-center
//               justify-center
//               gap-1.5

//               rounded-xl

//               border
//               border-seller-gold/40

//               bg-seller-gold/10

//               px-2
//               py-2

//               text-[10px]
//               font-bold

//               text-seller-gold-deep

//               transition-all
//               duration-200

//               hover:border-seller-gold
//               hover:bg-seller-gold
//               hover:text-seller-navy-deep

//               active:scale-[0.97]

//               focus:outline-none
//               focus:ring-2
//               focus:ring-seller-gold
//               focus:ring-offset-1

//               disabled:cursor-not-allowed
//               disabled:opacity-40

//               sm:text-xs

//               motion-reduce:transition-none

//               dark:text-seller-gold-300
//               dark:hover:text-seller-navy-deep
//             "
//           >
//             <i
//               className="
//                 bi
//                 bi-pencil-square
//                 shrink-0
//                 transition-transform
//                 duration-200
//                 group-hover/action:-rotate-6
//                 motion-reduce:transition-none
//               "
//               aria-hidden="true"
//             />

//             <span className="hidden min-[360px]:inline">
//               Edit
//             </span>
//           </button>

//           {/* =============================================
//               DELETE
//           ============================================= */}

//           <button
//             type="button"
//             onClick={handleDelete}
//             disabled={
//               typeof onDelete !==
//               "function"
//             }
//             aria-label={`Delete ${name}`}
//             className="
//               group/action

//               inline-flex
//               min-h-10
//               min-w-0

//               items-center
//               justify-center
//               gap-1.5

//               rounded-xl

//               border
//               border-seller-border

//               bg-seller-white

//               px-2
//               py-2

//               text-[10px]
//               font-bold

//               text-seller-muted

//               transition-all
//               duration-200

//               hover:border-red-200
//               hover:bg-red-50
//               hover:text-red-700

//               active:scale-[0.97]

//               focus:outline-none
//               focus:ring-2
//               focus:ring-seller-gold
//               focus:ring-offset-1

//               disabled:cursor-not-allowed
//               disabled:opacity-40

//               sm:text-xs

//               motion-reduce:transition-none

//               dark:border-white/10
//               dark:bg-transparent
//               dark:text-white/50
//               dark:hover:border-red-400/30
//               dark:hover:bg-red-500/10
//               dark:hover:text-red-300
//             "
//           >
//             <i
//               className="
//                 bi
//                 bi-trash3
//                 shrink-0
//                 transition-transform
//                 duration-200
//                 group-hover/action:scale-110
//                 motion-reduce:transition-none
//               "
//               aria-hidden="true"
//             />

//             <span className="hidden min-[360px]:inline">
//               Delete
//             </span>
//           </button>

//         </div>
//       </div>

//       {/* =================================================
//           CATEGORY ID
//       ================================================= */}

//       {id !== undefined &&
//         id !== null && (
//           <div
//             className="
//               border-t
//               border-seller-border

//               bg-seller-navy-deep

//               px-3
//               py-2

//               text-center

//               text-[9px]
//               font-medium
//               tracking-[0.12em]

//               text-white/45

//               dark:border-white/5
//             "
//           >
//             ID:{" "}
//             <span
//               className="
//                 font-bold
//                 text-seller-gold
//               "
//             >
//               {id}
//             </span>
//           </div>
//         )}

//     </article>
//   );
// };

// export default CategoryCard;