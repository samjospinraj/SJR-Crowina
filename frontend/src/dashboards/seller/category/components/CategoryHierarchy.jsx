
// "use strict";

// import React, {
//   useMemo,
// } from "react";

// import "bootstrap-icons/font/bootstrap-icons.css";

// /* =========================================================
//    SJR CROWNIA
//    CATEGORY HIERARCHY
// ========================================================= */

// const CategoryHierarchy = ({
//   category,
//   subcategory,
//   subSubcategory,

//   onCategoryClick,
//   onSubcategoryClick,
//   onSubSubcategoryClick,
// }) => {
//   /* =========================================================
//      NORMALIZED DATA
//   ========================================================= */

//   const levels = useMemo(
//     () => [
//       {
//         number: 1,
//         type: "Category",
//         item: category,
//         name:
//           category?.name ||
//           category?.title ||
//           "",
//         description:
//           category?.description ||
//           category?.shortDescription ||
//           "",
//         icon: "bi-folder-fill",
//         callback: onCategoryClick,
//       },

//       {
//         number: 2,
//         type: "Subcategory",
//         item: subcategory,
//         name:
//           subcategory?.name ||
//           subcategory?.title ||
//           "",
//         description:
//           subcategory?.description ||
//           subcategory?.shortDescription ||
//           "",
//         icon: "bi-folder2-open",
//         callback: onSubcategoryClick,
//       },

//       {
//         number: 3,
//         type: "Sub-subcategory",
//         item: subSubcategory,
//         name:
//           subSubcategory?.name ||
//           subSubcategory?.title ||
//           "",
//         description:
//           subSubcategory?.description ||
//           subSubcategory?.shortDescription ||
//           "",
//         icon: "bi-box-seam-fill",
//         callback: onSubSubcategoryClick,
//       },
//     ],
//     [
//       category,
//       subcategory,
//       subSubcategory,
//       onCategoryClick,
//       onSubcategoryClick,
//       onSubSubcategoryClick,
//     ]
//   );

//   /* =========================================================
//      SELECTION STATE
//   ========================================================= */

//   const selectedLevelCount =
//     levels.filter(
//       (level) => Boolean(level.item)
//     ).length;

//   const hasCategory =
//     Boolean(category);

//   const hasSubcategory =
//     Boolean(subcategory);

//   const hasSubSubcategory =
//     Boolean(subSubcategory);

//   /* =========================================================
//      HANDLERS
//   ========================================================= */

//   const handleNodeKeyDown = (
//     event,
//     level
//   ) => {
//     if (!level.item) {
//       return;
//     }

//     if (
//       typeof level.callback !==
//       "function"
//     ) {
//       return;
//     }

//     if (
//       event.key === "Enter" ||
//       event.key === " "
//     ) {
//       event.preventDefault();

//       level.callback(level.item);
//     }
//   };

//   const handleNodeClick = (
//     level
//   ) => {
//     if (!level.item) {
//       return;
//     }

//     if (
//       typeof level.callback !==
//       "function"
//     ) {
//       return;
//     }

//     level.callback(level.item);
//   };

//   /* =========================================================
//      STATUS TEXT
//   ========================================================= */

//   const selectionLabel =
//     selectedLevelCount === 3
//       ? "3 levels selected"
//       : selectedLevelCount === 2
//         ? "2 levels selected"
//         : selectedLevelCount === 1
//           ? "1 level selected"
//           : "No level selected";

//   /* =========================================================
//      RENDER
//   ========================================================= */

//   return (
//     <section
//       aria-label="Category hierarchy"
//       className="
//         relative
//         w-full
//         min-w-0
//         overflow-hidden

//         rounded-[1.5rem]
//         border
//         border-seller-border

//         bg-seller-white

//         shadow-seller

//         transition-shadow
//         duration-300

//         hover:shadow-seller-lg

//         dark:border-white/10
//         dark:bg-seller-navy-deep

