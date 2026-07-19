import { createMistral } from "@ai-sdk/mistral";

// Native Mistral provider — correctly handles Mistral-specific streaming chunks
// (e.g. citation references) that the OpenAI-compatible shim cannot parse.
const mistral = createMistral({
  baseURL: process.env.MISTRAL_BASE_URL || "https://api.mistral.ai/v1",
  apiKey: process.env.MISTRAL_API_KEY,
});

/** Default Mistral model used when a conversation has no model override. */
export const DEFAULT_CHAT_MODEL = process.env.MISTRAL_MODEL || "mistral-small-latest";

/**
 * Returns a Mistral language model instance for chat completions.
 *
 * @param modelId - Optional model identifier; falls back to {@link DEFAULT_CHAT_MODEL}.
 */
export function getChatModel(modelId?: string | null) {
  return mistral(modelId || DEFAULT_CHAT_MODEL);
}