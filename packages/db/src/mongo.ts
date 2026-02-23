import mongoose, { Schema, Document, Model } from "mongoose";
import type { SoluvaPost, SoluvaMediumTypes } from "@soluva/types";

export interface PostDocument extends Omit<SoluvaPost, "id">, Document {}

const PostSchema = new Schema<PostDocument>(
  {
    title: { type: String, required: true },
    type: {
      type: String,
      enum: ["reddit", "quora", "blog", "forum"],
      required: true,
    },
    body: { type: String, default: null },
    author: { type: String, required: true },
    score: { type: Number, default: 0 },
    url: { type: String, required: true, unique: true },
    source: {
      type: String,
      enum: ["reddit", "quora", "blog", "forum"],
      required: true,
    },
    sourceCreatedAt: { type: Date, required: true },
    ingestedAt: { type: Date, default: Date.now },
    processed: { type: Boolean, default: false, index: true },
    processedAt: { type: Date },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  {
    collection: "posts",
    timestamps: false,
  },
);

PostSchema.index({ source: 1 });
PostSchema.index({ sourceCreatedAt: -1 });
PostSchema.index({ processed: 1, source: 1 });

export const PostModel: Model<PostDocument> =
  mongoose.models.Post || mongoose.model<PostDocument>("Post", PostSchema);
