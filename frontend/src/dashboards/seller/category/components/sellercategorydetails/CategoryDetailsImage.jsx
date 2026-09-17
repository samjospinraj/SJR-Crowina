"use strict";

import React, {
  useState,
} from "react";

import CategoryDetailsPlaceholder
  from "./CategoryDetailsPlaceholder";


/* =========================================================
   CATEGORY DETAILS IMAGE
========================================================= */

const CategoryDetailsImage = ({
  src,
  alt = "Category",
}) => {
  const [
    imageError,
    setImageError,
  ] = useState(false);

  const [
    imageLoading,
    setImageLoading,
  ] = useState(Boolean(src));

  if (
    !src ||
    imageError
  ) {
    return (
      <CategoryDetailsPlaceholder
        className="
          min-h-[260px]
          sm:min-h-[320px]
          lg:min-h-[420px]
        "
      />
    );
  }

  return (
    <div
      className="
        relative
        h-full
        min-h-[260px]
        overflow-hidden
        bg-seller-cream
        sm:min-h-[320px]
        lg:min-h-[420px]
        dark:bg-seller-navy-deep
      "
    >

      {imageLoading && (
        <div
          className="
            absolute
            inset-0
            animate-pulse
            bg-seller-gold-100
            dark:bg-seller-navy-light
          "
        />
      )}

      <img
        src={src}
        alt={alt}
        loading="lazy"
        onLoad={() =>
          setImageLoading(false)
        }
        onError={() => {
          setImageLoading(false);
          setImageError(true);
        }}
        className={`
          h-full
          w-full
          object-cover
          transition-all
          duration-700
          ease-out
          hover:scale-105
          ${
            imageLoading
              ? "opacity-0"
              : "opacity-100"
          }
        `}
      />

      <div
        className="
          pointer-events-none
          absolute
          inset-0
          bg-gradient-to-t
          from-black/20
          via-transparent
          to-transparent
        "
      />

    </div>
  );
};

export default CategoryDetailsImage;


// "use strict";

// import React, {
//   useEffect,
//   useMemo,
//   useState,
// } from "react";

// import CategoryDetailsPlaceholder
//   from "./CategoryDetailsPlaceholder";


// /* =========================================================
//    SJR CROWNIA
//    CATEGORY DETAILS IMAGE

//    Handles:
//    - Backend image URLs
//    - Relative image URLs
//    - Absolute image URLs
//    - Missing image
//    - Loading state
//    - Broken image
//    - Changing image URL
//    - Responsive layout
//    - Reduced motion
//    - Hero image performance
// ========================================================= */

// const CategoryDetailsImage = ({
//   src,
//   alt = "Category",
// }) => {
//   /* =======================================================
//      SAFE SOURCE
//   ======================================================= */

//   const safeSrc = useMemo(() => {
//     if (
//       typeof src !== "string"
//     ) {
//       return "";
//     }

//     return src.trim();
//   }, [src]);


//   /* =======================================================
//      SAFE ALT
//   ======================================================= */

//   const safeAlt = useMemo(() => {
//     if (
//       typeof alt === "string" &&
//       alt.trim()
//     ) {
//       return alt.trim();
//     }

//     return "Category";
//   }, [alt]);


//   /* =======================================================
//      BACKEND BASE URL

//      Vite:
//      VITE_API_URL=http://localhost:5000

//      If env is missing, localhost:5000
//      will be used for development.
//   ======================================================= */

//   const apiBaseUrl =
//     (
//       import.meta.env.VITE_API_URL ||
//       "http://localhost:5000"
//     ).replace(/\/+$/, "");


//   /* =======================================================
//      BUILD FINAL IMAGE URL

//      Supported:

//      1. https://example.com/image.webp
//      2. http://localhost:5000/image.webp
//      3. /uploads/categories/image.webp
//      4. uploads/categories/image.webp
//      5. /api/... if backend returns such path
//   ======================================================= */

//   const imageUrl = useMemo(() => {
//     if (!safeSrc) {
//       return "";
//     }

//     /* Already absolute URL */
//     if (
//       safeSrc.startsWith("http://") ||
//       safeSrc.startsWith("https://") ||
//       safeSrc.startsWith("blob:") ||
//       safeSrc.startsWith("data:")
//     ) {
//       return safeSrc;
//     }

//     /* Protocol-relative URL */
//     if (safeSrc.startsWith("//")) {
//       return `${window.location.protocol}${safeSrc}`;
//     }

//     /* Relative backend path */
//     const normalizedPath =
//       safeSrc.startsWith("/")
//         ? safeSrc
//         : `/${safeSrc}`;

//     return `${apiBaseUrl}${normalizedPath}`;
//   }, [
//     safeSrc,
//     apiBaseUrl,
//   ]);


//   /* =======================================================
//      IMAGE STATE
//   ======================================================= */

//   const [
//     imageLoading,
//     setImageLoading,
//   ] = useState(Boolean(imageUrl));


