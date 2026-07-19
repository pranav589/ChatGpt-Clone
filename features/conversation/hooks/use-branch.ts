"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { startTransition } from "react";
import { toast } from "sonner";
import {
  listBranches,
  createBranch,
  switchBranch,
  renameBranch,
  deleteBranch,
  forkAndEditMessage,
} from "../actions/branch-actions";

export const branchQueryKeys = {
  byConversation: (conversationId: string) => ["branches", conversationId] as const,
};

/** Hook to fetch all branches for a conversation. */
export function useBranches(conversationId: string) {
  return useQuery({
    queryKey: branchQueryKeys.byConversation(conversationId),
    queryFn: () => listBranches(conversationId),
  });
}

/** Hook to switch branches via URL query param — instant, no DB write required. */
export function useSwitchBranch(conversationId: string) {
  const router = useRouter();

  return {
    mutate: (branchId: string) => {
      // refresh() MUST come before push() — it busts the RSC cache so that
      // when push() navigates, the server re-runs and returns the correct branch messages.
      startTransition(() => {
        router.refresh();
        router.push(`/c/${conversationId}?branch=${branchId}`);
      });
    },
  };
}

/** Hook to create a new branch from a message. */
export function useCreateBranch(conversationId: string) {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: ({
      forkedFromMessageId,
      name,
    }: {
      forkedFromMessageId: string;
      name?: string;
    }) => createBranch(conversationId, forkedFromMessageId, name),
    onSuccess: (branch) => {
      void queryClient.invalidateQueries({
        queryKey: branchQueryKeys.byConversation(conversationId),
      });
      toast.success(`Forked conversation into branch "${branch.name}"`);
      // refresh() before push() — same reason as useSwitchBranch above.
      startTransition(() => {
        router.refresh();
        router.push(`/c/${conversationId}?branch=${branch.id}`);
      });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to create branch");
    },
  });
}

/** Hook to rename a branch. */
export function useRenameBranch(conversationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ branchId, newName }: { branchId: string; newName: string }) =>
      renameBranch(conversationId, branchId, newName),
    onSuccess: (branch) => {
      void queryClient.invalidateQueries({
        queryKey: branchQueryKeys.byConversation(conversationId),
      });
      toast.success(`Branch renamed to "${branch.name}"`);
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to rename branch");
    },
  });
}

/** Hook to delete a branch. */
export function useDeleteBranch(conversationId: string) {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: (branchId: string) => deleteBranch(conversationId, branchId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: branchQueryKeys.byConversation(conversationId),
      });
      toast.success("Branch deleted");
      startTransition(() => {
        router.refresh();
        router.push(`/c/${conversationId}`);
      });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to delete branch");
    },
  });
}

/** Hook to fork and edit a message. */
export function useForkAndEditMessage(conversationId: string) {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: ({ messageId, newContent }: { messageId: string; newContent: string }) =>
      forkAndEditMessage(conversationId, messageId, newContent),
    onSuccess: (data) => {
      void queryClient.invalidateQueries({
        queryKey: branchQueryKeys.byConversation(conversationId),
      });
      toast.success("Branch created and message updated");
      startTransition(() => {
        router.refresh();
        router.push(`/c/${conversationId}?branch=${data.branchId}`);
      });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to fork and edit message");
    },
  });
}


