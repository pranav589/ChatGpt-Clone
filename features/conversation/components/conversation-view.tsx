"use client";
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useQueryClient } from '@tanstack/react-query';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { useChat } from "@ai-sdk/react"
import React, { useMemo } from 'react'
import { useConversations } from '../hooks/use-conversation';
import { queryKeys } from '../utils/query-keys';
import { toast } from 'sonner';
import { ChatEmpty } from './chat-empty';
import { ChatMessages } from './chat-messages';
import { ChatComposer } from './chat-composer';
import { useBranches, useSwitchBranch, useRenameBranch, useDeleteBranch } from '../hooks/use-branch';
import { Button, buttonVariants } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { ChevronDown, GitBranch, Pencil, Trash } from 'lucide-react';
import { cn } from '@/lib/utils';

type ConversationViewProps = {
    conversationId: string;
    initialMessages: UIMessage[];
    /** Active branch ID from URL `?branch=` param (falls back to DB activeBranchId). */
    activeBranchId?: string;
};

/**
 * Main chat view — header, message list (or empty state), and composer with streaming.
 */
export const ConversationView = ({ conversationId, initialMessages, activeBranchId }: ConversationViewProps) => {
    console.log("[ConversationView] render: activeBranchId =", activeBranchId, "initialMessages length =", initialMessages?.length, "ids =", initialMessages?.map(m => m.id));

    const queryClient = useQueryClient();
    const { data: conversations } = useConversations();

    const currentConversation = useMemo(() => {
        return conversations?.find((item:any) => item.id === conversationId);
    }, [conversations, conversationId]);

    const title = currentConversation?.title ?? "Chat";

    // Branching state & hooks
    const { data: branches } = useBranches(conversationId);
    const { mutate: switchBranchMutate } = useSwitchBranch(conversationId);
    const { mutate: renameBranchMutate } = useRenameBranch(conversationId);
    const { mutate: deleteBranchMutate } = useDeleteBranch(conversationId);

    // activeBranchId comes from the URL (?branch=) via the server page; use it to
    // highlight the correct branch in the dropdown without any async DB read.
    const activeBranch = useMemo(() => {
        if (!branches || branches.length === 0) return null;
        return branches.find((b:any) => b.id === activeBranchId) || branches[0];
    }, [branches, activeBranchId]);

    const transport = useMemo(() => new DefaultChatTransport({
        api: "/api/chat",
        prepareSendMessagesRequest: ({ id, messages }) => ({
            body: {
                id: conversationId,
                branchId: activeBranchId,
                message: messages.at(-1)
            }
        })
    }), [conversationId, activeBranchId]);

    const { messages, sendMessage, regenerate, status } = useChat({
        id: `${conversationId}-${activeBranchId || "root"}`,
        messages: initialMessages,
        transport,
        onFinish: () => {
            void queryClient.invalidateQueries({
                queryKey: queryKeys.conversations.all,
            });
        },
        onError: (error) => {
            toast.error(error.message);
        },
    });

    // After a fork-and-edit, the server creates a user message and refreshes the page.
    // initialMessages will end with a user message that has no AI response yet.
    // We must call sendMessage() (not regenerate()) to trigger the AI reply.
    const pendingUserMessage = 
        initialMessages.length > 0 && initialMessages.at(-1)?.role === "user"
            ? initialMessages.at(-1)
            : null;

    React.useEffect(() => {
        if (!pendingUserMessage || status !== "ready") return;

        const lastMsg = messages.at(-1);
        // Only auto-send if the local useChat state also ends on a user message
        // (i.e. there's genuinely no assistant reply yet)
        if (lastMsg?.role !== "user") return;

        // Use regenerate() instead of sendMessage() so we preserve the message.id
        // from the server. The server will see it's already saved.
        void regenerate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pendingUserMessage?.id, status]);

    return (
        <div className="flex h-full min-h-0 flex-1 flex-col">
            <header className="sticky top-0 z-50 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background/95 backdrop-blur-xs px-3">
                <div className="flex items-center gap-2 min-w-0">
                    <SidebarTrigger />
                    <Separator orientation="vertical" className="mx-1 h-4" />
                    <h1 className="truncate text-sm font-medium">{title}</h1>
                    
                    {/* Branch Manager Dropdown */}
                    {branches && branches.length > 0 && (
                        <>
                            <Separator orientation="vertical" className="mx-1 h-4" />
                            <DropdownMenu>
                                <DropdownMenuTrigger 
                                    className={cn(
                                        buttonVariants({ variant: "ghost", size: "sm" }),
                                        "h-7 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                                    )}
                                >
                                    <GitBranch className="h-3.5 w-3.5" />
                                    <span className="max-w-[120px] truncate">{activeBranch?.name || "Main"}</span>
                                    <ChevronDown className="h-3 w-3 opacity-50" />
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="start" className="w-56">
                                    <div className="px-2 py-1.5 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                                        Branches
                                    </div>
                                    <DropdownMenuSeparator />
                                    {branches.map((b:any) => (
                                        <DropdownMenuItem
                                            key={b.id}
                                            className="flex items-center justify-between group cursor-pointer"
                                            onClick={() => {
                                                if (b.id !== activeBranch?.id) {
                                                    switchBranchMutate(b.id);
                                                }
                                            }}
                                        >
                                            <span className={cn("truncate mr-2", b.id === activeBranch?.id && "font-semibold text-primary")}>
                                                {b.name}
                                            </span>
                                            
                                            {/* Hover Actions */}
                                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <Button
                                                    size="icon"
                                                    variant="ghost"
                                                    className="h-5 w-5 hover:bg-muted"
                                                    onClick={(e:any) => {
                                                        e.stopPropagation();
                                                        const newName = prompt("Rename branch to:", b.name);
                                                        if (newName && newName.trim()) {
                                                            renameBranchMutate({ branchId: b.id, newName });
                                                        }
                                                    }}
                                                >
                                                    <Pencil className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                                                </Button>
                                                {branches.length > 1 && (
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-5 w-5 text-destructive hover:bg-destructive/10"
                                                        onClick={(e:any) => {
                                                            e.stopPropagation();
                                                            if (confirm(`Are you sure you want to delete branch "${b.name}"? All unique messages in this branch will be lost.`)) {
                                                                deleteBranchMutate(b.id);
                                                            }
                                                        }}
                                                    >
                                                        <Trash className="h-3 w-3" />
                                                    </Button>
                                                )}
                                            </div>
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </>
                    )}
                </div>
            </header>

            {messages.length === 0 ? (
                <ChatEmpty />
            ) : (
                <ChatMessages messages={messages} status={status} conversationId={conversationId} />
            )}

            <ChatComposer
                onSend={(text) => {
                    void sendMessage({ text });
                }}
                isSending={status !== "ready"}
                autoFocus
            />
        </div>
    )
}
