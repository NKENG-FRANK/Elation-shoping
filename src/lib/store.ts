import crypto from "crypto";
import fs from "fs";
import path from "path";
import type {
  CategoryBreakdown,
  CustomerSummary,
  EmployeeProduct,
  EmployeeReceiptItem,
  OwnerProduct,
  OwnerReceiptItem,
  ParkedSale,
  PeriodMetrics,
  PriceTier,
  ProductBreakdown,
  ProductView,
  PublicUser,
  Receipt,
  ReportingResponse,
  ShopSettings,
  UserRole,
} from "./types";

interface StoredUser extends PublicUser {
  passwordHash: string;
}

type StoredProduct = OwnerProduct;

type StoredReceiptItem = OwnerReceiptItem;

type StoredReceipt = Receipt<StoredReceiptItem>;

interface DatabaseState {
  users: StoredUser[];
  products: StoredProduct[];
  receipts: StoredReceipt[];
  parkedSales: ParkedSale[];
  settings: ShopSettings & { nextReceiptNumber: number };
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "shop-pos-db.json");

function createEmptyDb(): DatabaseState {
  return {
    users: [],
    products: [],
    receipts: [],
    parkedSales: [],
    settings: {
      shopName: "My Clothing Shop",
      currency: "$",
      taxRate: 0,
      nextReceiptNumber: 1001,
    },
  };
}

function readDb(): DatabaseState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      const empty = createEmptyDb();
      fs.writeFileSync(DB_FILE, JSON.stringify(empty, null, 2), "utf8");
      return empty;
    }
    const raw = fs.readFileSync(DB_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      products: Array.isArray(parsed.products) ? parsed.products : [],
      receipts: Array.isArray(parsed.receipts) ? parsed.receipts : [],
      parkedSales: Array.isArray(parsed.parkedSales) ? parsed.parkedSales : [],
      settings: {
        shopName: parsed.settings?.shopName || "My Clothing Shop",
        currency: parsed.settings?.currency || "$",
        taxRate: Number(parsed.settings?.taxRate ?? 0),
        nextReceiptNumber: Number(parsed.settings?.nextReceiptNumber ?? 1001),
      },
    };
  } catch {
    return createEmptyDb();
  }
}

function writeDb(db: DatabaseState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmpFile, DB_FILE);
}

/**
 * Strip confidential pricing strictly before returning product data to Employees.
 */
export function sanitizeProductForRole(
  p: StoredProduct,
  role: UserRole
): ProductView {
  if (role === "OWNER") {
    return { ...p };
  }
  const employeeView: EmployeeProduct = {
    id: p.id,
    barcode: p.barcode,
    name: p.name,
    category: p.category,
    size: p.size,
    description: p.description,
    stockQuantity: p.stockQuantity,
    advancedQuantity: p.advancedQuantity ?? 0,
    outOfShopQuantity: p.outOfShopQuantity ?? 0,
    taxedPrice: p.taxedPrice,
    imageUrl: p.imageUrl,
    imageUrls: p.imageUrls || (p.imageUrl ? [p.imageUrl] : []),
    variants: p.variants || [],
    isArchived: p.isArchived,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
  return employeeView;
}

/**
 * Strip confidential cost/minimum snapshots strictly before returning receipts to Employees.
 */
export function sanitizeReceiptForRole(
  r: StoredReceipt,
  role: UserRole
): Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem> {
  if (role === "OWNER") {
    return {
      ...r,
      items: r.items.map((item) => ({ ...item })),
    };
  }
  return {
    id: r.id,
    receiptNumber: r.receiptNumber,
    clientName: r.clientName,
    clientPhone: r.clientPhone || "",
    employeeId: r.employeeId,
    employeeName: r.employeeName,
    subtotal: r.subtotal,
    discount: r.discount,
    taxAmount: r.taxAmount,
    totalAmount: r.totalAmount,
    createdAt: r.createdAt,
    items: r.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      barcode: item.barcode,
      name: item.name,
      category: item.category,
      size: item.size,
      quantity: item.quantity,
      soldPrice: item.soldPrice,
      snapshotTaxedPrice: item.snapshotTaxedPrice,
    })),
  };
}