//         motion-reduce:transition-none
//       "
//     >
//       {/* =====================================================
//           DECORATIVE TOP LINE
//       ===================================================== */}

//       <div
//         aria-hidden="true"
//         className="
//           pointer-events-none
//           absolute
//           left-0
//           right-0
//           top-0
//           z-20
//           h-0.5

//           bg-gradient-to-r
//           from-transparent
//           via-seller-gold
//           to-transparent

//           opacity-80
//         "
//       />

//       {/* =====================================================
//           HEADER
//       ===================================================== */}

//       <header
//         className="
//           relative
//           overflow-hidden

//           border-b
//           border-white/10

//           bg-gradient-to-br
//           from-seller-navy-deep
//           via-seller-navy
//           to-seller-navy-light

//           px-4
//           py-5

//           sm:px-6
//           sm:py-6

//           lg:px-8
//           lg:py-7
//         "
//       >
//         {/* BACKGROUND DECORATION */}

//         <div
//           aria-hidden="true"
//           className="
//             pointer-events-none
//             absolute
//             -right-20
//             -top-20

//             h-48
//             w-48

//             rounded-full

//             bg-seller-gold/10

//             blur-3xl

//             animate-seller-bg-one

//             motion-reduce:animate-none
//           "
//         />

//         <div
//           aria-hidden="true"
//           className="
//             pointer-events-none
//             absolute
//             -bottom-24
//             left-1/4

//             h-40
//             w-40

//             rounded-full

//             bg-white/5

//             blur-3xl

//             animate-seller-bg-two

//             motion-reduce:animate-none
//           "
//         />

//         <div
//           className="
//             relative
//             flex
//             min-w-0
//             items-start
//             justify-between
//             gap-4
//           "
//         >
//           {/* HEADER TEXT */}

//           <div
//             className="
//               min-w-0
//               flex-1
//               animate-seller-fade-left

//               motion-reduce:animate-none
//             "
//           >
//             {/* EYEBROW */}

//             <div
//               className="
//                 mb-2.5
//                 flex
//                 min-w-0
//                 items-center
//                 gap-2
//               "
//             >
//               <span
//                 aria-hidden="true"
//                 className="
//                   h-px
//                   w-6
//                   shrink-0
//                   bg-seller-gold

//                   sm:w-8
//                 "
//               />

//               <span
//                 className="
//                   truncate

//                   text-[9px]
//                   font-extrabold
//                   uppercase
//                   tracking-[0.18em]

//                   text-seller-gold

//                   sm:text-[10px]
//                   sm:tracking-[0.2em]
//                 "
//               >
//                 Category Structure
//               </span>
//             </div>

//             <h2
//               className="
//                 text-base
//                 font-extrabold
//                 tracking-tight
//                 text-white

//                 sm:text-lg

//                 lg:text-xl
//               "
//             >
//               Selected Category Hierarchy
//             </h2>

//             <p
//               className="
//                 mt-1.5
//                 max-w-2xl

//                 text-[11px]
//                 leading-5

//                 text-white/60

//                 sm:text-xs
//                 sm:leading-6

//                 lg:text-sm
//               "
//             >
//               Follow the selected category path
//               from the main category through its
//               available child levels.
//             </p>
//           </div>

//           {/* HEADER ICON */}

//           <div
//             className="
//               relative
//               flex
//               h-10
//               w-10
//               shrink-0
//               items-center
//               justify-center

//               rounded-xl

//               border
//               border-seller-gold/30

//               bg-seller-gold/10

//               text-seller-gold

//               shadow-seller-gold

//               transition-all
//               duration-300

//               sm:h-12
//               sm:w-12
//               sm:rounded-2xl

//               hover:scale-105
//               hover:bg-seller-gold/15

//               motion-reduce:transition-none
//               motion-reduce:transform-none
//             "
//             aria-hidden="true"
//           >
//             <i
//               className="
//                 bi
//                 bi-diagram-3
//                 text-lg

