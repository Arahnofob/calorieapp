import Anthropic from '@anthropic-ai/sdk';

/**
 * Claude provider for the AI features (meal photo scan, nutrition label reader,
 * meal ideas, refine).
 *
 * The rest of the app builds OpenAI-style chat messages; this module converts
 * them to the Claude Messages API and calls it with the official Anthropic SDK.
 * It is used whenever ANTHROPIC_API_KEY is set on the server.
 */

export const DEFAULT_CLAUDE_MODEL = 'claude-haiku-5-5';
/**
 * Photo work (meal photos, nutrition labels, refining a scanned meal) needs
 * better judgement of portions and ingredients than the fast model has, so it
 * uses a smarter model. Text-only tasks stay on the fast, cheaper one.
 */
export const DEFAULT_VISION_MODEL = 'claude-sonnet-5-5';
/** Models that take server-side refusal fallback ("default" routing). */
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const MODELS_WITH_FALLBACK = /^claude-(sonnet-5-5|opus-5-5|opus-5|fable-5-[12]|mythos-5-[12])$/;
const DEFAULT_TIMEOUT_MS = 45_000;
// Thinking tokens count toward max_tokens, so leave generous room above the
// size of the JSON answer the routes ask for.
const MIN_MAX_TOKENS = 8_000;

type ClaudeImageMediaType = 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';
const SUPPORTED_IMAGE_TYPES = new Set<ClaudeImageMediaType>([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
]);

export type ClaudeEffort = 'low' | 'medium' | 'high';

export interface ClaudeConfig {
  isConfigured: boolean;
  apiKey: string;
  model: string;
  effort: ClaudeEffort;
  /** Model and effort for photo work (see DEFAULT_VISION_MODEL). */
  visionModel: string;
  visionEffort: ClaudeEffort;
  /** Needed only for organization-wide keys that are not scoped to one workspace. */
  workspaceId: string;
}

export function getClaudeConfig(): ClaudeConfig {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim() || '';
  const model = process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_CLAUDE_MODEL;
  const rawEffort = process.env.ANTHROPIC_EFFORT?.trim().toLowerCase();
  const effort: ClaudeEffort =
    rawEffort === 'medium' || rawEffort === 'high' ? rawEffort : 'low';
  const workspaceId = process.env.ANTHROPIC_WORKSPACE_ID?.trim() || '';
  const visionModel = process.env.ANTHROPIC_VISION_MODEL?.trim() || DEFAULT_VISION_MODEL;
  const rawVisionEffort = process.env.ANTHROPIC_VISION_EFFORT?.trim().toLowerCase();
  const visionEffort: ClaudeEffort =
    rawVisionEffort === 'low' || rawVisionEffort === 'high' ? rawVisionEffort : 'medium';
  return { isConfigured: apiKey.length > 0, apiKey, model, effort, visionModel, visionEffort, workspaceId };
}

export class ClaudeRequestError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ClaudeRequestError';
    this.status = status;
  }
}

interface OpenAiTextPart {
  type: 'text';
  text: string;
}

interface OpenAiImagePart {
  type: 'image_url';
  image_url: { url: string } | string;
}

function parseDataUrl(url: string): { mediaType: string; data: string } | null {
  const match = /^data:([^;,]+);base64,([\s\S]+)$/.exec(url.trim());
  if (!match) return null;
  return { mediaType: match[1].toLowerCase(), data: match[2] };
}

function toClaudeImage(part: OpenAiImagePart): Anthropic.ImageBlockParam {
  const url = typeof part.image_url === 'string' ? part.image_url : part.image_url?.url;
  if (typeof url !== 'string' || url.length === 0) {
    throw new ClaudeRequestError('Image is missing its data', 400);
  }

  const parsed = parseDataUrl(url);
  if (parsed) {
    const mediaType = (parsed.mediaType === 'image/jpg' ? 'image/jpeg' : parsed.mediaType) as ClaudeImageMediaType;
    if (!SUPPORTED_IMAGE_TYPES.has(mediaType)) {
      throw new ClaudeRequestError(
        `Unsupported image type ${parsed.mediaType}. Use JPEG, PNG, GIF or WebP.`,
        400
      );
    }
    return { type: 'image', source: { type: 'base64', media_type: mediaType, data: parsed.data } };
  }

  if (/^https:\/\//i.test(url)) {
    return { type: 'image', source: { type: 'url', url } };
  }
  throw new ClaudeRequestError('Image must be a base64 data URL or an https URL', 400);
}