function generateUniqueBarcode(existing: Set<string>): string {
  let code = "";
  do {
    const num = crypto.randomInt(100000, 999999);
    code = `SHP-${num}`;
  } while (existing.has(code));
  return code;
}

// =========================================================================
// USERS & AUTH
// =========================================================================
export function hasOwnerAccount(): boolean {
  const db = readDb();
  return db.users.some((u) => u.role === "OWNER");
}

export function findUserByEmail(email: string): StoredUser | null {
  const db = readDb();
  const normalized = email.trim().toLowerCase();
  return db.users.find((u) => u.email.toLowerCase() === normalized) || null;
}

export function findUserById(id: string): PublicUser | null {
  const db = readDb();
  const u = db.users.find((x) => x.id === id);
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    createdAt: u.createdAt,
  };
}

export function createUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}): PublicUser {
  const db = readDb();
  const normalizedEmail = input.email.trim().toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    throw new Error("An account with that email already exists.");
  }
  const user: StoredUser = {
    id: `usr_${crypto.randomUUID()}`,
    name: input.name.trim(),
    email: normalizedEmail,
    passwordHash: input.passwordHash,
    role: input.role,
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  writeDb(db);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export function listEmployees(): PublicUser[] {
  const db = readDb();
  return db.users
    .filter((u) => u.role === "EMPLOYEE")
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      createdAt: u.createdAt,
    }));
}

export function deleteEmployeeById(id: string): boolean {
  const db = readDb();
  const idx = db.users.findIndex((u) => u.id === id && u.role === "EMPLOYEE");
  if (idx === -1) return false;
  db.users.splice(idx, 1);
  writeDb(db);
  return true;
}

// =========================================================================
// PRODUCTS
// =========================================================================
export function listProductsForRole(
  role: UserRole,
  options?: { includeArchived?: boolean; q?: string }
): ProductView[] {
  const db = readDb();
  const q = (options?.q || "").trim().toLowerCase();
  return db.products
    .filter((p) => (options?.includeArchived ? true : !p.isArchived))
    .filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.size.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    })
    .map((p) => sanitizeProductForRole(p, role));
}

export function createProduct(input: {
  name: string;
  category?: string;
  size: string;
  description?: string;
  stockQuantity: number;
  originalPrice: number;
  minimumPrice: number;
  taxedPrice: number;
  imageUrl?: string;
}): OwnerProduct {
  const db = readDb();
  const existingBarcodes = new Set(db.products.map((p) => p.barcode));
  const now = new Date().toISOString();

  const product: StoredProduct = {
    id: `prod_${crypto.randomUUID()}`,
    barcode: generateUniqueBarcode(existingBarcodes),
    name: input.name.trim(),
    category: (input.category || "Clothing").trim() || "Clothing",
    size: input.size.trim(),
    description: (input.description || "").trim(),
    stockQuantity: Math.max(0, Math.floor(Number(input.stockQuantity) || 0)),
    advancedQuantity: 0,
    outOfShopQuantity: 0,
    originalPrice: Math.max(0, Number(input.originalPrice) || 0),
    minimumPrice: Math.max(0, Number(input.minimumPrice) || 0),
    taxedPrice: Math.max(0, Number(input.taxedPrice) || 0),
    imageUrl: input.imageUrl || "",
    imageUrls: input.imageUrl ? [input.imageUrl] : [],
    variants: [],
    isArchived: false,
    createdAt: now,
    updatedAt: now,
  };

  db.products.unshift(product);
  writeDb(db);
  return product;
}

