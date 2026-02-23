import mongoose from "mongoose";
import { env } from "@soluva/config";

let connected = false;

export async function connectMongo(): Promise<typeof mongoose> {
  if (connected) return mongoose;
  const uri = env.MONGODB_URI();
  await mongoose.connect(uri);
  connected = true;
  console.log("[db] Connected to MongoDB");
  return mongoose;
}

export async function disconnectMongo(): Promise<void> {
  if (!connected) return;
  await mongoose.disconnect();
  connected = false;
  console.log("[db] Disconnected from MongoDB");
}
