import { Spinner } from '@/components/ui/spinner';
import { useGlobalContext } from '@/context/GlobalContext';
import { useSocket } from '@/context/SocketContext';
import OrganizationPage from '@/features/organization/pages/OrganizationPage';
import TicketEditDialog from '@/features/ticket/components/TicketEditDialog';
import { TicketEscalateDialog } from '@/features/ticket/components/TicketEscalateDialog';
import { useOrganizations, useTicketStore } from '@org/core';
import { useEffect } from 'react';
import { Outlet, useParams } from 'react-router';

const OrgLayout = () => {
  const { socket } = useSocket();
  const { orgId } = useParams();
  const {
    selectedTicket,
    handleCloseTicketForm,
    handlcloseEscalateForm,
    editTicketForm,
    escalateTicketForm,
  } = useTicketStore();
  const { setOrgId } = useGlobalContext();
  useEffect(() => {
    if (orgId) setOrgId(orgId);
  }, [orgId, setOrgId]);
  useEffect(() => {
    if (!orgId || !socket) return;
    const joinOrg = () => socket.emit('join-org', orgId);
    if (socket.connected) {
      joinOrg();
    }
    socket.on('connect', joinOrg);
    return () => {
      socket.off('connect', joinOrg);
    };
  }, [orgId, socket]);
  const { organizations, isLoadingOrganizations } = useOrganizations({ orgId });
  if (isLoadingOrganizations) {
    return (
      <div className="flex min-h-[60vh] w-full items-center justify-center">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  const isExist = organizations?.data.find((org) => org.id === orgId);
  if (!isExist) return <OrganizationPage />;

  return (
    <>
      {selectedTicket && (
        <TicketEditDialog
          open={editTicketForm}
          setOpen={handleCloseTicketForm}
          ticket={selectedTicket}
        />
      )}
      {selectedTicket && (
        <TicketEscalateDialog
          open={escalateTicketForm}
          setOpen={handlcloseEscalateForm}
          ticket={selectedTicket}
        />
      )}
      <Outlet />
    </>
  );
};

export default OrgLayout;
