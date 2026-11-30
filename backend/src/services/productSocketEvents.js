"use strict";

const STAFF_ROOMS = Object.freeze([
    "role:admin",
    "role:super_admin",
    "role:moderator",
]);

const attachedModels = new WeakSet();
const pendingTransactions = new WeakMap();
const pendingBulkDeletes = new WeakMap();

function logSocketFailure(error, productId) {
    console.warn("[PRODUCT_SOCKET] Failed to publish product change.", {
        product_id: productId,
        message: error?.message || String(error),
    });
}

async function publishProductChange(change) {
    const { getSocketIO, emitToRooms } = require("../config/socket");
    const io = getSocketIO();
    if (!io || typeof emitToRooms !== "function") return;

    let sellerId = change.sellerId || null;
    if (!sellerId && change.action !== "deleted") {
        const Product = require("../models/seller/product/Product");
        const product = await Product.findByPk(change.productId, {
            attributes: ["id", "sellerId"],
            raw: true,
        });
        sellerId = product?.sellerId || null;
    }

    const rooms = [...STAFF_ROOMS];
    if (sellerId) rooms.push(`seller:${String(sellerId)}`);

    emitToRooms(io, rooms, "product:changed", {
        productId: String(change.productId),
        sellerId: sellerId ? String(sellerId) : null,
        action: change.action,
        entity: change.entity,
        changedAt: new Date().toISOString(),
    });
}

function queueProductChange(transaction, change) {
    if (!transaction || typeof transaction.afterCommit !== "function") {
        void publishProductChange(change).catch((error) =>
            logSocketFailure(error, change.productId)
        );
        return;
    }

    let changes = pendingTransactions.get(transaction);
    if (!changes) {
        changes = new Map();
        pendingTransactions.set(transaction, changes);
        transaction.afterCommit(() => {
            for (const queuedChange of changes.values()) {
                void publishProductChange(queuedChange).catch((error) =>
                    logSocketFailure(error, queuedChange.productId)
                );
            }
            changes.clear();
        });
    }

    const existing = changes.get(change.productId);
    changes.set(change.productId, {
        ...existing,
        ...change,
        action:
            existing?.action === "deleted" || change.action === "deleted"
                ? "deleted"
                : existing?.action === "created" || change.action === "created"
                  ? "created"
                  : "changed",
        sellerId: change.sellerId || existing?.sellerId || null,
    });
}

function attachProductModelHooks(sequelize) {
    if (!sequelize?.models) {
        throw new TypeError("A loaded Sequelize instance is required.");
    }

    for (const model of Object.values(sequelize.models)) {
        if (!model || attachedModels.has(model)) continue;

        const modelName = String(model.name || model.options?.name?.singular || "");
        const isProduct = modelName === "Product";
        const isProductChild =
            modelName.startsWith("Product") &&
            modelName !== "ProductUnit" &&
            Boolean(model.rawAttributes?.productId);

        if (!isProduct && !isProductChild) continue;

        const readChange = (instance, action, options = {}) => {
            const values =
                typeof instance?.get === "function"
                    ? instance.get({ plain: true })
                    : instance || {};
            const productId = isProduct ? values.id : values.productId;
            if (!productId) return;

            queueProductChange(options.transaction, {
                productId,
                sellerId: isProduct ? values.sellerId : null,
                action,
                entity: modelName,
            });
        };

        model.addHook("afterCreate", "productSocketCreated", (instance, options) =>
            readChange(instance, isProduct ? "created" : "changed", options)
        );
        model.addHook("afterUpdate", "productSocketUpdated", (instance, options) =>
            readChange(instance, "changed", options)
        );
        model.addHook("afterDestroy", "productSocketDeleted", (instance, options) =>
            readChange(instance, isProduct ? "deleted" : "changed", options)
        );
        model.addHook(
            "afterBulkCreate",
            "productSocketBulkCreated",
            (instances, options) => {
                for (const instance of instances || []) {
                    readChange(
                        instance,
                        isProduct ? "created" : "changed",
                        options
                    );
                }
            }
        );
        model.addHook(
            "beforeBulkDestroy",
            "productSocketBeforeBulkDeleted",
            async (options) => {
                const rows = await model.findAll({
                    where: options.where,
                    attributes: isProduct ? ["id", "sellerId"] : ["productId"],
                    transaction: options.transaction,
                    raw: true,
                    paranoid: false,
                });
                pendingBulkDeletes.set(options, rows);
            }
        );
        model.addHook(
            "afterBulkDestroy",
            "productSocketBulkDeleted",
            (options) => {
                for (const row of pendingBulkDeletes.get(options) || []) {
                    readChange(
                        isProduct ? row : { productId: row.productId },
                        isProduct ? "deleted" : "changed",
                        options
                    );
                }
                pendingBulkDeletes.delete(options);
            }
        );

        attachedModels.add(model);
    }
}

module.exports = { attachProductModelHooks, publishProductChange };
