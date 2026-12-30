import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  forbiddenResponse,
  getSessionUser,
  unauthorizedResponse,
} from "@/lib/auth";
import {
  createSupabaseAdminClient,
  uploadProductImageIfDataUrl,
} from "@/lib/supabase/admin";
import type { EmployeeProduct, OwnerProduct, ProductVariant } from "@/lib/types";

function generateBarcode(): string {
  const num = crypto.randomInt(100000, 999999);
  return `SHP-${num}`;
}

function normalizeVariants(raw: unknown): ProductVariant[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((v) => {
      const obj = v as Partial<ProductVariant>;
      return {
        color: String(obj.color || "Standard").trim() || "Standard",
        size: String(obj.size || "One Size").trim() || "One Size",
        quantity: Math.max(0, Math.floor(Number(obj.quantity ?? 0) || 0)),
      };
    })
    .filter((v) => v.quantity >= 0);
}

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const includeArchived =
    user.role === "OWNER" && searchParams.get("includeArchived") === "true";

  const admin = createSupabaseAdminClient();
  let query = admin
    .from("products")
    .select(
      "id, barcode, name, category, size, description, stock_quantity, taxed_price, image_url, image_urls, variants, is_archived, created_at, updated_at"
    )
    .order("created_at", { ascending: false });

  if (!includeArchived) {
    query = query.eq("is_archived", false);
  }

  let { data: rows, error } = await query;

  // Graceful fallback if `image_urls` or `variants` columns haven't been added via SQL migration yet
  if (
    error &&
    (error.message?.includes("image_urls") || error.message?.includes("variants"))
  ) {
    let fallbackQuery = admin
      .from("products")
      .select(
        "id, barcode, name, category, size, description, stock_quantity, taxed_price, image_url, is_archived, created_at, updated_at"
      )
      .order("created_at", { ascending: false });

    if (!includeArchived) {
      fallbackQuery = fallbackQuery.eq("is_archived", false);
    }

    const fallback = await fallbackQuery;
    rows = fallback.data
      ? fallback.data.map((r) => ({ ...r, image_urls: [], variants: [] }))
      : null;
    error = fallback.error;
  }

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const filtered = (rows || []).filter((r) => {
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      r.size.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q) ||
      r.barcode.toLowerCase().includes(q) ||
      (r.description || "").toLowerCase().includes(q)
    );
  });

  // Aggregate active stock holds (ADVANCED & OUT_OF_SHOP) per product
  const ids = filtered.map((r) => r.id);
  const holdMap = new Map<string, { advanced: number; outOfShop: number }>();

  if (ids.length > 0) {
    const { data: activeHolds } = await admin
      .from("stock_holds")
      .select("product_id, hold_type, quantity")
      .eq("status", "ACTIVE")
      .in("product_id", ids);

    for (const h of activeHolds || []) {
      const entry = holdMap.get(h.product_id) || { advanced: 0, outOfShop: 0 };
      if (h.hold_type === "ADVANCED") {
        entry.advanced += Number(h.quantity || 0);
      } else if (h.hold_type === "OUT_OF_SHOP") {
        entry.outOfShop += Number(h.quantity || 0);
      }
      holdMap.set(h.product_id, entry);
    }
  }

  // Strictly omit confidential pricing for EMPLOYEE
  if (user.role !== "OWNER") {
    const products: EmployeeProduct[] = filtered.map((r) => {
      const holds = holdMap.get(r.id);
      const urls =
        Array.isArray(r.image_urls) && r.image_urls.length > 0
          ? (r.image_urls as string[])
          : r.image_url
          ? [r.image_url]
          : [];
      return {
        id: r.id,
        barcode: r.barcode,
        name: r.name,
        category: r.category,
        size: r.size,
        description: r.description || "",
        stockQuantity: Number(r.stock_quantity),
        advancedQuantity: holds?.advanced ?? 0,
        outOfShopQuantity: holds?.outOfShop ?? 0,
        taxedPrice: Number(r.taxed_price),
        imageUrl: r.image_url || urls[0] || "",
        imageUrls: urls,
        variants: normalizeVariants((r as { variants?: unknown }).variants),
        isArchived: Boolean(r.is_archived),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    });
    return NextResponse.json({ products });
  }

  // OWNER: merge confidential pricing from `product_costs`
  const costMap = new Map<string, { original: number; minimum: number }>();

  if (ids.length > 0) {
    const { data: costs } = await admin
      .from("product_costs")
      .select("product_id, original_price, minimum_price")
      .in("product_id", ids);

    for (const c of costs || []) {
      costMap.set(c.product_id, {
        original: Number(c.original_price),
        minimum: Number(c.minimum_price),
      });
    }
  }

  const products: OwnerProduct[] = filtered.map((r) => {
    const cost = costMap.get(r.id);
    const holds = holdMap.get(r.id);
    const urls =
      Array.isArray(r.image_urls) && r.image_urls.length > 0
        ? (r.image_urls as string[])
        : r.image_url
        ? [r.image_url]
        : [];
    return {
      id: r.id,
      barcode: r.barcode,
      name: r.name,
      category: r.category,
      size: r.size,
      description: r.description || "",
      stockQuantity: Number(r.stock_quantity),
      advancedQuantity: holds?.advanced ?? 0,
      outOfShopQuantity: holds?.outOfShop ?? 0,
      taxedPrice: Number(r.taxed_price),
      originalPrice: cost?.original ?? 0,
      minimumPrice: cost?.minimum ?? 0,
      imageUrl: r.image_url || urls[0] || "",
      imageUrls: urls,
      variants: normalizeVariants((r as { variants?: unknown }).variants),
      isArchived: Boolean(r.is_archived),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });

  return NextResponse.json({ products });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();
  if (user.role !== "OWNER") return forbiddenResponse();

  try {
    const body = (await req.json()) as {
      name?: string;
      category?: string;
      size?: string;
      description?: string;
      stockQuantity?: number;
      variants?: Array<{ color?: string; size?: string; quantity?: number; stockQuantity?: number }>;
      originalPrice?: number;
      minimumPrice?: number;
      taxedPrice?: number;
      imageUrl?: string;
      imageUrls?: string[];
    };

    const variantList: ProductVariant[] =
      Array.isArray(body.variants) && body.variants.length > 0
        ? body.variants
            .map((v) => ({
              color: (v.color || "Standard").trim() || "Standard",
              size: (v.size || "").trim(),
              quantity: Math.max(
                0,
                Math.floor(Number(v.quantity ?? v.stockQuantity ?? 0) || 0)
              ),
            }))
            .filter((v) => v.size && v.quantity > 0)
        : body.size?.trim()
        ? [
            {
              color: "Standard",
              size: body.size.trim(),
              quantity: Math.max(
                0,
                Math.floor(Number(body.stockQuantity ?? 0) || 0)
              ),
            },
          ]
        : [];

    if (!body.name?.trim() || variantList.length === 0) {
      return NextResponse.json(
        {
          error:
            "Product type/name and at least one color/size variant with quantity > 0 are required.",
        },
        { status: 400 }
      );
    }

    const rawImages = Array.isArray(body.imageUrls)
      ? body.imageUrls.filter(Boolean).slice(0, 4)
      : body.imageUrl
      ? [body.imageUrl]
      : [];

    const admin = createSupabaseAdminClient();

    let barcode = generateBarcode();
    for (let i = 0; i < 8; i++) {
      const { data: existing } = await admin
        .from("products")
        .select("id")
        .eq("barcode", barcode)
        .maybeSingle();
      if (!existing) break;
      barcode = generateBarcode();
    }

    const uploadedUrls: string[] = [];
    for (let idx = 0; idx < rawImages.length; idx++) {
      const url = await uploadProductImageIfDataUrl(
        rawImages[idx],
        `${barcode}-${idx + 1}`
      );
      if (url) uploadedUrls.push(url);
    }
    const primaryImageUrl = uploadedUrls[0] || "";

    const totalStock = variantList.reduce((sum, v) => sum + v.quantity, 0);
    const uniqueSizes = Array.from(new Set(variantList.map((v) => v.size)));
    const sizeSummary = uniqueSizes.join(", ");

    const taxedPrice = Math.max(0, Number(body.taxedPrice ?? 0) || 0);
    const originalPrice = Math.max(0, Number(body.originalPrice ?? 0) || 0);
    const minimumPrice = Math.max(0, Number(body.minimumPrice ?? 0) || 0);

    let { data: prod, error: prodError } = await admin
      .from("products")
      .insert({
        barcode,
        name: body.name.trim(),
        category: (body.category || "ens pantalon dame").trim(),
        size: sizeSummary,
        description: (body.description || "").trim(),
        stock_quantity: totalStock,
        taxed_price: taxedPrice,
        image_url: primaryImageUrl,
        image_urls: uploadedUrls,
        variants: variantList,
        is_archived: false,
      })
      .select(
        "id, barcode, name, category, size, description, stock_quantity, taxed_price, image_url, image_urls, variants, is_archived, created_at, updated_at"
      )
      .single();

    if (
      prodError &&
      (prodError.message?.includes("image_urls") ||
        prodError.message?.includes("variants"))
    ) {
      const fallback = await admin
        .from("products")
        .insert({
          barcode,
          name: body.name.trim(),
          category: (body.category || "ens pantalon dame").trim(),
          size: sizeSummary,
          description: (body.description || "").trim(),
          stock_quantity: totalStock,
          taxed_price: taxedPrice,
          image_url: primaryImageUrl,
          is_archived: false,
        })
        .select(
          "id, barcode, name, category, size, description, stock_quantity, taxed_price, image_url, is_archived, created_at, updated_at"
        )
        .single();
      prod = fallback.data
        ? { ...fallback.data, image_urls: uploadedUrls, variants: variantList }
        : null;
      prodError = fallback.error;
    }

    if (prodError || !prod) {
      return NextResponse.json(
        { error: prodError?.message || "Failed to create product." },
        { status: 400 }
      );
    }

    const { error: costError } = await admin.from("product_costs").insert({
      product_id: prod.id,
      original_price: originalPrice,
      minimum_price: minimumPrice,
    });

    if (costError) {
      await admin.from("products").delete().eq("id", prod.id);
      return NextResponse.json({ error: costError.message }, { status: 400 });
    }

    const product: OwnerProduct = {
      id: prod.id,
      barcode: prod.barcode,
      name: prod.name,
      category: prod.category,
      size: prod.size,
      description: prod.description || "",
      stockQuantity: Number(prod.stock_quantity),
      advancedQuantity: 0,
      outOfShopQuantity: 0,
      taxedPrice: Number(prod.taxed_price),
      originalPrice,
      minimumPrice,
      imageUrl: prod.image_url || "",
      imageUrls: uploadedUrls,
      variants: variantList,
      isArchived: Boolean(prod.is_archived),
      createdAt: prod.created_at,
      updatedAt: prod.updated_at,
    };

    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create product.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
