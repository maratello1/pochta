export type ServiceCategory =
  | 'mugs'
  | 'textile'
  | 'frames_diplomas'
  | 'souvenirs_puzzles'
  | 'photo_print';

export type PortfolioCategory =
  | 'mugs'
  | 'textile'
  | 'frames_diplomas'
  | 'souvenirs'
  | 'store';

export type ProductCategory =
  | 'anime_kpop'
  | 'blindboxes_toys'
  | 'games_antistress'
  | 'packaging_sweets'
  | 'stationery';

export type OrderStatus = 'new' | 'printing' | 'ready' | 'done';

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  at: string;
}

export interface AuditEvent {
  id: string;
  at: string;
  action: string;
  ipMask: string;
  detail: string;
}

export interface ServiceSpec {
  label: string;
  value: string;
}

export interface CatalogVariant {
  id: string;
  label: string;
  price: number;
  mode?: "order" | "stock";
}

export interface PromoCode {
  id: string;
  code: string;
  label: string;
  discountType: "percent" | "fixed";
  value: number;
  minOrderTotal?: number;
  active: boolean;
}

export interface ServiceItem {
  id: string;
  title: string;
  shortLabel: string;
  category: ServiceCategory;
  priceOrder: number;
  priceStock: number | null;
  priceDisplay: string;
  turnaround: string;
  description: string;
  specs: ServiceSpec[];
  variants?: CatalogVariant[];
  badge: string | null;
  featured: boolean;
  active: boolean;
  wholesaleEligible: boolean;
  mockupType: string;
  imageUrl: string;
}

export interface PortfolioItem {
  id: string;
  title: string;
  shortLabel: string;
  category: PortfolioCategory;
  description: string;
  priceTag: string;
  turnaroundTag: string;
  imageUrl: string;
  sourcePlatform: string;
  sourceUrl: string;
  featured: boolean;
}

export interface ProductItem {
  id: string;
  title: string;
  shortLabel: string;
  category: ProductCategory;
  priceDisplay: string;
  inStock: boolean;
  stockQty?: number | null;
  description: string;
  variants?: CatalogVariant[];
  badge: string | null;
  imageUrl: string;
}

export interface SocialChannel {
  id: string;
  platform: string;
  title: string;
  shortLabel: string;
  handle: string;
  url: string;
  subscribers: string;
  metricsText: string;
  description: string;
  accentColor: string;
}

export interface CustomerReview {
  id: string;
  author: string;
  badge: string;
  date: string;
  rating: number;
  source: string;
  text: string;
  serviceTag: string;
}

export interface OrderLineItem {
  kind: "product" | "service";
  itemId: string;
  title: string;
  variantMode?: "order" | "stock";
  variantId?: string;
  variantLabel: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  wholesaleApplied?: boolean;
  customText?: string;
  customPhotoName?: string;
  customPhotoDataUrl?: string;
  originalPhotoId?: string;
}

export interface OrderLead {
  id: string;
  createdAt: string;
  customerName: string;
  customerPhone: string;
  serviceId: string;
  serviceTitle: string;
  variantId?: string;
  variantLabel: string;
  quantity: number;
  customText: string;
  deliveryMethod: string;
  estimatedTotal: number;
  promoCode?: string;
  promoDiscount?: number;
  bonusSpent?: number;
  bonusEarned?: number;
  status: OrderStatus;
  statusUpdatedAt?: string;
  statusHistory?: OrderStatusHistoryEntry[];
  comment?: string;
  customPhotoName?: string;
  customPhotoDataUrl?: string;
  originalPhotoId?: string;
  items?: OrderLineItem[];
}

export type HomepageSectionId =
  | "services"
  | "gift_finder"
  | "calculator"
  | "portfolio"
  | "catalog"
  | "socials";

export interface HomepageSectionConfig {
  id: HomepageSectionId;
  visible: boolean;
  badgeText: string;
  title: string;
  subtitle: string;
}

export interface HeroLayoutConfig {
  badgeTop: string;
  titleMain: string;
  titleAccent: string;
  subtitle: string;
  primaryCtaText: string;
  secondaryCtaVisible: boolean;
  expressCtaVisible: boolean;
  showcaseServiceIds: string[];
}

export interface StorefrontLayoutConfig {
  hero: HeroLayoutConfig;
  sections: HomepageSectionConfig[];
}

export interface ShopSettings {
  shopName: string;
  tagline: string;
  promoBannerText: string;
  promoActive: boolean;
  discountPercent: number;
  address: string;
  floor: string;
  postalCode: string;
  landmark: string;
  parkingText: string;
  hours: string;
  phoneDisplay: string;
  phoneRaw: string;
  whatsappUrl: string;
  telegramManagerHandle: string;
  telegramManagerUrl: string;
  telegramMainUrl: string;
  telegramServicesUrl: string;
  email: string;
  ozonNote: string;
  legalForm: string;
  legalName: string;
  inn: string;
  ogrn: string;
  legalAddress: string;
  rknNoticeStatus: string;
  kktInfo: string;
  returnPolicySummary: string;
  promoAdErid: string;
  layout?: StorefrontLayoutConfig;
}

export interface StoreDatabase {
  settings: ShopSettings;
  services: ServiceItem[];
  portfolio: PortfolioItem[];
  products: ProductItem[];
  socials: SocialChannel[];
  reviews: CustomerReview[];
  orders: OrderLead[];
  promos?: PromoCode[];
  auditLog?: AuditEvent[];
}

export type AdminRole = "owner" | "master" | "cashier";

export interface AdminActor {
  role: AdminRole;
  login: string;
  name: string;
}

export interface StaffMember {
  id: string;
  login: string;
  name: string;
  role: AdminRole;
  active: boolean;
  createdAt: string;
}

export interface CustomerCloudDraft {
  id: string;
  title: string;
  serviceId?: string;
  serviceLabel: string;
  customText: string;
  customizationJson: string;
  createdAt: string;
  updatedAt: string;
}

export interface LoyaltyEntry {
  id: string;
  orderId?: string;
  delta: number;
  reason: "order_earn" | "order_spend" | "order_refund" | "manual";
  createdAt: string;
}

export interface LoyaltySummary {
  balance: number;
  totalSpentRub: number;
  tier: "Старт" | "Друг студии" | "VIP Почты";
  cashbackPercent: 5 | 7 | 10;
  nextTierAtRub: number | null;
  history: LoyaltyEntry[];
}

export interface ItemReview {
  id: string;
  targetKind: "product" | "service";
  targetId: string;
  authorName: string;
  rating: number;
  pros?: string;
  cons?: string;
  text: string;
  verifiedPurchase: boolean;
  status: "pending" | "published" | "rejected";
  adminReply?: string;
  createdAt: string;
}

export interface ItemQuestion {
  id: string;
  targetKind: "product" | "service";
  targetId: string;
  authorName: string;
  question: string;
  answer?: string;
  answeredAt?: string;
  status: "pending" | "published" | "rejected";
  createdAt: string;
}

export interface ItemRatingStats {
  average: number;
  count: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface StockWaitlistEntry {
  id: string;
  productId: string;
  productTitle: string;
  customerName: string;
  contact: string;
  createdAt: string;
  notified: boolean;
}

export interface OutboxEventRow {
  id: string;
  topic: string;
  orderId?: string;
  status: "pending" | "sent" | "skipped" | "failed";
  attempts: number;
  lastError?: string;
  createdAt: string;
  processedAt?: string;
}
