// Custom AI configurator types

export type Locale = 'fr' | 'en';

// Feature catalogue entry (parsed from NocoDB features table)
export interface Feature {
  id: string;
  nameFr: string;
  nameEn: string;
  descFr: string;
  descEn: string;
  categoryFr: string;
  categoryEn: string;
  phase: string;
  dev: number;
  fixedMonthly: number;
  perRequest: number;
  impact: number;
  ai: boolean;
  required: boolean;
  order: number;
}

// Localized view of a feature, resolved for the active locale
export interface LocalizedFeature {
  id: string;
  name: string;
  description: string;
  category: string;
  phase: string;
  dev: number;
  fixedMonthly: number;
  perRequest: number;
  impact: number;
  ai: boolean;
  required: boolean;
  order: number;
}

export interface CustomAITotals {
  dev: number;
  monthly: number;
  fixed: number;
  perRequest: number;
}

export interface CustomAIClient {
  name: string;
  company: string;
  email: string;
  phone: string;
}

// Payload sent to the submit endpoint
export interface CustomAISubmitPayload {
  reference: string;
  locale: Locale;
  client: CustomAIClient;
  volume: number;
  totalDev: number;
  totalMonthly: number;
  fixedMonthly: number;
  perRequest: number;
  features: {
    id: string;
    name: string;
    phase: string;
    dev: number;
  }[];
}

export function localizeFeature(feature: Feature, locale: Locale): LocalizedFeature {
  return {
    id: feature.id,
    name: locale === 'en' ? feature.nameEn : feature.nameFr,
    description: locale === 'en' ? feature.descEn : feature.descFr,
    category: locale === 'en' ? feature.categoryEn : feature.categoryFr,
    phase: feature.phase,
    dev: feature.dev,
    fixedMonthly: feature.fixedMonthly,
    perRequest: feature.perRequest,
    impact: feature.impact,
    ai: feature.ai,
    required: feature.required,
    order: feature.order,
  };
}

// Generate a project reference, e.g. CPM-20260525-A1B2
export function generateProjectReference(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const randomPart = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `CPM-${datePart}-${randomPart}`;
}
