import React, {
  useMemo,
  useRef,
  useState,
} from "react";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../../../../styles/seller/BasicInformation.css";

/* =========================================================
   PRODUCT STATUS
========================================================= */

const PRODUCT_STATUS = [
  "Active",
  "Draft",
  "Out of Stock",
  "Inactive",
];

/* =========================================================
   BADGES
========================================================= */

const BADGES = [
  "None",
  "Best Seller",
  "New",
  "Trending",
  "Featured",
  "Limited Stock",
  "Hot Deal",
  "Organic",
  "Premium",
];

/* =========================================================
   MEASUREMENT GROUPS
========================================================= */

const MEASUREMENT_GROUPS = [
  {
    label: "Count",
    units: [
      "pcs",
      "piece",
      "pieces",
      "unit",
      "units",
      "item",
      "items",
      "count",
    ],
  },
  {
    label: "Quantity / Pack",
    units: [
      "pair",
      "set",
      "pack",
      "box",
      "bundle",
      "dozen",
      "kit",
      "case",
      "carton",
      "lot",
    ],
  },
  {
    label: "Weight",
    units: [
      "kg",
      "g",
      "mg",
      "mcg",
      "ton",
      "tonne",
      "lb",
      "oz",
      "stone",
    ],
  },
  {
    label: "Volume",
    units: [
      "L",
      "ml",
      "cl",
      "dl",
      "gallon",
      "quart",
      "pint",
      "fl oz",
      "cup",
      "tbsp",
      "tsp",
      "cc",
    ],
  },
  {
    label: "Length",
    units: [
      "m",
      "cm",
      "mm",
      "km",
      "inch",
      "ft",
      "yard",
      "mile",
    ],
  },
  {
    label: "Area",
    units: [
      "sq m",
      "sq ft",
      "sq cm",
      "sq mm",
      "acre",
      "hectare",
    ],
  },
  {
    label: "Packaging",
    units: [
      "roll",
      "sheet",
      "bottle",
      "jar",
      "can",
      "bag",
      "tube",
      "packet",
      "sachet",
      "pouch",
      "container",
      "tray",
      "crate",
      "drum",
      "bucket",
      "tin",
      "carton",
    ],
  },
  {
    label: "Time",
    units: [
      "second",
      "minute",
      "hour",
      "day",
      "week",
      "month",
      "year",
    ],
  },
  {
    label: "Clothing Size",
    units: [
      "XS",
      "S",
      "M",
      "L",
      "XL",
      "XXL",
      "XXXL",
      "XXXXL",
      "Free Size",
    ],
  },
];

/* =========================================================
   REQUIRED FIELDS
========================================================= */

const REQUIRED_FIELDS = [
  "productName",
  "category",
  "subcategory",
  "seller",
  "price",
  "stock",
  "description",
];

/* =========================================================
   FIELD LIMITS
========================================================= */

const FIELD_LIMITS = {
  productName: 150,
  category: 100,
  subcategory: 100,
  subSubcategory: 100,
  brand: 100,
  sku: 80,
  seller: 150,

  price: 15,
  oldPrice: 15,
  discount: 6,
  tax: 6,

  stock: 12,
  lowStockAlert: 12,
  minimumOrderQuantity: 12,

  measurementValue: 30,
  customMeasurement: 100,

  badge: 50,
  tags: 500,
  warranty: 100,

  batchNumber: 100,
  fssaiLicenseNumber: 100,

  subDescription: 500,
  description: 5000,
};

/* =========================================================
   NUMBER LIMITS
========================================================= */

const NUMBER_LIMITS = {
  price: {
    min: 0,
    max: 999999999,
  },

  oldPrice: {
    min: 0,
    max: 999999999,
  },

  discount: {
    min: 0,
    max: 100,
  },

  tax: {
    min: 0,
    max: 100,
  },

  stock: {
    min: 0,
    max: 999999999,
  },

  lowStockAlert: {
    min: 0,
    max: 999999999,
  },

  minimumOrderQuantity: {
    min: 1,
    max: 999999999,
  },

  measurementValue: {
    min: 0,
    max: 999999999,
  },
};

/* =========================================================
   CATEGORY HELPERS
========================================================= */

const getCategoryId = (item) => {
  if (!item || typeof item !== "object") {
    return "";
  }

  return (
    item.id ??
    item._id ??
    item.categoryId ??
    item.category_id ??
    item.value ??
    ""
  );
};

const getCategoryName = (item) => {
  if (!item || typeof item !== "object") {
    return "";
  }

  return (
    item.name ??
    item.categoryName ??
    item.category_name ??
    item.title ??
    item.label ??
    item.value ??
    ""
  );
};

const getSubcategoryId = (item) => {
  if (!item || typeof item !== "object") {
    return "";
  }

  return (
    item.id ??
    item._id ??
    item.subcategoryId ??
    item.subCategoryId ??
    item.subcategory_id ??
    item.value ??
    ""
  );
};

const getSubcategoryName = (item) => {
  if (!item || typeof item !== "object") {
    return "";
  }

  return (
    item.name ??
    item.subcategoryName ??
    item.subCategoryName ??
    item.subcategory_name ??
    item.title ??
    item.label ??
    item.value ??
    ""
  );
};

const getSubSubcategoryId = (item) => {
  if (!item || typeof item !== "object") {
    return "";
  }

  return (
    item.id ??
    item._id ??
    item.subSubcategoryId ??
    item.subsubcategoryId ??
    item.subSubCategoryId ??
    item.sub_subcategory_id ??
    item.value ??
    ""
  );
};

const getSubSubcategoryName = (item) => {
  if (!item || typeof item !== "object") {
    return "";
  }

  return (
    item.name ??
    item.subSubcategoryName ??
    item.subsubcategoryName ??
    item.subSubCategoryName ??
    item.sub_subcategory_name ??
    item.title ??
    item.label ??
    item.value ??
    ""
  );
};

/* =========================================================
   CHILDREN
========================================================= */

const getChildren = (item) => {
  if (!item || typeof item !== "object") {
    return [];
  }

  const possibleChildren = [
    item.subcategories,
    item.subCategories,
    item.subcategory,
    item.subCategory,
    item.subSubcategories,
    item.subSubCategories,
    item.subsubcategory,
    item.subSubcategory,
    item.children,
    item.items,
    item.options,
  ];

  for (const children of possibleChildren) {
    if (Array.isArray(children)) {
      return children;
    }
  }

  return [];
};

/* =========================================================
   NORMALIZE ARRAY
========================================================= */

const normalizeArray = (value) => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (item) =>
      item &&
      typeof item === "object"
  );
};

/* =========================================================
   COMPONENT
========================================================= */

