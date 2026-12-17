import { InviteUserOrganizationInput } from '@org/zod';
import { catchAsync } from '../../core/utils/catchAsync';
import response from '../../core/utils/response';
import { InviteService } from './invite.service';

class InviteControllerClass {
  sendInvite = catchAsync(async (req, res, _next) => {
    const { email, roleId } = req.body as InviteUserOrganizationInput;
    const result = await InviteService.inviteMember({
      actor: {
        userId: req.user.id,
        email: req.user.email,
        username: req.user.username,
        organizationName: req.organization.name,
      },
      input: {
        organizationId: req.organization.id,
        email,
        roleId,
      },
    });
    response(res, { message: 'Invite Sent successfully', url: result.url });
  });
  getPendingInvites = catchAsync(async (req, res, _next) => {
    const invites = await InviteService.getPendingInvites(req.organization.id);
    response(res, invites, 200);
  });
  revokeInvite = catchAsync(async (req, res, _next) => {
    const tokenId = req.params.id as string;
    const result = await InviteService.revokeInvite(
      req.organization.id,
      tokenId,
    );
    response(res, result, 200);
  });
  resendInvite = catchAsync(async (req, res, _next) => {
    const tokenId = req.params.id as string;
    const result = await InviteService.resendInvite({
      organizationId: req.organization.id,
      tokenId,
      actor: {
        userId: req.user.id,
        email: req.user.email,
        username: req.user.username,
        organizationName: req.organization.name,
      },
    });
    response(res, { message: 'Invite resent successfully', url: result.url });
  });
  acceptInvite = catchAsync(async (req, res, _next) => {
    const token = req.params.token as string;
    const verifyToken = await InviteService.acceptInvite(
      req.user.id,
      req.user.email,
      token,
    );
    response(res, verifyToken, 200, {
      otherFields: { message: 'Joined Organization successfully' },
    });
  });
  InviteDetails = catchAsync(async (req, res, _next) => {
    const token = req.params.token as string;
    const data = await InviteService.getInviteDetails(token);
    response(res, data, 200);
  });
}
export const InviteController = new InviteControllerClass();
