import {
  convertToModelMessages,
  generateText,
  isStepCount,
  streamText,
  type UIMessage,
} from 'ai';
import { checkDishSafeForProfile, getDomainService, type ProfileRecord } from '@/lib/domain';
import {
  detectHinglishStyle,
  evaluateConfirmationGate,
  type GateDecision,
} from './confirmation-gate';
import { openMcpToolsForUser } from './mcp-client';
import {
  extractRetryAfterMs,
  getAgentModelCandidates,
  isProviderLimitError,
  type ModelCandidate,
} from './model';
import { buildGenieSystemPrompt } from './prompt';
import { computeMonotonicSessionConstraints } from './session-constraints';
import { fetchWeatherContext, type WeatherContext } from './weather';

const MAX_HISTORY_MESSAGES = 6;
const MAX_AGENT_STEPS = 6;

function extractTextFromUIMessage(msg: UIMessage): string {
  if (!Array.isArray(msg.parts)) return '';
  return msg.parts
    .filter(
      (p): p is { type: 'text'; text: string } =>
        p.type === 'text' && typeof (p as { text?: unknown }).text === 'string',
    )
    .map((p) => p.text)
    .join('\n')
    .trim();
}

export function extractConversationContext(messages: UIMessage[]) {
  const trimmed = messages.slice(-MAX_HISTORY_MESSAGES);
  const lastUser = [...trimmed].reverse().find((m) => m.role === 'user');
  const latestUserText = lastUser ? extractTextFromUIMessage(lastUser) : '';
  const allUserTexts = messages.filter((m) => m.role === 'user').map(extractTextFromUIMessage).filter(Boolean);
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
  return { trimmed, latestUserText, allUserTexts, previousAssistantText, earlierConversationText };
}

export interface PreparedGenieTurn {
  profile: ProfileRecord;
  weather: WeatherContext | null;
  gate: GateDecision;
  systemPrompt: string;
  modelId: string;
  provider: string;
  candidates: ModelCandidate[];
  close: () => Promise<void>;
  tools: Awaited<ReturnType<typeof openMcpToolsForUser>>['tools'];
  modelMessages: Awaited<ReturnType<typeof convertToModelMessages>>;
  model: ModelCandidate['model'];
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
  const { trimmed, latestUserText, allUserTexts, previousAssistantText, earlierConversationText } =
    extractConversationContext(params.messages);

  const [activePreviews, weather, pastOrders, currentCart] = await Promise.all([
    domain.listActivePreviews(params.userId),
    params.includeWeather === false ? Promise.resolve(null) : fetchWeatherContext(profile.lat, profile.lng),
    domain.listOrders(params.userId, 5),
    domain.viewCart(params.userId),
  ]);

  const sessionConstraints = computeMonotonicSessionConstraints({
    profileDiet: profile.diet,
    profileAllergens: profile.allergens,
    allUserTexts,
    latestUserText,
  });
  const hasTighterSession =
    sessionConstraints.extraAllergens.length > 0 || sessionConstraints.stricterDiet !== null;

  const usualNote = (() => {
    const valid = pastOrders.filter((o) => o.status !== 'CANCELLED');
    if (valid.length === 0) return null;
    const latest = valid[0]!;
    const itemSummary = latest.items.map((i) => `${i.quantity}x ${i.name} (${i.dish_id})`).join(', ');
    return `Recent past order for G2 preference memory ("my usual"): ${latest.restaurant_name} (${latest.restaurant_id}) — ${itemSummary} (₹${latest.total_rupees}). Never add unasked; always re-verify safety via get_menu/add_to_cart before previewing.`;
  })();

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
  const basePrompt = buildGenieSystemPrompt({
    profile,
    weather,
    hinglish,
    placeOrderEnabled: gate.allowPlaceOrder,
  });
  const systemPrompt = usualNote ? `${basePrompt}\n${usualNote}` : basePrompt;

  const candidates = getAgentModelCandidates();
  const primary = candidates[0]!;

