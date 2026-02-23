import amqplib, { type ConsumeMessage } from "amqplib";
import { env } from "@soluva/config";

export const QUEUES = {
  RAW_POSTS: "soluva.raw_posts",
  EXTRACTED_PROBLEMS: "soluva.extracted_problems",
  CLUSTER_UPDATES: "soluva.cluster_updates",
  COMPETITOR_UPDATES: "soluva.competitor_updates",
  DEAD_LETTER: "soluva.dead_letter",
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

const MAX_RETRIES = 3;
const RECONNECT_DELAY_MS = 5000;

export class QueueClient {
  private connection: Awaited<ReturnType<typeof amqplib.connect>> | null = null;
  private channel: Awaited<
    ReturnType<Awaited<ReturnType<typeof amqplib.connect>>["createChannel"]>
  > | null = null;
  private url: string;
  private connecting = false;
  private consumers: Array<{
    queue: QueueName;
    handler: (msg: any) => Promise<void>;
    prefetch?: number;
  }> = [];

  constructor(url?: string) {
    this.url = url || env.RABBITMQ_URL();
  }

  async connect(): Promise<void> {
    if (this.connection && this.channel) return;
    if (this.connecting) return;
    this.connecting = true;

    try {
      this.connection = await amqplib.connect(this.url);
      this.channel = await this.connection.createChannel();

      // Assert all queues
      for (const queue of Object.values(QUEUES)) {
        if (queue === QUEUES.DEAD_LETTER) {
          await this.channel.assertQueue(queue, { durable: true });
        } else {
          await this.channel.assertQueue(queue, {
            durable: true,
            arguments: {
              "x-dead-letter-exchange": "",
              "x-dead-letter-routing-key": QUEUES.DEAD_LETTER,
            },
          });
        }
      }

      this.connection.on("error", (err) => {
        console.error("[queue] Connection error:", err.message);
        this.handleDisconnect();
      });

      this.connection.on("close", () => {
        console.warn("[queue] Connection closed, attempting reconnect...");
        this.handleDisconnect();
      });

      // Re-register consumers after reconnect
      for (const consumer of this.consumers) {
        await this._startConsuming(
          consumer.queue,
          consumer.handler,
          consumer.prefetch,
        );
      }

      console.log("[queue] Connected to RabbitMQ");
    } catch (err: any) {
      console.error("[queue] Failed to connect:", err.message);
      this.connection = null;
      this.channel = null;
      setTimeout(() => this.connect(), RECONNECT_DELAY_MS);
    } finally {
      this.connecting = false;
    }
  }

  private handleDisconnect(): void {
    this.connection = null;
    this.channel = null;
    setTimeout(() => this.connect(), RECONNECT_DELAY_MS);
  }

  async publish<T>(queue: QueueName, payload: T): Promise<void> {
    await this.ensureChannel();
    const message = Buffer.from(JSON.stringify(payload));
    this.channel!.sendToQueue(queue, message, { persistent: true });
  }

  async consume<T>(
    queue: QueueName,
    handler: (payload: T) => Promise<void>,
    prefetch: number = 1,
  ): Promise<void> {
    this.consumers.push({
      queue,
      handler: handler as (msg: any) => Promise<void>,
      prefetch,
    });
    await this.ensureChannel();
    await this._startConsuming(queue, handler, prefetch);
  }

  private async _startConsuming<T>(
    queue: QueueName,
    handler: (payload: T) => Promise<void>,
    prefetch: number = 1,
  ): Promise<void> {
    if (!this.channel) return;
    await this.channel.prefetch(prefetch);
    await this.channel.consume(queue, async (msg: ConsumeMessage | null) => {
      if (!msg) return;

      try {
        const payload = JSON.parse(msg.content.toString()) as T;
        await handler(payload);
        this.channel?.ack(msg);
      } catch (err: any) {
        console.error(
          `[queue] Error processing message from ${queue}:`,
          err.message,
        );

        // Check retry count from headers
        const headers = msg.properties.headers || {};
        const retryCount = (headers["x-retry-count"] as number) || 0;

        if (retryCount >= MAX_RETRIES) {
          console.error(
            `[queue] Message exceeded max retries (${MAX_RETRIES}), moving to dead letter queue`,
          );
          // Send to dead letter queue with context
          this.channel?.sendToQueue(QUEUES.DEAD_LETTER, msg.content, {
            persistent: true,
            headers: {
              ...headers,
              "x-original-queue": queue,
              "x-error": err.message,
              "x-failed-at": new Date().toISOString(),
            },
          });
          this.channel?.ack(msg);
        } else {
          // Requeue with incremented retry count
          this.channel?.sendToQueue(queue, msg.content, {
            persistent: true,
            headers: {
              ...headers,
              "x-retry-count": retryCount + 1,
            },
          });
          this.channel?.ack(msg);
        }
      }
    });
    console.log(`[queue] Consuming from ${queue}`);
  }

  private async ensureChannel(): Promise<void> {
    if (!this.channel) {
      await this.connect();
    }
    if (!this.channel) {
      throw new Error("Failed to establish RabbitMQ channel");
    }
  }

  async close(): Promise<void> {
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch {
      // ignore close errors
    }
    this.channel = null;
    this.connection = null;
    console.log("[queue] Connection closed");
  }
}
