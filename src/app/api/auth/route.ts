import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionUser, getShopSettingsFromDb } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function hasOwnerInSupabase(): Promise<boolean> {
  const admin = createSupabaseAdminClient();
  const { count } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "OWNER");
  return (count ?? 0) > 0;
}

async function createRouteSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  const cookieStore = await cookies();
  const pendingCookies: Array<{
    name: string;
    value: string;
    options: CookieOptions;
  }> = [];

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        for (const c of cookiesToSet) {
          pendingCookies.push(c);
          try {
            cookieStore.set(c.name, c.value, c.options);
          } catch {
            // Will also be applied directly to NextResponse below
          }
        }
      },
    },
  });

  const applyCookies = <T,>(res: NextResponse<T>): NextResponse<T> => {
    for (const c of pendingCookies) {
      res.cookies.set(c.name, c.value, c.options);
    }
    return res;
  };

  return { supabase, applyCookies };
}

export async function GET() {
  try {
    const [hasOwner, user, settings] = await Promise.all([
      hasOwnerInSupabase(),
      getSessionUser(),
      getShopSettingsFromDb(),
    ]);
    return NextResponse.json({ hasOwner, user, settings });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load session.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action?: "login" | "setup-owner" | "logout";
      name?: string;
      email?: string;
      password?: string;
    };

    const routeClient = await createRouteSupabaseClient();
    if (!routeClient) {
      return NextResponse.json(
        { error: "Supabase is not configured." },
        { status: 500 }
      );
    }
    const { supabase, applyCookies } = routeClient;

    if (body.action === "logout") {
      await supabase.auth.signOut();
      return applyCookies(NextResponse.json({ ok: true }));
    }

    const email = (body.email || "").trim().toLowerCase();
    const password = body.password || "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const ownerExists = await hasOwnerInSupabase();
    const admin = createSupabaseAdminClient();

    if (!ownerExists) {
      if (password.length < 4) {
        return NextResponse.json(
          { error: "Password must be at least 4 characters." },
          { status: 400 }
        );
      }

      const ownerName = (body.name || "").trim() || "Shop Owner";
      const { data: created, error: createError } =
        await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
        });

      if (createError || !created.user) {
        return NextResponse.json(
          { error: createError?.message || "Failed to create owner account." },
          { status: 400 }
        );
      }

      const { error: profileError } = await admin.from("profiles").insert({
        id: created.user.id,
        name: ownerName,
        email,
        role: "OWNER",
      });

      if (profileError) {
        await admin.auth.admin.deleteUser(created.user.id);
        return NextResponse.json(
          { error: profileError.message },
          { status: 400 }
        );
      }

      const { data: signInData, error: signInError } =
        await supabase.auth.signInWithPassword({
          email,
          password,
        });

      if (signInError || !signInData.user) {
        return NextResponse.json(
          { error: signInError?.message || "Failed to sign in." },
          { status: 400 }
        );
      }

      const settings = await getShopSettingsFromDb();
      return applyCookies(
        NextResponse.json({
          user: {
            id: created.user.id,
            name: ownerName,
            email,
            role: "OWNER" as const,
            createdAt: created.user.created_at,
          },
          settings,
        })
      );
    }

    // Regular login
    const { data: authData, error: authError } =
      await supabase.auth.signInWithPassword({ email, password });

    if (authError || !authData.user) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("id, name, email, role, created_at")
      .eq("id", authData.user.id)
      .maybeSingle();

    if (!profile) {
      await supabase.auth.signOut();
      return applyCookies(
        NextResponse.json(
          { error: "Account profile not found." },
          { status: 403 }
        )
      );
    }

    const settings = await getShopSettingsFromDb();
    return applyCookies(
      NextResponse.json({
        user: {
          id: profile.id,
          name: profile.name,
          email: profile.email,
          role: profile.role,
          createdAt: profile.created_at,
        },
        settings,
      })
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Authentication error.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
