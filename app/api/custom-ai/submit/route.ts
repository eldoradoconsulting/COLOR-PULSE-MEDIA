import { NextRequest, NextResponse } from 'next/server';
import { customAISubmitSchema, type CustomAISubmitInput } from '@/lib/custom-ai/validation';

const NOCODB_BASE_URL = 'https://a2db.a2cloud.link/api/v2/tables';
const NOCODB_API_TOKEN = process.env.NOCODB_API_TOKEN;
const SUBMISSIONS_TABLE_ID = process.env.NOCODB_AI_SUBMISSIONS_TABLE_ID;
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;

interface NocoDBCreateResponse {
  Id: number;
  [key: string]: unknown;
}

function formatEuro(value: number): string {
  return Math.round(value).toLocaleString('fr-FR');
}

// Escape user-supplied text before interpolating into a Telegram Markdown message
function escapeMarkdown(text: string): string {
  return text.replace(/([*_`[\]])/g, '\\$1');
}

async function sendTelegramNotification(submission: CustomAISubmitInput): Promise<void> {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
    console.warn('Telegram credentials not configured');
    return;
  }

  const { client } = submission;
  const modulesList = submission.features
    .map((feature) => `  • ${escapeMarkdown(feature.name)} (${formatEuro(feature.dev)} €)`)
    .join('\n');

  const company = client.company ? ` — ${escapeMarkdown(client.company)}` : '';

  const message = `🤖 *Nouvelle sélection Assistant IA !*

🔖 Référence: *${escapeMarkdown(submission.reference)}*
👤 Client: ${escapeMarkdown(client.name)}${company}
📧 Email: ${escapeMarkdown(client.email)}
📞 Téléphone: ${escapeMarkdown(client.phone)}
🌍 Langue: ${submission.locale.toUpperCase()}

📊 Volume estimé: ${submission.volume} demandes/mois
🧩 ${submission.features.length} module(s) sélectionné(s):
${modulesList}

💵 *Développement: ${formatEuro(submission.totalDev)} € HT*
🔁 *Charges mensuelles: ${formatEuro(submission.totalMonthly)} €/mois*

⏳ Statut: Nouveau — à recontacter`;

  try {
    const telegramUrl = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
    await fetch(telegramUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text: message,
        parse_mode: 'Markdown',
      }),
    });
  } catch (error) {
    console.error('Telegram notification error:', error);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const body = await request.json();

    const parseResult = customAISubmitSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid data', details: parseResult.error.issues },
        { status: 400 }
      );
    }

    const submission = parseResult.data;

    if (!NOCODB_API_TOKEN || !SUBMISSIONS_TABLE_ID) {
      console.error('NOCODB_API_TOKEN or NOCODB_AI_SUBMISSIONS_TABLE_ID not configured');
      return NextResponse.json(
        { success: false, error: 'Server configuration error' },
        { status: 500 }
      );
    }

    const modulesText = submission.features
      .map((feature) => `${feature.name} (${formatEuro(feature.dev)} €)`)
      .join('\n');

    const submissionData: Record<string, unknown> = {
      Reference: submission.reference,
      Nom: submission.client.name,
      Entreprise: submission.client.company || null,
      Email: submission.client.email,
      Telephone: submission.client.phone,
      Volume_Mensuel: submission.volume,
      Total_Developpement: submission.totalDev,
      Total_Mensuel: submission.totalMonthly,
      Cout_Fixe: submission.fixedMonthly,
      Cout_Par_Demande: submission.perRequest,
      Nb_Modules: submission.features.length,
      Modules: modulesText,
      Modules_IDs: submission.features.map((feature) => feature.id).join(','),
      Langue: submission.locale,
      Statut: 'nouveau',
      Date: new Date().toISOString(),
    };

    const url = `${NOCODB_BASE_URL}/${SUBMISSIONS_TABLE_ID}/records`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'xc-token': NOCODB_API_TOKEN,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(submissionData),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('NocoDB create error:', response.status, errorText);
      return NextResponse.json(
        { success: false, error: 'Failed to save submission' },
        { status: 500 }
      );
    }

    const createdRecord: NocoDBCreateResponse = await response.json();

    await sendTelegramNotification(submission);

    return NextResponse.json({
      success: true,
      submissionId: createdRecord.Id,
      reference: submission.reference,
      message: 'Submission saved successfully',
    });
  } catch (error) {
    console.error('Error submitting custom AI selection:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
