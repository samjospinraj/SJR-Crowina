import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import "bootstrap-icons/font/bootstrap-icons.css";

import "../../styles/orders/OrderActions.css";

/* =====================================================
   HELPERS
===================================================== */

const normalizeStatus = (status) => {
  return String(status || "placed")
    .trim()
    .toLowerCase()
    .replace(/-/g, "_")
    .replace(/\s+/g, "_");
};


/* =====================================================
   GET ITEM ID
===================================================== */

const getItemId = (item, index) => {
  return String(
    item?.itemId ||
    item?.id ||
    item?.productItemId ||
    item?.productId ||
    item?._id ||
    item?.sku ||
    `item-${index}`
  );
};


/* =====================================================
   GET ITEM STATUS
===================================================== */

const getItemStatus = (item) => {
  return normalizeStatus(
    item?.status ||
    item?.itemStatus ||
    "placed"
  );
};


/* =====================================================
   NON CANCELLABLE ITEM
===================================================== */

const isNonCancellableItem = (item) => {
  const status = getItemStatus(item);

  return [
    "cancelled",
    "canceled",
    "delivered",
    "shipped",
    "out_for_delivery",
    "returned",
  ].includes(status);
};


/* =====================================================
   COMPONENT
===================================================== */

const OrderActions = ({
  order = {},

  /*
   * IMPORTANT
   *
   * onCancel should normally open CancelOrderModal.
   *
   * Example:
   *
   * onCancel({
   *   order,
   *   item: selectedItem,
   *   itemId: selectedItem?.itemId
   * })
   */

  onCancel,

  onReorder,

  onDownloadInvoice,
}) => {
  const navigate = useNavigate();


  /* =================================================
     ORDER DATA
  ================================================= */

  const orderId =
    order?.id ||
    order?.orderId ||
    order?.orderNumber ||
    order?._id ||
    "";


  const orderNumber =
    order?.orderNumber ||
    order?.orderId ||
    order?.id ||
    order?._id ||
    "";


  /* =================================================
     ITEMS
  ================================================= */

  const items = useMemo(() => {
    if (!Array.isArray(order?.items)) {
      return [];
    }

    return order.items.map(
      (item, index) => ({
        ...item,

        /*
         * Every item gets its own ID.
         */
        itemId: getItemId(
          item,
          index
        ),
      })
    );
  }, [order?.items]);


  /* =================================================
     ORDER STATUS
  ================================================= */

  const status = useMemo(
    () =>
      normalizeStatus(
        order?.status
      ),
    [order?.status]
  );


  /* =================================================
     ACTIVE ITEMS
  ================================================= */

  const activeItems = useMemo(() => {
    return items.filter(
      (item) =>
        !isNonCancellableItem(item)
    );
  }, [items]);


  /* =================================================
     CANCELLED ITEMS
  ================================================= */

  const cancelledItems = useMemo(() => {
    return items.filter(
      (item) => {
        const itemStatus =
          getItemStatus(item);

        return (
          itemStatus === "cancelled" ||
          itemStatus === "canceled"
        );
      }
    );
  }, [items]);


  /* =================================================
     DELIVERED ITEMS
  ================================================= */

  const deliveredItems = useMemo(() => {
    return items.filter(
      (item) =>
        getItemStatus(item) ===
        "delivered"
    );
  }, [items]);


  /* =================================================
     ACTION PERMISSIONS
  ================================================= */

  const canCancel =
    activeItems.length > 0 &&
    [
      "placed",
      "pending",
      "confirmed",
      "processing",
      "packed",
      "partially_cancelled",
    ].includes(status);


  const canTrack =
    ![
      "cancelled",
      "canceled",
      "returned",
      "failed",
    ].includes(status);


  const canReorder =
    [
      "delivered",
      "cancelled",
      "canceled",
      "returned",
      "partially_cancelled",
    ].includes(status);


  /* =================================================
     TRACK ORDER
  ================================================= */

  const handleTrack = () => {
    if (!canTrack) {
      return;
    }


    const address =
      order?.deliveryAddress ||
      order?.address ||
      {};


    const destination = [
      address?.address,
      address?.street,
      address?.apartment,
      address?.flat,
      address?.landmark,
      address?.city,
      address?.state,
      address?.pincode,
      address?.zip,
      address?.postalCode,
      address?.country ||
        "India",
    ]
      .filter(Boolean)
      .join(", ");


    if (!destination) {
      alert(
        "Delivery address is not available."
      );

      return;
    }


    const url =
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        destination
      )}`;


    window.open(
      url,
      "_blank",
      "noopener,noreferrer"
    );
  };


  /* =================================================
     VIEW DETAILS
  ================================================= */

  const handleView = () => {
    if (!orderId) {
      return;
    }


    navigate(
      `/orders/${encodeURIComponent(
        orderId
      )}`
    );
  };


  /* =================================================
     DOWNLOAD INVOICE
  ================================================= */

  const handleInvoice = () => {
    if (
      typeof onDownloadInvoice ===
      "function"
    ) {
      onDownloadInvoice(order);

      return;
    }


    window.print();
  };


  /* =================================================
     REORDER
  ================================================= */

  const handleReorder = () => {
    if (
      !canReorder
    ) {
      return;
    }


    if (
      typeof onReorder ===
      "function"
    ) {
      onReorder(order);
    }
  };


  /* =================================================
     CANCEL ORDER / PRODUCT
  ================================================= */

  const handleCancel = () => {
    if (
      !canCancel ||
      typeof onCancel !==
        "function"
    ) {
      return;
    }


    /*
     * IMPORTANT
     *
     * DO NOT PASS PRODUCT NAME.
     *
     * DO NOT PASS PRODUCT SIZE.
     *
     * PASS THE UNIQUE itemId.
     *
     * The modal can then display:
     *
     * Milk - 500ml
     * itemId = item_xxx
     *
     * Milk - 1L
     * itemId = item_yyy
     *
     * These are independent.
     */


    /*
     * Single active product
     *
     * Directly pass that item.
     */

    if (
      activeItems.length === 1
    ) {
      const selectedItem =
        activeItems[0];


      onCancel({
        order,

        item:
          selectedItem,

        itemId:
          selectedItem.itemId,

        itemIds: [
          selectedItem.itemId,
        ],

        mode:
          "single",
      });


      return;
    }


    /*
     * Multiple products
     *
     * Open modal with ONLY
     * cancellable products.
     */

    onCancel({
      order,

      item: null,

      itemId: null,

      itemIds:
        activeItems.map(
          (item) =>
            item.itemId
        ),

      items:
        activeItems,

      mode:
        "multiple",
    });
  };


  /* =================================================
     CANCEL BUTTON TEXT
  ================================================= */

  const cancelButtonTitle =
    items.length === 1
      ? "Cancel Order"
      : "Cancel Product";


  const cancelButtonDescription =
    items.length === 1
      ? "Cancel this order"
      : "Select a product to cancel";


  /* =================================================
     RENDER
  ================================================= */

  return (
    <section
      className="order-actions-card"
      aria-label="Order actions"
    >

      {/* =================================================
         HEADER
      ================================================= */}

      <div className="actions-header">

        <div className="actions-header-icon">
          <i className="bi bi-grid-1x2-fill" />
        </div>


        <div className="actions-header-content">

          <span>
            QUICK ACTIONS
          </span>

          <h3>
            Order Actions
          </h3>

        </div>

      </div>


      {/* =================================================
         ACTION LIST
      ================================================= */}

      <div className="actions-list">


        {/* =================================================
           TRACK
        ================================================= */}

        <button
          type="button"
          className="action-btn action-primary"
          onClick={handleTrack}
          disabled={!canTrack}
        >

          <span className="action-btn-icon">
            <i className="bi bi-geo-alt-fill" />
          </span>


          <span className="action-btn-content">

            <strong>
              Track Order
            </strong>

            <small>
              View delivery location
            </small>

          </span>


          <i className="bi bi-box-arrow-up-right action-arrow" />

        </button>


        {/* =================================================
           INVOICE
        ================================================= */}

        <button
          type="button"
          className="action-btn action-secondary"
          onClick={handleInvoice}
        >

          <span className="action-btn-icon">
            <i className="bi bi-file-earmark-pdf-fill" />
          </span>


          <span className="action-btn-content">

            <strong>
              Download Invoice
            </strong>

            <small>
              Save or print invoice
            </small>

          </span>


          <i className="bi bi-download action-arrow" />

        </button>


        {/* =================================================
           VIEW DETAILS
        ================================================= */}

        <button
          type="button"
          className="action-btn action-outline"
          onClick={handleView}
          disabled={!orderId}
        >

          <span className="action-btn-icon">
            <i className="bi bi-eye-fill" />
          </span>


          <span className="action-btn-content">

            <strong>
              View Details
            </strong>

            <small>
              Complete order information
            </small>

          </span>


          <i className="bi bi-chevron-right action-arrow" />

        </button>


        {/* =================================================
           REORDER
        ================================================= */}

        <button
          type="button"
          className="action-btn action-outline"
          onClick={handleReorder}
          disabled={
            !canReorder ||
            typeof onReorder !==
              "function"
          }
        >

          <span className="action-btn-icon">
            <i className="bi bi-arrow-repeat" />
          </span>


          <span className="action-btn-content">

            <strong>
              Reorder This
            </strong>

            <small>
              Buy these items again
            </small>

          </span>


          <i className="bi bi-chevron-right action-arrow" />

        </button>


        {/* =================================================
           CANCEL
        ================================================= */}

        {canCancel && (

          <button
            type="button"
            className="action-btn action-danger"
            onClick={handleCancel}
            disabled={
              typeof onCancel !==
                "function"
            }
          >

            <span className="action-btn-icon">

              <i className="bi bi-x-circle-fill" />

            </span>


            <span className="action-btn-content">

              <strong>
                {cancelButtonTitle}
              </strong>

              <small>
                {cancelButtonDescription}
              </small>

            </span>


            <i className="bi bi-chevron-right action-arrow" />

          </button>

        )}

      </div>


      {/* =================================================
         CANCEL SUMMARY
      ================================================= */}

      {items.length > 0 && (

        <div className="actions-cancel-summary">

          <div className="cancel-summary-row">

            <span>
              Products
            </span>

            <strong>
              {items.length}
            </strong>

          </div>


          <div className="cancel-summary-row">

            <span>
              Available to cancel
            </span>

            <strong>
              {activeItems.length}
            </strong>

          </div>


          {cancelledItems.length > 0 && (

            <div className="cancel-summary-row cancelled">

              <span>
                Already cancelled
              </span>

              <strong>
                {cancelledItems.length}
              </strong>

            </div>

          )}


          {deliveredItems.length > 0 && (

            <div className="cancel-summary-row delivered">

              <span>
                Delivered
              </span>

              <strong>
                {deliveredItems.length}
              </strong>

            </div>

          )}

        </div>

      )}


      {/* =================================================
         ORDER REFERENCE
      ================================================= */}

      {orderNumber && (

        <div className="actions-order-reference">

          <span>
            ORDER ID
          </span>

          <strong>
            {orderNumber}
          </strong>

        </div>

      )}

    </section>
  );
};


export default OrderActions;