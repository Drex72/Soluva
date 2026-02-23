import Fastify from "fastify";
import cors from "@fastify/cors";
import { env } from "@soluva/config";
import { registerRoutes } from "./routes";

async function main(): Promise<void> {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV() === "production" ? "info" : "debug",
      transport:
        env.NODE_ENV() === "development"
          ? { target: "pino-pretty" }
          : undefined,
    },
  });

  // CORS — allow all origins for public API
  await app.register(cors, {
    origin: true,
    methods: ["GET"],
  });

  // Register routes
  await registerRoutes(app);

  // Start server
  const port = env.API_PORT();
  const host = env.API_HOST();

  await app.listen({ port, host });
  console.log(`[api] Soluva API running at http://${host}:${port}`);
}

main().catch((err) => {
  console.error("[api] Fatal error:", err);
  process.exit(1);
});
