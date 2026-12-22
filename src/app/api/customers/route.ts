import { NextResponse } from "next/server";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { CustomerSummary } from "@/lib/types";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("receipts")
    .select("client_name, client_phone, total_amount, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const map = new Map<string, CustomerSummary>();
  for (const r of data || []) {
    const key = r.client_name.trim().toLowerCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        name: r.client_name,
        phone: r.client_phone || "",
        visits: 1,
        totalSpent: Number(r.total_amount),
        lastVisit: r.created_at,
      });
    } else {
      existing.visits += 1;
      existing.totalSpent += Number(r.total_amount);
      if (!existing.phone && r.client_phone) {
        existing.phone = r.client_phone;
      }
      if (new Date(r.created_at) > new Date(existing.lastVisit)) {
        existing.lastVisit = r.created_at;
      }
    }
  }

  const customers = Array.from(map.values()).sort(
    (a, b) => b.totalSpent - a.totalSpent
  );
  return NextResponse.json({ customers });
}
