"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { LanguageSwitcher, useI18n } from "@/lib/i18n";
import type { PublicUser, ShopSettings } from "@/lib/types";

interface AuthScreenProps {
  hasOwner: boolean;
  onAuthenticated: (user: PublicUser, settings: ShopSettings) => void;
}

export function AuthScreen({ hasOwner, onAuthenticated }: AuthScreenProps) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: hasOwner ? "login" : "setup-owner",
          name,
          email,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t("auth.signInFailed"));
        return;
      }
      onAuthenticated(data.user, data.settings);
    } catch {
      setError(t("auth.networkError"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-sidebar text-white z-[70] flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-sm bg-neutral-950 border border-neutral-800 rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex justify-end">
          <LanguageSwitcher variant="dark" />
        </div>

        <div className="text-center space-y-2.5">
          <div className="w-20 h-20 rounded-2xl bg-white p-2 mx-auto flex items-center justify-center shadow-md">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="ELATION Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-widest uppercase text-white">
              ELATION <span className="text-gold-400">POS</span>
            </h1>
            <p className="text-xs text-neutral-400 mt-0.5">
              {hasOwner ? t("auth.subtitleLogin") : t("auth.subtitleSetup")}
            </p>
          </div>
        </div>

        {!hasOwner && (
          <div className="rounded-xl bg-gold-400/10 border border-gold-400/25 p-3 text-xs text-gold-200 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-gold-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-semibold text-gold-300">
                {t("auth.welcomeTitle")}
              </div>
              <p className="text-[11px] text-neutral-300 leading-relaxed">
                {t("auth.welcomeDesc")}
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!hasOwner && (
            <div className="space-y-1">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                {t("auth.ownerNameLabel")}
              </label>
              <input
                type="text"
                required={!hasOwner}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("auth.ownerNamePlaceholder")}
                disabled={loading}
                className="w-full px-3.5 py-2.5 text-sm bg-neutral-900 border border-neutral-800 rounded-xl text-white placeholder:text-neutral-600 outline-none focus:border-gold-400 disabled:opacity-60 transition"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-[11px] font-medium uppercase tracking-wider text-neutral-400">
              {t("auth.emailLabel")}
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("auth.emailPlaceholder")}
              disabled={loading}
              className="w-full px-3.5 py-2.5 text-sm bg-neutral-900 border border-neutral-800 rounded-xl text-white placeholder:text-neutral-600 outline-none focus:border-gold-400 disabled:opacity-60 transition"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium uppercase tracking-wider text-neutral-400">
              {t("auth.passwordLabel")}
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={hasOwner ? 1 : 4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                disabled={loading}
                className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-neutral-900 border border-neutral-800 rounded-xl text-white placeholder:text-neutral-600 outline-none focus:border-gold-400 disabled:opacity-60 transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword ? t("auth.hidePassword") : t("auth.showPassword")
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-white transition"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-xs text-red-400 bg-red-950/40 border border-red-900/60 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-gold-400 hover:bg-gold-300 disabled:opacity-70 text-black font-semibold text-sm transition flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {loading
                ? hasOwner
                  ? t("auth.signingIn")
                  : t("auth.creatingAccount")
                : hasOwner
                ? t("auth.signIn")
                : t("auth.createOwner")}
            </span>
          </button>
        </form>

        <div className="text-[11px] text-center text-neutral-500">
          {t("auth.employeeHint")}{" "}
          <span className="text-neutral-300">{t("auth.setupWord")}</span>.
        </div>
      </div>
    </div>
  );
}
