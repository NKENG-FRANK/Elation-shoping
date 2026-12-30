"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  BarChart3,
  BookmarkCheck,
  Clock,
  Eye,
  EyeOff,
  History,
  Loader2,
  LogOut,
  Menu,
  Package,
  PackageOpen,
  Phone,
  Plus,
  ReceiptText,
  RotateCcw,
  ScanBarcode,
  Search,
  Settings,
  ShoppingCart,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AuthScreen } from "@/components/AuthScreen";
import { BarcodeCanvas } from "@/components/BarcodeCanvas";
import { BarcodeScannerModal } from "@/components/BarcodeScannerModal";
import { InstallPromptBanner } from "@/components/InstallPromptBanner";
import { ParkedSalesModal } from "@/components/ParkedSalesModal";
import { ProductDetailModal } from "@/components/ProductDetailModal";
import { QuickHoldModal } from "@/components/QuickHoldModal";
import { ReceiptModal } from "@/components/ReceiptModal";
import { InventoryView } from "@/components/views/InventoryView";
import { ReportingView } from "@/components/views/ReportingView";
import { SalesHistoryView } from "@/components/views/SalesHistoryView";
import { StockHoldsView } from "@/components/views/StockHoldsView";
import { I18nProvider, LanguageSwitcher, useI18n } from "@/lib/i18n";
import { searchProducts } from "@/lib/search";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  isOwnerProduct,
  type CartItem,
  type CustomerSummary,
  type EmployeeReceiptItem,
  type HoldType,
  type OwnerProduct,
  type OwnerReceiptItem,
  type ParkedSale,
  type ProductVariant,
  type ProductView,
  type PublicUser,
  type Receipt,
  type ShopSettings,
  type StockHold,
} from "@/lib/types";

type ActiveView =
  | "reporting"
  | "catalog"
  | "history"
  | "advanced"
  | "out-of-shop"
  | "inventory"
  | "customers"
  | "setup";

export function ShopPosApp() {
  return (
    <I18nProvider>
      <ShopPosShell />
      <InstallPromptBanner />
    </I18nProvider>
  );
}