//   const [
//     imageError,
//     setImageError,
//   ] = useState(false);


//   /* =======================================================
//      RESET IMAGE STATE WHEN URL CHANGES
//   ======================================================= */

//   useEffect(() => {
//     setImageError(false);
//     setImageLoading(Boolean(imageUrl));
//   }, [imageUrl]);


//   /* =======================================================
//      EMPTY / ERROR STATE
//   ======================================================= */

//   if (
//     !imageUrl ||
//     imageError
//   ) {
//     return (
//       <div
//         className="
//           relative
//           h-full
//           min-h-[250px]
//           w-full
//           overflow-hidden
//           bg-[#f8f6ef]

//           min-[375px]:min-h-[270px]
//           min-[480px]:min-h-[310px]
//           sm:min-h-[350px]
//           md:min-h-[390px]
//           lg:min-h-[500px]
//           xl:min-h-[550px]
//           2xl:min-h-[600px]
//           min-[2560px]:min-h-[660px]
//         "
//       >
//         <CategoryDetailsPlaceholder
//           className="
//             h-full
//             min-h-[250px]
//             w-full

//             min-[375px]:min-h-[270px]
//             min-[480px]:min-h-[310px]
//             sm:min-h-[350px]
//             md:min-h-[390px]
//             lg:min-h-[500px]
//             xl:min-h-[550px]
//             2xl:min-h-[600px]
//             min-[2560px]:min-h-[660px]
//           "
//         />

//         {/* Error indicator */}
//         {imageError && (
//           <div
//             className="
//               absolute
//               bottom-4
//               left-1/2
//               z-30
//               flex
//               -translate-x-1/2
//               items-center
//               gap-2
//               rounded-full
//               border
//               border-[#e6e2d6]
//               bg-white/95
//               px-3
//               py-2
//               text-[10px]
//               font-bold
//               uppercase
//               tracking-[0.12em]
//               text-[#666666]
//               shadow-[0_8px_25px_rgba(7,21,47,0.10)]
//               backdrop-blur-md

//               sm:px-4
//               sm:text-[11px]
//             "
//           >
//             <i
//               className="
//                 bi
//                 bi-image
//                 text-[#8c6818]
//               "
//               aria-hidden="true"
//             />

//             Image unavailable
//           </div>
//         )}
//       </div>
//     );
//   }


//   /* =======================================================
//      IMAGE CONTAINER
//   ======================================================= */

//   return (
//     <div
//       className="
//         group/category-image
//         relative
//         isolate
//         h-full
//         min-h-[250px]
//         w-full
//         overflow-hidden
//         bg-[#f8f6ef]

//         min-[375px]:min-h-[270px]
//         min-[480px]:min-h-[310px]
//         sm:min-h-[350px]
//         md:min-h-[390px]
//         lg:min-h-[500px]
//         xl:min-h-[550px]
//         2xl:min-h-[600px]
//         min-[2560px]:min-h-[660px]
//       "
//     >

//       {/* ===================================================
//           PREMIUM IMAGE BACKGROUND
//       =================================================== */}

//       <div
//         aria-hidden="true"
//         className="
//           pointer-events-none
//           absolute
//           inset-0
//           bg-gradient-to-br
//           from-[#f8f6ef]
//           via-white
//           to-[#f5e8b3]/30
//         "
//       />


//       {/* ===================================================
//           LOADING STATE
//       =================================================== */}

//       {imageLoading && (
//         <div
//           role="status"
//           aria-live="polite"
//           aria-label="Loading category image"
//           className="
//             absolute
//             inset-0
//             z-50
//             overflow-hidden
//             bg-[#f8f6ef]
//           "
//         >

//           {/* Shimmer */}

//           <div
//             aria-hidden="true"
//             className="
//               absolute
//               inset-0
//               -translate-x-full
//               bg-gradient-to-r
//               from-transparent
//               via-white/80
//               to-transparent
//               animate-[seller-image-shine_1.8s_ease-in-out_infinite]
//               motion-reduce:animate-none
//             "
//           />


//           {/* Center loader */}

//           <div
//             className="
//               absolute
//               inset-0
//               flex
//               items-center
//               justify-center
//             "
//           >
//             <div
//               className="
//                 relative
//                 flex
//                 h-16
//                 w-16
//                 items-center
//                 justify-center
//                 rounded-full
//                 border
//                 border-[#d4af37]/30
//                 bg-white/95
//                 shadow-[0_12px_35px_rgba(7,21,47,0.12)]
//                 backdrop-blur-md

//                 min-[480px]:h-18
//                 min-[480px]:w-18
//                 sm:h-20
//                 sm:w-20
//               "
//             >

//               <span
//                 aria-hidden="true"
//                 className="
//                   absolute
//                   inset-1
//                   rounded-full
//                   border-2
//                   border-transparent
//                   border-r-[#d4af37]/40
//                   border-t-[#d4af37]
//                   animate-spin
//                   motion-reduce:animate-none
//                 "
//               />

