import type { FilterOptions } from '@org/web-utils';
import type {
  InviteMemberDetailsResponse,
  InviteUserOrganizationInput,
  MemberSchemaResponse,
} from '@org/zod';
import { api } from '../../api.js';

export const memberApi = {
  getMembers: async (filterOptions: FilterOptions) => {
    const data = await api.getMany<MemberSchemaResponse>({
      path: `/member`,
      filterOptions,
    });
    return data;
  },
  assignQueue: async ({
    queueId,
    userId,
  }: {
    queueId: string;
    userId: string;
  }) => {
    const data = await api.post({
      path: `/member/${queueId}/agents/${userId}`,
    });
    return data;
  },
  unassignQueue: async ({
    queueId,
    userId,
  }: {
    queueId: string;
    userId: string;
  }) => {
    const data = await api.delete({
      path: `/member/${queueId}/agents/${userId}/unassign`,
    });
    return data;
  },
  updateRole: async ({
    roleId,
    userId,
  }: {
    roleId: string;
    userId: string;
  }) => {
    const data = await api.post({
      path: `/member/${roleId}/roles/${userId}`,
    });
    return data;
  },
  getInviteDetails: async (token: string) => {
    const data = await api.get<InviteMemberDetailsResponse>({
      path: `/invite/${token}`,
    });
    return data;
  },
  inviteUser: async (input: InviteUserOrganizationInput) => {
    const data = await api.post({
      path: `/invite`,
      data: input,
    });
    return data;
  },
  getPendingInvites: async () => {
    const data = await api.get<
      Array<{
        id: string;
        email: string;
        roleId: string | null;
        roleName: string | null;
        invitedBy: string | null;
        expiresAt: string;
        createdAt: string;
      }>
    >({
      path: `/invite`,
    });
    return data;
  },
  revokeInvite: async (inviteId: string) => {
    const data = await api.delete({
      path: `/invite/${inviteId}`,
    });
    return data;
  },
  resendInvite: async (inviteId: string) => {
    const data = await api.post({
      path: `/invite/${inviteId}/resend`,
    });
    return data;
  },
  acceptInvite: async (token: string) => {
    const data = await api.post<{ organizationId: string }>({
      path: `/invite/${token}`,
    });
    return data;
  },
};
