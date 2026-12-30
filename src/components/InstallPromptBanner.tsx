"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "elation_pwa_dismissed_at";
const DISMISS_DAYS_MS = 1000 * 60 * 60 * 24 * 7;

export function InstallPromptBanner() {
  const { t } = useI18n();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosBanner, setShowIosBanner] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register service worker so Android Chrome fires `beforeinstallprompt`
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    // Check if already installed as standalone app
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);
    if (isStandalone) return;

    // Check if user recently dismissed the banner
    try {
      const last = Number(localStorage.getItem(DISMISS_KEY) || "0");
      if (last && Date.now() - last < DISMISS_DAYS_MS) {
        return;
      }
    } catch {
      // Ignore storage errors
    }

    const ua = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isMobile = /Android|iPhone|iPad|iPod/i.test(ua);

    if (isIos) {
      const timer = setTimeout(() => setShowIosBanner(true), 800);
      return () => clearTimeout(timer);
    }

    const handleBeforeInstall = (e: Event) => {
      if (!isMobile) return;
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setShowIosBanner(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    setDeferredPrompt(null);
    setShowIosBanner(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
    } else {
      handleDismiss();
    }
  };

  if (dismissed || (!deferredPrompt && !showIosBanner)) {
    return null;
  }

  return (
    <div className="fixed inset-x-3 bottom-20 lg:bottom-5 sm:left-auto sm:right-5 sm:max-w-sm z-[80] bg-neutral-950 text-white border border-gold-400/40 rounded-2xl p-4 shadow-2xl">
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-xl bg-white p-1.5 flex items-center justify-center flex-shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="ELATION"
            className="w-full h-full object-contain"
          />
        </div>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-gold-400">
              {t("pwa.title")}
            </h4>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label={t("common.close")}
              className="p-0.5 text-neutral-400 hover:text-white transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {showIosBanner ? (
            <p className="text-[11px] text-neutral-300 leading-relaxed flex items-start gap-1.5">
              <Share className="w-3.5 h-3.5 text-gold-400 flex-shrink-0 mt-0.5" />
              <span>{t("pwa.iosDesc")}</span>
            </p>
          ) : (
            <>
              <p className="text-[11px] text-neutral-300 leading-relaxed">
                {t("pwa.androidDesc")}
              </p>
              <div className="flex items-center gap-2 pt-1.5">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="px-3 py-1.5 rounded-lg bg-gold-400 hover:bg-gold-300 text-black text-[11px] font-bold inline-flex items-center gap-1.5 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t("pwa.installBtn")}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] text-neutral-400 hover:text-white transition"
                >
                  {t("pwa.laterBtn")}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
