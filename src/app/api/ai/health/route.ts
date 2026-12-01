import { NextResponse } from 'next/server';
import {
  getServerAiConfig,
  callVisionChatCompletionWithMeta,
  sanitizeError,
} from '@/lib/ai/openai-compat';
import { NO_STORE_HEADERS, requireSyncAuth } from '@/lib/auth/sync-auth';
import { getClaudeConfig } from '@/lib/ai/claude';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request?: Request) {
  const authError = await requireSyncAuth(request);
  if (authError) return authError;

  const config = getServerAiConfig();

  const headers = NO_STORE_HEADERS;

  if (!config.isConfigured) {
    return NextResponse.json(
      {
        configured: false,
        model: '',
        reachable: false,
      },
      { status: 200, headers }
    );
  }

  // With Claude, also check the smarter photo model (it can differ in access or limits).
  const visionProbe =
    config.provider === 'anthropic'
      ? callVisionChatCompletionWithMeta([{ role: 'user', content: 'Respond with OK' }], {
          timeoutMs: 45000,
          responseFormat: false,
          tier: 'vision',
        }).then(
          (r) => ({ visionModel: r.model, visionReachable: true as const }),
          (err: unknown) => ({
            visionModel: getClaudeConfig().visionModel,
            visionReachable: false as const,
            visionError: sanitizeError(err instanceof Error ? err.message : String(err), config.apiKeys, config.customHeaders),
          })
        )
      : Promise.resolve({});

  try {
    // Perform a lightweight probe (with parallel ping across fallback candidates if configured)
    const [result, vision] = await Promise.all([
      callVisionChatCompletionWithMeta([{ role: 'user', content: 'Respond with OK' }], {
        timeoutMs: 45000,
        responseFormat: false,
      }),
      visionProbe,
    ]);

    return NextResponse.json(
      {
        configured: true,
        model: result.model,
        reachable: true,
        ...vision,
      },
      { status: 200, headers }
    );
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const safeError = sanitizeError(rawMsg, config.apiKeys, config.customHeaders);

    return NextResponse.json(
      {
        configured: true,
        model: config.model,
        reachable: false,
        error: safeError,
      },
      { status: 200, headers }
    );
  }
}
