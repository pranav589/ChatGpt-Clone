"use server";

import type { Branch } from "@/lib/generated/prisma/client";
import { requireUser } from "@/features/auth/action/require-user";
import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { getMessageParentId } from "@/features/ai/utils/branch-utils";

/**
 * Asserts that the current user owns the conversation.
 */
async function assertOwnsConversation(conversationId: string, userId: string) {
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: conversationId,
      userId,
    },
  });

  if (!conversation) {
    throw new Error("Conversation not found");
  }

  return conversation;
}

/**
 * Lists all branches in a conversation.
 */
export async function listBranches(conversationId: string) {
  const user = await requireUser();
  await assertOwnsConversation(conversationId, user.id);

  return prisma.branch.findMany({
    where: { conversationId },
    orderBy: { createdAt: "asc" },
  });
}

/**
 * Creates a new branch forked from a specific message.
 * Sets the active branch of the conversation to this new branch.
 */
export async function createBranch(
  conversationId: string,
  forkedFromMessageId: string,
  name?: string
) {
  const user = await requireUser();
  await assertOwnsConversation(conversationId, user.id);

  const branches = await prisma.branch.findMany({
    where: { conversationId },
  });

  const branchName = name?.trim() || `Branch ${branches.length + 1}`;

  const newBranch = await prisma.branch.create({
    data: {
      conversationId,
      name: branchName,
      forkedFromId: forkedFromMessageId,
    },
  });

  await prisma.conversation.update({
    where: { id: conversationId },
    data: { activeBranchId: newBranch.id },
  });

  revalidatePath(`/c/${conversationId}`);
  revalidatePath("/");

  return newBranch;
}

/**
 * Switches the active branch of a conversation.
 */
export async function switchBranch(conversationId: string, branchId: string) {
  const user = await requireUser();
  await assertOwnsConversation(conversationId, user.id);

  // Verify branch exists and belongs to this conversation
  const branch = await prisma.branch.findFirstOrThrow({
    where: { id: branchId, conversationId },
  });

  await prisma.conversation.update({
    where: { id: conversationId },
    data: { activeBranchId: branch.id },
  });

  revalidatePath(`/c/${conversationId}`);
  revalidatePath("/");

  return branch;
}

/**
 * Renames a branch.
 */
export async function renameBranch(
  conversationId: string,
  branchId: string,
  newName: string
) {
  const user = await requireUser();
  await assertOwnsConversation(conversationId, user.id);

  const updatedBranch = await prisma.branch.update({
    where: { id: branchId, conversationId },
    data: { name: newName.trim() || "Untitled Branch" },
  });

  revalidatePath(`/c/${conversationId}`);
  revalidatePath("/");

  return updatedBranch;
}

/**
 * Deletes a branch.
 * If the active branch is deleted, we fall back to another remaining branch.
 */
export async function deleteBranch(conversationId: string, branchId: string) {
  const user = await requireUser();
  await assertOwnsConversation(conversationId, user.id);

  const conversation = await prisma.conversation.findUniqueOrThrow({
    where: { id: conversationId },
    include: { branches: true },
  });

  if (conversation.branches.length <= 1) {
    throw new Error("Cannot delete the only branch in a conversation");
  }

  // Delete the branch (cascade will delete its messages)
  await prisma.branch.delete({
    where: { id: branchId, conversationId },
  });

  // If the active branch was deleted, switch to another branch
  if (conversation.activeBranchId === branchId) {
    const remainingBranch = conversation.branches.find((b: Branch) => b.id !== branchId);
    if (remainingBranch) {
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { activeBranchId: remainingBranch.id },
      });
    }
  }

  revalidatePath(`/c/${conversationId}`);
  revalidatePath("/");

  return { deletedBranchId: branchId };
}

/**
 * Creates a new branch forked from the parent of the specified message,
 * writes a new user message with edited content into it,
 * and sets the active branch to this new branch.
 */
export async function forkAndEditMessage(
  conversationId: string,
  messageId: string,
  newContent: string
) {
  const user = await requireUser();
  await assertOwnsConversation(conversationId, user.id);

  // Load target message being edited
  const targetMessage = await prisma.message.findUniqueOrThrow({
    where: { id: messageId, conversationId },
  });

  const allMessages = await prisma.message.findMany({
    where: { conversationId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  const allBranches = await prisma.branch.findMany({
    where: { conversationId },
  });

  const branchMap = new Map<string, Branch>(allBranches.map((b: Branch) => [b.id, b]));

  // Find parent message (fork point)
  const parentId = getMessageParentId(targetMessage, allMessages, branchMap);

  // Create new branch
  const branchName = `Branch ${allBranches.length + 1}`;
  const newBranch = await prisma.branch.create({
    data: {
      conversationId,
      name: branchName,
      forkedFromId: parentId,
    },
  });

  // Create new user message in this branch
  const newUserMessage = await prisma.message.create({
    data: {
      id: `msg-${Math.random().toString(36).substring(2, 10)}${Math.random().toString(36).substring(2, 10)}`, // Generate simple id
      conversationId,
      branchId: newBranch.id,
      role: "USER",
      content: newContent,
      parts: [{ type: "text", text: newContent }],
      status: "COMPLETE",
    },
  });

  // Update conversation active branch
  await prisma.conversation.update({
    where: { id: conversationId },
    data: { activeBranchId: newBranch.id },
  });

  revalidatePath(`/c/${conversationId}`);
  revalidatePath("/");

  return { branchId: newBranch.id, messageId: newUserMessage.id };
}