function toClaudeContent(content: unknown): string | Anthropic.ContentBlockParam[] {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) {
    throw new ClaudeRequestError('Unsupported message content', 400);
  }

  const images: Anthropic.ImageBlockParam[] = [];
  const texts: Anthropic.TextBlockParam[] = [];
  for (const raw of content) {
    const part = raw as OpenAiTextPart | OpenAiImagePart;
    if (part?.type === 'text' && typeof part.text === 'string') {
      if (part.text.trim()) texts.push({ type: 'text', text: part.text });
    } else if (part?.type === 'image_url') {
      images.push(toClaudeImage(part));
    }
  }
  // Images before the instructions works best for Claude's vision.
  return [...images, ...texts];
}

/** Converts OpenAI-style chat messages into a Claude Messages API request body. */
export function toClaudeRequest(messages: unknown[]): {
  system?: string;
  messages: Anthropic.MessageParam[];
} {
  const systemParts: string[] = [];
  const converted: Anthropic.MessageParam[] = [];

  for (const raw of messages) {
    const message = raw as { role?: unknown; content?: unknown };
    if (message?.role === 'system') {
      const text = toClaudeContent(message.content);
      systemParts.push(
        typeof text === 'string'
          ? text
          : text
              .filter((b): b is Anthropic.TextBlockParam => b.type === 'text')
              .map((b) => b.text)
              .join('\n')
      );
    } else if (message?.role === 'user' || message?.role === 'assistant') {
      converted.push({ role: message.role, content: toClaudeContent(message.content) });
    }
  }

  if (converted.length === 0 || converted[0].role !== 'user') {
    throw new ClaudeRequestError('A Claude request must start with a user message', 400);
  }

  return {
    system: systemParts.length > 0 ? systemParts.join('\n\n') : undefined,
    messages: converted,
  };
}

/** The parts of a (beta or regular) Messages reply this module reads. */
interface ClaudeReply {
  stop_reason: string | null;
  model: string;
  content: ReadonlyArray<{ type: string }>;
}

export interface ClaudeCallOptions {
  maxTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  /**
   * JSON schema for the reply (structured outputs): Claude's answer is then
   * guaranteed to be valid JSON of this shape, instead of free text that has
   * to be parsed and can occasionally be malformed.
   */
  jsonSchema?: Record<string, unknown>;
  /** 'vision' uses the smarter photo model (meal photos, labels, refining a scanned meal). */
  tier?: 'fast' | 'vision';
}

let cachedClient: { cacheKey: string; client: Anthropic } | null = null;

function getClient(apiKey: string, workspaceId: string): Anthropic {
  const cacheKey = `${apiKey}|${workspaceId}`;
  if (!cachedClient || cachedClient.cacheKey !== cacheKey) {
    cachedClient = {
      cacheKey,
      client: new Anthropic({
        apiKey,
        maxRetries: 2,
        // Organization-wide keys must name the workspace to bill.
        ...(workspaceId ? { defaultHeaders: { 'anthropic-workspace-id': workspaceId } } : {}),
      }),
    };
  }
  return cachedClient.client;
}

export function resetClaudeClientForTests(): void {
  cachedClient = null;
}

