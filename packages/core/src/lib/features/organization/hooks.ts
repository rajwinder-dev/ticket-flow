import type {
  CreateOrganizationInput,
  UpdateOrganizationInput,
} from '@org/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { orgApi } from './api.js';

export const useOrganizationList = () =>
  useQuery({
    queryFn: orgApi.getMine,
    queryKey: ['organizations'],
    retry: false,
  });

export const useCurrentOrganization = (orgId: string | undefined) =>
  useQuery({
    queryFn: orgApi.getCurrent,
    queryKey: ['organization', { orgId }],
    enabled: Boolean(orgId),
    retry: false,
  });

export const useOnboardingStatus = (orgId: string | undefined) =>
  useQuery({
    queryFn: orgApi.onboardStatus,
    enabled: Boolean(orgId),
    queryKey: ['organization', 'onboarding-status', { orgId }],
  });

export const useOrganizationMutations = () => {
  const queryClient = useQueryClient();

  const { mutate: createOrg, isPending: isCreatingOrg } = useMutation({
    mutationFn: (data: CreateOrganizationInput) => orgApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organizations'] });
    },
  });

  const { mutate: updateOrg, isPending: isUpdatingOrg } = useMutation({
    mutationFn: (data: UpdateOrganizationInput) => orgApi.update(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organizations'] });
      queryClient.invalidateQueries({ queryKey: ['organization'] });
    },
  });

  const { mutate: deleteOrg, isPending: isDeletingOrg } = useMutation({
    mutationFn: (organizationId: string) => orgApi.delete(organizationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organizations'] });
    },
  });

  return {
    createOrg,
    isCreatingOrg,
    updateOrg,
    isUpdatingOrg,
    deleteOrg,
    isDeletingOrg,
  };
};

interface props {
  orgId: string | undefined;
}
export const useOrganizations = ({ orgId }: props) => {
  const { data: onboardSatus } = useOnboardingStatus(orgId);
  const { data: organizations, isLoading: isLoadingOrganizations } =
    useOrganizationList();
  const { data: currentOrganization, isLoading: isLoadingCurrent } =
    useCurrentOrganization(orgId);
  const mutations = useOrganizationMutations();

  return {
    organizations,
    isLoadingOrganizations,
    onboardSatus,
    currentOrganization,
    isLoadingCurrent,
    ...mutations,
  };
};
