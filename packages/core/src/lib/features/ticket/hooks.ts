import type {
  FilterOptions,
  PaginateResponse,
  ApiResponse,
} from '@org/web-utils';
import {
  TicketSchemaResponse,
  type AssignTicketInput,
  type CreateTicketCommentInput,
  type CreateTicketInput,
  type EscalateTicketInput,
  type UpdateTicketInput,
  type UpdateTicketPriorityInput,
  type UpdateTicketStatusInput,
} from '@org/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ticketApi } from './api.js';
import useOptimisticUpdates from '../../optimisticUI.hook.js';
interface TicketHookProps {
  filterOptions?: FilterOptions;
  orgId: string | undefined;
  ticketId?: string | undefined;
  assignedTo?: Record<string, string | null>;
  user?: {
    id?: string;
    name?: string;
    email?: string;
  };
}

export function useTicketList({
  orgId,
  filterOptions,
  enabled = true,
}: {
  orgId: string | undefined;
  filterOptions?: FilterOptions;
  enabled?: boolean;
}) {
  return useQuery({
    queryFn: () => ticketApi.getAll(filterOptions),
    queryKey: ['ticket', { orgId }, filterOptions],
    enabled: Boolean(orgId) && enabled,
  });
}

export function useTicketSummary({
  orgId,
  assignedTo,
  enabled = true,
}: {
  orgId: string | undefined;
  assignedTo?: Record<string, string | null>;
  enabled?: boolean;
}) {
  return useQuery({
    queryFn: () => ticketApi.getSummary(assignedTo),
    queryKey: ['ticket', 'summary', { orgId, assignedTo }],
    enabled: Boolean(orgId) && enabled,
  });
}

export function useAssignedTickets({
  orgId,
  enabled = true,
}: {
  orgId: string | undefined;
  enabled?: boolean;
}) {
  return useQuery({
    queryFn: ticketApi.getAssigned,
    queryKey: ['ticket', 'me', { orgId }],
    enabled: Boolean(orgId) && enabled,
  });
}

export function useTicketDetails({
  orgId,
  ticketId,
}: {
  orgId: string | undefined;
  ticketId?: string | undefined;
}) {
  return useQuery({
    queryFn: () => ticketApi.getDetails(ticketId!),
    queryKey: ['ticket', 'details', { ticketId, orgId }],
    enabled: Boolean(orgId) && Boolean(ticketId),
  });
}

export function useTicketComments({
  orgId,
  ticketId,
}: {
  orgId: string | undefined;
  ticketId?: string | undefined;
}) {
  return useQuery({
    queryFn: () => ticketApi.getComments(ticketId!),
    queryKey: ['ticket', 'comment', { ticketId, orgId }],
    enabled: Boolean(orgId) && Boolean(ticketId),
  });
}

export function useTicketTransitions({
  orgId,
  ticketId,
}: {
  orgId: string | undefined;
  ticketId?: string | undefined;
}) {
  return useQuery({
    queryFn: () => ticketApi.getTransitionHistory(ticketId!),
    queryKey: ['ticket', 'transitions', { ticketId, orgId }],
    enabled: Boolean(orgId) && Boolean(ticketId),
  });
}

