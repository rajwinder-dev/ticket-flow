import PageHeader from '@/components/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useMember } from '@org/core';
import { Mail, RefreshCw, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { MembersTable } from './Membertable';
import { OrganizationInvite } from './OrganizationInvite';

export default function MembersPage() {
  const { orgId } = useParams();
  const [openInviteMember, setOpenInviteMember] = useState(false);
  const {
    pendingInvites,
    revokeInviteMutate,
    isRevokingInvite,
    resendInviteMutate,
    isResendingInvite,
  } = useMember({ orgId });

  const invites = pendingInvites?.data ?? [];

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Page header */}
      <PageHeader
        title="Members"
        description="Members of your organization. Invite new members and manage existing ones."
      >
        <Button
          size="sm"
          className="ml-auto h-8 gap-1.5 text-xs"
          onClick={() => setOpenInviteMember(true)}
        >
          <UserPlus size={13} />
          Invite member
        </Button>
        <Dialog onOpenChange={setOpenInviteMember} open={openInviteMember}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Invite user to current organization</DialogTitle>
              <DialogDescription>
                Invite new members to your organization by entering their email
                address.
              </DialogDescription>
            </DialogHeader>
            <OrganizationInvite onclose={() => setOpenInviteMember(false)} />
          </DialogContent>
        </Dialog>
      </PageHeader>

      {/* Table card */}
      <MembersTable />

      {/* Pending Invitations */}
      {invites.length > 0 && (
        <Card className="mx-2 mb-4">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Mail className="h-4 w-4" />
              Pending Invitations ({invites.length})
            </CardTitle>
            <CardDescription>
              Invitations awaiting acceptance. You can resend or revoke them at
              any time.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {invites.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
              >
                <div className="space-y-0.5">
                  <p className="font-medium">{inv.email}</p>
                  <div className="text-muted-foreground flex items-center gap-2 text-xs">
                    {inv.roleName && (
                      <Badge variant="secondary" className="text-[11px]">
                        {inv.roleName}
                      </Badge>
                    )}
                    <span>
                      Expires {new Date(inv.expiresAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 text-xs"
                    disabled={isResendingInvite || isRevokingInvite}
                    onClick={() =>
                      resendInviteMutate(inv.id, {
                        onSuccess: () => toast.success('Invitation resent'),
                        onError: (err) => toast.error(err.message),
                      })
                    }
                  >
                    <RefreshCw className="h-3 w-3" />
                    Resend
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive h-7 gap-1 text-xs"
                    disabled={isResendingInvite || isRevokingInvite}
                    onClick={() =>
                      revokeInviteMutate(inv.id, {
                        onSuccess: () => toast.success('Invitation revoked'),
                        onError: (err) => toast.error(err.message),
                      })
                    }
                  >
                    <Trash2 className="h-3 w-3" />
                    Revoke
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
