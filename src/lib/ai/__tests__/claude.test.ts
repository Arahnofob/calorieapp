// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callClaude,
  DEFAULT_CLAUDE_MODEL,
  getClaudeConfig,
  resetClaudeClientForTests,
  toClaudeRequest,
} from '../claude';
import { clearAiRuntimeCaches, getServerAiConfig } from '../openai-compat';
import { POST as mealScanPost } from '@/app/api/ai/meal-scan/route';

const TINY_JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBD';

function claudeReply(text: string, stopReason = 'end_turn') {
  return new Response(
    JSON.stringify({
      id: 'msg_test',
      type: 'message',
      role: 'assistant',
      model: DEFAULT_CLAUDE_MODEL,
      content: [
        { type: 'thinking', thinking: '', signature: 'sig' },
        { type: 'text', text },
      ],
      stop_reason: stopReason,
      stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 20 },
    }),
    { status: 200, headers: { 'content-type': 'application/json' } }
  );
}

describe('Claude provider', () => {
  const saved = { ...process.env };

  beforeEach(() => {
    delete process.env.ANTHROPIC_MODEL;
    delete process.env.ANTHROPIC_EFFORT;
    delete process.env.ANTHROPIC_WORKSPACE_ID;
    delete process.env.AI_BASE_URL;
    delete process.env.SYNC_ACCESS_KEY;
    process.env.ANTHROPIC_API_KEY = 'sk-ant-test-key';
    resetClaudeClientForTests();
    clearAiRuntimeCaches();
  });

  afterEach(() => {
    process.env = { ...saved };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetClaudeClientForTests();
  });

  it('defaults to Claude Haiku 5.5 at low effort and takes over the AI config', () => {
    expect(getClaudeConfig()).toMatchObject({
      isConfigured: true,
      model: 'claude-haiku-5-5',
      effort: 'low',
    });
    const config = getServerAiConfig();
    expect(config.provider).toBe('anthropic');
    expect(config.isConfigured).toBe(true);
    expect(config.model).toBe('claude-haiku-5-5');

    delete process.env.ANTHROPIC_API_KEY;
    expect(getServerAiConfig().provider).toBe('openai-compat');
  });

  it('converts OpenAI-style messages, putting images (as base64 blocks) before text', () => {
    const request = toClaudeRequest([
      { role: 'system', content: 'Be precise.' },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'What is this meal?' },
          { type: 'image_url', image_url: { url: TINY_JPEG } },
        ],
      },
    ]);
    expect(request.system).toBe('Be precise.');
    expect(request.messages).toEqual([
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: 'image/jpeg', data: '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBD' },
          },
          { type: 'text', text: 'What is this meal?' },
        ],
      },
    ]);
  });

  it('rejects image types Claude cannot read', () => {
    expect(() =>
      toClaudeRequest([
        { role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/heic;base64,AAAA' } }] },
      ])
    ).toThrow(/Unsupported image type/);
  });

  it('sends a valid Messages API request (no temperature) and returns only the text', async () => {
    const fetchMock = vi.fn().mockResolvedValue(claudeReply('{"items":[]}'));
    vi.stubGlobal('fetch', fetchMock);

    const result = await callClaude([{ role: 'user', content: 'Hello' }], { maxTokens: 1500 });
    expect(result.content).toBe('{"items":[]}');

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('https://api.anthropic.com/v1/messages');
    const body = JSON.parse(String((init as RequestInit).body));
    expect(body).toMatchObject({
      model: 'claude-haiku-5-5',
      max_tokens: 8000,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: 'Hello' }],
    });
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('thinking');
  });

  it('sends the workspace header for organization-wide keys when ANTHROPIC_WORKSPACE_ID is set', async () => {
    process.env.ANTHROPIC_WORKSPACE_ID = 'wrkspc_test123';
    const fetchMock = vi.fn().mockResolvedValue(claudeReply('ok'));
    vi.stubGlobal('fetch', fetchMock);
    await callClaude([{ role: 'user', content: 'Hello' }]);
    const headers = new Headers((fetchMock.mock.calls[0][1] as RequestInit).headers);
    expect(headers.get('anthropic-workspace-id')).toBe('wrkspc_test123');
  });

  it('explains the workspace error in plain words', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            type: 'error',
            error: {
              type: 'invalid_request_error',
              message: 'This API key is not scoped to a workspace, so this request must include the anthropic-workspace-id header',
            },
          }),
          { status: 400, headers: { 'content-type': 'application/json' } }
        )
      )
    );
    await expect(callClaude([{ role: 'user', content: 'x' }])).rejects.toThrow(/ANTHROPIC_WORKSPACE_ID/);
  });

  it('turns refusals into a friendly error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(claudeReply('', 'refusal')));
    await expect(callClaude([{ role: 'user', content: 'x' }])).rejects.toMatchObject({
      status: 422,
    });
  });

  it('runs the meal photo scan end to end through Claude', async () => {
    const items = {
      items: [
        {
          name: 'Oatmeal with blueberries',
          grams: 250,
          per100g: { calories: 90, protein: 3, carbs: 16, fat: 1.5, fiber: 2.5 },
          microsPer100g: { potassiumMg: 80 },
        },
      ],
    };
    const fetchMock = vi.fn().mockResolvedValue(claudeReply(JSON.stringify(items)));
    vi.stubGlobal('fetch', fetchMock);

    const res = await mealScanPost(
      new Request('http://localhost/api/ai/meal-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: TINY_JPEG, contextPrompt: 'half portion, with honey' }),
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.items).toHaveLength(1);
    expect(data.items[0].name).toMatch(/oatmeal/i);
    expect(data.items[0].grams).toBe(250);

    const body = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
    expect(body.messages[0].content[0].type).toBe('image');
    expect(body.messages[0].content[1].text).toContain('half portion, with honey');
  });

  it('never leaks the API key in errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            type: 'error',
            error: { type: 'invalid_request_error', message: 'bad key sk-ant-test-key' },
          }),
          { status: 400, headers: { 'content-type': 'application/json' } }
        )
      )
    );
    const res = await mealScanPost(
      new Request('http://localhost/api/ai/meal-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contextPrompt: 'two eggs' }),
      })
    );
    const data = await res.json();
    expect(res.status).toBe(400);
    expect(JSON.stringify(data)).not.toContain('sk-ant-test-key');
  });
});