export function useTicketMutations({
  orgId,
  ticketId,
  user,
}: {
  orgId: string | undefined;
  ticketId?: string | undefined;
  user?: {
    id?: string;
    name?: string;
    email?: string;
  };
}) {
  const { updateCache, rollback } = useOptimisticUpdates();
  const queryClient = useQueryClient();

  const { mutate: createTicket, isPending: isCreatingTicket } = useMutation({
    mutationFn: (data: CreateTicketInput) => ticketApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ticket'] });
    },
  });
  const { mutate: updateTicket, isPending: isUpdatingTicket } = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateTicketInput }) =>
      ticketApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ticket'] });
    },
    onError: (_error, variables, context: any) => {
      if (!context?.previousData) return;
      rollback({
        queryKey: ['ticket', 'details', { orgId, ticketId: variables.id }],
        previousData: context.previousData,
      });
    },
    onMutate: async (data) => {
      return await updateCache<ApiResponse<TicketSchemaResponse>>({
        queryKey: ['ticket', 'details', { orgId, ticketId: data.id }],
        updater: (old: any) => {
          return {
            ...old,
            data: {
              ...old?.data,
              ...data.data,
            },
          };
        },
      });
    },
  });
  const { mutate: updateTicketStatus, isPending: isUpdatingTicketStatus } =
    useMutation({
      mutationFn: ({
        id,
        data,
      }: {
        id: string;
        data: UpdateTicketStatusInput;
      }) => ticketApi.updateStatus(id, data),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['ticket'] });
      },
      onError: (_error, variables, context: any) => {
        if (!context?.previousData) return;
        rollback({
          queryKey: ['ticket', 'details', { orgId, ticketId: variables.id }],
          previousData: context.previousData,
        });
      },
      onMutate: async (data) => {
        return await updateCache<ApiResponse<TicketSchemaResponse>>({
          queryKey: ['ticket', 'details', { orgId, ticketId: data.id }],
          updater: (old: any) => {
            return {
              ...old,
              data: {
                ...old?.data,
                status: data.data.status,
              },
            };
          },
        });
      },
    });
  const { mutate: updateTicketPriority, isPending: isUpdatingTicketPriority } =
    useMutation({
      mutationFn: ({
        id,
        data,
      }: {
        id: string;
        data: UpdateTicketPriorityInput;
      }) => ticketApi.updatePriority(id, data),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['ticket'] });
      },
      onError: (_error, variables, context: any) => {
        if (!context?.previousData) return;
        rollback({
          queryKey: ['ticket', 'details', { orgId, ticketId: variables.id }],
          previousData: context.previousData,
        });
      },
      onMutate: async (data) => {
        return await updateCache<ApiResponse<TicketSchemaResponse>>({
          queryKey: ['ticket', 'details', { orgId, ticketId: data.id }],
          updater: (old: any) => {
            return {
              ...old,
              data: {
                ...old?.data,
                priority: data.data.priority,
              },
            };
          },
        });
      },
    });
  const { mutate: assignTicket, isPending: isAssigningTicket } = useMutation({
    mutationFn: ({
      ticketId,
      data,
    }: {
      ticketId: string;
      data: AssignTicketInput;
    }) => ticketApi.assignTicket(ticketId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ticket'] });
    },
  });
  const { mutate: commentTicket, isPending: isCreateingComment } = useMutation({
    mutationFn: ({
      ticketId,
      data,
    }: {
      ticketId: string;
      data: CreateTicketCommentInput;
    }) => ticketApi.comment(ticketId, data),
    onError: (_error, variables, context: any) => {
      if (!context?.previousData) return;
      rollback({
        queryKey: ['ticket', 'comment', { orgId, ticketId: variables.ticketId }],
        previousData: context.previousData,
      });
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: [
          'ticket',
          'comment',
          { orgId, ticketId: variables.ticketId || ticketId },
        ],
      });
    },
    onMutate: async (data) => {
      return await updateCache<PaginateResponse<TicketSchemaResponse>>({
        queryKey: ['ticket', 'comment', { orgId, ticketId: data.ticketId }],
        updater: (old: any) => {
          return {
            ...old,
            data: [
              ...(old?.data ?? []),
              {
                ...data.data,
                createdAt: new Date(),
                author: {
                  name: user?.name ?? 'You',
                  email: user?.email ?? '',
                },
              },
            ],
          };
        },
      });
    },
  });
  const { mutate: escalateTicket, isPending: isEscalatingTicket } = useMutation(
    {
      mutationFn: ({
        ticketId,
        data,
      }: {
        ticketId: string;
        data: EscalateTicketInput;
      }) => ticketApi.escalate(ticketId, data),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['ticket'] });
      },
    },
  );
  const {
    mutate: generateTicketSummary,
    isPending: isGeneratingTicketSummary,
  } = useMutation({
    mutationFn: ({ ticketId }: { ticketId: string }) =>
      ticketApi.generateSummary(ticketId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: [
          'ticket',
          'details',
          { orgId, ticketId: variables.ticketId || ticketId },
        ],
      });
    },
  });

  return {
    createTicket,
    isCreatingTicket,
    updateTicket,
    isUpdatingTicket,
    updateTicketStatus,
    isUpdatingTicketStatus,
    updateTicketPriority,
    isUpdatingTicketPriority,
    assignTicket,
    isAssigningTicket,
    commentTicket,
    isCreateingComment,
    escalateTicket,
    isEscalatingTicket,
    generateTicketSummary,
    isGeneratingTicketSummary,
  };
}

export function useTicket({
  filterOptions,
  orgId,
  ticketId,
  assignedTo,
  user,
}: TicketHookProps) {
  const isDetailView = Boolean(ticketId);
  const {
    data: ticketData,
    isLoading: isLoadingTicketData,
    error: ticketDataError,
  } = useTicketList({ orgId, filterOptions, enabled: !isDetailView });
  const {
    data: ticketSummary,
    isLoading: isLoadingTicketSummary,
    error: ticketSummaryError,
  } = useTicketSummary({ orgId, assignedTo, enabled: !isDetailView });
  const {
    data: assignedTicket,
    isLoading: isLoadingAssigned,
    error: assignedTicketDataError,
  } = useAssignedTickets({ orgId, enabled: !isDetailView });
  const {
    data: ticketDetails,
    isLoading: isLoadingTicketDetails,
    error: ticketDetailsError,
  } = useTicketDetails({ orgId, ticketId });
  const {
    data: ticketComments,
    isLoading: isLoadingTicketComments,
    error: ticketCommentsError,
  } = useTicketComments({ orgId, ticketId });
  const {
    data: ticketTransitions,
    isLoading: isLoadingTicketTransitions,
    error: ticketTransitionsError,
  } = useTicketTransitions({ orgId, ticketId });
  const mutations = useTicketMutations({ orgId, ticketId, user });

  return {
    ticketData,
    isLoadingTicketData,
    assignedTicket,
    isLoadingAssigned,
    ticketDetails,
    isLoadingTicketDetails,
    ticketSummary,
    isLoadingTicketSummary,
    ticketComments,
    isLoadingTicketComments,
    ticketTransitions,
    isLoadingTicketTransitions,
    ticketDetailsError,
    ticketCommentsError,
    ticketTransitionsError,
    ticketDataError,
    ticketSummaryError,
    assignedTicketDataError,
    ...mutations,
  };
}
