/*
==================================================
TRACKING STAGES
==================================================
*/

export const trackingStages = [
  {
    id: 1,
    key: "confirmed",
    title: "Order Placed",
    icon: "bi-bag-check",
  },
  {
    id: 2,
    key: "processing",
    title: "Packed",
    icon: "bi-box-seam",
  },
  {
    id: 3,
    key: "shipped",
    title: "Shipped",
    icon: "bi-truck",
  },
  {
    id: 4,
    key: "out_for_delivery",
    title: "Out for Delivery",
    icon: "bi-bicycle",
  },
  {
    id: 5,
    key: "delivered",
    title: "Delivered",
    icon: "bi-house-check",
  },
];

/*
==================================================
CURRENT STEP
==================================================
*/

export const getCurrentStep = (status) => {
  const index = trackingStages.findIndex(
    (item) => item.key === status
  );

  return index === -1 ? 1 : index + 1;
};