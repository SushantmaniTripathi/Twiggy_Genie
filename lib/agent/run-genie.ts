import {
  convertToModelMessages,
  generateText,
  isStepCount,
  streamText,
  type UIMessage,
} from 'ai';
import { getDomainService, type ProfileRecord } from '@/lib/domain';
import {
  detectHinglishStyle,
  evaluateConfirmationGate,
  type GateDecision,
} from './confirmation-gate';
import { openMcpToolsForUser } from './mcp-client';
import { extractRetryAfterMs, getAgentModel } from './model';
import { buildGenieSystemPrompt } from './prompt';
import { fetchWeatherContext, type WeatherContext } from './weather';

const MAX_HISTORY_MESSAGES = 6;
const MAX_AGENT_STEPS = 6;

function extractTextFromUIMessage(msg: UIMessage): string {
  if (!Array.isArray(msg.parts)) return '';
  return msg.parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text' && typeof (p as { text?: unknown }).text === 'string')
    .map((p) => p.text)
    .join('\n')
    .trim();
}

export function extractConversationContext(messages: UIMessage[]) {
  const trimmed = messages.slice(-MAX_HISTORY_MESSAGES);
  const lastUser = [...trimmed].reverse().find((m) => m.role === 'user');
  const latestUserText = lastUser ? extractTextFromUIMessage(lastUser) : '';
  const assistantTexts = trimmed
    .filter((m) => m.role === 'assistant')
    .map((m) => {
      const text = extractTextFromUIMessage(m);
      const toolJson = Array.isArray(m.parts)
        ? m.parts
            .filter((p) => p.type.startsWith('tool-') || p.type === 'dynamic-tool')
            .map((p) => {
              try {
                return JSON.stringify((p as { output?: unknown }).output ?? '');
              } catch {
                return '';
              }
            })
            .join(' ')
        : '';
      return `${text} ${toolJson}`.trim();
    });
  const previousAssistantText = assistantTexts.at(-1) ?? '';
  const earlierConversationText = assistantTexts.join('\n');
  return { trimmed, latestUserText, previousAssistantText, earlierConversationText };
}

export interface PreparedGenieTurn {
  profile: ProfileRecord;
  weather: WeatherContext | null;
  gate: GateDecision;
  systemPrompt: string;
  modelId: string;
  provider: string;
  close: () => Promise<void>;
  tools: Awaited<ReturnType<typeof openMcpToolsForUser>>['tools'];
  modelMessages: Awaited<ReturnType<typeof convertToModelMessages>>;
  model: ReturnType<typeof getAgentModel>['model'];
}

export async function prepareGenieTurn(params: {
  userId: string;
  bearerToken: string;
  baseUrl: string;
  messages: UIMessage[];
  revokeOnClose?: () => Promise<void>;
  explicitButtonConfirmationId?: string;
  explicitButtonConfirmHighValue?: boolean;
  includeWeather?: boolean;
}): Promise<PreparedGenieTurn> {
  const domain = getDomainService();
  const profile = await domain.getProfile(params.userId);
  const turnStartedAtMs = Date.now();
  const { trimmed, latestUserText, previousAssistantText, earlierConversationText } =
    extractConversationContext(params.messages);

  const [activePreviews, weather] = await Promise.all([
    domain.listActivePreviews(params.userId),
    params.includeWeather === false ? Promise.resolve(null) : fetchWeatherContext(profile.lat, profile.lng),
  ]);

  const gate = evaluateConfirmationGate({
    activePreviews,
    latestUserText,
    previousAssistantText,
    earlierConversationText,
    turnStartedAtMs,
    explicitButtonConfirmationId: params.explicitButtonConfirmationId,
    explicitButtonConfirmHighValue: params.explicitButtonConfirmHighValue,
  });

  const hinglish = detectHinglishStyle(latestUserText);
  const systemPrompt = buildGenieSystemPrompt({
    profile,
    weather,
    hinglish,
    placeOrderEnabled: gate.allowPlaceOrder,
  });

  const { model, modelId, provider } = getAgentModel();
  const mcpSession = await openMcpToolsForUser({
    baseUrl: params.baseUrl,
    bearerToken: params.bearerToken,
    gate,
    onCleanup: params.revokeOnClose,
  });

  // Compact older tool results to stay well within Groq free-tier 8,000 TPM limits.
  const compacted = trimmed.map((msg, idx) => {
    const isLatestAssistant = idx >= trimmed.length - 2;
    if (msg.role !== 'assistant' || !Array.isArray(msg.parts)) return msg;
    return {
      ...msg,
      parts: msg.parts.map((part) => {
        if ((part.type.startsWith('tool-') || part.type === 'dynamic-tool') && 'output' in part) {
          if (isLatestAssistant) return part;
          const raw = part.output;
          const text = (() => {
            try {
              const s = JSON.stringify(raw ?? '');
              return s.length > 220 ? `${s.slice(0, 220)}…[truncated]` : s;
            } catch {
              return '[done]';
            }
          })();
          return { ...part, output: { summary: text } };
        }
        return part;
      }),
    };
  }) as UIMessage[];
  const modelMessages = await convertToModelMessages(compacted);

  return {
    profile,
    weather,
    gate,
    systemPrompt,
    modelId,
    provider,
    tools: mcpSession.tools,
    modelMessages,
    model,
    close: mcpSession.close,
  };
}

export async function streamGenieTurn(prepared: PreparedGenieTurn) {
  return streamText({
    model: prepared.model,
    system: prepared.systemPrompt,
    messages: prepared.modelMessages,
    tools: prepared.tools,
    stopWhen: isStepCount(MAX_AGENT_STEPS),
    temperature: 0.2,
  });
}

export async function runGenieGenerateWithRetry(prepared: PreparedGenieTurn, maxRetries = 2) {
  let attempt = 0;
  while (true) {
    try {
      return await generateText({
        model: prepared.model,
        system: prepared.systemPrompt,
        messages: prepared.modelMessages,
        tools: prepared.tools,
        stopWhen: isStepCount(MAX_AGENT_STEPS),
        temperature: 0.2,
      });
    } catch (error) {
      const retryMs = extractRetryAfterMs(error);
      if (retryMs !== null && attempt < maxRetries) {
        attempt += 1;
        await new Promise((resolve) => setTimeout(resolve, retryMs));
        continue;
      }
      throw error;
    }
  }
}