//               <i
//                 aria-hidden="true"
//                 className="
//                   bi
//                   bi-image
//                   relative
//                   text-xl
//                   text-[#8c6818]

//                   sm:text-2xl
//                 "
//               />

//             </div>
//           </div>


//           {/* Loading label */}

//           <div
//             className="
//               absolute
//               bottom-4
//               left-1/2
//               -translate-x-1/2
//               whitespace-nowrap
//               rounded-full
//               border
//               border-[#d4af37]/30
//               bg-white/95
//               px-3
//               py-1.5
//               text-[9px]
//               font-black
//               uppercase
//               tracking-[0.14em]
//               text-[#8c6818]
//               shadow-sm
//               backdrop-blur-md

//               sm:bottom-5
//               sm:px-4
//               sm:py-2
//               sm:text-[10px]
//             "
//           >
//             Loading image
//           </div>

//         </div>
//       )}


//       {/* ===================================================
//           REAL IMAGE
//       =================================================== */}

//       <img
//         src={imageUrl}
//         alt={safeAlt}

//         /*
//           This is a detail-page hero image.
//           Eager loading is better than lazy loading here.
//         */
//         loading="eager"
//         fetchPriority="high"
//         decoding="async"

//         draggable="false"

//         onLoad={() => {
//           setImageLoading(false);
//           setImageError(false);
//         }}

//         onError={() => {
//           setImageLoading(false);
//           setImageError(true);
//         }}

//         className={`
//           relative
//           z-10
//           block
//           h-full
//           min-h-[250px]
//           w-full
//           object-cover
//           object-center

//           transition-[opacity,transform]
//           duration-700
//           ease-out

//           min-[375px]:min-h-[270px]
//           min-[480px]:min-h-[310px]
//           sm:min-h-[350px]
//           md:min-h-[390px]
//           lg:min-h-[500px]
//           xl:min-h-[550px]
//           2xl:min-h-[600px]
//           min-[2560px]:min-h-[660px]

//           ${
//             imageLoading
//               ? "scale-[1.03] opacity-0"
//               : "scale-100 opacity-100"
//           }

//           group-hover/category-image:scale-[1.035]

//           motion-reduce:transition-none
//           motion-reduce:transform-none
//         `}
//       />


//       {/* ===================================================
//           READABILITY OVERLAY
//       =================================================== */}

//       <div
//         aria-hidden="true"
//         className="
//           pointer-events-none
//           absolute
//           inset-0
//           z-20
//           bg-gradient-to-t
//           from-[#07152f]/35
//           via-transparent
//           to-[#07152f]/5
//         "
//       />


//       {/* ===================================================
//           GOLD INNER BORDER
//       =================================================== */}

//       <div
//         aria-hidden="true"
//         className="
//           pointer-events-none
//           absolute
//           inset-0
//           z-30
//           ring-1
//           ring-inset
//           ring-[#d4af37]/15
//           transition-[box-shadow]
//           duration-500
//           group-hover/category-image:ring-[#d4af37]/35
//           motion-reduce:transition-none
//         "
//       />


//       {/* ===================================================
//           PREMIUM HOVER SHINE
//       =================================================== */}

//       <div
//         aria-hidden="true"
//         className="
//           pointer-events-none
//           absolute
//           inset-y-0
//           -left-1/2
//           z-40
//           w-1/3
//           skew-x-[-20deg]
//           bg-gradient-to-r
//           from-transparent
//           via-white/20
//           to-transparent
//           opacity-0
//           transition-[left,opacity]
//           duration-1000
//           group-hover/category-image:left-[120%]
//           group-hover/category-image:opacity-100
//           motion-reduce:hidden
//         "
//       />


//       {/* ===================================================
//           TOP RIGHT ROYAL CORNER
//       =================================================== */}

//       <div
//         aria-hidden="true"
//         className="
//           pointer-events-none
//           absolute
//           right-4
//           top-4
//           z-40
//           h-9
//           w-9
//           rounded-tr-2xl
//           border-r-2
//           border-t-2
//           border-[#d4af37]/60
//           opacity-60
//           transition-[width,height,opacity]
//           duration-500

//           group-hover/category-image:h-12
//           group-hover/category-image:w-12
//           group-hover/category-image:opacity-100

//           sm:right-5
//           sm:top-5

//           motion-reduce:transition-none
//         "
//       />


//       {/* ===================================================
//           BOTTOM GOLD ACCENT
//       =================================================== */}

//       <div
//         aria-hidden="true"
//         className="
//           absolute
//           bottom-0
//           left-0
//           right-0
//           z-40
//           h-1
//           bg-gradient-to-r
//           from-[#8c6818]
//           via-[#d4af37]
//           to-[#8c6818]
//         "
//       />

//     </div>
//   );
// };


// export default CategoryDetailsImage;