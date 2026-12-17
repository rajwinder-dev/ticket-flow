import type { CreateQueueInput, UpdateQueueInput } from '@org/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queueApi } from './api.js';

export const useQueueList = (groupId?: string) =>
  useQuery({
    queryFn: () => queueApi.getByGroupId(groupId!),
    queryKey: ['queue', { groupId }],
    enabled: Boolean(groupId),
  });

export const useQueueAgents = (queueId?: string, enabled = true) =>
  useQuery({
    queryFn: () => queueApi.getAgents(queueId!),
    queryKey: ['queue', 'agents', { queueId }],
    enabled: Boolean(queueId) && enabled,
  });

export const useQueueDetails = (queueId?: string) =>
  useQuery({
    queryFn: () => queueApi.getDetails(queueId!),
    queryKey: ['queue', 'details', { queueId }],
    enabled: Boolean(queueId),
  });

export const useQueueSummary = (queueId?: string) =>
  useQuery({
    queryFn: () => queueApi.getSummary(queueId!),
    queryKey: ['queue', 'summary', { queueId }],
    enabled: Boolean(queueId),
  });

export const useQueueMutations = (groupId?: string) => {
  const queryClient = useQueryClient();

  const { mutate: createQueue, isPending: isCreatingQueue } = useMutation({
    mutationFn: ({
      groupId,
      data,
    }: {
      groupId: string;
      data: CreateQueueInput;
    }) => queueApi.create(groupId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['queue', { groupId }] });
    },
  });

  const { mutate: updatedQueue, isPending: isUpdatingQueue } = useMutation({
    mutationFn: ({
      queueId,
      data,
    }: {
      queueId: string;
      data: UpdateQueueInput;
    }) => queueApi.update(queueId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['queue', { groupId }] });
    },
  });

  const { mutate: deleteQueue, isPending: isDeletingQueue } = useMutation({
    mutationFn: (queueId: string) => queueApi.delete(queueId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['queue', { groupId }] });
    },
  });

  return {
    createQueue,
    isCreatingQueue,
    updatedQueue,
    isUpdatingQueue,
    deleteQueue,
    isDeletingQueue,
  };
};

interface props {
  groupId?: string;
  queueId?: string;
  agents?: boolean;
}
export function useQueue({ groupId, queueId, agents }: props = {}) {
  const {
    data: queues,
    isLoading: isLoadingQueues,
    error: queueError,
  } = useQueueList(groupId);
  const {
    data: queuesAgents,
    isLoading: isLoadingQueuesAgents,
    error: queueAgentError,
  } = useQueueAgents(queueId, Boolean(agents));
  const {
    data: queuesDetails,
    isLoading: isLoadingDetails,
    error: queueDetailsError,
  } = useQueueDetails(queueId);
  const {
    data: queueSummary,
    isLoading: isLoadingQueueSummary,
    error: queueSummaryError,
  } = useQueueSummary(queueId);
  const mutations = useQueueMutations(groupId);

  return {
    queues,
    isLoadingQueues,
    queuesDetails,
    isLoadingDetails,
    queueSummary,
    isLoadingQueueSummary,
    queueError,
    queueDetailsError,
    queueSummaryError,
    queuesAgents,
    isLoadingQueuesAgents,
    queueAgentError,
    ...mutations,
  };
}
