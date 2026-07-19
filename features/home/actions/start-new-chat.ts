"use server";

import { createConversation } from "@/features/conversation/actions/conversation-actions";

/**
 * Server action that creates a new conversation titled "New Chat".
 *
 * @returns The ID of the newly created conversation.
 */
export async function startNewChat(){
    const conversation = await createConversation("New Chat");
    return conversation.id;
}