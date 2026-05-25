import { NextResponse } from 'next/server';
import type { Feature } from '@/lib/custom-ai/types';

const NOCODB_BASE_URL = 'https://a2db.a2cloud.link/api/v2/tables';
const NOCODB_API_TOKEN = process.env.NOCODB_API_TOKEN;
const FEATURES_TABLE_ID = process.env.NOCODB_FEATURES_TABLE_ID;

interface NocoDBFeatureRecord {
  Feature_ID: string;
  Nom_FR: string;
  Nom_EN: string;
  Description_FR: string;
  Description_EN: string;
  Categorie_FR: string;
  Categorie_EN: string;
  Phase: string;
  Prix_Dev: number | string | null;
  Cout_Fixe_Mensuel: number | string | null;
  Cout_Par_Demande: number | string | null;
  Impact: number | string | null;
  IA: boolean | string | number | null;
  Requis: boolean | string | number | null;
  Actif: boolean | string | number | null;
  Ordre: number | string | null;
}

interface NocoDBResponse {
  list: NocoDBFeatureRecord[];
}

function parseNumber(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = typeof value === 'number' ? value : parseFloat(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function parseBoolean(value: boolean | string | number | null | undefined): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1' || normalized === 'yes';
  }
  return false;
}

function parseFeature(record: NocoDBFeatureRecord): Feature {
  return {
    id: record.Feature_ID,
    nameFr: record.Nom_FR ?? '',
    nameEn: record.Nom_EN ?? record.Nom_FR ?? '',
    descFr: record.Description_FR ?? '',
    descEn: record.Description_EN ?? record.Description_FR ?? '',
    categoryFr: record.Categorie_FR ?? '',
    categoryEn: record.Categorie_EN ?? record.Categorie_FR ?? '',
    phase: record.Phase ?? '',
    dev: parseNumber(record.Prix_Dev),
    fixedMonthly: parseNumber(record.Cout_Fixe_Mensuel),
    perRequest: parseNumber(record.Cout_Par_Demande),
    impact: parseNumber(record.Impact),
    ai: parseBoolean(record.IA),
    required: parseBoolean(record.Requis),
    order: parseNumber(record.Ordre),
  };
}

export async function GET(): Promise<NextResponse> {
  if (!NOCODB_API_TOKEN || !FEATURES_TABLE_ID) {
    console.error('NOCODB_API_TOKEN or NOCODB_FEATURES_TABLE_ID not configured');
    return NextResponse.json(
      { success: false, error: 'Server configuration error' },
      { status: 500 }
    );
  }

  try {
    const url = `${NOCODB_BASE_URL}/${FEATURES_TABLE_ID}/records?limit=200`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'xc-token': NOCODB_API_TOKEN,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      console.error('NocoDB features API error:', response.status, await response.text());
      return NextResponse.json(
        { success: false, error: 'Failed to fetch features' },
        { status: 500 }
      );
    }

    const data: NocoDBResponse = await response.json();

    // Keep only active rows with a valid id, then localize-ready parse and sort
    const features = data.list
      .filter((record) => record.Feature_ID && parseBoolean(record.Actif))
      .map(parseFeature)
      .sort((a, b) => a.order - b.order);

    return NextResponse.json({ success: true, features });
  } catch (error) {
    console.error('Error fetching features:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