function ShopPosShell() {
  const { locale, t } = useI18n();
  const [booting, setBooting] = useState(true);
  const [hasOwner, setHasOwner] = useState(false);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [settings, setSettings] = useState<ShopSettings>({
    shopName: "My Clothing Shop",
    currency: "$",
    taxRate: 0,
  });

  const [view, setView] = useState<ActiveView>("catalog");
  const [products, setProducts] = useState<ProductView[]>([]);
  const [receipts, setReceipts] = useState<
    Array<Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem>>
  >([]);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [parkedSales, setParkedSales] = useState<ParkedSale[]>([]);
  const [holds, setHolds] = useState<StockHold[]>([]);
  const [employees, setEmployees] = useState<PublicUser[]>([]);

  // Cart state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [discount, setDiscount] = useState("0");
  const [promo, setPromo] = useState("0");
  const [checkingOut, setCheckingOut] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [parkingSale, setParkingSale] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [resettingData, setResettingData] = useState(false);
  const [creatingEmployee, setCreatingEmployee] = useState(false);
  const [busyEmployeeId, setBusyEmployeeId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [showEmpPassword, setShowEmpPassword] = useState(false);

  // Search & UI overlays
  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [parkedOpen, setParkedOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<
    Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem> | null
  >(null);
  const [detailProduct, setDetailProduct] = useState<ProductView | null>(null);
  const [quickHoldTarget, setQuickHoldTarget] = useState<{
    product: ProductView;
    holdType: HoldType;
  } | null>(null);

  // Setup form state
  const [setupShopName, setSetupShopName] = useState("My Clothing Shop");
  const [setupCurrency, setSetupCurrency] = useState("$");
  const [setupTaxRate, setSetupTaxRate] = useState("0");
  const [empName, setEmpName] = useState("");
  const [empEmail, setEmpEmail] = useState("");
  const [empPassword, setEmpPassword] = useState("");

  // Toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const isOwner = user?.role === "OWNER";

  const fmtMoney = useCallback(
    (amount: number) => `${settings.currency || "$"}${Number(amount || 0).toFixed(2)}`,
    [settings.currency]
  );

  const loadWorkspaceData = useCallback(
    async (currentUser: PublicUser, options?: { silent?: boolean }) => {
      if (!options?.silent) setWorkspaceLoading(true);
      try {
        const ownerMode = currentUser.role === "OWNER";
        const prodUrl = ownerMode
          ? "/api/products?includeArchived=true"
          : "/api/products";

        const [prodRes, rcpRes, custRes, parkRes, holdsRes, setRes, empRes] =
          await Promise.all([
            fetch(prodUrl, { cache: "no-store" }),
            fetch("/api/receipts", { cache: "no-store" }),
            fetch("/api/customers", { cache: "no-store" }),
            fetch("/api/parked", { cache: "no-store" }),
            fetch("/api/holds", { cache: "no-store" }),
            fetch("/api/settings", { cache: "no-store" }),
            ownerMode
              ? fetch("/api/employees", { cache: "no-store" })
              : Promise.resolve(null),
          ]);

        if (prodRes.ok) {
          const data = await prodRes.json();
          setProducts(data.products || []);
        }
        if (rcpRes.ok) {
          const data = await rcpRes.json();
          setReceipts(data.receipts || []);
        }
        if (custRes.ok) {
          const data = await custRes.json();
          setCustomers(data.customers || []);
        }
        if (parkRes.ok) {
          const data = await parkRes.json();
          setParkedSales(data.parkedSales || []);
        }
        if (holdsRes.ok) {
          const data = await holdsRes.json();
          setHolds(data.holds || []);
        }
        if (setRes.ok) {
          const data = await setRes.json();
          if (data.settings) {
            setSettings(data.settings);
            setSetupShopName(data.settings.shopName);
            setSetupCurrency(data.settings.currency);
            setSetupTaxRate(String(data.settings.taxRate));
          }
        }
        if (empRes && empRes.ok) {
          const data = await empRes.json();
          setEmployees(data.employees || []);
        }
      } finally {
        if (!options?.silent) setWorkspaceLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    async function bootstrap() {
      try {
        const res = await fetch("/api/auth");
        if (res.ok) {
          const data = await res.json();
          setHasOwner(Boolean(data.hasOwner));
          if (data.settings) {
            setSettings(data.settings);
            setSetupShopName(data.settings.shopName);
            setSetupCurrency(data.settings.currency);
            setSetupTaxRate(String(data.settings.taxRate));
          }
          if (data.user) {
            setUser(data.user);
            await loadWorkspaceData(data.user);
          }
        }
      } finally {
        setBooting(false);
      }
    }
    void bootstrap();
  }, [loadWorkspaceData]);

  // Live DOM sync: Supabase Realtime + tab focus + background polling
  useEffect(() => {
    if (!user) return;
    const currentUser = user;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerSilentRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void loadWorkspaceData(currentUser, { silent: true });
      }, 350);
    };

    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      ? supabase
          .channel("elation-pos-live-sync")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "products" },
            triggerSilentRefresh
          )
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "receipts" },
            triggerSilentRefresh
          )
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "parked_sales" },
            triggerSilentRefresh
          )
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "shop_settings" },
            triggerSilentRefresh
          )
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "profiles" },
            triggerSilentRefresh
          )
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "stock_holds" },
            triggerSilentRefresh
          )
          .subscribe()
      : null;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        triggerSilentRefresh();
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    const pollInterval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadWorkspaceData(currentUser, { silent: true });
      }
    }, 15000);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      clearInterval(pollInterval);
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [user, loadWorkspaceData]);

  const handleAuthenticated = async (
    authedUser: PublicUser,
    authedSettings: ShopSettings
  ) => {
    setHasOwner(true);
    setUser(authedUser);
    setSettings(authedSettings);
    setSetupShopName(authedSettings.shopName);
    setSetupCurrency(authedSettings.currency);
    setSetupTaxRate(String(authedSettings.taxRate));
    setView("catalog");
    await loadWorkspaceData(authedUser);
    showToast(`${t("toast.signedInAs")} ${authedUser.name} (${authedUser.role})`);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
      setUser(null);
      setProducts([]);
      setReceipts([]);
      setCart([]);
      setSidebarOpen(false);
      setCartOpen(false);
      showToast(t("toast.signedOut"));
    } finally {
      setSigningOut(false);
    }
  };

  const switchView = (nextView: ActiveView) => {
    if (!isOwner && ["reporting", "inventory", "setup"].includes(nextView)) {
      showToast(t("toast.ownerRestricted"));
      return;
    }
    setView(nextView);
    setSidebarOpen(false);
  };

  const catalogProducts = useMemo(() => {
    const active = products.filter((p) => !p.isArchived);
    return searchProducts(active, searchQuery);
  }, [products, searchQuery]);

  const addToCart = useCallback(
    (prod: ProductView, chosenVariant?: ProductVariant) => {
      const available =
        prod.stockQuantity - prod.advancedQuantity - prod.outOfShopQuantity;
      if (available <= 0) {
        showToast(t("toast.outOfStock"));
        return;
      }
      const fallbackVariant =
        chosenVariant ??
        (prod.variants || []).find((v) => v.quantity > 0) ??
        undefined;
      const variantColor = fallbackVariant?.color;
      const variantSize = fallbackVariant?.size ?? prod.size;

      setCart((prev) => {
        const existing = prev.find(
          (i) =>
            i.productId === prod.id &&
            (i.color || "") === (variantColor || "") &&
            i.size === variantSize
        );
        if (existing) {
          const totalInCartForProd = prev
            .filter((i) => i.productId === prod.id)
            .reduce((s, i) => s + i.quantity, 0);
          if (totalInCartForProd >= available) {
            showToast(t("toast.onlyInStock", { count: available }));
            return prev;
          }
          return prev.map((i) =>
            i.productId === prod.id &&
            (i.color || "") === (variantColor || "") &&
            i.size === variantSize
              ? { ...i, quantity: i.quantity + 1 }
              : i
          );
        }
        return [
          ...prev,
          {
            productId: prod.id,
            barcode: prod.barcode,
            name: prod.name,
            category: prod.category,
            size: variantSize,
            color: variantColor,
            imageUrl: prod.imageUrl,
            stockQuantity: available,
            quantity: 1,
            soldPrice: prod.taxedPrice,
            taxedPrice: prod.taxedPrice,
            minimumPrice: isOwnerProduct(prod) ? prod.minimumPrice : undefined,
          },
        ];
      });
    },
    [showToast, t]
  );

  const handleBarcodeDetected = useCallback(
    (code: string) => {
      const normalized = code.trim().toLowerCase();
      const found = products.find(
        (p) => !p.isArchived && p.barcode.toLowerCase() === normalized
      );
      if (!found) {
        showToast(t("toast.barcodeNotFound", { code }));
        return;
      }
      addToCart(found);
      setScanOpen(false);
      showToast(`${t("toast.added")} ${found.name}`);
    },
    [products, addToCart, showToast, t]
  );

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) => {
      const item = prev.find((i) => i.productId === productId);
      if (!item) return prev;
      const next = item.quantity + delta;
      if (next <= 0) return prev.filter((i) => i.productId !== productId);
      const prod = products.find((p) => p.id === productId);
      const maxStock = prod
        ? prod.stockQuantity - prod.advancedQuantity - prod.outOfShopQuantity
        : item.stockQuantity;
      if (next > maxStock) {
        showToast(t("toast.onlyInStock", { count: maxStock }));
        return prev;
      }
      return prev.map((i) =>
        i.productId === productId ? { ...i, quantity: next } : i
      );
    });
  };

  const updateCartPrice = (productId: string, val: string) => {
    const parsed = parseFloat(val);
    const soldPrice = Number.isNaN(parsed) || parsed < 0 ? 0 : parsed;
    setCart((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, soldPrice } : i))
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  };

  const cartSummary = useMemo(() => {
    const subtotal = cart.reduce((s, i) => s + i.soldPrice * i.quantity, 0);
    const totalQty = cart.reduce((s, i) => s + i.quantity, 0);
    const discountNum = Math.max(0, parseFloat(discount) || 0);
    const promoNum = Math.max(0, parseFloat(promo) || 0);
    const afterDiscounts = Math.max(0, subtotal - discountNum - promoNum);
    const taxAmount = afterDiscounts * (Number(settings.taxRate || 0) / 100);
    const grandTotal = afterDiscounts + taxAmount;
    return { subtotal, totalQty, discountNum, promoNum, taxAmount, grandTotal };
  }, [cart, discount, promo, settings.taxRate]);

  const handleFinalizeSale = async () => {
    if (cart.length === 0 || !user) return;
    if (!clientName.trim() || !clientPhone.trim()) {
      showToast(t("toast.clientPhoneRequired"));
      return;
    }
    setCheckingOut(true);
    try {
      const res = await fetch("/api/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          discount: cartSummary.discountNum,
          promo: cartSummary.promoNum,
          items: cart.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            soldPrice: i.soldPrice,
            color: i.color,
            size: i.size,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || t("toast.checkoutFailed"));
        return;
      }
      setCart([]);
      setClientName("");
      setClientPhone("");
      setDiscount("0");
      setPromo("0");
      setCartOpen(false);
      await loadWorkspaceData(user);
      setActiveReceipt(data.receipt);
      showToast(
        t("toast.receiptCreated", { num: data.receipt.receiptNumber })
      );
    } finally {
      setCheckingOut(false);
    }
  };

  const handleParkSale = async () => {
    if (cart.length === 0 || !user) {
      showToast(t("toast.nothingToPark"));
      return;
    }
    setParkingSale(true);
    try {
      const res = await fetch("/api/parked", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName: clientName.trim() || "Draft Client",
          discount: cartSummary.discountNum,
          promo: cartSummary.promoNum,
          items: cart,
        }),
      });
      if (res.ok) {
        setCart([]);
        setClientName("");
        setDiscount("0");
        setPromo("0");
        await loadWorkspaceData(user);
        showToast(t("toast.saleParked"));
      }
    } finally {
      setParkingSale(false);
    }
  };

  const handleRestoreParked = async (id: string) => {
    if (!user) return;
    const res = await fetch(`/api/parked?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const data = await res.json();
      const restored = data.parkedSale as ParkedSale;
      setCart(restored.items);
      setClientName(restored.clientName);
      setDiscount(String(restored.discount || 0));
      setPromo(String(restored.promo || 0));
      setParkedOpen(false);
      setView("catalog");
      await loadWorkspaceData(user);
      showToast(t("toast.saleRestored"));
    }
  };

  const handleSaveSettings = async () => {
    if (!user) return;
    setSavingSettings(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopName: setupShopName,
          currency: setupCurrency,
          taxRate: parseFloat(setupTaxRate) || 0,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSettings(data.settings);
        showToast(t("toast.settingsSaved"));
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetAllData = async () => {
    const confirmed = window.confirm(t("setup.resetConfirm"));
    if (!confirmed) return;
    setResettingData(true);
    try {
      const res = await fetch("/api/settings", { method: "DELETE" });
      if (res.ok) {
        setUser(null);
        setHasOwner(false);
        setProducts([]);
        setReceipts([]);
        setCustomers([]);
        setParkedSales([]);
        setEmployees([]);
        setCart([]);
        showToast(t("toast.allDataCleared"));
      }
    } finally {
      setResettingData(false);
    }
  };

  const handleCreateEmployee = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setCreatingEmployee(true);
    try {
      const res = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: empName,
          email: empEmail,
          password: empPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || t("toast.empFailed"));
        return;
      }
      setEmpName("");
      setEmpEmail("");
      setEmpPassword("");
      setShowEmpPassword(false);
      await loadWorkspaceData(user);
      showToast(`${t("toast.empCreated")} ${data.employee.name}.`);
    } finally {
      setCreatingEmployee(false);
    }
  };

  const handleDeleteEmployee = async (id: string) => {
    if (!user) return;
    setBusyEmployeeId(id);
    try {
      const res = await fetch(`/api/employees?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await loadWorkspaceData(user);
        showToast(t("toast.empRemoved"));
      }
    } finally {
      setBusyEmployeeId(null);
    }
  };

  const handleCancelSale = async (
    receipt: Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem>
  ) => {
    if (!user || !isOwner) return;
    const res = await fetch(
      `/api/receipts?id=${encodeURIComponent(receipt.id)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || "Failed to cancel sale.");
      return;
    }
    await loadWorkspaceData(user);
    showToast(t("toast.saleCancelled"));
  };

  const viewTitles: Record<ActiveView, string> = {
    reporting: t("title.reporting"),
    catalog: t("title.catalog"),
    history: t("title.history"),
    advanced: t("title.advanced"),
    "out-of-shop": t("title.outOfShop"),
    inventory: t("title.inventory"),
    customers: t("title.customers"),
    setup: t("title.setup"),
  };

  if (booting) {
    return (
      <div className="h-[100dvh] w-full bg-sidebar text-white flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-white p-2 mx-auto flex items-center justify-center shadow-lg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="ELATION Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="flex items-center justify-center gap-2 text-xs text-neutral-400 tracking-wider uppercase">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-gold-400" />
            <span>{t("common.loading")}</span>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen hasOwner={hasOwner} onAuthenticated={handleAuthenticated} />
    );
  }

  const navItemClass = (active: boolean) =>
    `flex items-center gap-3 px-3 py-2.5 rounded-lg transition text-left w-full ${
      active
        ? "text-gold-400 bg-white/10 border-l-2 border-gold-400 font-medium"
        : "text-neutral-300 hover:text-white hover:bg-white/5"
    }`;

  const activeCatalogCount = products.filter((p) => !p.isArchived).length;

  return (
    <div className="app-shell flex w-full flex-col lg:flex-row overflow-hidden relative bg-workspace">
      {(sidebarOpen || cartOpen) && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-[1px] z-30 lg:hidden"
          onClick={() => {
            setSidebarOpen(false);
            setCartOpen(false);
          }}
        />
      )}

      {/* MOBILE & TABLET TOP HEADER (< 1024px) */}
      <header className="lg:hidden bg-sidebar text-white border-b border-neutral-800 safe-top flex-shrink-0 z-20">
        <div className="h-14 px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="w-10 h-10 -ml-2 rounded-lg text-neutral-200 hover:bg-white/10 active:bg-white/20 flex items-center justify-center flex-shrink-0 transition"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="w-8 h-8 rounded-lg bg-white p-1 flex items-center justify-center flex-shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="ELATION"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight truncate">
                {viewTitles[view]}
              </div>
              <div
                className={`text-[10px] uppercase tracking-wider font-medium ${
                  isOwner ? "text-gold-400" : "text-neutral-400"
                }`}
              >
                {isOwner ? t("role.ownerMode") : t("role.employeeMode")}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <LanguageSwitcher variant="dark" />
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="h-9 px-2.5 rounded-lg bg-gold-400/15 border border-gold-400/30 text-gold-300 hover:bg-gold-400/25 text-xs font-semibold flex items-center gap-1.5 flex-shrink-0 transition"
              aria-label={t("cart.currentReceipt")}
            >
              <ReceiptText className="w-4 h-4" />
              <span>{cartSummary.totalQty}</span>
            </button>
          </div>
        </div>
      </header>

      {/* PANE 1: LEFT DARK SIDEBAR */}
      <aside
        className={`bg-sidebar text-white fixed inset-y-0 left-0 w-72 max-w-[82vw] ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0 lg:static lg:w-60 flex-shrink-0 flex flex-col justify-between border-r border-neutral-800 z-40 transition-transform duration-200 ease-out safe-top`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          <div className="px-4 py-4 flex items-center justify-between border-b border-neutral-800/80">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white p-1.5 flex items-center justify-center flex-shrink-0 shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt="ELATION Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <h1 className="text-sm font-bold tracking-widest uppercase leading-tight text-white">
                  ELATION
                </h1>
                <span className="text-[10px] tracking-wider uppercase text-gold-400 font-medium">
                  {t("nav.posInventory")}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden w-10 h-10 -mr-2 rounded-lg text-neutral-300 hover:bg-neutral-800 flex items-center justify-center"
              aria-label={t("common.close")}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex flex-col gap-1 px-3 py-4 overflow-y-auto scroll-touch sidebar-scroll flex-1 text-sm">
            {isOwner && (
              <button
                type="button"
                onClick={() => switchView("reporting")}
                className={navItemClass(view === "reporting")}
              >
                <BarChart3 className="w-4 h-4 opacity-80" />
                <span>{t("nav.reporting")}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => switchView("catalog")}
              className={navItemClass(view === "catalog")}
            >
              <ShoppingCart className="w-4 h-4 opacity-80" />
              <span>{t("nav.catalog")}</span>
            </button>

            <button
              type="button"
              onClick={() => switchView("history")}
              className={navItemClass(view === "history")}
            >
              <History className="w-4 h-4 opacity-80" />
              <span>{t("nav.history")}</span>
            </button>

            <button
              type="button"
              onClick={() => switchView("advanced")}
              className={navItemClass(view === "advanced")}
            >
              <BookmarkCheck className="w-4 h-4 opacity-80" />
              <span>{t("nav.advanced")}</span>
            </button>

            <button
              type="button"
              onClick={() => switchView("out-of-shop")}
              className={navItemClass(view === "out-of-shop")}
            >
              <PackageOpen className="w-4 h-4 opacity-80" />
              <span>{t("nav.outOfShop")}</span>
            </button>

            {isOwner && (
              <button
                type="button"
                onClick={() => switchView("inventory")}
                className={navItemClass(view === "inventory")}
              >
                <Package className="w-4 h-4 opacity-80" />
                <span>{t("nav.inventory")}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => switchView("customers")}
              className={navItemClass(view === "customers")}
            >
              <Users className="w-4 h-4 opacity-80" />
              <span>{t("nav.customers")}</span>
            </button>

            {isOwner && (
              <button
                type="button"
                onClick={() => switchView("setup")}
                className={navItemClass(view === "setup")}
              >
                <Settings className="w-4 h-4 opacity-80" />
                <span>{t("nav.setup")}</span>
              </button>
            )}
          </nav>
        </div>

        <div className="p-3 border-t border-neutral-800/80 bg-black/50 safe-bottom space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <LanguageSwitcher variant="dark" />
          </div>

          <div className="flex items-center gap-2.5 px-2 py-1">
            <div className="w-8 h-8 rounded-full bg-gold-400 text-black font-bold text-xs flex items-center justify-center flex-shrink-0">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">
                {user.name}
              </div>
              <div
                className={`text-[10px] uppercase tracking-wider font-medium ${
                  isOwner ? "text-gold-400" : "text-neutral-400"
                }`}
              >
                {isOwner ? t("role.ownerMode") : t("role.employeeMode")}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            className="w-full py-2 px-3 rounded-lg bg-neutral-900 border border-neutral-700 hover:border-gold-400/60 hover:text-gold-300 disabled:opacity-60 text-xs font-medium text-white flex items-center justify-center gap-2 transition"
          >
            {signingOut ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogOut className="w-3.5 h-3.5" />
            )}
            <span>{signingOut ? t("nav.signingOut") : t("nav.signOut")}</span>
          </button>
        </div>
      </aside>

      {/* PANE 2: CENTER WORKSPACE */}
      <main className="flex-1 bg-workspace overflow-y-auto scroll-touch p-4 sm:p-5 lg:p-6 pb-24 lg:pb-6 min-w-0">
        {view === "catalog" && (
          <section className="space-y-5">
            <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-neutral-900">
                {t("catalog.title")}
              </h2>
              <span className="text-xs font-medium text-neutral-500">
                {catalogProducts.length}{" "}
                {catalogProducts.length === 1
                  ? t("catalog.availableSingular")
                  : t("catalog.availablePlural")}
              </span>
            </header>

            <div className="flex items-stretch bg-white border border-neutral-200 rounded-xl overflow-hidden shadow-sm focus-within:border-neutral-400 transition">
              <div className="pl-4 flex items-center text-neutral-400">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("catalog.searchPlaceholder")}
                className="flex-1 px-3 py-3 text-sm bg-transparent outline-none text-neutral-900 placeholder:text-neutral-400"
              />
              <button
                type="button"
                onClick={() => setScanOpen(true)}
                title={t("scan.title")}
                className="px-3.5 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50 border-l border-neutral-200 flex items-center gap-1.5 text-xs font-medium transition"
              >
                <ScanBarcode className="w-4 h-4" />
                <span className="hidden sm:inline">{t("common.scan")}</span>
              </button>
              <button
                type="button"
                onClick={() => setSearchQuery((q) => q.trim())}
                className="px-5 py-3 text-xs font-semibold tracking-wider uppercase border-l border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-900 transition"
              >
                {t("common.search")}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-3.5">
              {workspaceLoading && products.length === 0 ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-neutral-200 rounded-xl overflow-hidden animate-pulse"
                  >
                    <div className="aspect-square w-full bg-neutral-200/70" />
                    <div className="p-2.5 space-y-2">
                      <div className="h-3 bg-neutral-200 rounded w-3/4" />
                      <div className="h-2.5 bg-neutral-100 rounded w-1/2" />
                      <div className="h-3 bg-neutral-200 rounded w-1/3" />
                    </div>
                  </div>
                ))
              ) : activeCatalogCount === 0 ? (
                <div className="col-span-full bg-white border border-dashed border-neutral-300 rounded-2xl p-8 sm:p-10 text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-gold-50 border border-gold-200 mx-auto flex items-center justify-center text-gold-600">
                    <Package className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-neutral-900">
                      {t("catalog.emptyTitle")}
                    </h3>
                    <p className="text-xs text-neutral-500 max-w-md mx-auto leading-relaxed">
                      {isOwner
                        ? t("catalog.emptyOwnerDesc")
                        : t("catalog.emptyEmployeeDesc")}
                    </p>
                  </div>
                  {isOwner && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-lg mx-auto text-left text-[11px] pt-1">
                      <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                        <div className="font-semibold text-neutral-900">
                          {t("catalog.step1Title")}
                        </div>
                        <div className="text-neutral-500 mt-0.5">
                          {t("catalog.step1Desc")}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                        <div className="font-semibold text-neutral-900">
                          {t("catalog.step2Title")}
                        </div>
                        <div className="text-neutral-500 mt-0.5">
                          {t("catalog.step2Desc")}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                        <div className="font-semibold text-neutral-900">
                          {t("catalog.step3Title")}
                        </div>
                        <div className="text-neutral-500 mt-0.5">
                          {t("catalog.step3Desc")}
                        </div>
                      </div>
                    </div>
                  )}
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => switchView("inventory")}
                      className="mt-2 px-4 py-2.5 rounded-lg bg-black text-white text-xs font-medium hover:bg-neutral-800 transition"
                    >
                      {t("catalog.goToInventory")}
                    </button>
                  )}
                </div>
              ) : catalogProducts.length === 0 ? (
                <div className="col-span-full bg-white border border-neutral-200 rounded-xl p-8 text-center text-sm text-neutral-500">
                  {t("catalog.noMatch")} &quot;{searchQuery}&quot;.
                </div>
              ) : (
                catalogProducts.map((p) => {
                  const available =
                    p.stockQuantity - p.advancedQuantity - p.outOfShopQuantity;
                  const outOfStock = available <= 0;
                  return (
                    <div
                      key={p.id}
                      className={`group bg-white border border-neutral-200 rounded-xl overflow-hidden text-left hover:border-neutral-400 transition flex flex-col ${
                        outOfStock ? "opacity-70" : ""
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setDetailProduct(p)}
                        className="aspect-square w-full bg-neutral-100 overflow-hidden relative block text-left focus:outline-none"
                        title={t("catalog.viewDetails")}
                      >
                        {p.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-neutral-400 text-xs font-medium">
                            {p.size}
                          </div>
                        )}
                        <span
                          className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            outOfStock
                              ? "bg-red-600 text-white"
                              : "bg-white/95 text-neutral-800 shadow-sm"
                          }`}
                        >
                          {outOfStock
                            ? t("common.out")
                            : `${t("common.qty")}: ${available}`}
                        </span>
                        {p.imageUrls && p.imageUrls.length > 1 && (
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-black/65 text-white text-[9px] font-semibold">
                            1/{p.imageUrls.length}
                          </span>
                        )}
                        {(p.advancedQuantity > 0 || p.outOfShopQuantity > 0) && (
                          <div className="absolute bottom-1.5 left-1.5 right-1.5 flex flex-wrap gap-1">
                            {p.advancedQuantity > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/95 text-white text-[9px] font-semibold shadow-sm">
                                {t("inv.advancedSignal", {
                                  count: p.advancedQuantity,
                                })}
                              </span>
                            )}
                            {p.outOfShopQuantity > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-600/95 text-white text-[9px] font-semibold shadow-sm">
                                {t("inv.outOfShopSignal", {
                                  count: p.outOfShopQuantity,
                                })}
                              </span>
                            )}
                          </div>
                        )}
                      </button>

                      <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => setDetailProduct(p)}
                            className="text-xs font-semibold text-neutral-900 truncate block w-full text-left hover:underline"
                          >
                            {p.name}
                          </button>
                          <div className="flex items-center justify-between gap-1 text-[10px] text-neutral-500">
                            <span className="truncate">{p.category}</span>
                            <span className="text-xs font-bold text-neutral-900">
                              {fmtMoney(p.taxedPrice)}
                            </span>
                          </div>
                          {p.variants && p.variants.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {p.variants
                                .filter((v) => v.quantity > 0)
                                .slice(0, 4)
                                .map((v, idx) => (
                                  <span
                                    key={idx}
                                    className="px-1.5 py-0.5 rounded bg-neutral-100 border border-neutral-200 text-[9px] font-medium text-neutral-700"
                                  >
                                    {v.color}·{v.size} ({v.quantity})
                                  </span>
                                ))}
                            </div>
                          )}
                          <div className="pt-1 flex justify-center bg-neutral-50 rounded-md p-1 border border-neutral-100">
                            <BarcodeCanvas
                              value={p.barcode}
                              height={5}
                              scale={1.2}
                              showText={true}
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <button
                            type="button"
                            disabled={outOfStock}
                            onClick={() => addToCart(p)}
                            className="w-full py-2 px-2.5 rounded-lg bg-black hover:bg-neutral-800 active:bg-neutral-700 disabled:bg-neutral-200 disabled:text-neutral-400 disabled:cursor-not-allowed text-gold-400 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>
                              {outOfStock
                                ? t("cart.unavailable")
                                : t("cart.addToCart")}
                            </span>
                          </button>

                          <div className="grid grid-cols-2 gap-1">
                            <button
                              type="button"
                              disabled={outOfStock}
                              onClick={() =>
                                setQuickHoldTarget({
                                  product: p,
                                  holdType: "ADVANCED",
                                })
                              }
                              className="py-1.5 px-1.5 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-40 text-amber-900 text-[10px] font-semibold truncate transition"
                            >
                              {t("catalog.advanceBtn")}
                            </button>
                            <button
                              type="button"
                              disabled={outOfStock}
                              onClick={() =>
                                setQuickHoldTarget({
                                  product: p,
                                  holdType: "OUT_OF_SHOP",
                                })
                              }
                              className="py-1.5 px-1.5 rounded-md border border-rose-300 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-900 text-[10px] font-semibold truncate transition"
                            >
                              {t("catalog.outOfShopBtn")}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {view === "history" && (
          <SalesHistoryView
            currency={settings.currency}
            isOwner={isOwner}
            receipts={receipts}
            onViewReceipt={(r) => setActiveReceipt(r)}
            onCancelSale={handleCancelSale}
          />
        )}

        {view === "advanced" && (
          <StockHoldsView
            holdType="ADVANCED"
            currency={settings.currency}
            products={products}
            holds={holds}
            onRefresh={() => loadWorkspaceData(user)}
            onReceiptCreated={(r) => setActiveReceipt(r)}
            onToast={showToast}
          />
        )}

        {view === "out-of-shop" && (
          <StockHoldsView
            holdType="OUT_OF_SHOP"
            currency={settings.currency}
            products={products}
            holds={holds}
            onRefresh={() => loadWorkspaceData(user)}
            onReceiptCreated={(r) => setActiveReceipt(r)}
            onToast={showToast}
          />
        )}

        {view === "reporting" && isOwner && (
          <ReportingView
            currency={settings.currency}
            receipts={receipts}
            refreshKey={`${receipts.length}-${receipts[0]?.id ?? ""}`}
            onViewReceipt={(r) => setActiveReceipt(r)}
          />
        )}

        {view === "inventory" && isOwner && (
          <InventoryView
            products={products as OwnerProduct[]}
            shopName={settings.shopName}
            currency={settings.currency}
            onRefresh={() => loadWorkspaceData(user)}
            onToast={showToast}
          />
        )}

        {view === "customers" && (
          <section className="space-y-5">
            <header>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-900">
                {t("cust.title")}
              </h2>
              <p className="text-sm text-neutral-500 mt-1">
                {t("cust.subtitle")}
              </p>
            </header>
            <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
              {customers.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <div className="w-11 h-11 rounded-full bg-neutral-100 mx-auto flex items-center justify-center text-neutral-500">
                    <Users className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-neutral-900">
                      {t("cust.emptyTitle")}
                    </h3>
                    <p className="text-xs text-neutral-500 max-w-md mx-auto leading-relaxed">
                      {t("cust.emptyDesc")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchView("catalog")}
                    className="px-4 py-2 rounded-lg bg-black text-white text-xs font-medium hover:bg-neutral-800 transition"
                  >
                    {t("cust.openCounter")}
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-neutral-50 border-b border-neutral-200 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        <th className="py-3 px-4">{t("cust.colName")}</th>
                        <th className="py-3 px-4">{t("cust.colPhone")}</th>
                        <th className="py-3 px-4 text-center">
                          {t("cust.colReceipts")}
                        </th>
                        <th className="py-3 px-4">
                          {t("cust.colLastPurchase")}
                        </th>
                        <th className="py-3 px-4 text-right">
                          {t("cust.colTotalSpent")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {customers.map((c) => (
                        <tr key={c.name}>
                          <td className="py-3 px-4 font-semibold text-neutral-900">
                            {c.name}
                          </td>
                          <td className="py-3 px-4 font-mono text-neutral-600">
                            {c.phone || "—"}
                          </td>
                          <td className="py-3 px-4 text-center text-neutral-600">
                            {c.visits}
                          </td>
                          <td className="py-3 px-4 text-neutral-600">
                            {new Date(c.lastVisit).toLocaleDateString(
                              locale === "fr" ? "fr-FR" : "en-US"
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-neutral-900">
                            {fmtMoney(c.totalSpent)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {view === "setup" && isOwner && (
          <section className="space-y-5">
            <header>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-900">
                {t("setup.title")}
              </h2>
              <p className="text-sm text-neutral-500 mt-1">
                {t("setup.subtitle")}
              </p>
            </header>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                <h3 className="text-sm font-semibold text-neutral-900 border-b border-neutral-100 pb-2">
                  {t("setup.generalTitle")}
                </h3>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    {t("setup.shopName")}
                  </label>
                  <input
                    type="text"
                    value={setupShopName}
                    onChange={(e) => setSetupShopName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      {t("setup.currency")}
                    </label>
                    <input
                      type="text"
                      value={setupCurrency}
                      onChange={(e) => setSetupCurrency(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      {t("setup.taxRate")}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={setupTaxRate}
                      onChange={(e) => setSetupTaxRate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-neutral-100">
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={handleSaveSettings}
                    className="px-4 py-2 rounded-lg bg-black hover:bg-neutral-800 disabled:opacity-60 text-white text-sm font-medium transition flex items-center gap-2"
                  >
                    {savingSettings && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>
                      {savingSettings
                        ? t("setup.savingBtn")
                        : t("setup.saveBtn")}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={resettingData}
                    onClick={handleResetAllData}
                    className="px-4 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-60 text-xs font-medium transition flex items-center gap-1.5"
                  >
                    {resettingData && (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    )}
                    <span>
                      {resettingData
                        ? t("setup.resettingBtn")
                        : t("setup.resetBtn")}
                    </span>
                  </button>
                </div>
              </div>

              <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-900">
                    {t("setup.employeesTitle")}
                  </h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {t("setup.employeesDesc")}
                  </p>
                </div>
                <form
                  onSubmit={handleCreateEmployee}
                  className="space-y-3 border-t border-neutral-100 pt-3"
                >
                  <input
                    type="text"
                    required
                    disabled={creatingEmployee}
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    placeholder={t("setup.empNamePlaceholder")}
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400 disabled:opacity-60"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="email"
                      required
                      disabled={creatingEmployee}
                      value={empEmail}
                      onChange={(e) => setEmpEmail(e.target.value)}
                      placeholder={t("setup.empEmailPlaceholder")}
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400 disabled:opacity-60"
                    />
                    <div className="relative">
                      <input
                        type={showEmpPassword ? "text" : "password"}
                        required
                        minLength={4}
                        disabled={creatingEmployee}
                        value={empPassword}
                        onChange={(e) => setEmpPassword(e.target.value)}
                        placeholder={t("setup.empPasswordPlaceholder")}
                        className="w-full pl-3 pr-9 py-2 text-sm border border-neutral-200 rounded-lg outline-none focus:border-neutral-400 disabled:opacity-60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEmpPassword((p) => !p)}
                        aria-label={
                          showEmpPassword
                            ? t("auth.hidePassword")
                            : t("auth.showPassword")
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
                      >
                        {showEmpPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={creatingEmployee}
                    className="w-full py-2.5 rounded-lg bg-black hover:bg-neutral-800 disabled:opacity-60 text-gold-400 text-xs font-semibold uppercase tracking-wider transition flex items-center justify-center gap-2"
                  >
                    {creatingEmployee && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>
                      {creatingEmployee
                        ? t("setup.creatingEmpBtn")
                        : t("setup.createEmpBtn")}
                    </span>
                  </button>
                </form>
                <div className="divide-y divide-neutral-100 border-t border-neutral-100 pt-2">
                  {employees.length === 0 ? (
                    <div className="py-5 text-center space-y-1">
                      <div className="text-xs font-medium text-neutral-700">
                        {t("setup.noEmployeesTitle")}
                      </div>
                      <p className="text-[11px] text-neutral-400 max-w-xs mx-auto">
                        {t("setup.noEmployeesDesc")}
                      </p>
                    </div>
                  ) : (
                    employees.map((emp) => (
                      <div
                        key={emp.id}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-neutral-900 truncate">
                            {emp.name}
                          </div>
                          <div className="text-[11px] text-neutral-500 truncate">
                            {emp.email}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyEmployeeId === emp.id}
                          onClick={() => handleDeleteEmployee(emp.id)}
                          className="px-2.5 py-1 rounded-md border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 text-[11px] font-medium transition flex items-center gap-1"
                        >
                          {busyEmployeeId === emp.id && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          <span>{t("common.remove")}</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* PANE 3: RIGHT RECEIPT RAIL */}
      <aside
        className={`fixed inset-x-0 bottom-0 h-[88dvh] max-h-[88dvh] ${
          cartOpen ? "translate-y-0" : "translate-y-full"
        } lg:translate-y-0 lg:static lg:h-auto lg:max-h-screen w-full lg:w-[360px] xl:w-[390px] flex-shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-neutral-200 rounded-t-2xl lg:rounded-none shadow-2xl lg:shadow-none flex flex-col z-40 transition-transform duration-200 ease-out`}
      >
        <div className="lg:hidden px-4 pt-2.5 pb-2 border-b border-neutral-100 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-1 rounded-full bg-neutral-300" />
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-700">
              {t("cart.currentReceipt")}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            className="w-9 h-9 rounded-lg text-neutral-500 hover:bg-neutral-100 flex items-center justify-center"
            aria-label={t("common.close")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between text-[11px] font-semibold tracking-wider text-neutral-700 flex-shrink-0">
          <button
            type="button"
            onClick={() => setParkedOpen(true)}
            className="flex items-center gap-1 hover:text-black transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>
              {t("cart.retrieve")} ({parkedSales.length})
            </span>
          </button>
          <button
            type="button"
            disabled={parkingSale}
            onClick={handleParkSale}
            className="flex items-center gap-1 hover:text-black disabled:opacity-50 transition"
          >
            {parkingSale ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Clock className="w-3.5 h-3.5" />
            )}
            <span>{parkingSale ? t("cart.parking") : t("cart.parkSale")}</span>
          </button>
          <button
            type="button"
            onClick={() => setCart([])}
            className="text-neutral-400 hover:text-red-600 transition"
          >
            {t("cart.clear")}
          </button>
        </div>

        <div className="p-4 border-b border-neutral-100 space-y-2">
          <div className="flex items-center gap-2 border border-neutral-300 rounded-xl px-3 py-2 focus-within:border-black transition">
            <UserPlus className="w-4 h-4 text-neutral-500 flex-shrink-0" />
            <input
              type="text"
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder={t("cart.addCustomerPlaceholder")}
              className="w-full text-xs font-medium tracking-wide outline-none bg-transparent text-neutral-900 placeholder:text-neutral-500"
            />
          </div>
          <div className="flex items-center gap-2 border border-neutral-300 rounded-xl px-3 py-2 focus-within:border-black transition">
            <Phone className="w-4 h-4 text-neutral-500 flex-shrink-0" />
            <input
              type="tel"
              required
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder={t("cart.addPhonePlaceholder")}
              className="w-full text-xs font-medium tracking-wide outline-none bg-transparent text-neutral-900 placeholder:text-neutral-500"
            />
          </div>
          {cart.length > 0 && (!clientName.trim() || !clientPhone.trim()) && (
            <p className="text-[10px] text-amber-700 font-medium px-1">
              {t("cart.clientRequiredHint")}
            </p>
          )}
        </div>

        <div className="px-4 py-2 grid grid-cols-12 text-[10px] font-bold tracking-wider text-neutral-500 uppercase border-b border-neutral-100">
          <div className="col-span-5">{t("common.product")}</div>
          <div className="col-span-2 text-center">{t("common.qty")}</div>
          <div className="col-span-3 text-right">{t("common.price")}</div>
          <div className="col-span-2 text-right">{t("common.total")}</div>
        </div>

        <div className="flex-1 overflow-y-auto scroll-touch px-4 divide-y divide-neutral-100">
          {cart.length === 0 ? (
            <div className="py-12 text-center text-xs text-neutral-400">
              {t("cart.emptyLine1")}
              <br />
              {t("cart.emptyLine2")}
            </div>
          ) : (
            cart.map((item) => {
              const lineTotal = item.soldPrice * item.quantity;
              const isOwnerBelowMin =
                isOwner &&
                item.minimumPrice !== undefined &&
                item.soldPrice < item.minimumPrice;

              return (
                <div
                  key={`${item.productId}-${item.color || ""}-${item.size}`}
                  className="py-3 grid grid-cols-12 items-center gap-1 text-xs"
                >
                  <div className="col-span-5 flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-md bg-neutral-100 overflow-hidden flex-shrink-0 flex items-center justify-center text-[9px] text-neutral-400">
                      {item.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        item.size
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-neutral-900 truncate">
                        {item.name}
                      </div>
                      <div className="text-[10px] font-mono text-neutral-500 truncate">
                        {item.color ? `${item.color} · ` : ""}
                        {item.size} · {item.barcode}
                      </div>
                      {isOwnerBelowMin && (
                        <span className="text-[9px] text-amber-600 font-semibold">
                          {t("common.belowMin")}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="col-span-2 flex items-center justify-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.productId, -1)}
                      className="w-5 h-5 rounded border border-neutral-200 hover:bg-neutral-100 flex items-center justify-center text-neutral-600"
                    >
                      −
                    </button>
                    <span className="w-4 text-center font-medium">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.productId, 1)}
                      className="w-5 h-5 rounded border border-neutral-200 hover:bg-neutral-100 flex items-center justify-center text-neutral-600"
                    >
                      +
                    </button>
                  </div>

                  <div className="col-span-3 text-right">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={item.soldPrice}
                      onChange={(e) =>
                        updateCartPrice(item.productId, e.target.value)
                      }
                      className="w-16 px-1.5 py-1 text-right text-xs border border-neutral-200 rounded-md outline-none focus:border-black"
                      title={t("cart.editablePriceTitle")}
                    />
                  </div>

                  <div className="col-span-2 flex items-center justify-end gap-1">
                    <span className="font-semibold text-neutral-900 text-[11px]">
                      {fmtMoney(lineTotal)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.productId)}
                      className="text-neutral-400 hover:text-red-600 text-sm leading-none ml-0.5"
                    >
                      ×
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="border-t border-neutral-200 px-4 py-3 bg-neutral-50/70 space-y-2 text-xs">
          <div className="grid grid-cols-3 gap-2 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
            <div className="flex flex-col gap-1">
              <span>{t("common.discount")}</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-full px-2 py-1 text-xs font-medium text-neutral-900 bg-white border border-neutral-200 rounded-md outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <span>{t("common.promo")}</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={promo}
                onChange={(e) => setPromo(e.target.value)}
                className="w-full px-2 py-1 text-xs font-medium text-neutral-900 bg-white border border-neutral-200 rounded-md outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <span>
                {t("common.tax")} ({settings.taxRate}%)
              </span>
              <div className="px-2 py-1 text-xs font-medium text-neutral-700 bg-neutral-100 border border-neutral-200 rounded-md">
                {fmtMoney(cartSummary.taxAmount)}
              </div>
            </div>
          </div>
        </div>

        <div className="p-3 border-t border-neutral-200 bg-white safe-bottom flex-shrink-0">
          <button
            type="button"
            disabled={
              cart.length === 0 ||
              checkingOut ||
              !clientName.trim() ||
              !clientPhone.trim()
            }
            onClick={handleFinalizeSale}
            className="w-full min-h-[48px] bg-black hover:bg-neutral-900 active:bg-neutral-800 disabled:bg-neutral-200 disabled:text-neutral-400 disabled:cursor-not-allowed text-gold-400 rounded-xl px-5 py-3.5 flex items-center justify-between font-semibold text-sm transition shadow-sm border border-black"
          >
            <span className="tracking-wide uppercase flex items-center gap-2">
              {checkingOut && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {checkingOut
                  ? t("cart.processing")
                  : `${t("cart.pay")} ${cartSummary.totalQty} ${
                      cartSummary.totalQty === 1
                        ? t("cart.itemSingular")
                        : t("cart.itemPlural")
                    }`}
              </span>
            </span>
            <span className="text-base font-bold">
              {fmtMoney(cartSummary.grandTotal)}
            </span>
          </button>
        </div>
      </aside>

      {/* STICKY BOTTOM CART BAR (< 1024px) */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 bg-white/95 backdrop-blur-md border-t border-neutral-200 px-4 pt-2.5 safe-bottom z-20 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="w-full min-h-[48px] bg-black active:bg-neutral-800 text-gold-400 rounded-xl px-4 py-3 flex items-center justify-between font-semibold text-sm transition"
        >
          <span className="flex items-center gap-2">
            <ShoppingCart className="w-4 h-4" />
            <span>
              {t("cart.viewReceipt")} ({cartSummary.totalQty})
            </span>
          </span>
          <span className="font-bold">{fmtMoney(cartSummary.grandTotal)}</span>
        </button>
      </div>

      {/* Modals */}
      <BarcodeScannerModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onDetected={handleBarcodeDetected}
      />

      <ParkedSalesModal
        open={parkedOpen}
        parkedSales={parkedSales}
        onClose={() => setParkedOpen(false)}
        onRestore={handleRestoreParked}
      />

      <ReceiptModal
        receipt={activeReceipt}
        shopName={settings.shopName}
        currency={settings.currency}
        onClose={() => setActiveReceipt(null)}
      />

      <ProductDetailModal
        key={detailProduct?.id ?? "closed"}
        product={detailProduct}
        currency={settings.currency}
        onClose={() => setDetailProduct(null)}
        onAddToCart={addToCart}
        onOpenHold={(product, holdType) =>
          setQuickHoldTarget({ product, holdType })
        }
      />

      <QuickHoldModal
        key={
          quickHoldTarget
            ? `${quickHoldTarget.product.id}-${quickHoldTarget.holdType}`
            : "closed"
        }
        product={quickHoldTarget?.product ?? null}
        holdType={quickHoldTarget?.holdType ?? "ADVANCED"}
        currency={settings.currency}
        onClose={() => setQuickHoldTarget(null)}
        onSuccess={() => loadWorkspaceData(user)}
        onToast={showToast}
      />

      {/* Toast Notification */}
      <div
        className={`fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 bg-neutral-900 text-white text-xs font-medium px-4 py-2.5 rounded-full shadow-lg pointer-events-none transition-opacity duration-200 z-[60] ${
          toast ? "opacity-100" : "opacity-0"
        }`}
      >
        {toast}
      </div>
    </div>
  );
}