export function updateProduct(
  id: string,
  patch: Partial<{
    name: string;
    category: string;
    size: string;
    description: string;
    stockQuantity: number;
    originalPrice: number;
    minimumPrice: number;
    taxedPrice: number;
    imageUrl: string;
    isArchived: boolean;
  }>
): OwnerProduct | null {
  const db = readDb();
  const idx = db.products.findIndex((p) => p.id === id);
  if (idx === -1) return null;

  const existing = db.products[idx];
  const updated: StoredProduct = {
    ...existing,
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    category:
      patch.category !== undefined
        ? patch.category.trim() || "Clothing"
        : existing.category,
    size: patch.size !== undefined ? patch.size.trim() : existing.size,
    description:
      patch.description !== undefined
        ? patch.description.trim()
        : existing.description,
    stockQuantity:
      patch.stockQuantity !== undefined
        ? Math.max(0, Math.floor(Number(patch.stockQuantity) || 0))
        : existing.stockQuantity,
    originalPrice:
      patch.originalPrice !== undefined
        ? Math.max(0, Number(patch.originalPrice) || 0)
        : existing.originalPrice,
    minimumPrice:
      patch.minimumPrice !== undefined
        ? Math.max(0, Number(patch.minimumPrice) || 0)
        : existing.minimumPrice,
    taxedPrice:
      patch.taxedPrice !== undefined
        ? Math.max(0, Number(patch.taxedPrice) || 0)
        : existing.taxedPrice,
    imageUrl:
      patch.imageUrl !== undefined ? patch.imageUrl : existing.imageUrl,
    isArchived:
      patch.isArchived !== undefined ? patch.isArchived : existing.isArchived,
    updatedAt: new Date().toISOString(),
  };

  db.products[idx] = updated;
  writeDb(db);
  return updated;
}

export function deleteProductById(id: string): boolean {
  const db = readDb();
  const idx = db.products.findIndex((p) => p.id === id);
  if (idx === -1) return false;
  db.products.splice(idx, 1);
  writeDb(db);
  return true;
}

// =========================================================================
// RECEIPTS & ATOMIC CHECKOUT
// =========================================================================
export function listReceiptsForRole(
  role: UserRole
): Array<Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem>> {
  const db = readDb();
  return db.receipts.map((r) => sanitizeReceiptForRole(r, role));
}

export function finalizeSale(input: {
  clientName: string;
  discount: number;
  promo: number;
  employee: PublicUser;
  items: Array<{ productId: string; quantity: number; soldPrice: number }>;
}): Receipt<EmployeeReceiptItem> | Receipt<OwnerReceiptItem> {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error("Cart is empty.");
  }

  const db = readDb();

  // Validate stock & calculate totals before mutating anything
  const lineItems: StoredReceiptItem[] = [];
  let subtotal = 0;

  for (const reqItem of input.items) {
    const qty = Math.floor(Number(reqItem.quantity) || 0);
    if (qty <= 0) {
      throw new Error("Quantity must be at least 1.");
    }
    const prod = db.products.find(
      (p) => p.id === reqItem.productId && !p.isArchived
    );
    if (!prod) {
      throw new Error("One of the selected products is no longer available.");
    }
    if (prod.stockQuantity < qty) {
      throw new Error(
        `Insufficient stock for ${prod.name} (${prod.size}). Available: ${prod.stockQuantity}.`
      );
    }

    const soldPrice = Math.max(0, Number(reqItem.soldPrice) || 0);
    subtotal += soldPrice * qty;

    const priceTier: PriceTier =
      soldPrice >= prod.minimumPrice ? "ABOVE_OR_AT_MIN" : "BELOW_MIN";

    lineItems.push({
      id: `ri_${crypto.randomUUID()}`,
      productId: prod.id,
      barcode: prod.barcode,
      name: prod.name,
      category: prod.category,
      size: prod.size,
      quantity: qty,
      soldPrice,
      snapshotTaxedPrice: prod.taxedPrice,
      snapshotOriginalPrice: prod.originalPrice,
      snapshotMinimumPrice: prod.minimumPrice,
      priceTier,
    });
  }

  // Deduct stock atomically
  for (const item of lineItems) {
    const prod = db.products.find((p) => p.id === item.productId);
    if (prod) {
      prod.stockQuantity = Math.max(0, prod.stockQuantity - item.quantity);
      prod.updatedAt = new Date().toISOString();
    }
  }

  const discount = Math.max(0, Number(input.discount) || 0);
  const promo = Math.max(0, Number(input.promo) || 0);
  const totalDiscount = discount + promo;
  const afterDiscounts = Math.max(0, subtotal - totalDiscount);
  const taxRate = Number(db.settings.taxRate || 0);
  const taxAmount = Number(((afterDiscounts * taxRate) / 100).toFixed(2));
  const totalAmount = Number((afterDiscounts + taxAmount).toFixed(2));

  const receipt: StoredReceipt = {
    id: `rcp_${crypto.randomUUID()}`,
    receiptNumber: db.settings.nextReceiptNumber++,
    clientName: input.clientName.trim() || "Walk-in Client",
    clientPhone: "",
    employeeId: input.employee.id,
    employeeName: input.employee.name,
    subtotal: Number(subtotal.toFixed(2)),
    discount: Number(totalDiscount.toFixed(2)),
    taxAmount,
    totalAmount,
    items: lineItems,
    createdAt: new Date().toISOString(),
  };

  db.receipts.unshift(receipt);
  writeDb(db);

  return sanitizeReceiptForRole(receipt, input.employee.role);
}

