import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "./supabase/admin";
import { createSupabaseServerClient } from "./supabase/server";
import type { PublicUser, ShopSettings, UserRole } from "./types";

export async function getSessionUser(): Promise<PublicUser | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, name, email, role, created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) return null;

  return {
    id: profile.id,
    name: profile.name,
    email: profile.email,
    role: profile.role as UserRole,
    createdAt: profile.created_at,
  };
}

export async function getShopSettingsFromDb(): Promise<ShopSettings> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("shop_settings")
    .select("shop_name, currency, tax_rate")
    .eq("id", 1)
    .maybeSingle();

  return {
    shopName: data?.shop_name || "My Clothing Shop",
    currency: data?.currency || "$",
    taxRate: Number(data?.tax_rate ?? 0),
  };
}

export function unauthorizedResponse() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function forbiddenResponse(message = "Owner access required.") {
  return NextResponse.json({ error: message }, { status: 403 });
}
