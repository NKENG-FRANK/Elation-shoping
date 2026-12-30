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
import type { ProductVariant } from "@/lib/types";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();
  if (user.role !== "OWNER") return forbiddenResponse();

  const { id } = await context.params;
  try {
    const body = (await req.json()) as Partial<{
      name: string;
      category: string;
      size: string;
      description: string;
      stockQuantity: number;
      variants: ProductVariant[];
      originalPrice: number;
      minimumPrice: number;
      taxedPrice: number;
      imageUrl: string;
      isArchived: boolean;
    }>;

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("products")
      .select("id, barcode")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    const productPatch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (body.name !== undefined) productPatch.name = body.name.trim();
    if (body.category !== undefined)
      productPatch.category = body.category.trim() || "Clothing";
    if (body.size !== undefined) productPatch.size = body.size.trim();
    if (body.description !== undefined)
      productPatch.description = body.description.trim();
    if (Array.isArray(body.variants)) {
      const cleaned = body.variants.map((v) => ({
        color: String(v.color || "Standard").trim() || "Standard",
        size: String(v.size || "One Size").trim() || "One Size",
        quantity: Math.max(0, Math.floor(Number(v.quantity) || 0)),
      }));
      productPatch.variants = cleaned;
      productPatch.stock_quantity = cleaned.reduce(
        (sum, v) => sum + v.quantity,
        0
      );
      const uniqueSizes = Array.from(
        new Set(cleaned.filter((v) => v.quantity > 0).map((v) => v.size))
      );
      if (uniqueSizes.length > 0) {
        productPatch.size = uniqueSizes.join(", ");
      }
    } else if (body.stockQuantity !== undefined) {
      productPatch.stock_quantity = Math.max(
        0,
        Math.floor(Number(body.stockQuantity) || 0)
      );
    }
    if (body.taxedPrice !== undefined)
      productPatch.taxed_price = Math.max(0, Number(body.taxedPrice) || 0);
    if (body.isArchived !== undefined)
      productPatch.is_archived = Boolean(body.isArchived);
    if (body.imageUrl !== undefined) {
      productPatch.image_url = await uploadProductImageIfDataUrl(
        body.imageUrl,
        existing.barcode
      );
    }

    let { data: updated, error } = await admin
      .from("products")
      .update(productPatch)
      .eq("id", id)
      .select(
        "id, barcode, name, category, size, description, stock_quantity, taxed_price, image_url, image_urls, variants, is_archived, created_at, updated_at"
      )
      .single();

    if (
      error &&
      (error.message?.includes("image_urls") ||
        error.message?.includes("variants"))
    ) {
      const safePatch = { ...productPatch };
      delete safePatch.variants;
      const fallback = await admin
        .from("products")
        .update(safePatch)
        .eq("id", id)
        .select(
          "id, barcode, name, category, size, description, stock_quantity, taxed_price, image_url, is_archived, created_at, updated_at"
        )
        .single();
      updated = fallback.data
        ? { ...fallback.data, image_urls: [], variants: [] }
        : null;
      error = fallback.error;
    }

    if (error || !updated) {
      return NextResponse.json(
        { error: error?.message || "Failed to update product." },
        { status: 400 }
      );
    }

    if (body.originalPrice !== undefined || body.minimumPrice !== undefined) {
      const { data: existingCost } = await admin
        .from("product_costs")
        .select("original_price, minimum_price")
        .eq("product_id", id)
        .maybeSingle();

      await admin.from("product_costs").upsert({
        product_id: id,
        original_price:
          body.originalPrice !== undefined
            ? Math.max(0, Number(body.originalPrice) || 0)
            : Number(existingCost?.original_price ?? 0),
        minimum_price:
          body.minimumPrice !== undefined
            ? Math.max(0, Number(body.minimumPrice) || 0)
            : Number(existingCost?.minimum_price ?? 0),
        updated_at: new Date().toISOString(),
      });
    }

    const { data: finalCost } = await admin
      .from("product_costs")
      .select("original_price, minimum_price")
      .eq("product_id", id)
      .maybeSingle();

    const urls =
      Array.isArray(updated.image_urls) && updated.image_urls.length > 0
        ? (updated.image_urls as string[])
        : updated.image_url
        ? [updated.image_url]
        : [];

    return NextResponse.json({
      product: {
        id: updated.id,
        barcode: updated.barcode,
        name: updated.name,
        category: updated.category,
        size: updated.size,
        description: updated.description || "",
        stockQuantity: Number(updated.stock_quantity),
        advancedQuantity: 0,
        outOfShopQuantity: 0,
        taxedPrice: Number(updated.taxed_price),
        originalPrice: Number(finalCost?.original_price ?? 0),
        minimumPrice: Number(finalCost?.minimum_price ?? 0),
        imageUrl: updated.image_url || urls[0] || "",
        imageUrls: urls,
        variants: Array.isArray((updated as { variants?: unknown }).variants)
          ? ((updated as { variants?: unknown }).variants as ProductVariant[])
          : [],
        isArchived: Boolean(updated.is_archived),
        createdAt: updated.created_at,
        updatedAt: updated.updated_at,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update product.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();
  if (user.role !== "OWNER") return forbiddenResponse();

  const { id } = await context.params;
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("products").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
