import { receivingAddress } from "../services/receivingAddress.js";
import type { RequestHandler as Handler } from "express";
const route =
  (fn: Handler): Handler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch((error) =>
      error instanceof ProjectError
        ? res.status(error.status).json({ error: error.message })
        : res
            .status(503)
            .json({
              error:
                "Catalog or API key storage unavailable. Check the database migration.",
            }),
    );
  };
import type { Express, Request } from "express";
import { z } from "zod";
import { and, eq, desc } from "drizzle-orm";
import { parseUnits, formatUnits } from "viem";
import { requireDb } from "../db.js";
import { payProducts as products } from "../../shared/schema.js";
import { destinations, settlementFields } from "../../shared/settlement.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { ProjectError, projectFor, requireWorkspace } from "../middleware/workspace.js";
import { solanaOwner } from "../services/solanaReceipt.js";
import { createPayment } from "../services/paymentService.js";
import { CheckoutError } from "../services/checkoutSpec.js";
import { publicOrigin } from "../lib/publicOrigin.js";

const url = "/api/products";
const product = z
  .object({
    name: z.string().trim().min(1).max(150),
    description: z.string().trim().max(1200).default(""),
    image: z
      .string()
      .url()
      .max(2048)
      .startsWith("https://")
      .nullable()
      .optional(),
    price: z
      .string()
      .regex(/^\d{1,12}(\.\d{1,6})?$/)
      .refine((s) => Number(s) > 0),
    destination: z.enum(destinations).default("USDC"),
    solanaWallet: z.string().trim().max(44).nullable().optional(),
    active: z.boolean().default(true),
    projectId: z.string().max(64).nullable().optional(),
  })
  .strict();
const order = z
  .object({
    quantity: z.number().int().min(1).max(10000).default(1),
    customerEmail: z.string().email().optional(),
    idempotencyKey: z.string().min(1).max(128).optional(),
  })
  .strict();
function scope(req: Request) {
  return and(
    eq(products.merchantId, req.merchant!.id),
    eq(products.mode, req.apiKeyMode!),
    req.apiKeyProjectId ? eq(products.projectId, req.apiKeyProjectId) : undefined,
    req.params.id ? eq(products.id, req.params.id) : undefined,
  );
}
function validDestination(p: {
  destination: string;
  solanaWallet?: string | null;
}) {
  return p.destination === "USDC_SOLANA"
    ? !!p.solanaWallet && solanaOwner(p.solanaWallet)
    : !p.solanaWallet;
}

export function registerProductRoutes(app: Express) {
  const auth = [rateLimit, requireWorkspace];
  app.post(
    url,
    ...auth,
    route(async (req, res) => {
      const parsed = product.safeParse(req.body);
      if (!parsed.success || !validDestination(parsed.data))
        return res
          .status(400)
          .json({
            error:
              "Provide a product name, positive decimal price and valid settlement details.",
          });
      if (req.apiKeyMode === "live" && req.merchant!.status !== "verified")
        return res.status(403).json({ error: "Verify your business first." });
      const projectId = await projectFor(req, parsed.data.projectId);
      const [row] = await requireDb()
        .insert(products)
        .values({
          ...parsed.data,
          projectId,
          merchantId: req.merchant!.id,
          mode: req.apiKeyMode!,
        })
        .returning();
      res.status(201).json(row);
    }),
  );
  app.get(
    url,
    ...auth,
    route(async (req, res) => {
      const page = z
        .object({
          limit: z.coerce.number().int().min(1).max(100).default(50),
          offset: z.coerce.number().int().min(0).default(0),
          projectId: z.string().max(64).optional(),
        })
        .safeParse(req.query);
      if (!page.success)
        return res.status(400).json({ error: "Invalid page." });
      const items = await requireDb()
        .select()
        .from(products)
        .where(and(scope(req), page.data.projectId ? eq(products.projectId, page.data.projectId) : undefined))
        .orderBy(desc(products.createdAt), products.id)
        .limit(page.data.limit)
        .offset(page.data.offset);
      res.json({ items });
    }),
  );
  app.get(
    url + "/:id",
    ...auth,
    route(async (req, res) => {
      const [item] = await requireDb()
        .select()
        .from(products)
        .where(scope(req));
      if (!item) return res.status(404).json({ error: "Product not found." });
      res.json(item);
    }),
  );
  app.patch(
    url + "/:id",
    ...auth,
    route(async (req, res) => {
      const changes = product.partial().safeParse(req.body);
      if (!changes.success || !Object.keys(changes.data).length)
        return res.status(400).json({ error: "Invalid product update." });
      if (changes.data.projectId !== undefined) changes.data.projectId = await projectFor(req, changes.data.projectId);
      const row = await requireDb().transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(products)
          .where(scope(req))
          .for("update");
        if (!current) return null;
        if (!validDestination({ ...current, ...changes.data })) return false;
        const [updated] = await tx
          .update(products)
          .set(changes.data)
          .where(scope(req))
          .returning();
        return updated;
      });
      if (row === false)
        return res.status(400).json({ error: "Invalid settlement wallet." });
      if (!row) return res.status(404).json({ error: "Product not found." });
      res.json(row);
    }),
  );
  app.post(
    url + "/:id/checkout",
    ...auth,
    route(async (req, res) => {
      const parsed = order.safeParse(req.body ?? {});
      if (!parsed.success)
        return res
          .status(400)
          .json({
            error: "Provide quantity, customerEmail or idempotencyKey only.",
          });
      const [item] = await requireDb()
        .select()
        .from(products)
        .where(scope(req));
      if (!item || !item.active)
        return res.status(404).json({ error: "Product is unavailable." });
      const merchant = req.merchant!,
        isTest = req.apiKeyMode === "test";
      if (!isTest && merchant.status !== "verified")
        return res.status(403).json({ error: "Verify your business first." });
      const fields = settlementFields(
        item.destination,
        isTest,
        item.solanaWallet ?? undefined,
      );
      const merchantWallet = fields.solanaWallet || await receivingAddress(merchant);
      if (!merchantWallet)
        return res
          .status(409)
          .json({ error: "Configure a receiving wallet first." });
      const { quantity, customerEmail, idempotencyKey } = parsed.data;
      const amount = formatUnits(
        parseUnits(item.price, 6) * BigInt(quantity),
        6,
      );
      if (amount.split(".")[0].length > 12)
        return res
          .status(400)
          .json({ error: "Order total exceeds the checkout limit." });
      try {
        const payment = await createPayment({
          ...fields,
          projectId: item.projectId,
          amount,
          merchantId: merchant.id,
          merchantWallet,
          isTest,
          description: item.name,
          customerEmail,
          idempotencyKey:
            idempotencyKey &&
            ["product", item.mode, item.id, quantity, idempotencyKey].join("/"),
          metadata: JSON.stringify({
            products: [
              {
                id: item.id,
                name: item.name,
                price: item.price,
                quantity,
                imageUrl: item.image,
              },
            ],
          }),
        });
        res
          .status(201)
          .json({
            id: payment.id,
            checkout_url: publicOrigin() + "/checkout/" + payment.id,
            amount: payment.amount,
            currency: payment.currency,
            status: payment.status,
          });
      } catch (error) {
        if (error instanceof CheckoutError)
          return res.status(error.status).json({ error: error.message });
        throw error;
      }
    }),
  );
}
