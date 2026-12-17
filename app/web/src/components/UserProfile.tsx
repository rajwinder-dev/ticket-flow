import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { authClient } from '@/lib/auth-client';
import { disconnectSocket } from '@/lib/socketIo';
import { LogoutIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';

import {
  useMembersStore,
  useNotification,
  useQueueGroupStore,
  useRoleStore,
  useTicketStore,
} from '@org/core';
export function UserProfile() {
  const { data: session } = authClient.useSession();
  useNotification({ userId: session?.user.id });
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const handlerLogout = async () =>
    await authClient.signOut({
      fetchOptions: {
        onSuccess: () => {
          disconnectSocket();
          queryClient.clear();
          useQueueGroupStore.getState().reset();
          useRoleStore.getState().reset();
          useTicketStore.getState().reset();
          useMembersStore.getState().clear();
          useMembersStore.getState().clearInvite();
          navigate('/login');
        },
      },
    });
  const avatarSrc = session?.user.avatar || undefined;
  const userInitial = session?.user.name?.[0]?.toUpperCase() || 'U';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="hover:bg-secondary flex gap-2 rounded-md p-2">
        <Avatar className="h-8 w-8 rounded-lg">
          <AvatarImage
            src={avatarSrc}
            alt={`${session?.user.name ?? 'User'} Profile picture`}
          />
          <AvatarFallback className="rounded-lg uppercase">
            {userInitial}
          </AvatarFallback>
        </Avatar>
        <div className="grid flex-1 text-left text-sm leading-tight">
          <span className="truncate font-medium">{session?.user.name}</span>
          <span className="truncate text-xs">{session?.user.email}</span>
        </div>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
        side={'bottom'}
        align="end"
        sideOffset={4}
      >
        <DropdownMenuLabel
          className="cursor-pointer p-0 font-normal"
          onClick={() => navigate('/org')}
        >
          <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
            <Avatar className="h-8 w-8 rounded-lg">
              <AvatarImage
                src={avatarSrc}
                alt={`${session?.user.name ?? 'User'} Profile picture`}
              />
              <AvatarFallback className="rounded-lg">
                {userInitial}
              </AvatarFallback>
            </Avatar>
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">{session?.user.name}</span>
              <span className="truncate text-xs">{session?.user.email}</span>
            </div>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {/* <DropdownMenuGroup> */}
        {/*   <DropdownMenuItem onClick={() => navigate(`/org/${orgId}/setting`)}> */}
        {/*     <HugeiconsIcon icon={Gear} strokeWidth={2} /> */}
        {/*     Settings */}
        {/*   </DropdownMenuItem> */}
        {/* </DropdownMenuGroup> */}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handlerLogout}>
          <HugeiconsIcon icon={LogoutIcon} strokeWidth={2} />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
