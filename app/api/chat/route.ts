import { loadChatMessages, saveChatMessages } from "@/features/ai/actions/chat-store";
import { getChatModel } from "@/features/ai/utils/model";
import { requireUser } from "@/features/auth/action/require-user";
import { prisma } from "@/lib/db";
import { auth } from "@clerk/nextjs/server";
import {
  tool,
  convertToModelMessages,
  createIdGenerator,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
  isStepCount,
} from "ai";
import { tavily } from "@tavily/core";
import { z } from "zod";

/** Tavily-powered web search. Falls back to a plain error message if no key is set. */
async function searchWeb(query: string): Promise<string> {
  const apiKey = process.env.TAVILY_API_KEY;

  if (!apiKey) {
    console.warn("[webSearch] TAVILY_API_KEY is not set — returning placeholder");
    return "Web search is not configured. Please set TAVILY_API_KEY.";
  }

  try {
    console.log(`[webSearch] Searching Tavily for: "${query}"`);
    const client = tavily({ apiKey });
    const response = await client.search(query, {
      maxResults: 5,
      includeAnswer: true,
    });

    console.log(`[webSearch] Got ${response.results?.length ?? 0} results`);

    const parts: string[] = [];

    if (response.answer) {
      parts.push(`Summary: ${response.answer}`);
    }

    if (response.results?.length) {
      const snippets = response.results
        .map((r, i) => `[${i + 1}] ${r.title}\nURL: ${r.url}\n${r.content ?? ""}`)
        .join("\n\n");
      parts.push(snippets);
    }

    return parts.join("\n\n---\n\n") || "No results found.";
  } catch (error) {
    console.error("[webSearch] Tavily error:", error);
    return `Search failed: ${error instanceof Error ? error.message : "unknown error"}`;
  }
}

/**
 * POST /api/chat — Streams an AI assistant reply for a conversation.
 *
 * Validates auth and ownership, persists the user message, then streams the
 * assistant response via the AI SDK. Final messages are saved when the stream ends.
 */
export async function POST(req: Request) {
  await auth.protect();

  const { message, id, branchId }: { message: UIMessage; id: string; branchId?: string } = await req.json();

  if (!message || !id) {
    return new Response("Missing message or conversation id", { status: 400 });
  }

  const user = await requireUser();

  const conversation = await prisma.conversation.findFirst({
    where: { id, userId: user.id },
  });

  if (!conversation) {
    return new Response("Conversation not found", { status: 404 });
  }

  const previousMessages = await loadChatMessages(id, branchId);

  const alreadySaved = previousMessages.some(
    (storedMessage) => storedMessage.id === message.id
  );

  const messages = alreadySaved ? previousMessages : [...previousMessages, message];

  if (!alreadySaved) {
    await saveChatMessages(id, [message], { branchId });
  }

  console.log(`[chat] Starting stream for conversation ${id}, branch: ${branchId ?? "default"}, model: ${conversation.model ?? "default"}`);


  const tools = {
    webSearch: tool({
      description:
        "Search the internet for real-time, up-to-date information. ALWAYS use this for current events, live data, recent news, or anything that may have changed after your training cutoff.",
      inputSchema: z.object({
        query: z
          .string()
          .describe(
            "A specific, concise search query (e.g. 'latest AI news July 2025')"
          ),
      }),
      execute: async ({ query }) => {
        console.log(`[webSearch tool] execute called with query: "${query}"`);
        const result = await searchWeb(query);
        console.log(`[webSearch tool] execute returning ${result.length} chars`);
        return result;
      },
    }),
  };

  const result = streamText({
    model: getChatModel(conversation.model),
    system:
      conversation.systemPrompt ??
      `You are ChaiGPT, a helpful AI assistant with access to the web.

IMPORTANT: You have a \`webSearch\` tool. You MUST use it whenever the user asks about:
- Current events, breaking news, or recent developments (anything after early 2024)
- Real-time data: weather, stock prices, sports scores, exchange rates
- Specific facts that require up-to-date accuracy
- Any question that starts with "what is the latest", "today", "now", "current", "recent"

When you search, say "Let me search for that..." then use the tool, then synthesize and present the results clearly with source references.

For timeless knowledge (math, coding help, general concepts) you may answer directly.`,
    messages: await convertToModelMessages(messages),
    tools,
    stopWhen: isStepCount(5),
    onStepFinish: ({ toolCalls, toolResults }) => {
      console.log(`[chat] Step finished: toolCalls=${toolCalls?.length ?? 0}, toolResults=${toolResults?.length ?? 0}`);
    },
  });

  result.consumeStream();

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      tools,
      originalMessages: messages,
      generateMessageId: createIdGenerator({ prefix: "msg", size: 16 }),
      onEnd: async ({ messages: finalMessages }) => {
        try {
          await saveChatMessages(id, finalMessages, { updateTitle: false, branchId });
        } catch (error) {
          console.error("[chat] Failed to save messages:", error);
        }
      },
    }),
  });

}