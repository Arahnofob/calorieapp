import { NextResponse } from 'next/server';
import { getServerAiConfig, callVisionChatCompletion, AiServiceError } from '@/lib/ai/openai-compat';
import { parseAiJsonResponse, AiLabelOcrResponseSchema, LABEL_OCR_JSON_SCHEMA } from '@/lib/ai/schemas';
import { NO_STORE_HEADERS, requireSyncAuth } from '@/lib/auth/sync-auth';

export const maxDuration = 60;

export async function POST(request: Request) {
  const authError = await requireSyncAuth(request);
  if (authError) return authError;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json(
      { error: 'Request body must be a JSON object' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { imageDataUrl } = body as { imageDataUrl?: string };

  if (!imageDataUrl || typeof imageDataUrl !== 'string' || !imageDataUrl.startsWith('data:')) {
    return NextResponse.json(
      { error: 'Missing or invalid imageDataUrl: must be a valid base64 data URL' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const config = getServerAiConfig();
  if (!config.isConfigured) {
    return NextResponse.json(
      { error: 'AI service is not configured. Please set server environment variables.' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const promptText = [
    'Output JSON immediately without extended thinking.',
    'Extract nutrition facts from this label image: optional name, optional brand, servingSize (>0), servingUnit ("g"|"ml"|"serving"), calories, protein, carbs, fat, and optional fiber, sodiumMg, potassiumMg, calciumMg, ironMg, vitaminCMg, sugarG, addedSugarG, saturatedFatG, cholesterolMg, caffeineMg, alcoholG per serving.',
    'Use "" for name or brand when not visible. Put the optional values that ARE printed on the label in "extras" as {field, value}; leave out what is not shown. Use "g", "ml", or "serving" for servingUnit.',
    'Return a JSON object like this example:',
    '{"name":"Product Name","brand":"Brand","servingSize":30,"servingUnit":"g","calories":150,"protein":5,"carbs":25,"fat":3,"extras":[{"field":"fiber","value":2},{"field":"sodiumMg","value":140},{"field":"sugarG","value":8},{"field":"saturatedFatG","value":1}]}',
  ].join('\n');

  try {
    const rawAiOutput = await callVisionChatCompletion(
      [
        {
          role: 'user',
          content: [
            { type: 'text', text: promptText },
            {
              type: 'image_url',
              image_url: {
                url: imageDataUrl,
              },
            },
          ],
        },
      ],
      {
        temperature: 0,
        maxTokens: 2000,
        signal: request.signal,
        jsonSchema: LABEL_OCR_JSON_SCHEMA,
        tier: 'vision',
      }
    );

    const parsed = parseAiJsonResponse(rawAiOutput, AiLabelOcrResponseSchema);
    return NextResponse.json(parsed, { status: 200, headers: NO_STORE_HEADERS });
  } catch (err: unknown) {
    if (err instanceof AiServiceError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status, headers: NO_STORE_HEADERS }
      );
    }
    const message = err instanceof Error ? err.message : 'Failed to scan nutrition label';
    return NextResponse.json(
      { error: message },
      { status: 422, headers: NO_STORE_HEADERS }
    );
  }
}
