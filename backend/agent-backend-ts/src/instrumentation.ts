import { LangfuseSpanProcessor } from "@langfuse/otel";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { BatchSpanProcessor, type SpanProcessor } from "@opentelemetry/sdk-trace-base";

let sdk: NodeSDK | null = null;

function isLangfuseEnabled(): boolean {
  return Boolean(process.env.LANGFUSE_PUBLIC_KEY?.trim() && process.env.LANGFUSE_SECRET_KEY?.trim());
}

function hasOtlpEndpoint(): boolean {
  return Boolean(
    process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT?.trim() || process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim()
  );
}

const SENSITIVE_KEY_PATTERN = /("?(?:api[_-]?key|secret|token|password|authorization)"?\s*[:=]\s*"?)([^"\s,}\]]+)/gi;

function maskString(value: string): string {
  return value
    .replace(/Bearer\s+[^\s"',}\]]+/gi, "Bearer ***")
    .replace(/\bsk-[A-Za-z0-9_-]{8,}/g, "sk-***")
    .replace(SENSITIVE_KEY_PATTERN, "$1***");
}

/** Best-effort redaction before spans leave the process. */
function maskSensitiveData({ data }: { data: unknown }): unknown {
  if (typeof data === "string") return maskString(data);
  if (Array.isArray(data)) return data.map((item) => maskSensitiveData({ data: item }));
  if (data && typeof data === "object") {
    return Object.fromEntries(
      Object.entries(data as Record<string, unknown>).map(([key, value]) => [key, maskSensitiveData({ data: value })])
    );
  }
  return data;
}

export function startTelemetry(): NodeSDK | null {
  if (sdk) return sdk;

  const spanProcessors: SpanProcessor[] = [];
  const destinations: string[] = [];

  if (isLangfuseEnabled()) {
    spanProcessors.push(
      new LangfuseSpanProcessor({
        mask: maskSensitiveData,
        environment: process.env.LANGFUSE_TRACING_ENVIRONMENT || undefined,
        release: process.env.LANGFUSE_RELEASE || undefined
      })
    );
    destinations.push("langfuse");
  }

  if (hasOtlpEndpoint()) {
    spanProcessors.push(new BatchSpanProcessor(new OTLPTraceExporter()));
    destinations.push("otlp");
  }

  if (spanProcessors.length === 0) return null;

  sdk = new NodeSDK({
    resource: resourceFromAttributes({
      "service.name": process.env.OTEL_SERVICE_NAME || "intelligent-agent-backend-ts",
      "service.version": process.env.OTEL_SERVICE_VERSION || "0.5.0"
    }),
    instrumentations: [
      getNodeAutoInstrumentations({
        "@opentelemetry/instrumentation-fs": { enabled: false }
      })
    ],
    spanProcessors
  });

  sdk.start();
  console.log(`[telemetry] tracing started (${destinations.join(", ")})`);
  return sdk;
}

export async function shutdownTelemetry(): Promise<void> {
  if (!sdk) return;
  const activeSdk = sdk;
  sdk = null;
  await activeSdk.shutdown();
}

startTelemetry();
