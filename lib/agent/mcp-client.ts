import { createMCPClient, type MCPClient } from '@ai-sdk/mcp';
import type { ToolSet } from 'ai';
import type { GateDecision } from './confirmation-gate';

export interface OpenedMcpSession {
  client: MCPClient;
  tools: ToolSet;
  close: () => Promise<void>;
}

export type SessionDishCheck = (dishId: string) => Promise<{
  ok: true;
} | {
  ok: false;
  code: 'ALLERGEN_BLOCKED' | 'DIET_BLOCKED';
  message: string;
  next_action: string;
}>;

export async function openMcpToolsForUser(params: {
  baseUrl: string;
  bearerToken: string;
  gate: GateDecision;
  sessionDishCheck?: SessionDishCheck;
  onCleanup?: () => Promise<void>;
}): Promise<OpenedMcpSession> {
  const mcpUrl = `${params.baseUrl.replace(/\/$/, '')}/mcp`;
  const client = await createMCPClient({
    transport: {
      type: 'http',
      url: mcpUrl,
      headers: {
        Authorization: `Bearer ${params.bearerToken}`,
      },
    },
  });

  const rawTools = (await client.tools()) as ToolSet;
  const gatedTools: ToolSet = {};

  for (const [name, toolDef] of Object.entries(rawTools)) {
    if (name === 'place_order') {
      if (!params.gate.allowPlaceOrder || !params.gate.targetConfirmationId) {
        // Hard server gate: omit place_order from the toolset entirely when not explicitly approved.
        continue;
      }
      const lockedConfirmationId = params.gate.targetConfirmationId;
      const allowHv = params.gate.allowHighValueConfirm;
      const originalExecute = toolDef.execute;
      if (originalExecute) {
        gatedTools[name] = {
          ...toolDef,
          execute: async (input: unknown, options) => {
            const safeInput =
              input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
            // Force server-verified confirmation_id and never allow unapproved high-value confirmation.
            return originalExecute(
              {
                ...safeInput,
                confirmation_id: lockedConfirmationId,
                confirmHighValue: allowHv ? safeInput.confirmHighValue === true : false,
              },
              options,
            );
          },
        };
      }
      continue;
    }

    if (name === 'add_to_cart' && params.sessionDishCheck && toolDef.execute) {
      const originalExecute = toolDef.execute;
      const checkDish = params.sessionDishCheck;
      gatedTools[name] = {
        ...toolDef,
        execute: async (input: unknown, options) => {
          const safeInput =
            input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
          const dishId = typeof safeInput.dish_id === 'string' ? safeInput.dish_id : '';
          const qty = typeof safeInput.quantity === 'number' ? safeInput.quantity : 0;
          if (dishId && qty > 0) {
            const verdict = await checkDish(dishId);
            if (!verdict.ok) {
              const errPayload = {
                code: verdict.code,
                message: verdict.message,
                next_action: verdict.next_action,
              };
              return {
                isError: true,
                content: [{ type: 'text', text: JSON.stringify(errPayload) }],
                structuredContent: errPayload,
              };
            }
          }
          return originalExecute(input, options);
        },
      };
      continue;
    }

    gatedTools[name] = toolDef;
  }

  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    await client.close().catch(() => {});
    if (params.onCleanup) {
      await params.onCleanup().catch(() => {});
    }
  };

  return { client, tools: gatedTools, close };
}
