import { DurableObject } from "cloudflare:workers";

const CONTAINER_PORT = 5000;
const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes

export class UrbanPulseContainer extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.starting = undefined;

    const container = ctx.container;
    if (container && container.running) {
      void ctx.blockConcurrencyWhile(() =>
        container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS)
      );
    }
  }

  async fetch(request) {
    this.starting ??= this.startAndWaitForPort().finally(() => {
      this.starting = undefined;
    });
    await this.starting;

    const container = this.ctx.container;
    await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);

    const url = new URL(request.url);
    url.protocol = "http:";
    url.host = "container";

    const forwarded = new Request(url, request);
    forwarded.headers.delete("host");

    return container.getTcpPort(CONTAINER_PORT).fetch(forwarded);
  }

  async startAndWaitForPort() {
    const container = this.ctx.container;

    if (!container.running) {
      container.start({
        image: container.images.base,
        instance: "basic",
        enableInternet: true,
        env: {
          NODE_ENV: this.env.NODE_ENV || "production",
          PORT: String(this.env.PORT || CONTAINER_PORT),
          JWT_EXPIRES_IN: this.env.JWT_EXPIRES_IN || "7d",
          CLIENT_URL: this.env.CLIENT_URL || "",
          MONGODB_URI: this.env.MONGODB_URI || "",
          JWT_SECRET: this.env.JWT_SECRET || "",
        },
      });
    }

    await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
    const port = container.getTcpPort(CONTAINER_PORT);

    // Poll /api/health for up to 65 seconds (130 attempts * 500ms) until Express
    // is listening AND MongoDB reports database.ready === true
    let lastError = "Container did not respond";
    for (let attempt = 0; attempt < 130; attempt++) {
      try {
        const response = await port.fetch("http://container/api/health", {
          signal: AbortSignal.timeout(1500),
        });

        if (response.ok) {
          const data = await response.json().catch(() => null);
          if (data && data.status === "ok" && data.database?.ready === true) {
            return;
          }
          lastError = `Health check returned status=${data?.status}, database.ready=${data?.database?.ready}`;
        } else {
          await response.body?.cancel();
          lastError = `Health check returned HTTP ${response.status}`;
        }
      } catch (err) {
        lastError = err?.message || String(err);
      }

      await scheduler.wait(500);
    }

    throw new Error(
      `UrbanPulse container failed readiness check on port ${CONTAINER_PORT}: ${lastError}`
    );
  }
}

export default {
  async fetch(request, env) {
    // Route all REST, Socket.IO HTTP polling, and WebSocket upgrade requests
    // to a single named Durable Object instance for strict session affinity.
    const stub = env.URBANPULSE_CONTAINER.getByName("urbanpulse-primary");
    return stub.fetch(request);
  },
};