//                 sm:text-xl
//               "
//             />
//           </div>
//         </div>

//         {/* ===================================================
//             STATUS PILLS
//         =================================================== */}

//         <div
//           className="
//             relative
//             mt-5

//             flex
//             min-w-0
//             flex-wrap
//             items-center
//             gap-2

//             animate-seller-fade-up

//             motion-reduce:animate-none
//           "
//         >
//           {/* MAX LEVEL */}

//           <span
//             className="
//               inline-flex
//               min-h-8
//               max-w-full
//               items-center
//               gap-1.5

//               rounded-full

//               border
//               border-white/10

//               bg-white/5

//               px-2.5
//               py-1.5

//               text-[9px]
//               font-bold
//               uppercase
//               tracking-wide

//               text-white/70

//               backdrop-blur-sm

//               sm:px-3
//               sm:text-[10px]
//             "
//           >
//             <i
//               className="
//                 bi
//                 bi-layers
//                 shrink-0
//                 text-seller-gold
//               "
//               aria-hidden="true"
//             />

//             Maximum 3 levels
//           </span>

//           {/* SELECTION STATUS */}

//           <span
//             className={`
//               inline-flex
//               min-h-8
//               max-w-full
//               items-center
//               gap-1.5

//               rounded-full

//               border

//               px-2.5
//               py-1.5

//               text-[9px]
//               font-bold
//               uppercase
//               tracking-wide

//               sm:px-3
//               sm:text-[10px]

//               ${
//                 selectedLevelCount > 0
//                   ? `
//                     border-emerald-400/20
//                     bg-emerald-400/10
//                     text-emerald-300
//                   `
//                   : `
//                     border-white/10
//                     bg-white/5
//                     text-white/45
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

//                 ${
//                   selectedLevelCount > 0
//                     ? "bg-emerald-400"
//                     : "bg-white/30"
//                 }
//               `}
//             />

//             {selectionLabel}
//           </span>
//         </div>
//       </header>

//       {/* =====================================================
//           HIERARCHY BODY
//       ===================================================== */}

//       <div
//         className="
//           relative

//           bg-seller-cream/40

//           px-3
//           py-4

//           sm:px-5
//           sm:py-5

//           lg:px-8
//           lg:py-7

//           dark:bg-white/[0.025]
//         "
//       >
//         {/* SUBTLE BACKGROUND GRID */}

//         <div
//           aria-hidden="true"
//           className="
//             pointer-events-none
//             absolute
//             inset-0
//             opacity-[0.025]

//             bg-[linear-gradient(to_right,#071d49_1px,transparent_1px),linear-gradient(to_bottom,#071d49_1px,transparent_1px)]
//             bg-[size:24px_24px]

//             dark:opacity-[0.04]
//           "
//         />

//         <div
//           className="
//             relative
//             mx-auto
//             w-full
//             max-w-4xl
//           "
//         >
//           {levels.map(
//             (
//               level,
//               index
//             ) => {
//               const enabled =
//                 Boolean(level.item);

//               const isLast =
//                 index ===
//                 levels.length - 1;

//               return (
//                 <React.Fragment
//                   key={level.number}
//                 >
//                   {/* =================================================
//                       NODE
//                   ================================================= */}

//                   <div
//                     role={
//                       enabled
//                         ? "button"
//                         : undefined
//                     }
//                     tabIndex={
//                       enabled
//                         ? 0
//                         : undefined
//                     }
//                     aria-label={
//                       enabled
//                         ? `Open ${level.type.toLowerCase()} ${level.name}`
//                         : `${level.type}: not selected`
//                     }
//                     onClick={() =>
//                       handleNodeClick(
//                         level
//                       )
//                     }
//                     onKeyDown={(event) =>
//                       handleNodeKeyDown(
//                         event,
//                         level
//                       )
//                     }
//                     className={`
//                       group
//                       relative
//                       flex
//                       min-h-[88px]
//                       w-full
//                       min-w-0
//                       items-center

