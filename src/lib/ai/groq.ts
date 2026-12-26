
import "server-only";

import Groq from "groq-sdk";

let groqClient: Groq | null = null;

export function getGroqClient(): Groq {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    throw new Error("GROQ_API_KEY is missing from environment variables.");
  }

  if (!groqClient) {
    groqClient = new Groq({
      apiKey,
    });
  }

  return groqClient;
}

export const GROQ_MODEL =
  process.env.GROQ_MODEL || "openai/gpt-oss-20b";
