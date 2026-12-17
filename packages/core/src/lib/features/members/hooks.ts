import type { FilterOptions } from '@org/web-utils';
import type { InviteUserOrganizationInput } from '@org/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { memberApi } from './api.js';

export const useMemberList = ({
  orgId,
  filterOptions,
  enabled = true,
}: {
  orgId: string | undefined;
  filterOptions?: FilterOptions;
  enabled?: boolean;
}) =>
  useQuery({
    queryKey: ['member', { orgId }, { filterOptions }],
    queryFn: () => memberApi.getMembers(filterOptions!),
    enabled: Boolean(orgId) && enabled,
  });

export const usePendingInvites = ({
  orgId,
  enabled = true,
}: {
  orgId: string | undefined;
  enabled?: boolean;
}) =>
  useQuery({
    queryKey: ['member', 'invites', { orgId }],
    queryFn: () => memberApi.getPendingInvites(),
    enabled: Boolean(orgId) && enabled,
  });

export const useInviteDetails = (token?: string) =>
  useQuery({
    queryKey: ['invite', { token }],
    queryFn: () => memberApi.getInviteDetails(token!),
    enabled: Boolean(token),
    retry: false,
  });

export const useMemberMutations = (orgId: string | undefined) => {
  const queryClient = useQueryClient();

  const { mutate: inviteUserMutate, isPending: isInvitingUser } = useMutation({
    mutationFn: (data: InviteUserOrganizationInput) =>
      memberApi.inviteUser(data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['member', 'invites', { orgId }],
      });
    },
  });
  const { mutate: revokeInviteMutate, isPending: isRevokingInvite } =
    useMutation({
      mutationFn: (inviteId: string) => memberApi.revokeInvite(inviteId),
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: ['member', 'invites', { orgId }],
        });
      },
    });
  const { mutate: resendInviteMutate, isPending: isResendingInvite } =
    useMutation({
      mutationFn: (inviteId: string) => memberApi.resendInvite(inviteId),
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: ['member', 'invites', { orgId }],
        });
      },
    });

  const { mutate: acceptInviteMutate, isPending: isAcceptingInvite } =
    useMutation({
      mutationFn: (token: string) => memberApi.acceptInvite(token),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['organizations'] });
      },
    });

  const { mutate: assignQueueMutate, isPending: isAssigningQueue } =
    useMutation({
      mutationFn: ({ queueId, userId }: { queueId: string; userId: string }) =>
        memberApi.assignQueue({ queueId, userId }),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['member', { orgId }] });
        queryClient.invalidateQueries({ queryKey: ['queue', { orgId }] });
      },
    });
  const { mutate: unassignQueueMutate, isPending: isUnAssigningQueue } =
    useMutation({
      mutationFn: ({ queueId, userId }: { queueId: string; userId: string }) =>
        memberApi.unassignQueue({ queueId, userId }),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['member', { orgId }] });
        queryClient.invalidateQueries({ queryKey: ['queue', { orgId }] });
      },
    });

  const { mutate: updateRoleMutate, isPending: isUpdatingRole } = useMutation({
    mutationFn: ({ roleId, userId }: { roleId: string; userId: string }) =>
      memberApi.updateRole({ roleId, userId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['member', { orgId }] });
      queryClient.invalidateQueries({ queryKey: ['role', { orgId }] });
    },
  });

  return {
    inviteUserMutate,
    isInvitingUser,
    revokeInviteMutate,
    isRevokingInvite,
    resendInviteMutate,
    isResendingInvite,
    acceptInviteMutate,
    isAcceptingInvite,
    assignQueueMutate,
    isAssigningQueue,
    unassignQueueMutate,
    isUnAssigningQueue,
    updateRoleMutate,
    isUpdatingRole,
  };
};

interface props {
  filterOptions?: FilterOptions;
  orgId: string | undefined;
  token?: string;
}
export const useMember = ({ filterOptions, orgId, token }: props) => {
  const {
    data: members,
    isLoading: isLoadingMembers,
    error: membersError,
  } = useMemberList({ orgId, filterOptions, enabled: !token });
  const {
    data: inviteDetails,
    isLoading: isLoadingInviteDetails,
    error: InviteError,
  } = useInviteDetails(token);
  const {
    data: pendingInvites,
    isLoading: isLoadingPendingInvites,
    error: pendingInvitesError,
  } = usePendingInvites({ orgId, enabled: !token });
  const mutations = useMemberMutations(orgId);

  return {
    members,
    isLoadingMembers,
    membersError,
    inviteDetails,
    isLoadingInviteDetails,
    InviteError,
    pendingInvites,
    isLoadingPendingInvites,
    pendingInvitesError,
    ...mutations,
  };
};