const BasicInformation = ({
  data = {},
  errors = {},
  touched = {},
  categories = [],
  onChange,
  onBlur,
  onSaveBasicInformation,
}) => {
  /* =======================================================
     EDIT MODE
  ======================================================= */

  const [isEditing, setIsEditing] =
    useState(true);

  const savedDataRef = useRef({
    ...data,
  });

  /* =======================================================
     NORMALIZED CATEGORIES
  ======================================================= */

  const normalizedCategories = useMemo(() => {
    return normalizeArray(categories).filter(
      (category) => {
        const id = String(
          getCategoryId(category)
        ).trim();

        const name = String(
          getCategoryName(category)
        ).trim();

        return id !== "" || name !== "";
      }
    );
  }, [categories]);

  /* =======================================================
     SELECTED CATEGORY
  ======================================================= */

  const selectedCategory = useMemo(() => {
    if (
      data.categoryId === undefined ||
      data.categoryId === null ||
      data.categoryId === ""
    ) {
      return null;
    }

    return (
      normalizedCategories.find(
        (category) =>
          String(
            getCategoryId(category)
          ) ===
          String(data.categoryId)
      ) || null
    );
  }, [
    normalizedCategories,
    data.categoryId,
  ]);

  /* =======================================================
     AVAILABLE SUBCATEGORIES
  ======================================================= */

  const availableSubcategories =
    useMemo(() => {
      if (!selectedCategory) {
        return [];
      }

      return normalizeArray(
        getChildren(selectedCategory)
      );
    }, [selectedCategory]);

  /* =======================================================
     SELECTED SUBCATEGORY
  ======================================================= */

  const selectedSubcategory = useMemo(() => {
    if (
      !data.subcategoryId
    ) {
      return null;
    }

    return (
      availableSubcategories.find(
        (subcategory) =>
          String(
            getSubcategoryId(
              subcategory
            )
          ) ===
          String(
            data.subcategoryId
          )
      ) || null
    );
  }, [
    availableSubcategories,
    data.subcategoryId,
  ]);

  /* =======================================================
     AVAILABLE SUB-SUBCATEGORIES
  ======================================================= */

  const availableSubSubcategories =
    useMemo(() => {
      if (!selectedSubcategory) {
        return [];
      }

      return normalizeArray(
        getChildren(
          selectedSubcategory
        )
      );
    }, [selectedSubcategory]);

  /* =======================================================
     SELECTED SUB-SUBCATEGORY
  ======================================================= */

  const selectedSubSubcategory =
    useMemo(() => {
      if (
        !data.subSubcategoryId
      ) {
        return null;
      }

      return (
        availableSubSubcategories.find(
          (item) =>
            String(
              getSubSubcategoryId(
                item
              )
            ) ===
            String(
              data.subSubcategoryId
            )
        ) || null
      );
    }, [
      availableSubSubcategories,
      data.subSubcategoryId,
    ]);

  /* =======================================================
     CATEGORY MAPPING
  ======================================================= */

  const categoryIsMapped =
    Boolean(
      selectedCategory &&
        data.categoryId
    );

  const subcategoryIsMapped =
    Boolean(
      selectedSubcategory &&
        data.subcategoryId
    );

  const subSubcategoryIsMapped =
    Boolean(
      selectedSubSubcategory &&
        data.subSubcategoryId
    );

  /* =======================================================
     FOOD CATEGORY DETECTION
  ======================================================= */

  const isFoodProduct = useMemo(() => {
    const text = [
      data.category,
      data.subcategory,
      data.subSubcategory,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    const foodKeywords = [
      "food",
      "grocery",
      "groceries",
      "dairy",
      "milk",
      "beverage",
      "beverages",
      "bakery",
      "snack",
      "snacks",
      "meat",
      "chicken",
      "fish",
      "seafood",
      "fruit",
      "fruits",
      "vegetable",
      "vegetables",
      "organic",
      "restaurant",
      "drink",
      "drinks",
      "juice",
      "spice",
      "spices",
      "rice",
      "flour",
      "oil",
      "edible",
    ];

    return foodKeywords.some(
      (keyword) =>
        text.includes(keyword)
    );
  }, [
    data.category,
    data.subcategory,
    data.subSubcategory,
  ]);

  /* =======================================================
     EDIT
  ======================================================= */

  const handleEdit = () => {
    savedDataRef.current = {
      ...data,
    };

    setIsEditing(true);
  };

  /* =======================================================
     SAVE
  ======================================================= */

  const handleSave = () => {
    savedDataRef.current = {
      ...data,
    };

    if (
      typeof onSaveBasicInformation ===
      "function"
    ) {
      onSaveBasicInformation(data);
    }

    setIsEditing(false);
  };

  /* =======================================================
     CANCEL
  ======================================================= */

  const handleCancel = () => {
    const previousData =
      savedDataRef.current || {};

    const currentData =
      data || {};

    const keys = new Set([
      ...Object.keys(currentData),
      ...Object.keys(previousData),
    ]);

    keys.forEach((field) => {
      const currentValue =
        currentData[field];

      const previousValue =
        previousData[field];

      if (
        JSON.stringify(
          currentValue
        ) !==
          JSON.stringify(
            previousValue
          ) &&
        typeof onChange ===
          "function"
      ) {
        onChange(
          "basic",
          field,
          previousValue ?? ""
        );
      }
    });

    setIsEditing(false);
  };

  /* =======================================================
     CHANGE
  ======================================================= */

  const handleChange = (
    field,
    value
  ) => {
    if (
      typeof onChange !==
      "function"
    ) {
      return;
    }

    onChange(
      "basic",
      field,
      value
    );
  };

  /* =======================================================
     CATEGORY CHANGE
  ======================================================= */

  const handleCategoryChange = (
    event
  ) => {
    const categoryId =
      event.target.value;

    const category =
      normalizedCategories.find(
        (item) =>
          String(
            getCategoryId(item)
          ) ===
          String(categoryId)
      );

    handleChange(
      "categoryId",
      categoryId
    );

    handleChange(
      "category",
      getCategoryName(category)
    );

    /* RESET LEVEL 2 */

    handleChange(
      "subcategoryId",
      ""
    );

    handleChange(
      "subcategory",
      ""
    );

    /* RESET LEVEL 3 */

    handleChange(
      "subSubcategoryId",
      ""
    );

    handleChange(
      "subSubcategory",
      ""
    );
  };

  /* =======================================================
     SUBCATEGORY CHANGE
  ======================================================= */

  const handleSubcategoryChange = (
    event
  ) => {
    const subcategoryId =
      event.target.value;

    const subcategory =
      availableSubcategories.find(
        (item) =>
          String(
            getSubcategoryId(item)
          ) ===
          String(subcategoryId)
      );

    handleChange(
      "subcategoryId",
      subcategoryId
    );

    handleChange(
      "subcategory",
      getSubcategoryName(
        subcategory
      )
    );

    /* RESET LEVEL 3 */

    handleChange(
      "subSubcategoryId",
      ""
    );

    handleChange(
      "subSubcategory",
      ""
    );
  };

  /* =======================================================
     SUB-SUBCATEGORY CHANGE
  ======================================================= */

  const handleSubSubcategoryChange = (
    event
  ) => {
    const subSubcategoryId =
      event.target.value;

    const item =
      availableSubSubcategories.find(
        (subcategory) =>
          String(
            getSubSubcategoryId(
              subcategory
            )
          ) ===
          String(
            subSubcategoryId
          )
      );

    handleChange(
      "subSubcategoryId",
      subSubcategoryId
    );

    handleChange(
      "subSubcategory",
      getSubSubcategoryName(item)
    );
  };

  /* =======================================================
     BLUR
  ======================================================= */

  const handleBlur = (field) => {
    if (
      typeof onBlur ===
      "function"
    ) {
      onBlur(
        `basic.${field}`
      );
    }
  };

  /* =======================================================
     ERROR
  ======================================================= */

  const hasError = (field) =>
    Boolean(
      errors &&
        errors[
          `basic.${field}`
        ]
    );

  const getError = (field) =>
    errors
      ? errors[
          `basic.${field}`
        ] || ""
      : "";

  /* =======================================================
     REQUIRED
  ======================================================= */

  const isRequired = (field) =>
    REQUIRED_FIELDS.includes(
      field
    );

  /* =======================================================
     INPUT CLASS
  ======================================================= */

  const inputClass = (field) => {
    const error =
      hasError(field);

    const valid =
      Boolean(
        touched &&
          touched[
            `basic.${field}`
          ] &&
          !error
      );

    return [
      "basic-input",
      error
        ? "input-error"
        : "",
      valid
        ? "input-valid"
        : "",
    ]
      .filter(Boolean)
      .join(" ");
  };

  /* =======================================================
     LABEL
  ======================================================= */

  const renderLabel = (
    htmlFor,
    text,
    field,
    optional = false
  ) => (
    <label htmlFor={htmlFor}>
      <span>{text}</span>

      {isRequired(field) ? (
        <span
          className="required-star"
          title="Required field"
        >
          *
        </span>
      ) : optional ? (
        <span className="optional-label">
          Optional
        </span>
      ) : null}
    </label>
  );

  /* =======================================================
     ERROR MESSAGE
  ======================================================= */

  const renderError = (field) => {
    if (!hasError(field)) {
      return null;
    }

    return (
      <span
        className="field-error"
        role="alert"
      >
        <i className="bi bi-exclamation-circle-fill" />
        {getError(field)}
      </span>
    );
  };

  /* =======================================================
     CHARACTER COUNT
  ======================================================= */

  const getLength = (field) =>
    String(
      data[field] ?? ""
    ).length;

  const isNearLimit = (field) => {
    const limit =
      FIELD_LIMITS[field];

    if (!limit) {
      return false;
    }

    return (
      getLength(field) >=
      limit * 0.9
    );
  };

  /* =======================================================
     DISPLAY VALUE
  ======================================================= */

  const displayValue = (
    value,
    fallback = "Not provided"
  ) => {
    if (
      value === undefined ||
      value === null ||
      value === ""
    ) {
      return fallback;
    }

    return value;
  };

  /* =======================================================
     NUMBER CHANGE
  ======================================================= */

  const handleNumberChange = (
    field,
    value
  ) => {
    const limits =
      NUMBER_LIMITS[field];

    if (!limits) {
      handleChange(
        field,
        value
      );
      return;
    }

    if (value === "") {
      handleChange(
        field,
        ""
      );
      return;
    }

    const numericValue =
      Number(value);

    if (
      Number.isNaN(
        numericValue
      )
    ) {
      return;
    }

    if (
      numericValue <
      limits.min
    ) {
      return;
    }

    if (
      numericValue >
      limits.max
    ) {
      handleChange(
        field,
        String(limits.max)
      );
      return;
    }

    handleChange(
      field,
      value
    );
  };

  /* =======================================================
     MEASUREMENT
  ======================================================= */

  const handleMeasurementValueChange =
    (value) => {
      if (value === "") {
        handleChange(
          "measurementValue",
          ""
        );
        return;
      }

      if (
        !/^\d*\.?\d*$/.test(
          value
        )
      ) {
        return;
      }

      const numericValue =
        Number(value);

      if (
        numericValue >
        NUMBER_LIMITS
          .measurementValue
          .max
      ) {
        handleChange(
          "measurementValue",
          String(
            NUMBER_LIMITS
              .measurementValue
              .max
          )
        );
        return;
      }

      handleChange(
        "measurementValue",
        value
      );
    };

  /* =======================================================
     MEASUREMENT PREVIEW
  ======================================================= */

  const measurementPreview =
    useMemo(() => {
      if (
        data.measurementValue ===
          undefined ||
        data.measurementValue ===
          null ||
        data.measurementValue ===
          "" ||
        !data.unit
      ) {
        return "";
      }

      return `${data.measurementValue} ${data.unit}`;
    }, [
      data.measurementValue,
      data.unit,
    ]);

  /* =======================================================
     STATUS CLASS
  ======================================================= */

  const getStatusClass = () => {
    return (
      data.productStatus ||
      "Draft"
    )
      .toLowerCase()
      .replace(/\s+/g, "-");
  };

  /* =======================================================
     VIEW MODE
  ======================================================= */

  const renderViewMode = () => (
    <div className="basic-view-mode">

      <div className="basic-view-top">

        <div className="basic-view-success">

          <div className="basic-view-success-icon">
            <i className="bi bi-check-lg" />
          </div>

          <div>
            <strong>
              Basic Information Saved
            </strong>

            <span>
              Your product information is ready.
            </span>
          </div>

        </div>

        <button
          type="button"
          className="basic-edit-button"
          onClick={handleEdit}
        >
          <i className="bi bi-pencil-square" />
          Edit Basic Information
        </button>

      </div>

      {/* =================================================
          SUMMARY
      ================================================= */}

      <div className="basic-summary-grid">

        <div className="basic-summary-card basic-summary-wide">

          <div className="summary-card-icon">
            <i className="bi bi-box-seam" />
          </div>

          <div className="summary-card-content">
            <span>Product Name</span>

            <strong>
              {displayValue(
                data.productName
              )}
            </strong>

            <small>
              Product identification
            </small>
          </div>

        </div>

        <div className="basic-summary-card">

          <div className="summary-card-icon">
            <i className="bi bi-folder2-open" />
          </div>

          <div className="summary-card-content">
            <span>Category</span>

            <strong>
              {displayValue(
                data.category
              )}
            </strong>

            <small>
              {displayValue(
                data.subcategory,
                "No subcategory"
              )}
            </small>

            {data.subSubcategory && (
              <small>
                {data.subSubcategory}
              </small>
            )}
          </div>

        </div>

        <div className="basic-summary-card">

          <div className="summary-card-icon">
            <i className="bi bi-shop" />
          </div>

          <div className="summary-card-content">
            <span>Seller / Store</span>

            <strong>
              {displayValue(
                data.seller
              )}
            </strong>

            <small>
              SKU:{" "}
              {displayValue(
                data.sku,
                "Not assigned"
              )}
            </small>
          </div>

        </div>

        <div className="basic-summary-card">

          <div className="summary-card-icon">
            <i className="bi bi-currency-rupee" />
          </div>

          <div className="summary-card-content">
            <span>Selling Price</span>

            <strong>
              ₹
              {displayValue(
                data.price,
                "0"
              )}
            </strong>

            <small>
              MRP: ₹
              {displayValue(
                data.oldPrice,
                "0"
              )}
            </small>
          </div>

        </div>

        <div className="basic-summary-card">

          <div className="summary-card-icon">
            <i className="bi bi-boxes" />
          </div>

          <div className="summary-card-content">
            <span>Stock</span>

            <strong>
              {displayValue(
                data.stock,
                "0"
              )}
            </strong>

            <small>
              Low stock alert:{" "}
              {displayValue(
                data.lowStockAlert,
                "Not set"
              )}
            </small>
          </div>

        </div>

        <div className="basic-summary-card">

          <div className="summary-card-icon">
            <i className="bi bi-rulers" />
          </div>

          <div className="summary-card-content">
            <span>Measurement</span>

            <strong>
              {data.unit ===
              "custom"
                ? displayValue(
                    data.customMeasurement
                  )
                : displayValue(
                    measurementPreview
                  )}
            </strong>

            <small>
              MOQ:{" "}
              {displayValue(
                data.minimumOrderQuantity,
                "1"
              )}
            </small>
          </div>

        </div>

        <div className="basic-summary-card">

          <div className="summary-card-icon">
            <i className="bi bi-patch-check" />
          </div>

          <div className="summary-card-content">
            <span>Badge</span>

            <strong>
              {displayValue(
                data.badge,
                "None"
              )}
            </strong>

            <small>
              Discount:{" "}
              {displayValue(
                data.discount,
                "0"
              )}
              %
            </small>
          </div>

        </div>

        <div className="basic-summary-card">

          <div className="summary-card-icon">
            <i className="bi bi-toggle-on" />
          </div>

          <div className="summary-card-content">
            <span>Product Status</span>

            <strong>
              <span
                className={`basic-status-badge ${getStatusClass()}`}
              >
                {data.productStatus ||
                  "Draft"}
              </span>
            </strong>

            <small>
              Tax / GST:{" "}
              {displayValue(
                data.tax,
                "0"
              )}
              %
            </small>
          </div>

        </div>

        {/* BATCH */}

        <div className="basic-summary-card">

          <div className="summary-card-icon">
            <i className="bi bi-upc" />
          </div>

          <div className="summary-card-content">

            <span>
              Batch Number
            </span>

            <strong>
              {displayValue(
                data.batchNumber
              )}
            </strong>

            <small>
              Product batch / lot identification
            </small>

          </div>

        </div>

        {/* FSSAI */}

        <div className="basic-summary-card">

          <div className="summary-card-icon">
            <i className="bi bi-shield-check" />
          </div>

          <div className="summary-card-content">

            <span>
              FSSAI / Food License
            </span>

            <strong>
              {displayValue(
                data.fssaiLicenseNumber
              )}
            </strong>

            <small>
              Food compliance information
            </small>

          </div>

        </div>

      </div>

      {/* =================================================
          DESCRIPTION
      ================================================= */}

      <div className="basic-view-description-grid">

        <div className="basic-view-description">

          <div className="basic-view-description-header">
            <i className="bi bi-card-text" />

            <strong>
              Sub Description
            </strong>
          </div>

          <p>
            {displayValue(
              data.subDescription,
              "No short description provided."
            )}
          </p>

        </div>

        <div className="basic-view-description">

          <div className="basic-view-description-header">
            <i className="bi bi-file-text" />

            <strong>
              Main Description
            </strong>
          </div>

          <p>
            {displayValue(
              data.description,
              "No main description provided."
            )}
          </p>

        </div>

      </div>

      {/* =================================================
          EXTRA
      ================================================= */}

      <div className="basic-view-extra">

        <div>
          <span>Brand</span>
          <strong>
            {displayValue(data.brand)}
          </strong>
        </div>

        <div>
          <span>Tags</span>
          <strong>
            {displayValue(data.tags)}
          </strong>
        </div>

        <div>
          <span>Warranty</span>
          <strong>
            {displayValue(data.warranty)}
          </strong>
        </div>

        <div>
          <span>Manufacturing Date</span>
          <strong>
            {displayValue(
              data.manufacturingDate
            )}
          </strong>
        </div>

        <div>
          <span>Best Before / Expiry</span>
          <strong>
            {displayValue(
              data.bestBefore
            )}
          </strong>
        </div>

        <div>
          <span>Return Until</span>
          <strong>
            {displayValue(
              data.returnUntil
            )}
          </strong>
        </div>

      </div>

    </div>
  );

  /* =======================================================
     EDIT MODE
  ======================================================= */

  const renderEditMode = () => (
    <div className="basic-edit-mode">

      {/* =================================================
          TOOLBAR
      ================================================= */}

      <div className="basic-edit-toolbar">

        <div className="basic-edit-toolbar-left">

          <div className="basic-editing-icon">
            <i className="bi bi-pencil-square" />
          </div>

          <div>
            <strong>
              Editing Basic Information
            </strong>

            <span>
              Update the product details below.
            </span>
          </div>

        </div>

        <div className="basic-edit-actions">

          <button
            type="button"
            className="basic-cancel-button"
            onClick={handleCancel}
          >
            <i className="bi bi-x-lg" />
            Cancel
          </button>

          <button
            type="button"
            className="basic-save-button"
            onClick={handleSave}
          >
            <i className="bi bi-check2" />
            Save Changes
          </button>

        </div>

      </div>

      {/* =================================================
          PRODUCT IDENTITY
      ================================================= */}

      <div className="basic-sub-heading">

        <span className="basic-sub-heading-icon">
          <i className="bi bi-box-seam" />
        </span>

        <div>
          <strong>
            Product Identity
          </strong>

          <small>
            Basic product identification.
          </small>
        </div>

      </div>

      <div className="basic-form-grid two-columns">

        {/* PRODUCT NAME */}

        <div className="form-field">

          {renderLabel(
            "productName",
            "Product Name",
            "productName"
          )}

          <div className="input-with-icon">

            <i className="bi bi-box-seam" />

            <input
              id="productName"
              type="text"
              className={inputClass(
                "productName"
              )}
              value={
                data.productName ||
                ""
              }
              placeholder="Enter product name"
              maxLength={
                FIELD_LIMITS.productName
              }
              autoComplete="off"
              onChange={(event) =>
                handleChange(
                  "productName",
                  event.target.value
                )
              }
              onBlur={() =>
                handleBlur(
                  "productName"
                )
              }
            />

          </div>

          <div className="field-meta">

            <small>
              Example: Premium Fresh Milk
            </small>

            <span
              className={
                isNearLimit(
                  "productName"
                )
                  ? "limit-warning"
                  : ""
              }
            >
              {getLength(
                "productName"
              )}
              /
              {FIELD_LIMITS.productName}
            </span>

          </div>

          {renderError(
            "productName"
          )}

        </div>

        {/* BRAND */}

        <div className="form-field">

          {renderLabel(
            "brand",
            "Brand",
            "brand",
            true
          )}

          <div className="input-with-icon">

            <i className="bi bi-award" />

            <input
              id="brand"
              type="text"
              className={inputClass(
                "brand"
              )}
              value={
                data.brand || ""
              }
              placeholder="Enter brand name"
              maxLength={
                FIELD_LIMITS.brand
              }
              onChange={(event) =>
                handleChange(
                  "brand",
                  event.target.value
                )
              }
            />

          </div>

        </div>

      </div>

      {/* =================================================
          CATEGORY MAPPING
      ================================================= */}

      <div className="category-mapping-box">

        <div className="category-mapping-header">

          <div className="category-mapping-title">

            <div className="category-mapping-icon">
              <i className="bi bi-diagram-3-fill" />
            </div>

            <div>

              <strong>
                Product Category Mapping
              </strong>

              <small>
                Connected to Seller Category
                Management.
              </small>

            </div>

          </div>

          <span
            className={`category-mapping-status ${
              categoryIsMapped
                ? "mapped"
                : "not-mapped"
            }`}
          >

            <i
              className={
                categoryIsMapped
                  ? "bi bi-check-circle-fill"
                  : "bi bi-link-45deg"
              }
            />

            {categoryIsMapped
              ? "Mapped"
              : "Not Mapped"}

          </span>

        </div>

        {/* CONNECTION INFO */}

        <div className="category-connected-info">

          <i className="bi bi-link-45deg" />

          <div>

            <strong>
              Seller Category Management Connected
            </strong>

            <span>
              Categories, subcategories and
              sub-subcategories are loaded from
              your category management system.
            </span>

          </div>

        </div>

        {/* SELECTORS */}

        <div className="basic-form-grid three-columns">

          {/* CATEGORY */}

          <div className="form-field">

            {renderLabel(
              "category",
              "Category",
              "category"
            )}

            <div className="input-with-icon">

              <i className="bi bi-folder2-open" />

              <select
                id="category"
                className={inputClass(
                  "category"
                )}
                value={
                  data.categoryId ||
                  ""
                }
                onChange={
                  handleCategoryChange
                }
                onBlur={() =>
                  handleBlur(
                    "category"
                  )
                }
              >

                <option value="">
                  {normalizedCategories.length
                    ? "Select category"
                    : "No categories available"}
                </option>

                {normalizedCategories.map(
                  (
                    category,
                    index
                  ) => {

                    const id =
                      getCategoryId(
                        category
                      );

                    const name =
                      getCategoryName(
                        category
                      );

                    return (
                      <option
                        key={
                          String(id) ||
                          `${name}-${index}`
                        }
                        value={id}
                      >
                        {name}
                      </option>
                    );
                  }
                )}

              </select>

            </div>

            <small className="field-help">
              Select from Seller Category
              Management.
            </small>

            {renderError(
              "category"
            )}

          </div>

          {/* SUBCATEGORY */}

          <div className="form-field">

            {renderLabel(
              "subcategory",
              "Subcategory",
              "subcategory"
            )}

            <div className="input-with-icon">

              <i className="bi bi-diagram-3" />

              <select
                id="subcategory"
                className={inputClass(
                  "subcategory"
                )}
                value={
                  data.subcategoryId ||
                  ""
                }
                onChange={
                  handleSubcategoryChange
                }
                onBlur={() =>
                  handleBlur(
                    "subcategory"
                  )
                }
                disabled={
                  !data.categoryId ||
                  availableSubcategories.length ===
                    0
                }
              >

                <option value="">
                  {!data.categoryId
                    ? "Select category first"
                    : availableSubcategories.length
                    ? "Select subcategory"
                    : "No subcategories available"}
                </option>

                {availableSubcategories.map(
                  (
                    item,
                    index
                  ) => {

                    const id =
                      getSubcategoryId(
                        item
                      );

                    const name =
                      getSubcategoryName(
                        item
                      );

                    return (
                      <option
                        key={
                          String(id) ||
                          `${name}-${index}`
                        }
                        value={id}
                      >
                        {name}
                      </option>
                    );
                  }
                )}

              </select>

            </div>

            <small className="field-help">
              Filtered automatically by category.
            </small>

            {renderError(
              "subcategory"
            )}

          </div>

          {/* SUB-SUBCATEGORY */}

          <div className="form-field">

            {renderLabel(
              "subSubcategory",
              "Sub-subcategory",
              "subSubcategory",
              true
            )}

            <div className="input-with-icon">

              <i className="bi bi-diagram-2" />

              <select
                id="subSubcategory"
                className={inputClass(
                  "subSubcategory"
                )}
                value={
                  data.subSubcategoryId ||
                  ""
                }
                onChange={
                  handleSubSubcategoryChange
                }
                disabled={
                  !data.subcategoryId ||
                  availableSubSubcategories.length ===
                    0
                }
              >

                <option value="">
                  {!data.subcategoryId
                    ? "Select subcategory first"
                    : availableSubSubcategories.length
                    ? "Select sub-subcategory"
                    : "No sub-subcategories available"}
                </option>

                {availableSubSubcategories.map(
                  (
                    item,
                    index
                  ) => {

                    const id =
                      getSubSubcategoryId(
                        item
                      );

                    const name =
                      getSubSubcategoryName(
                        item
                      );

                    return (
                      <option
                        key={
                          String(id) ||
                          `${name}-${index}`
                        }
                        value={id}
                      >
                        {name}
                      </option>
                    );
                  }
                )}

              </select>

            </div>

            <small className="field-help">
              Optional third-level category.
            </small>

            {renderError(
              "subSubcategory"
            )}

          </div>

        </div>

        {/* CATEGORY PATH */}

        <div className="category-breadcrumb">

          <span>
            <i className="bi bi-house" />
            Product Category
          </span>

          <i className="bi bi-chevron-right" />

          <strong>
            {data.category ||
              "Category"}
          </strong>

          {data.subcategory && (
            <>
              <i className="bi bi-chevron-right" />

              <strong>
                {data.subcategory}
              </strong>
            </>
          )}

          {data.subSubcategory && (
            <>
              <i className="bi bi-chevron-right" />

              <strong>
                {data.subSubcategory}
              </strong>
            </>
          )}

        </div>

        {/* MAPPING DETAILS */}

        <div className="category-mapping-details">

          <div>
            <span>Category</span>

            <strong>
              {categoryIsMapped
                ? "✓ Selected"
                : "Not selected"}
            </strong>
          </div>

          <div>
            <span>Subcategory</span>

            <strong>
              {subcategoryIsMapped
                ? "✓ Selected"
                : data.categoryId
                ? "Optional / Not selected"
                : "Select category first"}
            </strong>
          </div>

          <div>
            <span>Sub-subcategory</span>

            <strong>
              {subSubcategoryIsMapped
                ? "✓ Selected"
                : data.subcategoryId
                ? "Optional / Not selected"
                : "Select subcategory first"}
            </strong>
          </div>

        </div>

      </div>

      {/* =================================================
          SKU / SELLER
      ================================================= */}

      <div className="basic-form-grid two-columns">

        <div className="form-field">

          {renderLabel(
            "sku",
            "SKU / Product Code",
            "sku",
            true
          )}

          <div className="input-with-icon">

            <i className="bi bi-upc-scan" />

            <input
              id="sku"
              type="text"
              className={inputClass(
                "sku"
              )}
              value={
                data.sku || ""
              }
              placeholder="Example: SJR-MILK-001"
              maxLength={
                FIELD_LIMITS.sku
              }
              onChange={(event) =>
                handleChange(
                  "sku",
                  event.target.value
                    .toUpperCase()
                )
              }
            />

          </div>

          <small className="field-help">
            SKU should be unique for your store.
          </small>

        </div>

        <div className="form-field">

          {renderLabel(
            "seller",
            "Seller / Store",
            "seller"
          )}

          <div className="input-with-icon">

            <i className="bi bi-shop" />

            <input
              id="seller"
              type="text"
              className={inputClass(
                "seller"
              )}
              value={
                data.seller || ""
              }
              placeholder="Enter seller / store name"
              maxLength={
                FIELD_LIMITS.seller
              }
              onChange={(event) =>
                handleChange(
                  "seller",
                  event.target.value
                )
              }
              onBlur={() =>
                handleBlur(
                  "seller"
                )
              }
            />

          </div>

          {renderError(
            "seller"
          )}

        </div>

      </div>

      {/* =================================================
          STATUS
      ================================================= */}

      <div className="basic-form-grid two-columns">

        <div className="form-field">

          {renderLabel(
            "productStatus",
            "Product Status",
            "productStatus"
          )}

          <div className="input-with-icon">

            <i className="bi bi-toggle-on" />

            <select
              id="productStatus"
              className={inputClass(
                "productStatus"
              )}
              value={
                data.productStatus ||
                "Draft"
              }
              onChange={(event) =>
                handleChange(
                  "productStatus",
                  event.target.value
                )
              }
            >

              {PRODUCT_STATUS.map(
                (status) => (
                  <option
                    key={status}
                    value={status}
                  >
                    {status}
                  </option>
                )
              )}

            </select>

          </div>

        </div>

      </div>

      {/* =================================================
          PRICING
      ================================================= */}

      <div className="basic-sub-heading">

        <span className="basic-sub-heading-icon">
          <i className="bi bi-currency-rupee" />
        </span>

        <div>
          <strong>
            Pricing & Inventory
          </strong>

          <small>
            Configure price, discount, tax and
            stock.
          </small>
        </div>

      </div>

      <div className="basic-form-grid four-columns">

        {/* PRICE */}

        <div className="form-field">

          {renderLabel(
            "price",
            "Selling Price",
            "price"
          )}

          <div className="input-with-prefix">

            <span>₹</span>

            <input
              id="price"
              type="number"
              min="0"
              max={
                NUMBER_LIMITS.price.max
              }
              step="0.01"
              inputMode="decimal"
              className={inputClass(
                "price"
              )}
              value={
                data.price ?? ""
              }
              placeholder="0.00"
              onChange={(event) =>
                handleNumberChange(
                  "price",
                  event.target.value
                )
              }
              onBlur={() =>
                handleBlur("price")
              }
            />

          </div>

          {renderError(
            "price"
          )}

        </div>

        {/* OLD PRICE */}

        <div className="form-field">

          {renderLabel(
            "oldPrice",
            "Old / MRP Price",
            "oldPrice",
            true
          )}

          <div className="input-with-prefix">

            <span>₹</span>

            <input
              id="oldPrice"
              type="number"
              min="0"
              max={
                NUMBER_LIMITS
                  .oldPrice.max
              }
              step="0.01"
              inputMode="decimal"
              className={inputClass(
                "oldPrice"
              )}
              value={
                data.oldPrice ?? ""
              }
              placeholder="0.00"
              onChange={(event) =>
                handleNumberChange(
                  "oldPrice",
                  event.target.value
                )
              }
            />

          </div>

        </div>

        {/* DISCOUNT */}

        <div className="form-field">

          {renderLabel(
            "discount",
            "Discount",
            "discount",
            true
          )}

          <div className="input-with-suffix">

            <input
              id="discount"
              type="number"
              min="0"
              max="100"
              step="0.01"
              inputMode="decimal"
              className={inputClass(
                "discount"
              )}
              value={
                data.discount ?? ""
              }
              placeholder="0"
              onChange={(event) =>
                handleNumberChange(
                  "discount",
                  event.target.value
                )
              }
            />

            <span>%</span>

          </div>

        </div>

        {/* TAX */}

        <div className="form-field">

          {renderLabel(
            "tax",
            "Tax / GST",
            "tax",
            true
          )}

          <div className="input-with-suffix">

            <input
              id="tax"
              type="number"
              min="0"
              max="100"
              step="0.01"
              inputMode="decimal"
              className={inputClass(
                "tax"
              )}
              value={
                data.tax ?? ""
              }
              placeholder="0"
              onChange={(event) =>
                handleNumberChange(
                  "tax",
                  event.target.value
                )
              }
            />

            <span>%</span>

          </div>

        </div>

      </div>

      {/* =================================================
          STOCK
      ================================================= */}

      <div className="basic-form-grid four-columns">

        <div className="form-field">

          {renderLabel(
            "stock",
            "Stock Quantity",
            "stock"
          )}

          <div className="input-with-icon">

            <i className="bi bi-boxes" />

            <input
              id="stock"
              type="number"
              min="0"
              max={
                NUMBER_LIMITS.stock.max
              }
              step="1"
              inputMode="numeric"
              className={inputClass(
                "stock"
              )}
              value={
                data.stock ?? ""
              }
              placeholder="Enter stock"
              onChange={(event) =>
                handleNumberChange(
                  "stock",
                  event.target.value
                )
              }
              onBlur={() =>
                handleBlur("stock")
              }
            />

          </div>

          {renderError("stock")}

        </div>

        <div className="form-field">

          {renderLabel(
            "lowStockAlert",
            "Low Stock Alert",
            "lowStockAlert",
            true
          )}

          <div className="input-with-icon">

            <i className="bi bi-exclamation-triangle" />

            <input
              id="lowStockAlert"
              type="number"
              min="0"
              max={
                NUMBER_LIMITS
                  .lowStockAlert.max
              }
              step="1"
              inputMode="numeric"
              className={inputClass(
                "lowStockAlert"
              )}
              value={
                data.lowStockAlert ?? ""
              }
              placeholder="Example: 10"
              onChange={(event) =>
                handleNumberChange(
                  "lowStockAlert",
                  event.target.value
                )
              }
            />

          </div>

        </div>

        <div className="form-field">

          {renderLabel(
            "unit",
            "Unit / Measurement",
            "unit",
            true
          )}

          <div className="input-with-icon">

            <i className="bi bi-rulers" />

            <select
              id="unit"
              className={inputClass(
                "unit"
              )}
              value={
                data.unit || ""
              }
              onChange={(event) =>
                handleChange(
                  "unit",
                  event.target.value
                )
              }
            >

              <option value="">
                Select measurement unit
              </option>

              {MEASUREMENT_GROUPS.map(
                (group) => (
                  <optgroup
                    key={group.label}
                    label={
                      group.label
                    }
                  >
                    {group.units.map(
                      (unit) => (
                        <option
                          key={unit}
                          value={unit}
                        >
                          {unit}
                        </option>
                      )
                    )}
                  </optgroup>
                )
              )}

              <option value="custom">
                Custom Measurement
              </option>

            </select>

          </div>

        </div>

        <div className="form-field">

          {renderLabel(
            "minimumOrderQuantity",
            "Minimum Order Quantity",
            "minimumOrderQuantity",
            true
          )}

          <div className="input-with-icon">

            <i className="bi bi-cart-plus" />

            <input
              id="minimumOrderQuantity"
              type="number"
              min="1"
              max={
                NUMBER_LIMITS
                  .minimumOrderQuantity
                  .max
              }
              step="1"
              inputMode="numeric"
              className={inputClass(
                "minimumOrderQuantity"
              )}
              value={
                data.minimumOrderQuantity ??
                1
              }
              placeholder="1"
              onChange={(event) =>
                handleNumberChange(
                  "minimumOrderQuantity",
                  event.target.value
                )
              }
            />

          </div>

        </div>

      </div>

      {/* =================================================
          MEASUREMENT
      ================================================= */}

      <div className="measurement-editor">

        <div className="measurement-editor-header">

          <div>
            <strong>
              Product Measurement
            </strong>

            <small>
              Enter the quantity for the selected
              measurement unit.
            </small>
          </div>

          <i className="bi bi-rulers" />

        </div>

        <div className="basic-form-grid three-columns">

          <div className="form-field">

            <label htmlFor="measurementValue">
              Measurement Value
            </label>

            <div className="input-with-icon">

              <i className="bi bi-123" />

              <input
                id="measurementValue"
                type="text"
                inputMode="decimal"
                className={inputClass(
                  "measurementValue"
                )}
                value={
                  data.measurementValue ??
                  ""
                }
                placeholder="Enter quantity"
                maxLength={
                  FIELD_LIMITS
                    .measurementValue
                }
                onChange={(event) =>
                  handleMeasurementValueChange(
                    event.target.value
                  )
                }
                onBlur={() =>
                  handleBlur(
                    "measurementValue"
                  )
                }
              />

            </div>

            <div className="field-meta">

              <small>
                {data.unit
                  ? `Selected unit: ${data.unit}`
                  : "Select a unit first"}
              </small>

              <span>
                {getLength(
                  "measurementValue"
                )}
                /
                {
                  FIELD_LIMITS
                    .measurementValue
                }
              </span>

            </div>

            {renderError(
              "measurementValue"
            )}

          </div>

          <div className="form-field">

            <label>
              Selected Unit
            </label>

            <div className="measurement-selected-unit">

              <i className="bi bi-check-circle-fill" />

              <strong>
                {data.unit ||
                  "No unit selected"}
              </strong>

            </div>

          </div>

          <div className="form-field">

            <label>
              Measurement Preview
            </label>

            <div className="measurement-preview">

              {measurementPreview ? (
                <>
                  <i className="bi bi-box-seam" />

                  <strong>
                    {measurementPreview}
                  </strong>
                </>
              ) : (
                <>
                  <i className="bi bi-info-circle" />

                  <span>
                    Select unit and enter
                    measurement.
                  </span>
                </>
              )}

            </div>

          </div>

        </div>

        <div className="measurement-examples">

          <span>Examples:</span>

          {[
            ["1 kg", "1", "kg"],
            ["500 ml", "500", "ml"],
            ["5 pcs", "5", "pcs"],
            ["1 L", "1", "L"],
            ["M", "1", "M"],
            ["XL", "1", "XL"],
          ].map(
            ([label, value, unit]) => (
              <button
                type="button"
                key={label}
                onClick={() => {
                  handleChange(
                    "measurementValue",
                    value
                  );

                  handleChange(
                    "unit",
                    unit
                  );
                }}
              >
                {label}
              </button>
            )
          )}

        </div>

        {data.unit === "custom" && (
          <div className="custom-measurement-box">

            <div className="form-field">

              <label htmlFor="customMeasurement">
                Custom Measurement
                <span className="required-star">
                  *
                </span>
              </label>

              <div className="input-with-icon">

                <i className="bi bi-pencil-square" />

                <input
                  id="customMeasurement"
                  type="text"
                  className={inputClass(
                    "customMeasurement"
                  )}
                  value={
                    data.customMeasurement ||
                    ""
                  }
                  placeholder="Example: 1.5 kg, 750 ml"
                  maxLength={
                    FIELD_LIMITS
                      .customMeasurement
                  }
                  onChange={(event) =>
                    handleChange(
                      "customMeasurement",
                      event.target.value
                    )
                  }
                />

              </div>

              <div className="field-meta">

                <small>
                  Enter any custom measurement
                  format.
                </small>

                <span>
                  {getLength(
                    "customMeasurement"
                  )}
                  /
                  {
                    FIELD_LIMITS
                      .customMeasurement
                  }
                </span>

              </div>

            </div>

          </div>
        )}

      </div>

      {/* =================================================
          BADGE / TAGS
      ================================================= */}

      <div className="basic-form-grid two-columns">

        <div className="form-field">

          {renderLabel(
            "badge",
            "Product Badge",
            "badge",
            true
          )}

          <div className="input-with-icon">

            <i className="bi bi-patch-check" />

            <select
              id="badge"
              className={inputClass(
                "badge"
              )}
              value={
                data.badge ||
                "None"
              }
              onChange={(event) =>
                handleChange(
                  "badge",
                  event.target.value
                )
              }
            >

              {BADGES.map(
                (badge) => (
                  <option
                    key={badge}
                    value={badge}
                  >
                    {badge}
                  </option>
                )
              )}

            </select>

          </div>

        </div>

        <div className="form-field">

          {renderLabel(
            "tags",
            "Tags",
            "tags",
            true
          )}

          <div className="input-with-icon">

            <i className="bi bi-tags" />

            <input
              id="tags"
              type="text"
              className={inputClass(
                "tags"
              )}
              value={
                data.tags || ""
              }
              placeholder="milk, fresh, organic"
              maxLength={
                FIELD_LIMITS.tags
              }
              onChange={(event) =>
                handleChange(
                  "tags",
                  event.target.value
                )
              }
            />

          </div>

          <div className="field-meta">

            <small>
              Separate multiple tags with commas.
            </small>

            <span
              className={
                isNearLimit("tags")
                  ? "limit-warning"
                  : ""
              }
            >
              {getLength("tags")}
              /
              {FIELD_LIMITS.tags}
            </span>

          </div>

        </div>

      </div>

      {/* =================================================
          BATCH & FOOD COMPLIANCE
      ================================================= */}

      <div className="basic-sub-heading">

        <span className="basic-sub-heading-icon">
          <i className="bi bi-shield-check" />
        </span>

        <div>

          <strong>
            Batch & Compliance Information
          </strong>

          <small>
            Product batch, food license and
            regulatory information.
          </small>

        </div>

      </div>

      <div className="compliance-information-box">

        {isFoodProduct && (
          <div className="food-compliance-notice">

            <i className="bi bi-info-circle-fill" />

            <div>

              <strong>
                Food Product Detected
              </strong>

              <span>
                This product appears to belong to
                a food-related category. Enter the
                Batch Number and FSSAI / Food License
                Number where applicable.
              </span>

            </div>

          </div>
        )}

        {!isFoodProduct && (
          <div className="general-compliance-notice">

            <i className="bi bi-info-circle" />

            <div>

              <strong>
                Optional Product Compliance
              </strong>

              <span>
                Batch and license information can
                also be used for non-food products
                when applicable.
              </span>

            </div>

          </div>
        )}

        <div className="basic-form-grid two-columns">

          {/* BATCH NUMBER */}

          <div className="form-field">

            {renderLabel(
              "batchNumber",
              "Batch Number",
              "batchNumber",
              true
            )}

            <div className="input-with-icon">

              <i className="bi bi-upc" />

              <input
                id="batchNumber"
                type="text"
                className={inputClass(
                  "batchNumber"
                )}
                value={
                  data.batchNumber ||
                  ""
                }
                placeholder="Example: BATCH-2026-001"
                maxLength={
                  FIELD_LIMITS
                    .batchNumber
                }
                autoComplete="off"
                onChange={(event) =>
                  handleChange(
                    "batchNumber",
                    event.target.value
                      .toUpperCase()
                  )
                }
                onBlur={() =>
                  handleBlur(
                    "batchNumber"
                  )
                }
              />

            </div>

            <small className="field-help">
              Batch / lot number printed on the
              product package.
            </small>

            <div className="field-meta">

              <span>
                {getLength(
                  "batchNumber"
                )}
                /
                {
                  FIELD_LIMITS
                    .batchNumber
                }
              </span>

            </div>

            {renderError(
              "batchNumber"
            )}

          </div>

          {/* FSSAI */}

          <div className="form-field">

            {renderLabel(
              "fssaiLicenseNumber",
              "FSSAI / Food License Number",
              "fssaiLicenseNumber",
              true
            )}

            <div className="input-with-icon">

              <i className="bi bi-shield-check" />

              <input
                id="fssaiLicenseNumber"
                type="text"
                className={inputClass(
                  "fssaiLicenseNumber"
                )}
                value={
                  data.fssaiLicenseNumber ||
                  ""
                }
                placeholder="Enter FSSAI / Food License Number"
                maxLength={
                  FIELD_LIMITS
                    .fssaiLicenseNumber
                }
                autoComplete="off"
                onChange={(event) =>
                  handleChange(
                    "fssaiLicenseNumber",
                    event.target.value
                      .toUpperCase()
                  )
                }
                onBlur={() =>
                  handleBlur(
                    "fssaiLicenseNumber"
                  )
                }
              />

            </div>

            <small className="field-help">
              Required only when applicable to the
              product or seller.
            </small>

            <div className="field-meta">

              <span>
                {getLength(
                  "fssaiLicenseNumber"
                )}
                /
                {
                  FIELD_LIMITS
                    .fssaiLicenseNumber
                }
              </span>

            </div>

            {renderError(
              "fssaiLicenseNumber"
            )}

          </div>

        </div>

      </div>

      {/* =================================================
          DATES
      ================================================= */}

      <div className="basic-sub-heading">

        <span className="basic-sub-heading-icon">
          <i className="bi bi-calendar3" />
        </span>

        <div>

          <strong>
            Dates & Product Lifecycle
          </strong>

          <small>
            Manufacturing, expiry and return
            timeline.
          </small>

        </div>

      </div>

      <div className="basic-form-grid three-columns">

        {/* MANUFACTURING */}

        <div className="form-field">

          {renderLabel(
            "manufacturingDate",
            "Manufacturing Date",
            "manufacturingDate",
            true
          )}

          <div className="input-with-icon">

            <i className="bi bi-calendar-event" />

            <input
              id="manufacturingDate"
              type="date"
              className={inputClass(
                "manufacturingDate"
              )}
              value={
                data.manufacturingDate ||
                ""
              }
              onChange={(event) =>
                handleChange(
                  "manufacturingDate",
                  event.target.value
                )
              }
            />

          </div>

        </div>

        {/* BEST BEFORE */}

        <div className="form-field">

          {renderLabel(
            "bestBefore",
            "Best Before / Expiry",
            "bestBefore",
            true
          )}

          <div className="input-with-icon">

            <i className="bi bi-calendar-x" />

            <input
              id="bestBefore"
              type="date"
              className={inputClass(
                "bestBefore"
              )}
              value={
                data.bestBefore ||
                ""
              }
              onChange={(event) =>
                handleChange(
                  "bestBefore",
                  event.target.value
                )
              }
            />

          </div>

        </div>

        {/* RETURN */}

        <div className="form-field">

          {renderLabel(
            "returnUntil",
            "Return Until",
            "returnUntil",
            true
          )}

          <div className="input-with-icon">

            <i className="bi bi-calendar-check" />

            <input
              id="returnUntil"
              type="date"
              className={inputClass(
                "returnUntil"
              )}
              value={
                data.returnUntil ||
                ""
              }
              onChange={(event) =>
                handleChange(
                  "returnUntil",
                  event.target.value
                )
              }
            />

          </div>

        </div>

      </div>

      {/* =================================================
          WARRANTY
      ================================================= */}

      <div className="basic-form-grid two-columns">

        <div className="form-field">

          {renderLabel(
            "warranty",
            "Warranty",
            "warranty",
            true
          )}

          <div className="input-with-icon">

            <i className="bi bi-shield-check" />

            <input
              id="warranty"
              type="text"
              className={inputClass(
                "warranty"
              )}
              value={
                data.warranty || ""
              }
              placeholder="Example: 1 Year"
              maxLength={
                FIELD_LIMITS.warranty
              }
              onChange={(event) =>
                handleChange(
                  "warranty",
                  event.target.value
                )
              }
            />

          </div>

        </div>

      </div>

      {/* =================================================
          SUB DESCRIPTION
      ================================================= */}

      <div className="form-field full-width">

        {renderLabel(
          "subDescription",
          "Sub Description",
          "subDescription",
          true
        )}

        <textarea
          id="subDescription"
          className={`basic-textarea ${
            hasError(
              "subDescription"
            )
              ? "input-error"
              : ""
          }`}
          value={
            data.subDescription ||
            ""
          }
          placeholder="Write a short product summary..."
          rows="3"
          maxLength={
            FIELD_LIMITS
              .subDescription
          }
          onChange={(event) =>
            handleChange(
              "subDescription",
              event.target.value
            )
          }
        />

        <div className="field-meta textarea-meta">

          <small>
            Short summary shown on product cards.
          </small>

          <span
            className={
              isNearLimit(
                "subDescription"
              )
                ? "limit-warning"
                : ""
            }
          >
            {getLength(
              "subDescription"
            )}
            /
            {
              FIELD_LIMITS
                .subDescription
            }
          </span>

        </div>

        {renderError(
          "subDescription"
        )}

      </div>

      {/* =================================================
          MAIN DESCRIPTION
      ================================================= */}

      <div className="form-field full-width">

        {renderLabel(
          "description",
          "Main Description",
          "description"
        )}

        <textarea
          id="description"
          className={`basic-textarea description-textarea ${
            hasError(
              "description"
            )
              ? "input-error"
              : ""
          }`}
          value={
            data.description ||
            ""
          }
          placeholder="Enter complete product description..."
          rows="8"
          maxLength={
            FIELD_LIMITS.description
          }
          onChange={(event) =>
            handleChange(
              "description",
              event.target.value
            )
          }
          onBlur={() =>
            handleBlur(
              "description"
            )
          }
        />

        <div className="textarea-footer">

          <small>
            Give customers complete, accurate
            and useful product information.
          </small>

          <span
            className={
              isNearLimit(
                "description"
              )
                ? "limit-warning"
                : ""
            }
          >
            {getLength(
              "description"
            )}
            /
            {FIELD_LIMITS.description}
          </span>

        </div>

        {renderError(
          "description"
        )}

      </div>

      {/* =================================================
          BOTTOM ACTIONS
      ================================================= */}

      <div className="basic-bottom-actions">

        <button
          type="button"
          className="basic-cancel-button"
          onClick={handleCancel}
        >
          <i className="bi bi-x-lg" />
          Cancel
        </button>

        <button
          type="button"
          className="basic-save-button"
          onClick={handleSave}
        >
          <i className="bi bi-check2-circle" />
          Save Basic Information
        </button>

      </div>

    </div>
  );

  /* =======================================================
     MAIN RETURN
  ======================================================= */

  return (
    <section
      className={`product-form-section basic-information-section ${
        isEditing
          ? "basic-is-editing"
          : "basic-is-viewing"
      }`}
      aria-labelledby="basic-information-title"
    >

      {/* =================================================
          HEADER
      ================================================= */}

      <div className="product-section-header">

        <div className="product-section-number">
          01
        </div>

        <div className="product-section-title">

          <div className="product-section-title-row">

            <i className="bi bi-info-circle-fill" />

            <h2 id="basic-information-title">
              Basic Information
            </h2>

            {!isEditing && (
              <span className="basic-saved-badge">

                <i className="bi bi-check-circle-fill" />

                Saved

              </span>
            )}

          </div>

          <p>
            Add product identity, category mapping,
            pricing, inventory, measurement, batch,
            compliance, lifecycle dates and description.
          </p>

        </div>

        <div className="basic-required-info">

          <span className="required-star">
            *
          </span>

          Required fields

        </div>

      </div>

      {/* =================================================
          BODY
      ================================================= */}

      <div className="product-section-body">

        {isEditing
          ? renderEditMode()
          : renderViewMode()}

      </div>

    </section>
  );
};

export default BasicInformation;