describe('structured outputs (reply schema)', () => {
  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
    resetClaudeClientForTests();
    clearAiRuntimeCaches();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.ANTHROPIC_API_KEY;
  });

  it('sends the schema as output_config.format', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(claudeReply('{"items":[]}'));
    const schema = { type: 'object', additionalProperties: false, required: ['items'], properties: { items: { type: 'array', items: { type: 'string' } } } };
    await callClaude([{ role: 'user', content: 'x' }], { jsonSchema: schema });
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.output_config.format).toEqual({ type: 'json_schema', schema });
    expect(body.output_config.effort).toBeDefined();
  });

  it('retries once without the schema if Claude refuses it', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'output_config.format: schema is too complex' } }), {
          status: 400,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(claudeReply('{"items":[]}'));
    const result = await callClaude([{ role: 'user', content: 'x' }], { jsonSchema: { type: 'object' } });
    expect(result.content).toBe('{"items":[]}');
    const second = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(second.output_config.format).toBeUndefined();
  });
});

describe('smarter model for photos', () => {
  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
    delete process.env.ANTHROPIC_VISION_MODEL;
    delete process.env.ANTHROPIC_VISION_EFFORT;
    resetClaudeClientForTests();
    clearAiRuntimeCaches();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.ANTHROPIC_API_KEY;
  });

  it('photo work uses Claude Sonnet 5.5 at medium effort with server-side fallback; text stays on the fast model', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => claudeReply('{"items":[]}'));
    await callClaude([{ role: 'user', content: 'photo' }], { tier: 'vision' });
    const [url1, init1] = fetchMock.mock.calls[0];
    const body1 = JSON.parse(String(init1?.body));
    expect(body1.model).toBe('claude-sonnet-5-5');
    expect(body1.output_config.effort).toBe('medium');
    expect(body1.fallbacks).toBe('default');
    expect(String(url1)).toContain('/v1/messages');
    const headers1 = new Headers(init1?.headers as HeadersInit);
    expect(headers1.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
    expect(body1.temperature).toBeUndefined();

    await callClaude([{ role: 'user', content: 'text' }]);
    const body2 = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(body2.model).toBe(DEFAULT_CLAUDE_MODEL);
    expect(body2.fallbacks).toBeUndefined();
  });

  it('the photo model and its effort can be changed in Vercel', () => {
    process.env.ANTHROPIC_VISION_MODEL = 'claude-opus-5-5';
    process.env.ANTHROPIC_VISION_EFFORT = 'high';
    expect(getClaudeConfig()).toMatchObject({ visionModel: 'claude-opus-5-5', visionEffort: 'high' });
    delete process.env.ANTHROPIC_VISION_MODEL;
    delete process.env.ANTHROPIC_VISION_EFFORT;
  });
});