// =========================================================================
// PARKED SALES
// =========================================================================
export function listParkedSales(): ParkedSale[] {
  const db = readDb();
  return db.parkedSales;
}

export function createParkedSale(
  sale: Omit<ParkedSale, "id" | "parkedAt">
): ParkedSale {
  const db = readDb();
  const parked: ParkedSale = {
    ...sale,
    id: `park_${crypto.randomUUID()}`,
    parkedAt: new Date().toISOString(),
  };
  db.parkedSales.unshift(parked);
  writeDb(db);
  return parked;
}

export function popParkedSale(id: string): ParkedSale | null {
  const db = readDb();
  const idx = db.parkedSales.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  const [removed] = db.parkedSales.splice(idx, 1);
  writeDb(db);
  return removed;
}

// =========================================================================
// CUSTOMERS
// =========================================================================
export function listCustomers(): CustomerSummary[] {
  const db = readDb();
  const map = new Map<string, CustomerSummary>();
  for (const r of db.receipts) {
    const key = r.clientName.trim().toLowerCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        name: r.clientName,
        phone: r.clientPhone || "",
        visits: 1,
        totalSpent: r.totalAmount,
        lastVisit: r.createdAt,
      });
    } else {
      existing.visits += 1;
      existing.totalSpent += r.totalAmount;
      if (new Date(r.createdAt) > new Date(existing.lastVisit)) {
        existing.lastVisit = r.createdAt;
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
}

// =========================================================================
// REPORTING (OWNER ONLY)
// =========================================================================
function computePeriodMetrics(receipts: StoredReceipt[]): PeriodMetrics {
  let revenue = 0;
  let cost = 0;
  let unitsSold = 0;
  let aboveOrAtMinCount = 0;
  let aboveOrAtMinProfit = 0;
  let belowMinCount = 0;
  let belowMinProfit = 0;

  for (const r of receipts) {
    for (const item of r.items) {
      const lineRev = item.soldPrice * item.quantity;
      const lineCost = item.snapshotOriginalPrice * item.quantity;
      const lineProfit = lineRev - lineCost;

      revenue += lineRev;
      cost += lineCost;
      unitsSold += item.quantity;

      if (item.soldPrice >= item.snapshotMinimumPrice) {
        aboveOrAtMinCount += item.quantity;
        aboveOrAtMinProfit += lineProfit;
      } else {
        belowMinCount += item.quantity;
        belowMinProfit += lineProfit;
      }
    }
  }

  const netProfit = revenue - cost;
  const marginPct = revenue > 0 ? (netProfit / revenue) * 100 : 0;

  return {
    receiptCount: receipts.length,
    unitsSold,
    revenue,
    cost,
    netProfit,
    marginPct,
    aboveOrAtMinCount,
    aboveOrAtMinProfit,
    belowMinCount,
    belowMinProfit,
  };
}

export function getReporting(options: {
  month: number;
  year: number;
  startDate?: string;
  endDate?: string;
}): ReportingResponse {
  const db = readDb();

  const monthlyReceipts = db.receipts.filter((r) => {
    const d = new Date(r.createdAt);
    return (
      d.getUTCMonth() === options.month && d.getUTCFullYear() === options.year
    );
  });

  const yearlyReceipts = db.receipts.filter(
    (r) => new Date(r.createdAt).getUTCFullYear() === options.year
  );

  let customReceipts: StoredReceipt[] | undefined;
  if (options.startDate || options.endDate) {
    const startMs = options.startDate
      ? new Date(options.startDate).getTime()
      : 0;
    const endMs = options.endDate
      ? new Date(`${options.endDate}T23:59:59.999Z`).getTime()
      : Number.MAX_SAFE_INTEGER;
    customReceipts = db.receipts.filter((r) => {
      const t = new Date(r.createdAt).getTime();
      return t >= startMs && t <= endMs;
    });
  }

  const breakdownSource = customReceipts ?? monthlyReceipts;

  const catMap = new Map<string, CategoryBreakdown>();
  const prodMap = new Map<string, ProductBreakdown>();

  for (const r of breakdownSource) {
    for (const item of r.items) {
      const lineRev = item.soldPrice * item.quantity;
      const lineCost = item.snapshotOriginalPrice * item.quantity;
      const lineProfit = lineRev - lineCost;
      const isAbove = item.soldPrice >= item.snapshotMinimumPrice;

      const catKey = item.category || "Clothing";
      const cat = catMap.get(catKey) || {
        category: catKey,
        unitsSold: 0,
        revenue: 0,
        profit: 0,
        marginPct: 0,
      };
      cat.unitsSold += item.quantity;
      cat.revenue += lineRev;
      cat.profit += lineProfit;
      cat.marginPct = cat.revenue > 0 ? (cat.profit / cat.revenue) * 100 : 0;
      catMap.set(catKey, cat);

      const prod = prodMap.get(item.productId) || {
        productId: item.productId,
        name: item.name,
        barcode: item.barcode,
        category: catKey,
        size: item.size,
        unitsSold: 0,
        revenue: 0,
        profit: 0,
        aboveOrAtMinCount: 0,
        belowMinCount: 0,
      };
      prod.unitsSold += item.quantity;
      prod.revenue += lineRev;
      prod.profit += lineProfit;
      if (isAbove) prod.aboveOrAtMinCount += item.quantity;
      else prod.belowMinCount += item.quantity;
      prodMap.set(item.productId, prod);
    }
  }

  return {
    month: options.month,
    year: options.year,
    monthly: computePeriodMetrics(monthlyReceipts),
    yearly: computePeriodMetrics(yearlyReceipts),
    custom: customReceipts ? computePeriodMetrics(customReceipts) : undefined,
    byCategory: Array.from(catMap.values()).sort(
      (a, b) => b.revenue - a.revenue
    ),
    byProduct: Array.from(prodMap.values()).sort(
      (a, b) => b.unitsSold - a.unitsSold
    ),
  };
}

// =========================================================================
// SETTINGS & RESET
// =========================================================================
export function getSettings(): ShopSettings {
  const db = readDb();
  return {
    shopName: db.settings.shopName,
    currency: db.settings.currency,
    taxRate: db.settings.taxRate,
  };
}

export function updateSettings(patch: Partial<ShopSettings>): ShopSettings {
  const db = readDb();
  db.settings = {
    ...db.settings,
    shopName:
      patch.shopName !== undefined
        ? patch.shopName.trim() || "My Clothing Shop"
        : db.settings.shopName,
    currency:
      patch.currency !== undefined
        ? patch.currency.trim() || "$"
        : db.settings.currency,
    taxRate:
      patch.taxRate !== undefined
        ? Math.max(0, Number(patch.taxRate) || 0)
        : db.settings.taxRate,
  };
  writeDb(db);
  return {
    shopName: db.settings.shopName,
    currency: db.settings.currency,
    taxRate: db.settings.taxRate,
  };
}

export function resetAllData(): void {
  writeDb(createEmptyDb());
}
