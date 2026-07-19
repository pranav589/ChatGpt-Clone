import { loadChatMessages } from '@/features/ai/actions/chat-store';
import { getConversation } from '@/features/conversation/actions/conversation-actions';
import { ConversationView } from '@/features/conversation/components/conversation-view';
import { notFound } from 'next/navigation';
import React from 'react'

type ConversationPageProps = {
    params: Promise<{ id: string }>;
    searchParams?: Promise<{ branch?: string }>;
};

/**
 * Conversation page — loads messages for the active (or URL-specified) branch
 * and renders the chat UI.
 *
 * Branch is selected via `?branch=<branchId>`. When absent we fall back to the
 * conversation's persisted activeBranchId.
 */
const page = async ({ params, searchParams }: ConversationPageProps) => {
    const { id } = await params;
    const { branch: urlBranchId } = (await searchParams) ?? {};

    let conversation;
    try {
        conversation = await getConversation(id);
    } catch {
        notFound();
    }

    // URL param takes precedence; fall back to the DB-persisted active branch
    const activeBranchId = urlBranchId || conversation.activeBranchId || undefined;

    const initialMessages = await loadChatMessages(id, activeBranchId);
    console.log("[page.tsx Server] activeBranchId =", activeBranchId, "initialMessages =", initialMessages.map(m => m.id));

    return (
        <ConversationView
            key={`${id}-${activeBranchId ?? "root"}`}
            conversationId={id}
            activeBranchId={activeBranchId}
            initialMessages={initialMessages}
        />
    );
}

export default page