//                       gap-2.5
//                       overflow-hidden

//                       rounded-2xl

//                       border

//                       px-3
//                       py-3

//                       shadow-sm

//                       transition-all
//                       duration-300
//                       ease-out

//                       sm:min-h-[104px]
//                       sm:gap-4
//                       sm:px-4
//                       sm:py-4

//                       lg:px-5

//                       motion-reduce:transition-none

//                       ${
//                         enabled
//                           ? `
//                             cursor-pointer

//                             border-seller-border

//                             bg-seller-white

//                             hover:-translate-y-0.5
//                             hover:border-seller-gold/50
//                             hover:shadow-seller

//                             active:scale-[0.995]

//                             focus:outline-none
//                             focus:ring-2
//                             focus:ring-seller-gold
//                             focus:ring-offset-2
//                             focus:ring-offset-seller-cream

//                             dark:border-white/10
//                             dark:bg-seller-navy-deep
//                             dark:focus:ring-offset-seller-navy-deep
//                           `
//                           : `
//                             cursor-default

//                             border-seller-border/70

//                             bg-seller-white/60

//                             opacity-65

//                             dark:border-white/10
//                             dark:bg-white/[0.02]
//                           `
//                       }

//                       animate-seller-fade-up

//                       motion-reduce:animate-none
//                     `}
//                     style={{
//                       animationDelay: `${index * 90}ms`,
//                     }}
//                   >
//                     {/* =================================================
//                         LEFT GOLD ACCENT
//                     ================================================= */}

//                     {enabled && (
//                       <span
//                         aria-hidden="true"
//                         className="
//                           pointer-events-none
//                           absolute
//                           inset-y-4
//                           left-0

//                           w-1

//                           origin-left

//                           rounded-r-full

//                           bg-seller-gold

//                           opacity-0

//                           transition-all
//                           duration-300

//                           group-hover:opacity-100
//                           group-hover:inset-y-3

//                           motion-reduce:transition-none
//                         "
//                       />
//                     )}

//                     {/* =================================================
//                         LEVEL NUMBER
//                     ================================================= */}

//                     <div
//                       className={`
//                         flex
//                         h-9
//                         w-9
//                         shrink-0
//                         items-center
//                         justify-center

//                         rounded-xl

//                         border

//                         text-xs
//                         font-extrabold

//                         transition-all
//                         duration-300

//                         sm:h-10
//                         sm:w-10
//                         sm:text-sm

//                         ${
//                           enabled
//                             ? `
//                               border-seller-gold/40
//                               bg-seller-gold/10
//                               text-seller-gold-deep

//                               group-hover:bg-seller-gold
//                               group-hover:text-seller-navy-deep

//                               dark:text-seller-gold-300
//                             `
//                             : `
//                               border-seller-border
//                               bg-seller-cream
//                               text-seller-muted

//                               dark:border-white/10
//                               dark:bg-white/5
//                               dark:text-white/35
//                             `
//                         }

//                         motion-reduce:transition-none
//                       `}
//                     >
//                       {level.number}
//                     </div>

//                     {/* =================================================
//                         ICON
//                     ================================================= */}

//                     <div
//                       className={`
//                         flex
//                         h-10
//                         w-10
//                         shrink-0
//                         items-center
//                         justify-center

//                         rounded-xl

//                         transition-all
//                         duration-300

//                         sm:h-12
//                         sm:w-12

//                         ${
//                           enabled
//                             ? `
//                               bg-seller-navy
//                               text-seller-gold

//                               group-hover:bg-seller-navy-light
//                               group-hover:scale-105

//                               shadow-sm
//                             `
//                             : `
//                               bg-seller-border/50
//                               text-seller-muted

//                               dark:bg-white/5
//                               dark:text-white/30
//                             `
//                         }

//                         motion-reduce:transition-none
//                         motion-reduce:transform-none
//                       `}
//                     >
//                       <i
//                         className={`
//                           bi
//                           ${level.icon}