function toRequestError(err: unknown): ClaudeRequestError {
  if (err instanceof ClaudeRequestError) return err;
  if (err instanceof Anthropic.AuthenticationError) {
    return new ClaudeRequestError(
      'Claude rejected the API key. Check ANTHROPIC_API_KEY in your server settings.',
      502
    );
  }
  if (err instanceof Anthropic.PermissionDeniedError) {
    return new ClaudeRequestError(
      'This Anthropic API key is not allowed to use the configured model.',
      502
    );
  }
  if (err instanceof Anthropic.NotFoundError) {
    return new ClaudeRequestError(
      'The Claude model in ANTHROPIC_MODEL was not found.',
      502
    );
  }
  if (err instanceof Anthropic.RateLimitError) {
    return new ClaudeRequestError(
      'Claude is busy or the monthly spend limit was reached. Try again in a moment.',
      429
    );
  }
  if (err instanceof Anthropic.BadRequestError) {
    if (/workspace/i.test(err.message)) {
      return new ClaudeRequestError(
        'This Anthropic API key is not tied to a workspace. Create a key inside a workspace in the Anthropic Console, or set ANTHROPIC_WORKSPACE_ID in Vercel, then redeploy.',
        400
      );
    }
    return new ClaudeRequestError(`Claude could not process this request: ${err.message}`, 400);
  }
  if (err instanceof Anthropic.APIConnectionTimeoutError) {
    return new ClaudeRequestError('Claude took too long to answer. Please try again.', 504);
  }
  if (err instanceof Anthropic.APIUserAbortError) {
    return new ClaudeRequestError('Request cancelled', 499);
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return new ClaudeRequestError('Could not reach Claude. Check your connection.', 502);
  }
  if (err instanceof Anthropic.APIError) {
    return new ClaudeRequestError(`Claude API error: ${err.message}`, err.status ?? 502);
  }
  const message = err instanceof Error ? err.message : String(err);
  return new ClaudeRequestError(`Claude request failed: ${message}`, 502);
}

/**
 * Sends OpenAI-style messages to Claude and returns the text of the reply.
 * Uses adaptive thinking (the model default) at low effort: the answers are
 * short structured estimates, so low effort keeps them fast and cheap.
 */
export async function callClaude(
  messages: unknown[],
  options: ClaudeCallOptions = {}
): Promise<{ content: string; model: string }> {
  const config = getClaudeConfig();
  if (!config.isConfigured) {
    throw new ClaudeRequestError('ANTHROPIC_API_KEY is not set on the server.', 503);
  }

  const request = toClaudeRequest(messages);
  const client = getClient(config.apiKey, config.workspaceId);

  const model = options.tier === 'vision' ? config.visionModel : config.model;
  const effort = options.tier === 'vision' ? config.visionEffort : config.effort;
  const useFallback = MODELS_WITH_FALLBACK.test(model);

  const send = (jsonSchema: Record<string, unknown> | undefined): Promise<ClaudeReply> => {
    const body = {
      model,
      max_tokens: Math.max(options.maxTokens ?? 0, MIN_MAX_TOKENS),
      output_config: {
        effort,
        ...(jsonSchema ? { format: { type: 'json_schema' as const, schema: jsonSchema } } : {}),
      },
      ...(request.system ? { system: request.system } : {}),
      messages: request.messages,
    };
    const requestOptions = {
      timeout: Math.max(options.timeoutMs ?? 0, DEFAULT_TIMEOUT_MS),
      signal: options.signal,
    };
    // On models that support it, a policy decline is retried server-side on
    // the model's default fallback (opt-in; harmless for food photos).
    return useFallback
      ? client.beta.messages.create(
          { ...(body as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming), betas: [FALLBACK_BETA], fallbacks: 'default' },
          requestOptions
        )
      : client.messages.create(body as Anthropic.MessageCreateParamsNonStreaming, requestOptions);
  };

  let response: ClaudeReply;
  try {
    try {
      response = await send(options.jsonSchema);
    } catch (err: unknown) {
      // Safety net: if the model or account refuses the reply schema, ask once
      // more the old way (free JSON, still validated by the app).
      if (options.jsonSchema && err instanceof Anthropic.BadRequestError && /schema|output_config|format/i.test(err.message)) {
        console.error('Claude refused the reply schema; retrying without it:', err.message);
        response = await send(undefined);
      } else {
        throw err;
      }
    }
  } catch (err: unknown) {
    throw toRequestError(err);
  }

  if (response.stop_reason === 'refusal') {
    throw new ClaudeRequestError(
      'Claude declined to analyse this. Try a different photo or description.',
      422
    );
  }
  if (response.stop_reason === 'max_tokens') {
    throw new ClaudeRequestError('Claude ran out of room before finishing. Please try again.', 502);
  }

  const text = response.content
    .map((block) => {
      const text = (block as { text?: unknown }).text;
      return block.type === 'text' && typeof text === 'string' ? text : '';
    })
    .join('')
    .trim();

  if (!text) {
    throw new ClaudeRequestError('Claude returned an empty answer', 502);
  }
  return { content: text, model: response.model || model };
}
