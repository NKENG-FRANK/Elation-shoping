export type UserRole = "OWNER" | "EMPLOYEE";

export type PriceTier = "ABOVE_OR_AT_MIN" | "BELOW_MIN";

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

/**
 * Employee-safe product shape.
 * Confidential pricing (`originalPrice`, `minimumPrice`) is strictly omitted.
 */
export interface ProductVariant {
  color: string;
  size: string;
  quantity: number;
}

export interface EmployeeProduct {
  id: string;
  barcode: string;
  name: string;
  category: string;
  size: string;
  description: string;
  stockQuantity: number;
  advancedQuantity: number;
  outOfShopQuantity: number;
  taxedPrice: number;
  imageUrl: string;
  imageUrls: string[];
  variants: ProductVariant[];
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export const PRODUCT_TYPES = [
  "vtm femme",
  "vtm homme",
  "vtm enfant",
  "Accessoires",
] as const;

export type ProductTypeOption = (typeof PRODUCT_TYPES)[number];

export const PREDEFINED_SIZES = [
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "2XL",
  "3XL",
  "4XL",
  "5XL",
  "One Size",
] as const;

export const PREDEFINED_COLORS = [
  "Black",
  "White",
  "Beige",
  "Brown",
  "Navy",
  "Blue",
  "Red",
  "Pink",
  "Green",
  "Yellow",
  "Gold",
  "Grey",
  "Multicolor",
] as const;

export const CATEGORIES_BY_TYPE: Record<ProductTypeOption, readonly string[]> = {
  "vtm femme": [
    "ens pantalon dame",
    "ens panton veste",
    "ens jupe veste",
    "ens jupe dame",
    "robe soirée",
    "robe sexy",
    "robe travail",
    "robe class",
    "robe plage",
    "pantalon dame",
    "jupe dame",
    "culotte jean",
    "pantalon jean",
    "collant",
    "veston",
    "hauts",
  ],
  "vtm homme": [
    "veston",
    "hauts",
    "pantalon classique",
    "pantalon jean",
    "culotte jean",
  ],
  "vtm enfant": [
    "ens jupe veste",
    "ens jupe",
    "robe",
    "jupe",
    "culotte jean",
    "hauts",
    "pantalon jean",
    "collant",
  ],
  Accessoires: [
    "Enfant",
    "Sac",
    "Ceinture",
    "Babouche",
    "Babouche talon",
    "Chaussure talon",
    "Lunette",
    "Parfum",
    "Produit Beauté",
    "Makeup",
    "Montre",
    "Boucle",
    "Bracelets",
    "Chapeaux",
    "Colier",
    "Bague",
  ],
};

/**
 * Owner-only product shape including three-tier confidential pricing.
 */
export interface OwnerProduct extends EmployeeProduct {
  originalPrice: number;
  minimumPrice: number;
}

export type ProductView = EmployeeProduct | OwnerProduct;

export function isOwnerProduct(p: ProductView): p is OwnerProduct {
  return "originalPrice" in p && "minimumPrice" in p;
}

export interface EmployeeReceiptItem {
  id: string;
  productId: string;
  barcode: string;
  name: string;
  category: string;
  size: string;
  quantity: number;
  soldPrice: number;
  snapshotTaxedPrice: number;
}

export interface OwnerReceiptItem extends EmployeeReceiptItem {
  snapshotOriginalPrice: number;
  snapshotMinimumPrice: number;
  priceTier: PriceTier;
}

export interface Receipt<TItem extends EmployeeReceiptItem = EmployeeReceiptItem> {
  id: string;
  receiptNumber: number;
  clientName: string;
  clientPhone: string;
  employeeId: string;
  employeeName: string;
  subtotal: number;
  discount: number;
  taxAmount: number;
  totalAmount: number;
  items: TItem[];
  createdAt: string;
}

export interface ShopSettings {
  shopName: string;
  currency: string;
  taxRate: number;
}

export interface CartItem {
  productId: string;
  barcode: string;
  name: string;
  category: string;
  size: string;
  color?: string;
  imageUrl: string;
  stockQuantity: number;
  quantity: number;
  soldPrice: number;
  taxedPrice: number;
  /** Only populated in client state when signed in as OWNER for live warnings */
  minimumPrice?: number;
}

export interface ParkedSale {
  id: string;
  clientName: string;
  discount: number;
  promo: number;
  items: CartItem[];
  parkedAt: string;
  createdBy: string;
}

export interface PeriodMetrics {
  receiptCount: number;
  unitsSold: number;
  revenue: number;
  cost: number;
  netProfit: number;
  marginPct: number;
  aboveOrAtMinCount: number;
  aboveOrAtMinProfit: number;
  belowMinCount: number;
  belowMinProfit: number;
}

export interface CategoryBreakdown {
  category: string;
  unitsSold: number;
  revenue: number;
  profit: number;
  marginPct: number;
}

export interface ProductBreakdown {
  productId: string;
  name: string;
  barcode: string;
  category: string;
  size: string;
  unitsSold: number;
  revenue: number;
  profit: number;
  aboveOrAtMinCount: number;
  belowMinCount: number;
}

export interface ReportingResponse {
  month: number;
  year: number;
  monthly: PeriodMetrics;
  yearly: PeriodMetrics;
  custom?: PeriodMetrics;
  byCategory: CategoryBreakdown[];
  byProduct: ProductBreakdown[];
}

export interface CustomerSummary {
  name: string;
  phone: string;
  visits: number;
  totalSpent: number;
  lastVisit: string;
}

export type HoldType = "ADVANCED" | "OUT_OF_SHOP";

export type HoldStatus = "ACTIVE" | "COMPLETED" | "RETURNED";

export interface AdvancePayment {
  id: string;
  amount: number;
  note: string;
  employeeId: string;
  employeeName: string;
  paidAt: string;
}

export interface StockHold {
  id: string;
  holdType: HoldType;
  status: HoldStatus;
  productId: string;
  barcode: string;
  productName: string;
  productSize: string;
  quantity: number;
  unitPrice: number;
  advancePaid: number;
  payments: AdvancePayment[];
  clientName: string;
  clientPhone: string;
  notes: string;
  employeeId: string;
  employeeName: string;
  receiptId: string | null;
  createdAt: string;
  resolvedAt: string | null;
}
