import { Injectable, OnApplicationShutdown } from "@nestjs/common";
import { shutdownTelemetry } from "../instrumentation.js";

@Injectable()
export class TelemetryService implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await shutdownTelemetry();
  }
}
