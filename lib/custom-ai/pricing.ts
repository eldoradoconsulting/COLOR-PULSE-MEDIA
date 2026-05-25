import type { CustomAITotals, LocalizedFeature } from './types';

// TVA France standard. Modifier ici si le taux applicable diffère.
export const VAT_RATE = 0.2;

// Convertit un montant HT en TTC
export function withVat(amountHT: number): number {
  return amountHT * (1 + VAT_RATE);
}

// Compute development cost and monthly charges for the current selection.
// monthly = sum(fixed monthly costs) + sum(per-request costs) * estimated volume
export function computeTotals(
  features: LocalizedFeature[],
  selectedIds: ReadonlySet<string>,
  volume: number
): CustomAITotals {
  let dev = 0;
  let fixed = 0;
  let perRequest = 0;

  for (const feature of features) {
    if (!selectedIds.has(feature.id)) continue;
    dev += feature.dev;
    fixed += feature.fixedMonthly;
    perRequest += feature.perRequest;
  }

  const monthly = fixed + perRequest * volume;

  return { dev, monthly, fixed, perRequest };
}

export function formatEuro(value: number, locale: string): string {
  return Math.round(value).toLocaleString(locale === 'en' ? 'en-US' : 'fr-FR');
}
