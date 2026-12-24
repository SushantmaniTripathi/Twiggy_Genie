import { createMCPClient, type MCPClient } from '@ai-sdk/mcp';
import type { ToolSet } from 'ai';
import type { GateDecision } from './confirmation-gate';

export interface OpenedMcpSession {
  client: MCPClient;
  tools: ToolSet;
  close: () => Promise<void>;
}

export async function openMcpToolsForUser(params: {
  baseUrl: string;
  bearerToken: string;
  gate: GateDecision;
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