"use strict";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";

import {
  useDispatch,
  useSelector,
} from "react-redux";

import {
  fetchCategory,
  fetchCategoryHierarchy,
  selectCategories,
  selectCategoryById,
  selectCategoryError,
  selectCategoryHierarchy,
} from "../../../../redux/seller/categorySlice";

import {
  useSeller,
} from "../../../../contexts/seller/SellerContext";

import {
  detectItemType,
  findCategoryItem,
  getDescription,
  getId,
  getImage,
  getMappedChildren,
  getName,
  getStatus,
  getSubSubcategories,
  getSubcategories,
  getTypeIcon,
  getTypeLabel,
  normalizeId,
} from "../components/categoryHelpers";

import CategoryDetailsHeader
  from "../components/SellerCategoryDetails/CategoryDetailsHeader";

import CategoryDetailsHero
  from "../components/SellerCategoryDetails/CategoryDetailsHero";

import CategoryDetailsDescription
  from "../components/SellerCategoryDetails/CategoryDetailsDescription";

import CategoryDetailsHierarchy
  from "../components/SellerCategoryDetails/CategoryDetailsHierarchy";

import CategoryDetailsChildren
  from "../components/SellerCategoryDetails/CategoryDetailsChildren";

import CategoryDetailsBasicInfo
  from "../components/SellerCategoryDetails/CategoryDetailsBasicInfo";

import CategoryDetailsPermission
  from "../components/SellerCategoryDetails/CategoryDetailsPermission";

import CategoryDetailsFooter
  from "../components/SellerCategoryDetails/CategoryDetailsFooter";

import CategoryDetailsErrorModal
  from "../components/SellerCategoryDetails/CategoryDetailsErrorModal";


/* =========================================================
   RESPONSE HELPERS
========================================================= */

/*
  Category API may return:

  1. category
  2. { category }
  3. { data: category }
  4. { data: { category } }
  5. { item: category }
*/

const extractCategoryFromResponse = (
  response
) => {
  if (!response) {
    return null;
  }

  if (
    !Array.isArray(response) &&
    typeof response === "object" &&
    response.id !== undefined
  ) {
    return response;
  }

  return (
    response?.category ??
    response?.data?.category ??
    response?.item ??
    (
      response?.data &&
      !Array.isArray(response.data) &&
      response.data.id !== undefined
        ? response.data
        : null
    ) ??
    null
  );
};


/*
  Hierarchy API may return:

  1. hierarchy
  2. { hierarchy }
  3. { data: hierarchy }
  4. { data: { hierarchy } }
  5. { result: hierarchy }
*/

const extractHierarchyFromResponse = (
  response
) => {
  if (!response) {
    return null;
  }

  return (
    response?.hierarchy ??
    response?.data?.hierarchy ??
    response?.result ??
    response?.data ??
    response ??
    null
  );
};


/*
  Convert different rejected thunk values
  into a readable message.
*/

const getErrorMessage = (
  error,
  fallback = "Unable to load category details."
) => {
  if (!error) {
    return fallback;
  }

  if (
    typeof error === "string"
  ) {
    return error;
  }

  return (
    error?.message ??
    error?.error ??
    error?.data?.message ??
    error?.data?.error ??
    fallback
  );
};


/*
  createAsyncThunk can reject because
  condition() returned false.

  That is not a real API failure.
*/

const isConditionRejection = (
  reason
) => {
  if (!reason) {
    return false;
  }

  if (
    reason?.name ===
    "ConditionError"
  ) {
    return true;
  }

  if (
    reason?.condition === true
  ) {
    return true;
  }

  const text =
    typeof reason === "string"
      ? reason
      : reason?.message ?? "";

  return /condition callback returning false/i.test(
    text
  );
};


/* =========================================================
   LOADING SCREEN
========================================================= */