//                           text-base

//                           sm:text-lg
//                         `}
//                         aria-hidden="true"
//                       />
//                     </div>

//                     {/* =================================================
//                         CONTENT
//                     ================================================= */}

//                     <div
//                       className="
//                         min-w-0
//                         flex-1
//                       "
//                     >
//                       {/* TYPE + SELECTED */}

//                       <div
//                         className="
//                           mb-1
//                           flex
//                           min-w-0
//                           flex-wrap
//                           items-center
//                           gap-1.5
//                         "
//                       >
//                         <span
//                           className={`
//                             truncate

//                             text-[8px]
//                             font-extrabold
//                             uppercase
//                             tracking-[0.15em]

//                             sm:text-[9px]
//                             sm:tracking-[0.18em]

//                             ${
//                               enabled
//                                 ? "text-seller-gold-deep dark:text-seller-gold-300"
//                                 : "text-seller-muted dark:text-white/35"
//                             }
//                           `}
//                         >
//                           {level.type}
//                         </span>

//                         {enabled && (
//                           <span
//                             className="
//                               inline-flex
//                               shrink-0
//                               items-center
//                               gap-1

//                               rounded-full

//                               bg-emerald-50

//                               px-1.5
//                               py-0.5

//                               text-[7px]
//                               font-bold
//                               uppercase
//                               tracking-wide

//                               text-emerald-700

//                               sm:px-2
//                               sm:text-[8px]

//                               dark:bg-emerald-400/10
//                               dark:text-emerald-300
//                             "
//                           >
//                             <span
//                               className="
//                                 h-1
//                                 w-1
//                                 rounded-full
//                                 bg-emerald-500

//                                 sm:h-1.5
//                                 sm:w-1.5
//                               "
//                             />

//                             Selected
//                           </span>
//                         )}
//                       </div>

//                       {/* NAME */}

//                       <h3
//                         title={
//                           level.name ||
//                           "Not selected"
//                         }
//                         className={`
//                           max-w-full

//                           truncate

//                           text-xs
//                           font-extrabold
//                           tracking-tight

//                           sm:text-sm

//                           lg:text-base

//                           ${
//                             enabled
//                               ? `
//                                 text-seller-text

//                                 group-hover:text-seller-gold-deep

//                                 dark:text-white
//                                 dark:group-hover:text-seller-gold-300
//                               `
//                               : `
//                                 text-seller-muted

//                                 dark:text-white/35
//                               `
//                           }

//                           transition-colors
//                           duration-200

//                           motion-reduce:transition-none
//                         `}
//                       >
//                         {level.name ||
//                           "Not selected"}
//                       </h3>

//                       {/* DESCRIPTION */}

//                       {level.description &&
//                         enabled && (
//                           <p
//                             title={
//                               level.description
//                             }
//                             className="
//                               mt-1

//                               line-clamp-1

//                               text-[9px]
//                               leading-4

//                               text-seller-muted

//                               sm:text-xs
//                               sm:leading-5

//                               dark:text-white/40
//                             "
//                           >
//                             {
//                               level.description
//                             }
//                           </p>
//                         )}

//                       {!enabled && (
//                         <p
//                           className="
//                             mt-1

//                             text-[9px]
//                             italic
//                             leading-4

//                             text-seller-muted

//                             sm:text-xs

//                             dark:text-white/30
//                           "
//                         >
//                           No selection has been
//                           made.
//                         </p>
//                       )}
//                     </div>

//                     {/* =================================================
//                         ACTION INDICATOR
//                     ================================================= */}

//                     <div
//                       className="
//                         shrink-0
//                       "
//                     >
//                       {enabled ? (
//                         <span
//                           className="
//                             flex
//                             h-8
//                             w-8
//                             items-center
//                             justify-center

//                             rounded-full

//                             border
//                             border-seller-border

//                             bg-seller-cream

