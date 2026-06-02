import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  addItem,
  addStore,
  deleteItem,
  deleteStore,
  getAllItems,
  getItemsByStore,
  getStoreSummaries,
  getStores,
  moveItem,
  setItemPurchased,
  toggleItemPurchased,
} from "./groceries.js";

export const app = new Hono();

app.use("/api/*", cors());

function jsonError(error: unknown) {
  const message = error instanceof Error ? error.message : "Unknown error.";
  return { error: message };
}

app.get("/api/stores", (c) => c.json({ stores: getStores() }));

app.get("/api/stores/summary", (c) =>
  c.json({ stores: getStoreSummaries() })
);

app.get("/api/items", (c) => c.json({ items: getAllItems() }));

app.get("/api/stores/:storeId/items", (c) => {
  const store = getItemsByStore(c.req.param("storeId"));
  if (!store) return c.json({ error: "Store not found." }, 404);
  return c.json(store);
});

app.post("/api/stores", async (c) => {
  try {
    const body = (await c.req.json()) as { name?: string };
    const store = addStore(body.name ?? "");
    return c.json({ store, stores: getStores() }, 201);
  } catch (error) {
    return c.json(jsonError(error), 400);
  }
});

app.delete("/api/stores/:storeId", (c) => {
  try {
    const store = deleteStore(c.req.param("storeId"));
    return c.json({ store, stores: getStores() });
  } catch (error) {
    return c.json(jsonError(error), 404);
  }
});

app.post("/api/stores/:storeId/items", async (c) => {
  try {
    const body = (await c.req.json()) as { name?: string };
    const item = addItem(c.req.param("storeId"), body.name ?? "");
    return c.json({ item, stores: getStores() }, 201);
  } catch (error) {
    return c.json(jsonError(error), 400);
  }
});

app.delete("/api/items/:itemId", (c) => {
  try {
    const item = deleteItem(c.req.param("itemId"));
    return c.json({ item, stores: getStores() });
  } catch (error) {
    return c.json(jsonError(error), 404);
  }
});

app.patch("/api/items/:itemId/purchased", async (c) => {
  try {
    const body = (await c.req.json().catch(() => ({}))) as {
      purchased?: boolean;
    };
    const item =
      typeof body.purchased === "boolean"
        ? setItemPurchased(c.req.param("itemId"), body.purchased)
        : toggleItemPurchased(c.req.param("itemId"));
    return c.json({ item, stores: getStores() });
  } catch (error) {
    return c.json(jsonError(error), 404);
  }
});

app.patch("/api/items/:itemId/store", async (c) => {
  try {
    const body = (await c.req.json()) as { targetStoreId?: string };
    if (!body.targetStoreId) {
      return c.json({ error: "targetStoreId is required." }, 400);
    }
    const item = moveItem(c.req.param("itemId"), body.targetStoreId);
    return c.json({ item, stores: getStores() });
  } catch (error) {
    return c.json(jsonError(error), 404);
  }
});

app.get("/health", (c) => c.json({ ok: true }));

app.use("/assets/*", serveStatic({ root: "./dist" }));
app.get("/favicon.ico", serveStatic({ root: "./dist" }));
app.get("*", serveStatic({ path: "./dist/index.html" }));
