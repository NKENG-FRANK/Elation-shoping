import { createClient } from "@supabase/supabase-js";

export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment."
    );
  }
  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export const PRODUCT_IMAGES_BUCKET = "product-images";

/**
 * Uploads a base64 data URL (from camera capture or file input) into
 * the Supabase Storage `product-images` bucket and returns its public URL.
 * If the value is already an HTTP(S) URL or empty, returns it unchanged.
 */
export async function uploadProductImageIfDataUrl(
  imageUrl: string | undefined,
  barcode: string
): Promise<string> {
  if (!imageUrl) return "";
  if (!imageUrl.startsWith("data:image/")) return imageUrl;

  const match = imageUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return "";

  const mimeType = match[1];
  const base64Data = match[2];
  const ext =
    mimeType === "image/png"
      ? "png"
      : mimeType === "image/webp"
      ? "webp"
      : "jpg";

  const buffer = Buffer.from(base64Data, "base64");
  const filePath = `${barcode.toLowerCase()}-${Date.now()}.${ext}`;
  const admin = createSupabaseAdminClient();

  const { error } = await admin.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(filePath, buffer, {
      contentType: mimeType,
      upsert: true,
    });

  if (error) {
    // Fallback gracefully if storage bucket isn't created yet
    console.warn("Supabase Storage upload failed:", error.message);
    return imageUrl;
  }

  const { data } = admin.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .getPublicUrl(filePath);
  return data.publicUrl;
}