//                             text-seller-muted

//                             transition-all
//                             duration-300

//                             group-hover:border-seller-gold/50
//                             group-hover:bg-seller-gold/10
//                             group-hover:text-seller-gold-deep
//                             group-hover:translate-x-0.5

//                             sm:h-9
//                             sm:w-9

//                             dark:border-white/10
//                             dark:bg-white/5
//                             dark:text-white/40
//                             dark:group-hover:text-seller-gold-300

//                             motion-reduce:transition-none
//                             motion-reduce:transform-none
//                           "
//                           aria-hidden="true"
//                         >
//                           <i
//                             className="
//                               bi
//                               bi-chevron-right
//                               text-[10px]
//                             "
//                           />
//                         </span>
//                       ) : (
//                         <span
//                           className="
//                             flex
//                             h-8
//                             w-8
//                             items-center
//                             justify-center

//                             rounded-full

//                             bg-seller-cream

//                             text-seller-muted/50

//                             sm:h-9
//                             sm:w-9

//                             dark:bg-white/5
//                             dark:text-white/20
//                           "
//                           aria-hidden="true"
//                         >
//                           <i
//                             className="
//                               bi
//                               bi-dash
//                               text-sm
//                             "
//                           />
//                         </span>
//                       )}
//                     </div>

//                     {/* =================================================
//                         HOVER SHINE
//                     ================================================= */}

//                     {enabled && (
//                       <span
//                         aria-hidden="true"
//                         className="
//                           pointer-events-none
//                           absolute
//                           inset-0

//                           -translate-x-full

//                           bg-gradient-to-r
//                           from-transparent
//                           via-white/20
//                           to-transparent

//                           transition-transform
//                           duration-700

//                           group-hover:translate-x-full

//                           motion-reduce:hidden
//                         "
//                       />
//                     )}
//                   </div>

//                   {/* ===================================================
//                       CONNECTOR
//                   =================================================== */}

//                   {!isLast && (
//                     <div
//                       aria-hidden="true"
//                       className="
//                         relative
//                         flex
//                         h-7
//                         items-center
//                         justify-center

//                         sm:h-8
//                       "
//                     >
//                       {/* MAIN LINE */}

//                       <div
//                         className="
//                           h-full
//                           w-px

//                           bg-gradient-to-b
//                           from-seller-gold/60
//                           via-seller-border
//                           to-seller-border

//                           dark:from-seller-gold/40
//                           dark:via-white/10
//                           dark:to-white/10
//                         "
//                       />

//                       {/* CENTER DOT */}

//                       <span
//                         className="
//                           absolute
//                           top-1/2

//                           h-2
//                           w-2

//                           -translate-y-1/2

//                           rounded-full

//                           border-2
//                           border-seller-cream

//                           bg-seller-gold

//                           shadow-sm

//                           dark:border-seller-navy-deep
//                         "
//                       />
//                     </div>
//                   )}
//                 </React.Fragment>
//               );
//             }
//           )}
//         </div>
//       </div>

//       {/* =====================================================
//           BREADCRUMB
//       ===================================================== */}

//       {hasCategory && (
//         <div
//           className="
//             border-t
//             border-seller-border

//             bg-seller-white

//             px-3
//             py-3

//             sm:px-5
//             sm:py-4

//             lg:px-8

//             dark:border-white/10
//             dark:bg-seller-navy-deep
//           "
//         >
//           <div
//             className="
//               flex
//               min-w-0
//               items-center
//               gap-2
//             "
//           >
//             {/* PATH LABEL */}

//             <div
//               className="
//                 hidden
//                 shrink-0
//                 items-center
//                 gap-2

//                 text-[9px]
//                 font-extrabold
//                 uppercase
//                 tracking-[0.15em]

//                 text-seller-muted

//                 sm:flex

//                 dark:text-white/40
//               "
//             >
//               <i
//                 className="
//                   bi
//                   bi-signpost-2
//                   text-seller-gold-deep

