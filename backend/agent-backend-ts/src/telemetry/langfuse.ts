import type { AgentInvokeInput } from "@intelligent-agent/agent-core";
import { CallbackHandler } from "@langfuse/langchain";

function isLangfuseEnabled(): boolean {
  return Boolean(process.env.LANGFUSE_PUBLIC_KEY?.trim() && process.env.LANGFUSE_SECRET_KEY?.trim());
}

export function createAgentCallbacks(input: {
  threadId: string;
  runId?: string;
  userId?: string | null;
  tags?: string[];
  provider?: string;
}): AgentInvokeInput["callbacks"] {
  if (!isLangfuseEnabled()) return undefined;

  return [
    new CallbackHandler({
      sessionId: input.threadId,
      userId: input.userId ?? undefined,
      tags: ["agent-core", ...(input.tags ?? [])],
      version: process.env.LANGFUSE_RELEASE || undefined,
      traceMetadata: {
        runId: input.runId ?? null,
        threadId: input.threadId,
        provider: input.provider ?? null
      }
    })
  ];
}