  const mcpSession = await openMcpToolsForUser({
    baseUrl: params.baseUrl,
    bearerToken: params.bearerToken,
    gate,
    sessionDishCheck: hasTighterSession
      ? async (dishId: string) => {
          const dish = await domain.getDishById(dishId);
          if (!dish) return { ok: true };
          const check = checkDishSafeForProfile(
            { diet: sessionConstraints.effectiveDiet, allergens: sessionConstraints.effectiveAllergens },
            dish,
          );
          if (check.ok) return { ok: true };
          return {
            ok: false,
            code: check.code,
            message: `Blocked by mid-conversation constraint (${sessionConstraints.effectiveDiet}${sessionConstraints.effectiveAllergens.length ? ', no ' + sessionConstraints.effectiveAllergens.join(', ') : ''}): ${check.message}`,
            next_action: 'Choose a safe dish matching the user\'s updated dietary restriction.',
          };
        }
      : undefined,
    onCleanup: params.revokeOnClose,
  });

  // Mid-conversation allergy/diet safety: re-check live cart and remove newly unsafe items via MCP add_to_cart(qty=0).
  const clearedDishNames: string[] = [];
  if (hasTighterSession && currentCart.items.length > 0 && mcpSession.tools.add_to_cart?.execute) {
    for (const item of currentCart.items) {
      const dish = await domain.getDishById(item.dish_id);
      if (!dish) continue;
      const check = checkDishSafeForProfile(
        { diet: sessionConstraints.effectiveDiet, allergens: sessionConstraints.effectiveAllergens },
        dish,
      );
      if (!check.ok) {
        await mcpSession.tools.add_to_cart.execute(
          { dish_id: item.dish_id, quantity: 0 },
          { toolCallId: `session-clear-${item.dish_id}`, messages: [], context: {} },
        );
        clearedDishNames.push(item.name);
      }
    }
  }
  if (clearedDishNames.length > 0) {
    delete mcpSession.tools.place_order;
  }
  const effectiveSystemPrompt = hasTighterSession
    ? `${systemPrompt}\nMid-conversation constraint (code-enforced for this chat; never loosened): diet=${sessionConstraints.effectiveDiet}, blocked_allergens=${sessionConstraints.effectiveAllergens.join(', ') || 'none'}.${clearedDishNames.length > 0 ? ` Automatically removed conflicting item(s) from the cart: ${clearedDishNames.join(', ')}. Clearly inform the user and suggest safe alternatives.` : ''}`
    : systemPrompt;

  // Compact older tool results to stay well within free-tier TPM limits.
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
    systemPrompt: effectiveSystemPrompt,
    modelId: primary.modelId,
    provider: primary.provider,
    candidates,
    tools: mcpSession.tools,
    modelMessages,
    model: primary.model,
    close: mcpSession.close,
  };
}

export async function streamGenieTurn(prepared: PreparedGenieTurn) {
  let lastError: unknown;
  for (const candidate of prepared.candidates) {
    try {
      prepared.modelId = candidate.modelId;
      prepared.provider = candidate.provider;
      return streamText({
        model: candidate.model,
        system: prepared.systemPrompt,
        messages: prepared.modelMessages,
        tools: prepared.tools,
        stopWhen: isStepCount(MAX_AGENT_STEPS),
        temperature: 0.2,
      });
    } catch (err) {
      lastError = err;
      if (!isProviderLimitError(err)) throw err;
    }
  }
  throw lastError ?? new Error('All configured LLM providers failed.');
}

export async function runGenieGenerateWithRetry(prepared: PreparedGenieTurn, maxRetriesPerModel = 2) {
  let lastError: unknown;
  for (const candidate of prepared.candidates) {
    let attempt = 0;
    while (attempt <= maxRetriesPerModel) {
      try {
        prepared.modelId = candidate.modelId;
        prepared.provider = candidate.provider;
        return await generateText({
          model: candidate.model,
          system: prepared.systemPrompt,
          messages: prepared.modelMessages,
          tools: prepared.tools,
          stopWhen: isStepCount(MAX_AGENT_STEPS),
          temperature: 0.2,
        });
      } catch (error) {
        lastError = error;
        if (!isProviderLimitError(error)) throw error;
        const retryMs = extractRetryAfterMs(error) ?? 4000;
        if (attempt < maxRetriesPerModel) {
          attempt += 1;
          await new Promise((resolve) => setTimeout(resolve, retryMs));
          continue;
        }
        // Exhausted retries on this candidate; move to fallback provider/model.
        break;
      }
    }
  }
  throw lastError ?? new Error('All configured LLM providers are currently unavailable.');
}