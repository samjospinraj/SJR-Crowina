"use strict";

function readEnv() {
  try {
    if (typeof import.meta !== "undefined" && import.meta.env) {
      return import.meta.env;
    }
  } catch {
    return {};
  }

  return {};
}

const env = readEnv();
const rawApiBaseUrl =
  env.VITE_API_BASE_URL ||
  env.VITE_API_URL ||
  "http://localhost:5000";

const apiBaseUrl = String(rawApiBaseUrl)
  .trim()
  .replace(/\/+$/, "")
  .replace(/\/api(?:\/.*)?$/i, "");

const productsUrl = `${apiBaseUrl}/api/public/products`;

function imageUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";

  const image = value.trim();
  if (/^https?:\/\//i.test(image)) return image;
  if (image.startsWith("/") && !image.startsWith("//")) {
    return `${apiBaseUrl}${image}`;
  }

  return "";
}

function toPublicProduct(product) {
  const media = Array.isArray(product?.media) ? product.media : [];
  const imageMedia = media
    .filter((item) =>
      ["MAIN_IMAGE", "GALLERY_IMAGE"].includes(
        String(item?.type || "").toUpperCase()
      )
    )
    .sort((left, right) => Number(left?.sortOrder || 0) - Number(right?.sortOrder || 0));

  const images = [
    imageUrl(product?.thumbnail),
    ...imageMedia.map((item) => imageUrl(item.thumbnailUrl || item.url)),
    ...(Array.isArray(product?.images) ? product.images.map(imageUrl) : []),
  ].filter((value, index, values) => value && values.indexOf(value) === index);

  const variants = (Array.isArray(product?.variants) ? product.variants : [])
    .filter((variant) => String(variant?.status || "ACTIVE").toUpperCase() === "ACTIVE")
    .map((variant) => ({
      ...variant,
      stack: Number(variant.stock) || 0,
      image: imageUrl(variant.image),
    }));

  const seller = product?.seller || {};

  return {
    ...product,
    image: images[0] || "",
    images,
    category: product?.category?.name || "Other",
    categoryId: product?.category?.id || product?.categoryId || "",
    subcategory: product?.subcategory?.name || "",
    subcategoryId: product?.subcategory?.id || product?.subcategoryId || "",
    seller:
      seller.storeName ||
      [seller.firstName, seller.lastName].filter(Boolean).join(" ") ||
      "CROWNIA Seller",
    stock: Number(product?.stockQuantity) || 0,
    stack: Number(product?.stockQuantity) || 0,
    maxOrderQuantity: 10,
    variants,
  };
}

async function request(path = "", options = {}) {
  const response = await fetch(`${productsUrl}${path}`, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: options.signal,
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The product service returned an invalid response.");
  }

  if (!response.ok || payload?.success === false) {
    const error = new Error(
      payload?.message || `Product request failed (${response.status}).`
    );
    error.status = response.status;
    error.code = payload?.code || "PUBLIC_PRODUCT_REQUEST_FAILED";
    throw error;
  }

  return payload?.data;
}

async function listProducts(page, limit, signal) {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  const data = await request(`?${query.toString()}`, { signal });
  const items = Array.isArray(data?.items) ? data.items : [];

  return {
    ...data,
    items: items.map(toPublicProduct),
  };
}

export const publicProductApi = {
  list({ page = 1, limit = 100, signal } = {}) {
    return listProducts(page, limit, signal);
  },

  async listAll({ limit = 100, signal } = {}) {
    const firstPage = await listProducts(1, limit, signal);
    const items = [...firstPage.items];
    const pageCount = Math.ceil(Number(firstPage.total || 0) / limit);

    for (let page = 2; page <= pageCount; page += 1) {
      const nextPage = await listProducts(page, limit, signal);
      items.push(...nextPage.items);
    }

    return {
      ...firstPage,
      items,
    };
  },

  async getOne(id, { signal } = {}) {
    const data = await request(`/${encodeURIComponent(String(id))}`, { signal });
    const product = data?.product;

    if (!product) {
      throw new Error("The product service returned no product.");
    }

    return toPublicProduct(product);
  },
};

export default publicProductApi;
