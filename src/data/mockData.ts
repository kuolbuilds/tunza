import {
  OwnerAccount,
  Product,
  StoreProfile,
  TemplateMeta,
  VisitorSeries,
} from '../types/tunza';

export const HERO_IMAGE = '/src/assets/images/storefront_hero_urban_1795957260753.jpg';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'kbd.btw1@gmail.com';

export const BUSINESS_CATEGORIES = [
  'Fashion & Apparel',
  'Footwear',
  'Accessories & Bags',
  'Electronics',
  'Home & Living',
  'Beauty & Personal Care',
  'Food & Beverage',
  'General Retail',
] as const;

export function getStoreCategories(
  customCategories: string[] = [],
  existingProducts: Product[] = []
): string[] {
  const merged: string[] = [];
  const seen = new Set<string>();

  for (const cat of customCategories) {
    const clean = cat?.trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      merged.push(clean);
    }
  }

  for (const prod of existingProducts) {
    const clean = prod.category?.trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      merged.push(clean);
    }
  }

  return merged;
}

export const STORE_COUNTRIES = [
  'Uganda',
  'South Sudan',
  'Kenya',
  'Rwanda',
  'Tanzania',
  'Other',
] as const;

export const STORE_CURRENCIES = [
  { code: 'UGX', label: 'UGX — Ugandan Shilling' },
  { code: 'KES', label: 'KES — Kenyan Shilling' },
  { code: 'TZS', label: 'TZS — Tanzanian Shilling' },
  { code: 'RWF', label: 'RWF — Rwandan Franc' },
  { code: 'SSP', label: 'SSP — South Sudanese Pound' },
  { code: 'USD', label: 'USD — US Dollar' },
] as const;

export const STORE_TEMPLATES: TemplateMeta[] = [
  { id: 'minimal', name: 'Minimal', tagline: 'Centered masthead & quiet grid' },
  { id: 'modern', name: 'Modern Commerce', tagline: 'Banner hero & quick inquiry' },
  { id: 'boutique', name: 'Boutique', tagline: 'Editorial serif & spotlight' },
  { id: 'market', name: 'Market', tagline: 'Search-first & high density' },
];

export const EMPTY_VISITOR_SERIES: VisitorSeries = {
  series7d: [
    { label: 'Mon', visitors: 0, views: 0 },
    { label: 'Tue', visitors: 0, views: 0 },
    { label: 'Wed', visitors: 0, views: 0 },
    { label: 'Thu', visitors: 0, views: 0 },
    { label: 'Fri', visitors: 0, views: 0 },
    { label: 'Sat', visitors: 0, views: 0 },
    { label: 'Today', visitors: 0, views: 0 },
  ],
  series30d: [
    { label: 'Wk 1', visitors: 0, views: 0 },
    { label: 'Wk 2', visitors: 0, views: 0 },
    { label: 'Wk 3', visitors: 0, views: 0 },
    { label: 'Wk 4', visitors: 0, views: 0 },
  ],
};

export const EMPTY_STORE_PROFILE: StoreProfile = {
  name: '',
  handle: '',
  logoText: 'TS',
  logoUrl: '',
  businessCategory: 'General Retail',
  description: '',
  whatsapp: '',
  phone: '',
  email: '',
  country: 'Uganda',
  location: '',
  currency: 'UGX',
  published: true,
  template: 'minimal',
  seoTitle: '',
  seoDescription: '',
  showWhatsappPublicly: true,
  allowCustomerReports: true,
  customCategories: [],
  accentColor: '#111111',
  backgroundColor: '#FFFFFF',
  textColor: '#111111',
  fontFamily: 'sans',
  visitorsCount: 0,
  productsCount: 0,
  visitorSeries: EMPTY_VISITOR_SERIES,
};

export const EMPTY_ACCOUNT: OwnerAccount = {
  name: '',
  email: '',
  provider: 'google',
  lowStockAlerts: true,
  weeklySummary: true,
};

// Static showcase strictly used for the landing page "Example store" preview card & showcase URL
export const EXAMPLE_SHOWCASE_STORE: StoreProfile = {
  id: 'showcase-kora',
  name: 'Kora Goods',
  handle: 'kora-goods',
  logoText: 'KG',
  logoUrl: '',
  businessCategory: 'Fashion & Apparel',
  description: 'Curated everyday apparel, footwear, and carry essentials in Kampala.',
  whatsapp: '+256 772 418 902',
  phone: '+256 772 418 902',
  email: 'hello@koragoods.com',
  country: 'Uganda',
  location: 'Kampala, Uganda',
  currency: 'UGX',
  published: true,
  status: 'Active',
  template: 'minimal',
  seoTitle: 'Kora Goods — Minimalist Everyday Essentials',
  seoDescription: 'Browse Kora Goods inventory in Kampala and inquire directly on WhatsApp.',
  showWhatsappPublicly: true,
  allowCustomerReports: false,
  customCategories: ['Apparel', 'Footwear', 'Accessories'],
  accentColor: '#111111',
  backgroundColor: '#FFFFFF',
  textColor: '#111111',
  fontFamily: 'sans',
};

export const EXAMPLE_SHOWCASE_PRODUCTS: Product[] = [
  {
    id: 'showcase-1',
    name: 'Classic T-Shirt',
    category: 'Apparel',
    price: 35000,
    stock: 24,
    views: 0,
    featured: true,
    image: '/src/assets/images/product_classic_tshirt_1795957259163.jpg',
    description:
      'Heavyweight 240gsm combed organic cotton crew-neck with a structured collar.',
    variants: ['S', 'M', 'L', 'XL'],
    createdAt: '2026-10-12',
  },
  {
    id: 'showcase-2',
    name: 'Oversized Hoodie',
    category: 'Apparel',
    price: 85000,
    stock: 4,
    views: 0,
    featured: true,
    image: '/src/assets/images/product_oversized_hoodie_1795957259232.jpg',
    description:
      'Brushed heavyweight cotton fleece with dropped shoulders and double-lined hood.',
    variants: ['M', 'L', 'XL'],
    createdAt: '2026-10-18',
  },
  {
    id: 'showcase-3',
    name: 'Everyday Sneakers',
    category: 'Footwear',
    price: 120000,
    stock: 9,
    views: 0,
    featured: true,
    image: '/src/assets/images/product_everyday_sneakers_1795957259533.jpg',
    description:
      'Full-grain tumbled leather low-top sneakers with contrast heel tab.',
    variants: ['40', '41', '42', '43', '44'],
    createdAt: '2026-11-02',
  },
  {
    id: 'showcase-4',
    name: 'Canvas Bag',
    category: 'Accessories',
    price: 25000,
    stock: 18,
    views: 0,
    featured: false,
    image: '/src/assets/images/product_canvas_bag_1795957261396.jpg',
    description:
      '16oz natural cotton canvas tote with reinforced black webbing straps.',
    variants: ['One Size'],
    createdAt: '2026-11-09',
  },
];

export function formatPrice(amount: number, currency = 'UGX'): string {
  return `${currency} ${amount.toLocaleString('en-US')}`;
}
