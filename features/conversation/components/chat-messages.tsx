"use client";

import { isTextUIPart, type UIMessage } from "ai";
import type { ChatStatus } from "ai";
import { useState } from "react";
import {
  Conversation,
  ConversationContent,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageContent,
  MessageResponse,
  MessageActions,
  MessageAction,
} from "@/components/ai-elements/message";
import { Loader } from "@/components/ai-elements/loader";
import { useSwitchBranch, useCreateBranch, useForkAndEditMessage } from "../hooks/use-branch";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible";
import { Search, Globe, ChevronDown, ChevronLeft, ChevronRight, GitFork, Pencil } from "lucide-react";

/** Extracts plain text from a `UIMessage` by joining all text parts. */
function getMessageText(message: UIMessage) {
  return message.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join("");
}

/**
 * Animated pill shown while the web search is executing server-side.
 * Displayed during the gap when status is "streaming" but no text has appeared yet.
 */
function SearchingIndicator({ query }: { query?: string }) {
  return (
    <div className="my-1 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs shadow-sm max-w-sm animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="flex items-center gap-2.5 font-medium text-foreground/80">
        {/* Ripple / ping around the search icon */}
        <div className="relative shrink-0 h-3.5 w-3.5">
          <span className="absolute inset-0 rounded-full bg-primary/30 animate-ping" />
          <Search className="relative h-3.5 w-3.5 text-primary" />
        </div>

        <span className="truncate">
          {query ? (
            <>
              Searching the web for{" "}
              <span className="font-semibold text-primary">"{query}"</span>
            </>
          ) : (
            "Searching the web…"
          )}
        </span>

        {/* Bouncing dots on the right */}
        <span className="ml-auto flex gap-0.5 shrink-0">
          {[0, 150, 300].map((delay) => (
            <span
              key={delay}
              className="h-1 w-1 rounded-full bg-primary/60 animate-bounce"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </span>
      </div>
    </div>
  );
}

type ChatMessagesProps = {
  messages: UIMessage[];
  status: ChatStatus;
  conversationId: string;
};

/**
 * Renders the conversation message list with markdown, search tool pills, and branch selectors.
 */
export function ChatMessages({ messages, status, conversationId }: ChatMessagesProps) {
  const lastMessage = messages.at(-1);

  // Generic loader: request has been sent but the model hasn't started streaming yet.
  const isSubmitted = status === "submitted" && lastMessage?.role === "user";

  // Tool-streaming gap: status flipped to "streaming" but the last message is still
  // the user's — meaning the model called a tool and the assistant message hasn't
  // produced any visible text yet (the search is executing server-side).
  const isToolStreaming = status === "streaming" && lastMessage?.role === "user";

  // The assistant message that is currently streaming (if any).
  const streamingAssistant =
    status === "streaming" && lastMessage?.role === "assistant" ? lastMessage : null;

  // True when the streaming assistant message contains only tool-call/tool-result parts
  // (no meaningful text yet) — i.e. it is mid-search.
  const streamingHasOnlyToolCall =
    streamingAssistant != null &&
    streamingAssistant.parts.every(
      (p) =>
        p.type === "tool-webSearch" ||
        p.type === "step-start" ||
        (p.type === "text" && !(p as any).text)
    );

  // Pull the active search query out of the streaming assistant's tool-call part (if any).
  const activeSearchQuery: string | undefined = streamingAssistant?.parts
    .find((p): p is any => p.type === "tool-webSearch")
    ?.input?.query;

  // Show the search indicator in either of the two "gap" scenarios described above.
  const showSearchIndicator =
    isToolStreaming || (streamingHasOnlyToolCall && Boolean(activeSearchQuery));

  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");

  const { mutate: switchBranchMutate } = useSwitchBranch(conversationId);
  const { mutate: createBranchMutate } = useCreateBranch(conversationId);
  const { mutate: forkAndEditMutate, isPending: isForking } = useForkAndEditMessage(conversationId);

  const renderMessageContent = (msg: UIMessage) => {
    if (!msg.parts || msg.parts.length === 0) {
      return <MessageResponse>{getMessageText(msg)}</MessageResponse>;
    }

    return msg.parts.map((part, idx) => {
      if (part.type === "text") {
        const text = (part as any).text as string | undefined;
        if (!text) return null;
        return <MessageResponse key={idx}>{text}</MessageResponse>;
      }

      // Handle the tool UI part from AI SDK v4+ (type is tool-[toolName])
      if (part.type === "tool-webSearch") {
        const pAny = part as any;
        const toolCallId = pAny.toolCallId;
        const hasResult = pAny.state === "output-available" || pAny.output !== undefined;
        const searchQuery: string | undefined = pAny.input?.query;
        const searchResult: string | undefined = pAny.output;

        return (
          <div
            key={toolCallId}
            className="my-2 rounded-xl border border-border/60 bg-muted/30 p-3 text-xs shadow-sm max-w-lg"
          >
            <div className="flex items-center gap-2 font-medium text-foreground/90">
              {hasResult ? (
                <Globe className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              ) : (
                <div className="relative shrink-0 h-3.5 w-3.5">
                  <span className="absolute inset-0 rounded-full bg-primary/25 animate-ping" />
                  <Search className="relative h-3.5 w-3.5 text-primary" />
                </div>
              )}

              <span className="truncate">
                {hasResult ? "Searched the web for " : "Searching the web for "}
                <span className="font-semibold text-primary">"{searchQuery}"</span>
              </span>

              {hasResult ? (
                <span className="ml-auto shrink-0 text-[10px] font-normal text-emerald-600 dark:text-emerald-400">
                  ✓ done
                </span>
              ) : (
                <span className="ml-auto flex gap-0.5 shrink-0">
                  {[0, 150, 300].map((delay) => (
                    <span
                      key={delay}
                      className="h-1 w-1 rounded-full bg-primary/60 animate-bounce"
                      style={{ animationDelay: `${delay}ms` }}
                    />
                  ))}
                </span>
              )}
            </div>

            {hasResult && searchResult && (
              <Collapsible className="mt-2">
                <CollapsibleTrigger className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded-md hover:bg-muted/60 text-muted-foreground transition-colors font-medium cursor-pointer group">
                  <span>View sources</span>
                  <ChevronDown className="h-2.5 w-2.5 opacity-60 transition-transform group-data-[state=open]:rotate-180" />
                </CollapsibleTrigger>
                <CollapsibleContent className="mt-1.5 border-t border-border/30 pt-2 text-[11px] text-muted-foreground leading-relaxed max-h-40 overflow-y-auto pr-1">
                  <pre className="whitespace-pre-wrap font-sans break-words">
                    {searchResult}
                  </pre>
                </CollapsibleContent>
              </Collapsible>
            )}
          </div>
        );
      }

      return null;
    });
  };

  return (
    <Conversation>
      <ConversationContent className="py-8">
        {messages.map((message) => {
          const meta = message.metadata as any;
          const hasSiblings = meta && meta.totalSiblings > 1;

          return (
            <Message key={message.id} from={message.role} className="relative group">
              <MessageContent>
                {editingMessageId === message.id ? (
                  <div className="flex w-full flex-col gap-2 min-w-[320px] max-w-xl">
                    <textarea
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="w-full rounded-xl border bg-background p-2 text-sm focus:outline-hidden focus:ring-1 focus:ring-primary min-h-[70px] resize-y"
                      autoFocus
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        size="xs"
                        variant="ghost"
                        className="h-7 text-xs"
                        onClick={() => setEditingMessageId(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="xs"
                        className="h-7 text-xs"
                        onClick={() => {
                          if (editContent.trim()) {
                            forkAndEditMutate({
                              messageId: message.id,
                              newContent: editContent,
                            });
                            setEditingMessageId(null);
                          }
                        }}
                        disabled={isForking}
                      >
                        Save & Submit
                      </Button>
                    </div>
                  </div>
                ) : (
                  renderMessageContent(message)
                )}

                {/* Sibling navigator */}
                {hasSiblings && (
                  <div className="flex items-center gap-1.5 mt-2.5 text-[10px] text-muted-foreground select-none">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-5 w-5 p-0 hover:bg-muted"
                      onClick={() => {
                        const prevIdx =
                          (meta.currentIdx - 1 + meta.totalSiblings) % meta.totalSiblings;
                        switchBranchMutate(meta.siblings[prevIdx].branchId);
                      }}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <span>
                      {meta.currentIdx + 1} of {meta.totalSiblings}
                    </span>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-5 w-5 p-0 hover:bg-muted"
                      onClick={() => {
                        const nextIdx = (meta.currentIdx + 1) % meta.totalSiblings;
                        switchBranchMutate(meta.siblings[nextIdx].branchId);
                      }}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </MessageContent>

              {/* Hover action buttons */}
              {editingMessageId !== message.id && (
                <MessageActions className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 bg-background/85 backdrop-blur-xs p-1 rounded-xl border border-border/50 shadow-xs">
                  {message.role === "user" ? (
                    <MessageAction
                      tooltip="Edit message"
                      onClick={() => {
                        setEditingMessageId(message.id);
                        setEditContent(getMessageText(message));
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
                    </MessageAction>
                  ) : (
                    <MessageAction
                      tooltip="Fork from this response"
                      onClick={() => {
                        const name = prompt("Enter a name for the new branch:");
                        if (name === null) return;
                        createBranchMutate({
                          forkedFromMessageId: message.id,
                          name: name.trim(),
                        });
                      }}
                    >
                      <GitFork className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
                    </MessageAction>
                  )}
                </MessageActions>
              )}
            </Message>
          );
        })}

        {/* Generic thinking loader — request sent, model not yet started */}
        {isSubmitted && (
          <Message from="assistant">
            <MessageContent>
              <Loader />
            </MessageContent>
          </Message>
        )}

        {/* Search indicator — covers the streaming gap while the tool executes server-side.
            Appears when the status is "streaming" but no assistant text has appeared yet. */}
        {showSearchIndicator && (
          <Message from="assistant">
            <MessageContent>
              <SearchingIndicator query={activeSearchQuery} />
            </MessageContent>
          </Message>
        )}
      </ConversationContent>
    </Conversation>
  );
}
