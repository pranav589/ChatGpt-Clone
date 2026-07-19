import type { Message, Branch } from "@/lib/generated/prisma/client";

/**
 * Resolves the parent ID of a message.
 * The parent of a message is:
 * - If not the first message in its branch: the previous message in the same branch.
 * - If the first message in its branch: the fork point (forkedFromId).
 */
export function getMessageParentId(
  message: Message,
  allMessages: Message[],
  branchMap: Map<string, Branch>
): string | null {
  const branch = branchMap.get(message.branchId || "");
  if (!branch) return null;

  const branchMessages = allMessages.filter((m: Message) => m.branchId === branch.id);
  const index = branchMessages.findIndex((m: Message) => m.id === message.id);

  if (index > 0) {
    return branchMessages[index - 1].id;
  }

  return branch.forkedFromId;
}
