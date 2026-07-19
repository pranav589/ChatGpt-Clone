"use server";

import { isTextUIPart, type UIMessage } from "ai";
import type { Prisma, Message, Branch } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/db";
import { getMessageParentId } from "@/features/ai/utils/branch-utils";

/** Extracts plain text from an AI SDK `UIMessage` by joining all text parts. */
function getMessageText(message: UIMessage) {
  return message.parts.filter(isTextUIPart).map((part) => part.text).join("");
}

/**
 * Helper to check if a message has no meaningful text or tool contents.
 */
function isMessageEmpty(message: UIMessage) {
  if (!message.parts || message.parts.length === 0) {
    return true;
  }
  return message.parts.every(
    (part) => part.type === "text" && part.text.trim() === ""
  );
}

/**
 * Normalizes stored message parts from the database into AI SDK `UIMessage` parts.
 * Falls back to a single text part when no structured parts are stored.
 */
function toUIMessageParts(
  parts: Prisma.JsonValue | null,
  content: string
): UIMessage["parts"] {
  const stored = parts as UIMessage["parts"] | null;
  if (Array.isArray(stored) && stored.length > 0) {
    return stored;
  }

  return [{ type: "text", text: content }];
}

/**
 * Ensures that a conversation has at least one branch.
 * If it has no branches, it creates a default branch and assigns all its existing messages to it.
 *
 * @returns The active branch ID.
 */
export async function ensureConversationHasBranch(conversationId: string): Promise<string> {
  const conversation = await prisma.conversation.findUniqueOrThrow({
    where: { id: conversationId },
    include: { branches: true },
  });

  if (conversation.branches.length === 0) {
    // Create default branch
    const defaultBranch = await prisma.branch.create({
      data: {
        conversationId,
        name: "Main",
      },
    });

    // Assign existing messages to this default branch
    await prisma.message.updateMany({
      where: { conversationId, branchId: null },
      data: { branchId: defaultBranch.id },
    });

    // Set as active branch
    await prisma.conversation.update({
      where: { id: conversationId },
      data: { activeBranchId: defaultBranch.id },
    });

    return defaultBranch.id;
  }

  if (!conversation.activeBranchId) {
    const firstBranchId = conversation.branches[0].id;
    await prisma.conversation.update({
      where: { id: conversationId },
      data: { activeBranchId: firstBranchId },
    });
    return firstBranchId;
  }

  return conversation.activeBranchId;
}

/**
 * Resolves the linear message history of a given branch by traversing forks recursively.
 */
export async function getBranchMessages(
  conversationId: string,
  branchId: string
): Promise<Message[]> {
  const branch = await prisma.branch.findUniqueOrThrow({
    where: { id: branchId },
    include: {
      messages: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });

  const activeMessages: Message[] = [...branch.messages];

  if (branch.forkedFromId) {
    const forkMsg = await prisma.message.findUnique({
      where: { id: branch.forkedFromId },
    });
    if (forkMsg) {
      activeMessages.unshift(forkMsg);
    }
  }

  return activeMessages;
}

/**
 * Loads all messages for the specified (or active) branch of a conversation,
 * enriched with branching metadata.
 *
 * @param branchIdOverride - When provided (from `?branch=` URL param) this branch
 *   is loaded directly without touching the DB's `activeBranchId`.
 */
export async function loadChatMessages(
  conversationId: string,
  branchIdOverride?: string
): Promise<UIMessage[]> {
  const activeBranchId = branchIdOverride ?? await ensureConversationHasBranch(conversationId);
  const activeRows = await getBranchMessages(conversationId, activeBranchId);

  // We also load all messages and branches in the conversation to compute sibling message variants
  const allMessages = await prisma.message.findMany({
    where: { conversationId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  const allBranches = await prisma.branch.findMany({
    where: { conversationId },
  });

  const branchMap = new Map<string, Branch>(allBranches.map((b: Branch) => [b.id, b]));

  // Cache parent IDs for sibling checking
  const messageParentIds = new Map<string, string | null>();
  for (const m of allMessages) {
    messageParentIds.set(m.id, getMessageParentId(m, allMessages, branchMap));
  }

  return activeRows
    .map((row: Message) => {
      const parentId = messageParentIds.get(row.id) ?? null;
      // Siblings are other messages sharing the exact same parent ID
      const siblings = allMessages.filter(
        (m: Message) => messageParentIds.get(m.id) === parentId
      );
      const currentIdx = siblings.findIndex((s: Message) => s.id === row.id);

      return {
        id: row.id,
        role: (row.role === "ASSISTANT" ? "assistant" : "user") as "assistant" | "user",
        parts: toUIMessageParts(row.parts, row.content),
        metadata: {
          siblings: siblings.map((s: Message) => ({
            messageId: s.id,
            branchId: s.branchId,
            branchName: branchMap.get(s.branchId || "")?.name || "Branch",
          })),
          currentIdx: currentIdx === -1 ? 0 : currentIdx,
          totalSiblings: siblings.length,
          branchId: row.branchId,
        },
      };
    })
    .filter((msg) => !(msg.role === "assistant" && getMessageText(msg).trim() === "" && (!msg.parts || msg.parts.every(p => p.type === "text"))));
}

type SaveChatMessagesOptions = {
  updateTitle?: boolean;
  branchId?: string;
};

/**
 * Upserts AI SDK `UIMessage`s into the database for the active branch of a conversation.
 */
export async function saveChatMessages(
  conversationId: string,
  messages: UIMessage[],
  options: SaveChatMessagesOptions = {}
) {
  const { updateTitle = true, branchId } = options;

  const activeBranchId = branchId ?? await ensureConversationHasBranch(conversationId);

  for (const message of messages) {
    if (message.role === "system") continue;

    const content = getMessageText(message);
    const role = message.role === "assistant" ? "ASSISTANT" : "USER";

    if (role === "ASSISTANT" && isMessageEmpty(message)) {
      continue;
    }

    await prisma.message.upsert({
      where: { id: message.id },
      create: {
        id: message.id,
        conversationId,
        branchId: activeBranchId,
        role,
        status: "COMPLETE",
        content,
        parts: message.parts as Prisma.InputJsonValue,
      },
      update: {
        content,
        parts: message.parts as Prisma.InputJsonValue,
        status: "COMPLETE",
      },
    });
  }

  const conversation = await prisma.conversation.findUniqueOrThrow({
    where: { id: conversationId },
    select: { title: true },
  });

  const firstUser = messages.find((message) => message.role === "user");
  const firstUserText = firstUser ? getMessageText(firstUser).trim() : "";

  await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      lastMessageAt: new Date(),
      activeBranchId, // Sync activeBranchId to the database
      title:
        updateTitle && conversation.title === "New Chat" && firstUserText
          ? firstUserText.slice(0, 48)
          : conversation.title,
    },
  });
}