//                   dark:text-seller-gold-300
//                 "
//                 aria-hidden="true"
//               />

//               Path
//             </div>

//             {/* MOBILE PATH ICON */}

//             <i
//               className="
//                 bi
//                 bi-signpost-2
//                 shrink-0

//                 text-xs
//                 text-seller-gold-deep

//                 sm:hidden

//                 dark:text-seller-gold-300
//               "
//               aria-hidden="true"
//             />

//             {/* PATH */}

//             <nav
//               aria-label="Category path"
//               className="
//                 min-w-0
//                 flex-1
//                 overflow-hidden
//               "
//             >
//               <ol
//                 className="
//                   flex
//                   min-w-0
//                   items-center
//                   gap-1

//                   overflow-x-auto
//                   overscroll-x-contain

//                   pb-0.5

//                   scrollbar-none
//                 "
//               >
//                 {/* CATEGORY */}

//                 <li
//                   className="
//                     flex
//                     min-w-0
//                     shrink-0
//                     items-center
//                     gap-1
//                   "
//                 >
//                   <button
//                     type="button"
//                     onClick={() =>
//                       onCategoryClick?.(
//                         category
//                       )
//                     }
//                     title={categoryName(category)}
//                     className="
//                       inline-flex
//                       min-h-8
//                       max-w-[130px]
//                       min-w-0
//                       items-center
//                       gap-1

//                       rounded-lg

//                       px-2
//                       py-1

//                       text-[10px]
//                       font-bold

//                       text-seller-navy

//                       transition-all
//                       duration-200

//                       hover:bg-seller-cream
//                       hover:text-seller-gold-deep

//                       focus:outline-none
//                       focus:ring-2
//                       focus:ring-seller-gold

//                       sm:max-w-[180px]
//                       sm:text-xs

//                       dark:text-white
//                       dark:hover:bg-white/5
//                       dark:hover:text-seller-gold-300

//                       motion-reduce:transition-none
//                     "
//                   >
//                     <i
//                       className="
//                         bi
//                         bi-folder-fill
//                         shrink-0
//                         text-[9px]
//                         text-seller-gold-deep

//                         dark:text-seller-gold-300
//                       "
//                       aria-hidden="true"
//                     />

//                     <span className="truncate">
//                       {categoryName(
//                         category
//                       )}
//                     </span>
//                   </button>
//                 </li>

//                 {/* SUBCATEGORY */}

//                 {hasSubcategory && (
//                   <li
//                     className="
//                       flex
//                       min-w-0
//                       shrink-0
//                       items-center
//                       gap-1
//                     "
//                   >
//                     <i
//                       className="
//                         bi
//                         bi-chevron-right
//                         shrink-0
//                         text-[8px]
//                         text-seller-muted
//                       "
//                       aria-hidden="true"
//                     />

//                     <button
//                       type="button"
//                       onClick={() =>
//                         onSubcategoryClick?.(
//                           subcategory
//                         )
//                       }
//                       title={categoryName(
//                         subcategory
//                       )}
//                       className="
//                         inline-flex
//                         min-h-8
//                         max-w-[130px]
//                         min-w-0
//                         items-center

//                         rounded-lg

//                         px-2
//                         py-1

//                         text-[10px]
//                         font-bold

//                         text-seller-navy

//                         transition-all
//                         duration-200

//                         hover:bg-seller-cream
//                         hover:text-seller-gold-deep

//                         focus:outline-none
//                         focus:ring-2
//                         focus:ring-seller-gold

//                         sm:max-w-[180px]
//                         sm:text-xs

//                         dark:text-white
//                         dark:hover:bg-white/5
//                         dark:hover:text-seller-gold-300

//                         motion-reduce:transition-none
//                       "
//                     >
//                       <span className="truncate">
//                         {categoryName(
//                           subcategory
//                         )}
//                       </span>
//                     </button>
//                   </li>
//                 )}

