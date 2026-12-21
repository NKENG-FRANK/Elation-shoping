import { NextResponse } from "next/server";
import {
  forbiddenResponse,
  getSessionUser,
  getShopSettingsFromDb,
  unauthorizedResponse,
} from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  const settings = await getShopSettingsFromDb();
  return NextResponse.json({ settings });
}

export async function PUT(req: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();
  if (user.role !== "OWNER") return forbiddenResponse();

  try {
    const body = (await req.json()) as {
      shopName?: string;
      currency?: string;
      taxRate?: number;
    };

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("shop_settings")
      .upsert({
        id: 1,
        shop_name: (body.shopName || "").trim() || "My Clothing Shop",
        currency: (body.currency || "").trim() || "$",
        tax_rate: Math.max(0, Number(body.taxRate ?? 0) || 0),
        updated_at: new Date().toISOString(),
      })
      .select("shop_name, currency, tax_rate")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Failed to save settings." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      settings: {
        shopName: data.shop_name,
        currency: data.currency,
        taxRate: Number(data.tax_rate),
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save settings.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE() {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();
  if (user.role !== "OWNER") return forbiddenResponse();

  const admin = createSupabaseAdminClient();

  // Clear operational tables in FK-safe order
  await admin.from("parked_sales").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await admin.from("receipts").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await admin.from("products").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await admin
    .from("shop_settings")
    .update({ next_receipt_number: 1001, updated_at: new Date().toISOString() })
    .eq("id", 1);

  // Delete all employee accounts (keep or sign out current owner)
  const { data: profiles } = await admin
    .from("profiles")
    .select("id")
    .eq("role", "EMPLOYEE");
  for (const p of profiles || []) {
    await admin.auth.admin.deleteUser(p.id);
  }

  const supabase = await createSupabaseServerClient();
  if (supabase) await supabase.auth.signOut();

  return NextResponse.json({ ok: true });
}