const LoadingScreen = () => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading category details"
      className="
        relative
        isolate
        flex
        min-h-[70vh]
        w-full
        items-center
        justify-center
        overflow-hidden
        bg-[#f8f6ef]
        px-3
        py-10

        min-[375px]:px-4

        sm:px-6
        sm:py-12

        lg:px-8
      "
    >
      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          left-1/2
          top-1/2
          h-[260px]
          w-[260px]
          -translate-x-1/2
          -translate-y-1/2
          rounded-full
          bg-[#d4af37]/10
          blur-3xl

          sm:h-[360px]
          sm:w-[360px]

          lg:h-[460px]
          lg:w-[460px]

          animate-[seller-bg-pulse_4s_ease-in-out_infinite]
          motion-reduce:animate-none
        "
      />

      <div
        className="
          relative
          flex
          w-full
          max-w-sm
          flex-col
          items-center
          text-center
          animate-seller-fade-up
          motion-reduce:animate-none
        "
      >
        <div
          className="
            relative
            mb-6
            h-16
            w-16

            min-[375px]:h-[68px]
            min-[375px]:w-[68px]

            sm:mb-7
            sm:h-[76px]
            sm:w-[76px]

            md:h-20
            md:w-20
          "
        >
          <div
            aria-hidden="true"
            className="
              absolute
              inset-0
              animate-spin
              rounded-full
              border-[3px]
              border-[#d4af37]/15
              border-t-[#d4af37]
              border-r-[#071d49]

              motion-reduce:animate-none
            "
          />

          <div
            aria-hidden="true"
            className="
              absolute
              inset-[7px]
              rounded-full
              border
              border-[#d4af37]/20
              animate-[seller-pulse-soft_2s_ease-in-out_infinite]

              motion-reduce:animate-none
            "
          />

          <div
            className="
              absolute
              inset-2.5
              flex
              items-center
              justify-center
              rounded-2xl
              border
              border-[#d4af37]/30
              bg-white
              text-[#d4af37]
              shadow-[0_12px_35px_rgba(7,21,47,0.12)]

              sm:inset-3
              sm:rounded-3xl
            "
          >
            <i
              aria-hidden="true"
              className="
                bi
                bi-grid-3x3-gap-fill
                text-lg

                sm:text-xl

                md:text-2xl
              "
            />
          </div>
        </div>

        <span
          className="
            mb-2
            text-[10px]
            font-extrabold
            uppercase
            tracking-[0.22em]
            text-[#8c6818]

            sm:text-[11px]
          "
        >
          SJR CROWNIA
        </span>

        <h2
          className="
            mb-2
            text-lg
            font-black
            tracking-tight
            text-[#071d49]

            min-[375px]:text-xl

            sm:text-2xl

            md:text-[26px]
          "
        >
          Loading Category
        </h2>

        <p
          className="
            max-w-xs
            text-xs
            leading-6
            text-[#666666]

            sm:text-sm
          "
        >
          Preparing the latest category details...
        </p>

        <div
          className="
            mt-6
            flex
            items-center
            gap-2
            rounded-full
            border
            border-[#e6e2d6]
            bg-white
            px-3
            py-2
            text-[10px]
            font-bold
            uppercase
            tracking-wider
            text-[#666666]
            shadow-sm

            sm:px-4
            sm:text-[11px]
          "
        >
          <span
            className="
              h-1.5
              w-1.5
              rounded-full
              bg-[#d4af37]
              animate-pulse
              motion-reduce:animate-none
            "
          />

          <span>
            Syncing catalog
          </span>
        </div>
      </div>
    </div>
  );
};


/* =========================================================
   NOT FOUND SCREEN
========================================================= */

const NotFoundScreen = ({
  onBack,
  onRefresh,
  refreshing = false,
}) => {
  return (
    <div
      className="
        relative
        isolate
        flex
        min-h-[70vh]
        w-full
        items-center
        justify-center
        overflow-hidden
        bg-[#f8f6ef]
        px-3
        py-10

        min-[375px]:px-4

        sm:px-6
        sm:py-12

        lg:px-8
      "
    >
      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          left-1/2
          top-1/2
          h-[240px]
          w-[240px]
          -translate-x-1/2
          -translate-y-1/2
          rounded-full
          bg-[#d4af37]/10
          blur-3xl

          sm:h-[320px]
          sm:w-[320px]
        "
      />

      <div
        className="
          relative
          w-full
          max-w-lg
          overflow-hidden
          rounded-3xl
          border
          border-[#e6e2d6]
          bg-white
          p-5
          text-center
          shadow-[0_18px_50px_rgba(7,21,47,0.10)]
          animate-seller-fade-up

          min-[375px]:p-6

          sm:p-8

          md:rounded-[32px]
          md:p-10
        "
      >
        <div
          aria-hidden="true"
          className="
            absolute
            inset-x-0
            top-0
            h-1
            bg-gradient-to-r
            from-[#8c6818]
            via-[#d4af37]
            to-[#8c6818]
          "
        />

        <div
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            right-0
            top-0
            h-32
            w-32
            rounded-full
            bg-[#d4af37]/10
            blur-3xl
          "
        />

        <div
          className="
            relative
            mx-auto
            mb-5
            flex
            h-16
            w-16
            items-center
            justify-center
            rounded-2xl
            border
            border-[#d4af37]/30
            bg-[#f5e8b3]/40
            text-[#8c6818]
            shadow-sm
            transition-all
            duration-300
            hover:-translate-y-1
            hover:shadow-[0_10px_25px_rgba(212,175,55,0.15)]

            sm:h-[72px]
            sm:w-[72px]
            sm:rounded-3xl

            motion-reduce:transform-none
            motion-reduce:transition-none
          "
        >
          <i
            aria-hidden="true"
            className="
              bi
              bi-search
              text-2xl

              sm:text-3xl
            "
          />
        </div>

        <span
          className="
            mb-2
            block
            text-[10px]
            font-extrabold
            uppercase
            tracking-[0.2em]
            text-[#8c6818]

            sm:text-[11px]
          "
        >
          SJR CROWNIA
        </span>

        <h1
          className="
            mb-2
            text-xl
            font-black
            tracking-tight
            text-[#071d49]

            sm:text-2xl

            md:text-3xl
          "
        >
          Category Not Found
        </h1>

        <p
          className="
            mx-auto
            mb-6
            max-w-md
            text-xs
            leading-6
            text-[#666666]

            sm:text-sm
          "
        >
          The category could not be loaded.
          Please refresh the category data and try again.
        </p>

        <div
          className="
            flex
            flex-col
            gap-2.5

            min-[420px]:grid
            min-[420px]:grid-cols-2

            sm:flex
            sm:flex-row
            sm:justify-center
          "
        >
          <button
            type="button"
            onClick={onBack}
            className="
              inline-flex
              min-h-11
              items-center
              justify-center
              gap-2
              rounded-xl
              border
              border-[#e6e2d6]
              bg-[#f8f6ef]
              px-4
              py-3
              text-xs
              font-bold
              text-[#071d49]
              transition-all
              duration-300
              hover:-translate-y-0.5
              hover:border-[#d4af37]
              hover:bg-white
              focus:outline-none
              focus-visible:ring-2
              focus-visible:ring-[#d4af37]
              focus-visible:ring-offset-2

              sm:px-5
              sm:text-sm

              motion-reduce:transform-none
              motion-reduce:transition-none
            "
          >
            <i
              aria-hidden="true"
              className="bi bi-arrow-left"
            />

            <span>
              Back
            </span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="
              inline-flex
              min-h-11
              items-center
              justify-center
              gap-2
              rounded-xl
              border
              border-[#d4af37]
              bg-[#071d49]
              px-4
              py-3
              text-xs
              font-bold
              text-white
              shadow-sm
              transition-all
              duration-300
              hover:-translate-y-0.5
              hover:bg-[#0b2c68]
              hover:shadow-[0_10px_25px_rgba(7,29,73,0.18)]
              active:translate-y-0
              disabled:cursor-not-allowed
              disabled:opacity-60
              focus:outline-none
              focus-visible:ring-2
              focus-visible:ring-[#d4af37]
              focus-visible:ring-offset-2

              sm:px-5
              sm:text-sm

              motion-reduce:transform-none
              motion-reduce:transition-none
            "
          >
            <i
              aria-hidden="true"
              className={`
                bi
                ${
                  refreshing
                    ? "bi-arrow-repeat animate-spin"
                    : "bi-arrow-clockwise"
                }
                motion-reduce:animate-none
              `}
            />

            <span>
              {refreshing
                ? "Refreshing..."
                : "Refresh Data"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};


/* =========================================================
   REFRESH DATA BAR
========================================================= */

const RefreshDataBar = ({
  refreshing,
  onRefresh,
  categoryName,
}) => {
  return (
    <div
      className="
        relative
        overflow-hidden
        rounded-2xl
        border
        border-[#e6e2d6]
        bg-white
        shadow-[0_8px_25px_rgba(7,21,47,0.05)]
        animate-seller-fade-up
        motion-reduce:animate-none
      "
    >
      <div
        aria-hidden="true"
        className="
          absolute
          inset-x-0
          top-0
          h-px
          bg-gradient-to-r
          from-transparent
          via-[#d4af37]
          to-transparent
        "
      />

      <div
        className="
          flex
          flex-col
          gap-3
          p-3

          min-[375px]:p-4

          sm:flex-row
          sm:items-center
          sm:justify-between
          sm:p-4

          lg:p-5
        "
      >
        <div
          className="
            flex
            min-w-0
            items-center
            gap-3
          "
        >
          <div
            className="
              flex
              h-10
              w-10
              shrink-0
              items-center
              justify-center
              rounded-xl
              border
              border-[#d4af37]/30
              bg-[#f5e8b3]/35
              text-[#8c6818]

              sm:h-11
              sm:w-11
            "
          >
            <i
              aria-hidden="true"
              className="
                bi
                bi-database-check
                text-base

                sm:text-lg
              "
            />
          </div>

          <div className="min-w-0">
            <p
              className="
                truncate
                text-xs
                font-black
                text-[#071d49]

                sm:text-sm
              "
            >
              Live Category Data
            </p>

            <p
              className="
                mt-0.5
                truncate
                text-[10px]
                leading-5
                text-[#666666]

                sm:text-xs
              "
            >
              {categoryName
                ? `Showing the latest available data for ${categoryName}`
                : "Refresh category and hierarchy data"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label={
            refreshing
              ? "Refreshing category data"
              : "Refresh category data"
          }
          className="
            inline-flex
            min-h-11
            w-full
            shrink-0
            items-center
            justify-center
            gap-2
            rounded-xl
            border
            border-[#d4af37]
            bg-[#071d49]
            px-4
            py-2.5
            text-xs
            font-extrabold
            text-white
            shadow-sm
            transition-all
            duration-300
            hover:-translate-y-0.5
            hover:bg-[#0b2c68]
            hover:shadow-[0_10px_25px_rgba(7,29,73,0.18)]
            active:translate-y-0
            disabled:cursor-not-allowed
            disabled:opacity-60
            focus:outline-none
            focus-visible:ring-2
            focus-visible:ring-[#d4af37]
            focus-visible:ring-offset-2

            sm:w-auto
            sm:min-w-[145px]

            motion-reduce:transform-none
            motion-reduce:transition-none
          "
        >
          <i
            aria-hidden="true"
            className={`
              bi
              ${
                refreshing
                  ? "bi-arrow-repeat animate-spin"
                  : "bi-arrow-clockwise"
              }
              text-sm
              motion-reduce:animate-none
            `}
          />

          <span>
            {refreshing
              ? "Refreshing..."
              : "Refresh Data"}
          </span>
        </button>
      </div>
    </div>
  );
};


/* =========================================================
   MAIN COMPONENT
========================================================= */

const SellerCategoryDetails = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const location = useLocation();

  const {
    categoryId,
    subcategoryId,
    subSubcategoryId,
    id,
  } = useParams();


  /* =======================================================
     ROUTE ID

     Most specific route parameter wins.
  ======================================================= */

  const routeId = useMemo(
    () =>
      normalizeId(
        subSubcategoryId ??
        subcategoryId ??
        categoryId ??
        id
      ),
    [
      categoryId,
      subcategoryId,
      subSubcategoryId,
      id,
    ]
  );


  /* =======================================================
     SELLER CONTEXT
  ======================================================= */

  const {
    isSellerLoggedIn,
    hasAdministrativeAccess,
    isCreatedBySeller,
    isItemLocked,
    getItemPermission,
  } = useSeller();


  /* =======================================================
     REDUX
  ======================================================= */

  const categories = useSelector(
    selectCategories
  );

  const categoryFromRedux = useSelector(
    (state) =>
      routeId
        ? selectCategoryById(
            state,
            routeId
          )
        : null
  );

  const hierarchy = useSelector(
    selectCategoryHierarchy
  );

  const reduxError = useSelector(
    selectCategoryError
  );


  /* =======================================================
     LOCAL API DATA

     Redux may be empty immediately after F5.

     Therefore the direct API result is also
     temporarily kept locally.
  ======================================================= */

  const [
    fetchedItem,
    setFetchedItem,
  ] = useState(null);

  const [
    fetchedHierarchy,
    setFetchedHierarchy,
  ] = useState(null);


  /* =======================================================
     PAGE STATE
  ======================================================= */

  const [
    pageLoading,
    setPageLoading,
  ] = useState(true);

  const [
    dataLoaded,
    setDataLoaded,
  ] = useState(false);

  const [
    refreshing,
    setRefreshing,
  ] = useState(false);

  const [
    modalOpen,
    setModalOpen,
  ] = useState(false);

  const [
    modalMessage,
    setModalMessage,
  ] = useState("");

  const [
    refreshMessage,
    setRefreshMessage,
  ] = useState("");


  /* =======================================================
     REQUEST REFS
  ======================================================= */

  const requestInFlightRef =
    useRef(false);

  const mountedRef =
    useRef(false);

  const requestSequenceRef =
    useRef(0);


  /* =======================================================
     MOUNT / UNMOUNT
  ======================================================= */

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      requestSequenceRef.current += 1;
      requestInFlightRef.current = false;
    };
  }, []);


  /* =======================================================
     ROUTE CHANGE RESET
  ======================================================= */

  useEffect(() => {
    setFetchedItem(null);
    setFetchedHierarchy(null);

    setDataLoaded(false);
    setPageLoading(true);

    setModalOpen(false);
    setModalMessage("");
    setRefreshMessage("");

    requestInFlightRef.current = false;

    requestSequenceRef.current += 1;
  }, [routeId]);


  /* =======================================================
     LOAD CATEGORY DATA
  ======================================================= */

  const loadCategoryData = useCallback(
    async ({
      showRefreshState = false,
    } = {}) => {
      if (!routeId) {
        if (mountedRef.current) {
          setPageLoading(false);
          setRefreshing(false);
          setDataLoaded(true);
        }

        return false;
      }


      /*
        Prevent duplicate requests.
      */

      if (
        requestInFlightRef.current
      ) {
        return false;
      }


      /*
        Create a unique request sequence.

        If another route request starts later,
        old results will be ignored.
      */

      const requestSequence =
        requestSequenceRef.current + 1;

      requestSequenceRef.current =
        requestSequence;

      requestInFlightRef.current = true;


      if (mountedRef.current) {
        if (showRefreshState) {
          setRefreshing(true);
        } else {
          setPageLoading(true);
        }

        setRefreshMessage("");
        setModalOpen(false);
        setModalMessage("");
      }


      try {
        /*
          IMPORTANT:

          Always call the backend.

          Do NOT skip this because Redux
          already contains a category.

          This makes browser reload reliable.
        */

        const categoryPromise =
          dispatch(
            fetchCategory(routeId)
          ).unwrap();


        const hierarchyPromise =
          dispatch(
            fetchCategoryHierarchy(
              routeId
            )
          ).unwrap();


        const results =
          await Promise.allSettled([
            categoryPromise,
            hierarchyPromise,
          ]);


        /*
          Ignore stale results.
        */

        if (
          requestSequence !==
          requestSequenceRef.current
        ) {
          return false;
        }


        const categoryResult =
          results[0];

        const hierarchyResult =
          results[1];


        /* =================================================
           CATEGORY RESULT
        ================================================= */

        let resolvedCategory = null;

        if (
          categoryResult.status ===
          "fulfilled"
        ) {
          resolvedCategory =
            extractCategoryFromResponse(
              categoryResult.value
            );
        }


        /*
          Verify the returned ID.

          Never replace the current page with
          a category belonging to another route.
        */

        if (
          resolvedCategory
        ) {
          const returnedId =
            normalizeId(
              getId(
                resolvedCategory
              )
            );

          if (
            returnedId &&
            returnedId !== routeId
          ) {
            resolvedCategory = null;
          }
        }


        /* =================================================
           HIERARCHY RESULT
        ================================================= */

        let resolvedHierarchy = null;

        if (
          hierarchyResult.status ===
          "fulfilled"
        ) {
          resolvedHierarchy =
            extractHierarchyFromResponse(
              hierarchyResult.value
            );
        }


        /* =================================================
           SAVE API RESULTS LOCALLY
        ================================================= */

        if (
          resolvedCategory &&
          mountedRef.current &&
          requestSequence ===
            requestSequenceRef.current
        ) {
          setFetchedItem(
            resolvedCategory
          );
        }


        if (
          resolvedHierarchy &&
          mountedRef.current &&
          requestSequence ===
            requestSequenceRef.current
        ) {
          setFetchedHierarchy(
            resolvedHierarchy
          );
        }


        /* =================================================
           FIND REAL API FAILURE
        ================================================= */

        const failedResult =
          results.find(
            (result) =>
              result.status ===
                "rejected" &&
              !isConditionRejection(
                result.reason
              )
          );


        /*
          Redux may already have the item
          even if hierarchy failed.

          That is still enough to show the
          category details page.
        */

        const hasReduxItem =
          Boolean(
            categoryFromRedux
          );

        const hasFetchedItem =
          Boolean(
            resolvedCategory
          );


        /*
          Category request failed and there
          is no usable category anywhere.
        */

        if (
          failedResult &&
          !hasReduxItem &&
          !hasFetchedItem
        ) {
          const message =
            getErrorMessage(
              failedResult.reason
            );

          if (
            mountedRef.current &&
            requestSequence ===
              requestSequenceRef.current
          ) {
            setModalMessage(
              message
            );

            setModalOpen(
              true
            );

            setDataLoaded(true);
          }

          return false;
        }


        /* =================================================
           SUCCESS
        ================================================= */

        if (
          mountedRef.current &&
          requestSequence ===
            requestSequenceRef.current
        ) {
          setDataLoaded(true);

          if (showRefreshState) {
            setRefreshMessage(
              "Category data refreshed successfully."
            );
          }
        }

        return true;

      } catch (error) {
        if (
          mountedRef.current &&
          requestSequence ===
            requestSequenceRef.current
        ) {
          setModalMessage(
            getErrorMessage(
              error
            )
          );

          setModalOpen(true);
          setDataLoaded(true);
        }

        return false;

      } finally {
        /*
          Only clear loading state for
          the current request.
        */

        if (
          requestSequence ===
          requestSequenceRef.current
        ) {
          requestInFlightRef.current =
            false;

          if (
            mountedRef.current
          ) {
            setPageLoading(false);
            setRefreshing(false);
          }
        }
      }
    },
    [
      dispatch,
      routeId,
      categoryFromRedux,
    ]
  );


  /* =======================================================
     INITIAL LOAD

     Intentionally depends only on the route and
     login state.

     Do NOT add loadCategoryData here because
     loadCategoryData also depends on Redux
     category state.
  ======================================================= */

  useEffect(() => {
    if (!routeId) {
      setPageLoading(false);
      setDataLoaded(true);
      return;
    }

    loadCategoryData();

    /*
      Intentional dependency strategy.

      The request must happen when:
        - route changes
        - seller login state changes

      It should NOT automatically run again
      just because Redux category data changes.
    */

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    routeId,
    isSellerLoggedIn,
  ]);


  /* =======================================================
     EFFECTIVE HIERARCHY
  ======================================================= */

  const effectiveHierarchy =
    fetchedHierarchy ??
    hierarchy;


  /* =======================================================
     SELECT CURRENT ITEM

     Priority:

       1. Fresh Redux item
       2. Direct API result
       3. Redux collection
       4. Hierarchy
       5. Navigation state
  ======================================================= */

  const selectedItem =
    useMemo(() => {
      if (!routeId) {
        return null;
      }


      /* -----------------------------------------------
         1. Redux direct cache
      ------------------------------------------------ */

      if (
        categoryFromRedux
      ) {
        return categoryFromRedux;
      }


      /* -----------------------------------------------
         2. Direct API result
      ------------------------------------------------ */

      if (
        fetchedItem
      ) {
        const fetchedId =
          normalizeId(
            getId(
              fetchedItem
            )
          );

        if (
          !fetchedId ||
          fetchedId === routeId
        ) {
          return fetchedItem;
        }
      }


      /* -----------------------------------------------
         3. Redux category collection
      ------------------------------------------------ */

      const direct =
        findCategoryItem(
          categories,
          routeId
        );

      if (direct) {
        return direct;
      }


      /* -----------------------------------------------
         4. Hierarchy
      ------------------------------------------------ */

      const hierarchyItem =
        findCategoryItem(
          effectiveHierarchy,
          routeId
        );

      if (hierarchyItem) {
        return hierarchyItem;
      }


      /* -----------------------------------------------
         5. Navigation state
      ------------------------------------------------ */

      const routeStateItem =
        location.state?.category ??
        location.state?.item ??
        null;

      if (
        routeStateItem &&
        normalizeId(
          getId(
            routeStateItem
          )
        ) === routeId
      ) {
        return routeStateItem;
      }


      return null;

    }, [
      categories,
      categoryFromRedux,
      effectiveHierarchy,
      fetchedItem,
      location.state,
      routeId,
    ]);


  /* =======================================================
     REDUX ERROR
  ======================================================= */

  const reduxErrorMessage =
    useMemo(() => {
      if (!reduxError) {
        return "";
      }

      return getErrorMessage(
        reduxError
      );
    }, [
      reduxError,
    ]);


  /* =======================================================
     ITEM TYPE
  ======================================================= */

  const itemType =
    useMemo(
      () =>
        detectItemType(
          selectedItem
        ),
      [
        selectedItem,
      ]
    );


  const typeLabel =
    getTypeLabel(
      itemType
    );


  const typeIcon =
    getTypeIcon(
      itemType
    );


  /* =======================================================
     BASIC DATA
  ======================================================= */

  const name =
    getName(
      selectedItem
    );


  const description =
    getDescription(
      selectedItem
    );


  const status =
    getStatus(
      selectedItem
    );


  const image =
    getImage(
      selectedItem
    );


  /* =======================================================
     CHILDREN
  ======================================================= */

  const children =
    useMemo(() => {
      if (!selectedItem) {
        return [];
      }


      if (
        itemType ===
        "category"
      ) {
        const direct =
          getSubcategories(
            selectedItem
          );

        if (
          direct.length > 0
        ) {
          return direct;
        }

        return getMappedChildren(
          effectiveHierarchy?.childrenMap,
          getId(
            selectedItem
          )
        );
      }


      if (
        itemType ===
        "subcategory"
      ) {
        const direct =
          getSubSubcategories(
            selectedItem
          );

        if (
          direct.length > 0
        ) {
          return direct;
        }

        return getMappedChildren(
          effectiveHierarchy?.childrenMap,
          getId(
            selectedItem
          )
        );
      }


      return [];

    }, [
      effectiveHierarchy,
      itemType,
      selectedItem,
    ]);


  /* =======================================================
     PERMISSION
  ======================================================= */

  const permission =
    useMemo(() => {
      if (!selectedItem) {
        return {
          canEdit: false,
          locked: false,
          isCreator: false,
          isAdmin: false,
        };
      }


      let contextPermission =
        null;


      try {
        if (
          typeof getItemPermission ===
          "function"
        ) {
          contextPermission =
            getItemPermission(
              selectedItem
            );
        }
      } catch {
        contextPermission =
          null;
      }


      const isAdmin =
        Boolean(
          hasAdministrativeAccess
        );


      let creator = false;


      try {
        if (
          typeof isCreatedBySeller ===
          "function"
        ) {
          creator =
            Boolean(
              isCreatedBySeller(
                selectedItem
              )
            );
        }
      } catch {
        creator = false;
      }


      let locked = false;


      try {
        if (
          typeof isItemLocked ===
          "function"
        ) {
          locked =
            Boolean(
              isItemLocked(
                selectedItem
              )
            );
        }
      } catch {
        locked =
          Boolean(
            selectedItem?.isLocked
          );
      }


      const calculatedCanEdit =
        isAdmin ||
        (
          creator &&
          !locked
        );


      return {
        canEdit:
          contextPermission?.canEdit ??
          calculatedCanEdit,

        locked:
          contextPermission?.locked ??
          locked,

        isCreator:
          contextPermission?.isCreator ??
          creator,

        isAdmin:
          contextPermission?.isAdmin ??
          isAdmin,
      };

    }, [
      getItemPermission,
      hasAdministrativeAccess,
      isCreatedBySeller,
      isItemLocked,
      selectedItem,
    ]);


  /* =======================================================
     BACK
  ======================================================= */

  const handleBack =
    useCallback(() => {
      if (
        window.history.length > 1
      ) {
        navigate(-1);
        return;
      }

      navigate(
        "/seller/categories"
      );
    }, [
      navigate,
    ]);


  /* =======================================================
     EDIT
  ======================================================= */

  const handleEdit =
    useCallback(() => {
      const currentId =
        getId(
          selectedItem
        );

      if (!currentId) {
        return;
      }


      if (
        itemType ===
        "subcategory"
      ) {
        navigate(
          `/seller/categories/subcategory/edit/${currentId}`
        );

        return;
      }


      if (
        itemType ===
        "subsubcategory"
      ) {
        navigate(
          `/seller/categories/sub-subcategory/edit/${currentId}`
        );

        return;
      }


      navigate(
        `/seller/categories/edit/${currentId}`
      );

    }, [
      itemType,
      navigate,
      selectedItem,
    ]);


  /* =======================================================
     VIEW CHILD
  ======================================================= */

  const handleViewChild =
    useCallback(
      (childId) => {
        const normalized =
          normalizeId(
            childId
          );

        if (!normalized) {
          return;
        }


        const childType =
          itemType ===
          "category"
            ? "subcategory"
            : "subsubcategory";


        if (
          childType ===
          "subcategory"
        ) {
          navigate(
            `/seller/categories/details/subcategory/${normalized}`
          );

          return;
        }


        navigate(
          `/seller/categories/details/sub-subcategory/${normalized}`
        );
      },
      [
        itemType,
        navigate,
      ]
    );


  /* =======================================================
     REFRESH
  ======================================================= */

  const handleRefresh =
    useCallback(
      async () => {
        if (
          refreshing ||
          requestInFlightRef.current
        ) {
          return;
        }


        setRefreshMessage("");


        await loadCategoryData({
          showRefreshState: true,
        });

      }, [
        loadCategoryData,
        refreshing,
      ]);


  /* =======================================================
     RETRY
  ======================================================= */

  const handleRetry =
    useCallback(() => {
      setModalOpen(false);
      setModalMessage("");
      setRefreshMessage("");

      requestInFlightRef.current =
        false;


      loadCategoryData();

    }, [
      loadCategoryData,
    ]);


  /* =======================================================
     LOADING RULE
     
     Never show NotFound before the initial
     API request has finished.
  ======================================================= */

  if (
    pageLoading &&
    !selectedItem
  ) {
    return (
      <LoadingScreen />
    );
  }


  /* =======================================================
     NOT FOUND RULE
     
     Only show after:
       pageLoading === false
       dataLoaded === true
       selectedItem === null
  ======================================================= */

  if (
    dataLoaded &&
    !pageLoading &&
    !selectedItem
  ) {
    return (
      <>
        <NotFoundScreen
          onBack={
            handleBack
          }
          onRefresh={
            handleRefresh
          }
          refreshing={
            refreshing
          }
        />

        <CategoryDetailsErrorModal
          open={
            Boolean(
              modalOpen ||
              reduxErrorMessage
            )
          }
          message={
            modalMessage ||
            reduxErrorMessage
          }
          onClose={() =>
            setModalOpen(false)
          }
          onRetry={
            handleRetry
          }
        />
      </>
    );
  }


  /* =======================================================
     EXTRA SAFETY
  ======================================================= */

  if (!selectedItem) {
    return (
      <LoadingScreen />
    );
  }


  /* =======================================================
     MAIN PAGE
  ======================================================= */

  return (
    <div
      className="
        min-h-screen
        w-full
        overflow-x-hidden
        bg-[#f8f6ef]
        text-[#17233c]
      "
    >

      {/* =================================================
          HEADER
      ================================================= */}

      <CategoryDetailsHeader
        name={
          name
        }
        typeLabel={
          typeLabel
        }
        typeIcon={
          typeIcon
        }
        status={
          status
        }
        locked={
          permission.locked
        }
        onBack={
          handleBack
        }
      />


      {/* =================================================
          CONTENT
      ================================================= */}

      <main
        className="
          mx-auto
          w-full
          max-w-[2560px]
          px-3
          py-4

          min-[375px]:px-4
          min-[375px]:py-5

          sm:px-6
          sm:py-7

          lg:px-8
          lg:py-8

          xl:px-10
          xl:py-9

          2xl:px-12
          2xl:py-10

          min-[2560px]:px-16
          min-[2560px]:py-12

          min-[3840px]:px-24
        "
      >

        <div
          className="
            space-y-4

            min-[375px]:space-y-5

            sm:space-y-6

            lg:space-y-7

            2xl:space-y-8
          "
        >

          {/* =================================================
              REFRESH DATA
          ================================================= */}

          <section>
            <RefreshDataBar
              refreshing={
                refreshing
              }
              onRefresh={
                handleRefresh
              }
              categoryName={
                name
              }
            />

            {refreshMessage && (
              <div
                role="status"
                aria-live="polite"
                className="
                  mt-2
                  flex
                  items-center
                  gap-2
                  rounded-xl
                  border
                  border-emerald-200
                  bg-emerald-50
                  px-3
                  py-2
                  text-[10px]
                  font-bold
                  text-emerald-700
                  animate-seller-fade-in

                  sm:text-xs
                "
              >
                <i
                  aria-hidden="true"
                  className="
                    bi
                    bi-check-circle-fill
                    shrink-0
                  "
                />

                <span className="min-w-0 break-words">
                  {refreshMessage}
                </span>
              </div>
            )}
          </section>


          {/* =================================================
              HERO
          ================================================= */}

          <section
            className="
              animate-seller-fade-up
              motion-reduce:animate-none
            "
          >
            <CategoryDetailsHero
              // item={
              //   selectedItem
              // }
              name={
                name
              }
              typeLabel={
                typeLabel
              }
              status={
                status
              }
              image={
                image
              }
              onEdit={
                handleEdit
              }
              canEdit={
                permission.canEdit
              }
            />
          </section>


          {/* =================================================
              MAIN GRID
          ================================================= */}

          <div
            className="
              grid
              grid-cols-1
              items-start
              gap-5

              min-[375px]:gap-6

              sm:gap-7

              lg:gap-8

              xl:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]

              2xl:grid-cols-[minmax(0,1fr)_minmax(390px,450px)]
              2xl:gap-9

              min-[2560px]:grid-cols-[minmax(0,1fr)_minmax(440px,520px)]
              min-[2560px]:gap-10
            "
          >

            {/* =================================================
                LEFT COLUMN
            ================================================= */}

            <div
              className="
                min-w-0
                space-y-5

                min-[375px]:space-y-6

                sm:space-y-7

                lg:space-y-8

                animate-seller-fade-up
                motion-reduce:animate-none
              "
              style={{
                animationDelay:
                  "80ms",
              }}
            >

              <section>
                <CategoryDetailsDescription
                  description={
                    description
                  }
                />
              </section>


              <section>
                <CategoryDetailsChildren
                  children={
                    children
                  }
                  title={
                    itemType ===
                    "category"
                      ? "Sub Categories"
                      : "Sub Sub Categories"
                  }
                  subtitle={
                    itemType ===
                    "category"
                      ? "Categories under this category"
                      : "Categories under this sub category"
                  }
                  onView={
                    handleViewChild
                  }
                />
              </section>

            </div>


            {/* =================================================
                RIGHT COLUMN
            ================================================= */}

            <aside
              className="
                min-w-0
                space-y-5

                min-[375px]:space-y-6

                sm:space-y-7

                lg:space-y-8

                animate-seller-fade-up
                motion-reduce:animate-none
              "
              style={{
                animationDelay:
                  "160ms",
              }}
            >

              <section className="min-w-0">
                <CategoryDetailsHierarchy
                  type={
                    itemType
                  }
                  item={
                    selectedItem
                  }
                />
              </section>


              <section className="min-w-0">
                <CategoryDetailsBasicInfo
                  item={
                    selectedItem
                  }
                  status={
                    status
                  }
                />
              </section>


              <section className="min-w-0">
                <CategoryDetailsPermission
                  locked={
                    permission.locked
                  }
                  isCreator={
                    permission.isCreator
                  }
                  isAdmin={
                    permission.isAdmin
                  }
                  canEdit={
                    permission.canEdit
                  }
                />
              </section>

            </aside>

          </div>

        </div>

      </main>


      {/* =================================================
          FOOTER
      ================================================= */}

      <CategoryDetailsFooter
        onBack={
          handleBack
        }
        onEdit={
          handleEdit
        }
        canEdit={
          permission.canEdit
        }
      />


      {/* =================================================
          ERROR MODAL
      ================================================= */}

      <CategoryDetailsErrorModal
        open={
          modalOpen
        }
        message={
          modalMessage
        }
        onClose={() =>
          setModalOpen(false)
        }
        onRetry={
          handleRetry
        }
      />

    </div>
  );
};


export default SellerCategoryDetails;