//                 {/* SUB-SUBCATEGORY */}

//                 {hasSubSubcategory && (
//                   <li
//                     className="
//                       flex
//                       min-w-0
//                       shrink-0
//                       items-center
//                       gap-1
//                     "
//                   >
//                     <i
//                       className="
//                         bi
//                         bi-chevron-right
//                         shrink-0
//                         text-[8px]
//                         text-seller-muted
//                       "
//                       aria-hidden="true"
//                     />

//                     <span
//                       title={categoryName(
//                         subSubcategory
//                       )}
//                       className="
//                         inline-flex
//                         min-h-8
//                         max-w-[150px]
//                         min-w-0
//                         items-center

//                         rounded-lg

//                         bg-seller-gold/10

//                         px-2
//                         py-1

//                         text-[10px]
//                         font-extrabold

//                         text-seller-gold-deep

//                         sm:max-w-[200px]
//                         sm:text-xs

//                         dark:bg-seller-gold/10
//                         dark:text-seller-gold-300
//                       "
//                     >
//                       <span className="truncate">
//                         {categoryName(
//                           subSubcategory
//                         )}
//                       </span>
//                     </span>
//                   </li>
//                 )}
//               </ol>
//             </nav>
//           </div>
//         </div>
//       )}

//       {/* =====================================================
//           EMPTY STATE
//       ===================================================== */}

//       {!hasCategory && (
//         <div
//           className="
//             border-t
//             border-seller-border

//             bg-seller-white

//             px-3
//             py-4

//             sm:px-5
//             sm:py-5

//             lg:px-8

//             dark:border-white/10
//             dark:bg-seller-navy-deep
//           "
//         >
//           <div
//             className="
//               group

//               flex
//               min-w-0
//               items-start
//               gap-3

//               rounded-2xl

//               border
//               border-dashed
//               border-seller-border

//               bg-seller-cream/50

//               p-3.5

//               transition-all
//               duration-300

//               hover:border-seller-gold/40
//               hover:bg-seller-gold-50

//               sm:p-4

//               dark:border-white/10
//               dark:bg-white/[0.02]
//               dark:hover:bg-seller-gold/5

//               motion-reduce:transition-none
//             "
//           >
//             {/* ICON */}

//             <div
//               className="
//                 flex
//                 h-10
//                 w-10
//                 shrink-0
//                 items-center
//                 justify-center

//                 rounded-xl

//                 bg-seller-navy/5

//                 text-seller-muted

//                 transition-all
//                 duration-300

//                 group-hover:bg-seller-gold/10
//                 group-hover:text-seller-gold-deep

//                 dark:bg-white/5
//                 dark:text-white/35
//                 dark:group-hover:text-seller-gold-300

//                 motion-reduce:transition-none
//               "
//             >
//               <i
//                 className="
//                   bi
//                   bi-diagram-3
//                   text-base
//                 "
//                 aria-hidden="true"
//               />
//             </div>

//             {/* TEXT */}

//             <div
//               className="
//                 min-w-0
//                 flex-1
//               "
//             >
//               <h3
//                 className="
//                   text-xs
//                   font-extrabold

//                   text-seller-text

//                   sm:text-sm

//                   dark:text-white
//                 "
//               >
//                 No category selected
//               </h3>

//               <p
//                 className="
//                   mt-1
//                   max-w-2xl

//                   text-[10px]
//                   leading-5

//                   text-seller-muted

//                   sm:text-xs

//                   dark:text-white/40
//                 "
//               >
//                 Select a category to view its
//                 hierarchy and available child
//                 levels.
//               </p>
//             </div>
//           </div>
//         </div>
//       )}
//     </section>
//   );
// };

// /* =========================================================
//    HELPERS
// ========================================================= */

// const categoryName = (
//   item
// ) => {
//   return (
//     item?.name ||
//     item?.title ||
//     "Unnamed"
//   );
// };

// export default CategoryHierarchy;