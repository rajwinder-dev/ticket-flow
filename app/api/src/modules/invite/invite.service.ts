import { getTenantClient } from '@org/database';
import { log } from '@org/utils';
import { appError } from '../../core/utils/appError';
import { TokenService } from '../token/token.service';
import { addDays } from 'date-fns';
import { env } from '../../config/env';
import { ActivityService } from '../activity/activity.service';
import { EmailService } from '../email/email.service';
import { NotificationService } from '../notification/notification.service';

class InviteServiceClass {
  inviteMember = async ({
    actor,
    input,
  }: {
    actor: {
      userId: string;
      email: string;
      username: string;
      organizationName: string;
    };
    input: { organizationId: string; roleId: string; email: string };
  }) => {
    const { organizationId, email, roleId } = input;
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail === actor.email.trim().toLowerCase())
      throw new appError('self invite is not applicable', 403, 'FORBIDDEN');

    const tenentDb = getTenantClient(organizationId);
    const user = await tenentDb.membership.findUnique({
      where: {
        organizationId_userId: {
          userId: actor.userId,
          organizationId,
        },
      },
      select: {
        organization: {
          select: {
            name: true,
          },
        },
        user: {
          select: {
            name: true,
          },
        },
      },
    });
    if (!user) throw new appError('Owner Details not found', 404, 'NOT_FOUND');

    const role = await tenentDb.role.findFirst({
      where: {
        id: roleId,
        organizationId,
        active: true,
      },
      select: { id: true },
    });
    if (!role)
      throw new appError('Role not found in organization', 404, 'NOT_FOUND');

    const existingMember = await tenentDb.membership.findFirst({
      where: {
        organizationId,
        user: { email: normalizedEmail },
      },
      select: { id: true },
    });
    if (existingMember) {
      throw new appError(
        'User is already a member of this organization',
        409,
        'CONFLICT_ERROR',
      );
    }

    const { token, id } = await TokenService.createToken({
      input: {
        email: normalizedEmail,
        type: 'INVITE_USER',
        organizationId,
        roleId,
        createdBy: actor.userId,
      },
      expiresAt: addDays(new Date(), 7),
    });
    const baseUrl = env.frontendUrl || env.betterAuthUrl;
    const url = `${baseUrl}/invite-user/${token}`;
    await ActivityService.lagActivity({
      organizationId,
      actorId: actor.userId,
      actorType: 'USER',
      message: 'created invite link to join organization',
      event: 'organization.invite',
      entityId: id,
      entityType: 'ORGANIZATION',
    });

    const orgProviderCount = await tenentDb.emailProvider.count({
      where: {
        organizationId,
        active: true,
      },
    });

    await EmailService.queueEmail({
      organizationId,
      to: normalizedEmail,
      subject: `Invitation to join ${actor.organizationName}`,
      template: 'invite',
      data: {
        invitedByUsername: actor.username,
        organization: actor.organizationName,
        inviteLink: url,
      },
      isSystemEmail: orgProviderCount === 0,
    });

    return { url };
  };

  getPendingInvites = async (organizationId: string) => {
    const tenantDb = getTenantClient(organizationId);
    const invites = await tenantDb.token.findMany({
      where: {
        organizationId,
        type: 'INVITE_USER',
        status: 'PENDING',
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        email: true,
        roleId: true,
        expiresAt: true,
        createdAt: true,
        role: {
          select: {
            id: true,
            name: true,
          },
        },
        TokenCreatedBy: {
          select: {
            name: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return invites.map((inv) => ({
      id: inv.id,
      email: inv.email,
      roleId: inv.roleId,
      roleName: inv.role?.name ?? null,
      invitedBy: inv.TokenCreatedBy?.name ?? inv.TokenCreatedBy?.email ?? null,
      expiresAt: inv.expiresAt,
      createdAt: inv.createdAt,
    }));
  };

  revokeInvite = async (organizationId: string, tokenId: string) => {
    const tenantDb = getTenantClient(organizationId);
    const result = await tenantDb.token.updateMany({
      where: {
        id: tokenId,
        organizationId,
        type: 'INVITE_USER',
        status: 'PENDING',
      },
      data: {
        status: 'REVOKED',
      },
    });
    if (result.count === 0) {
      throw new appError('Pending invite not found', 404, 'NOT_FOUND');
    }
    return { revoked: true };
  };

  resendInvite = async ({
    organizationId,
    tokenId,
    actor,
  }: {
    organizationId: string;
    tokenId: string;
    actor: {
      userId: string;
      email: string;
      username: string;
      organizationName: string;
    };
  }) => {
    const tenantDb = getTenantClient(organizationId);
    const existing = await tenantDb.token.findFirst({
      where: {
        id: tokenId,
        organizationId,
        type: 'INVITE_USER',
        status: 'PENDING',
      },
      select: { email: true, roleId: true },
    });
    if (!existing || !existing.roleId) {
      throw new appError('Pending invite not found', 404, 'NOT_FOUND');
    }
    return this.inviteMember({
      actor,
      input: {
        organizationId,
        email: existing.email,
        roleId: existing.roleId,
      },
    });
  };

  acceptInvite = async (userId: string, email: string, token: string) => {
    const verifyToken = await TokenService.verifyToken(token);
    if (!verifyToken?.organizationId || !verifyToken?.roleId)
      throw new appError(
        'Invite Link is Invalid or Expire',
        400,
        'INVALID_TOKEN',
      );
    if (verifyToken?.email.toLowerCase() !== email.toLowerCase())
      throw new appError(
        'Invite not applicable for your Email',
        403,
        'FORBIDDEN',
      );
    const tenentDb = getTenantClient(verifyToken.organizationId);
    const data = await tenentDb.membership.create({
      data: {
        userId,
        organizationId: verifyToken.organizationId,
        roleId: verifyToken.roleId,
      },
      include: {
        organization: {
          select: {
            name: true,
            id: true,
          },
        },
      },
    });
    await TokenService.updateTokenStatus(token, 'USED');
    await ActivityService.lagActivity({
      organizationId: data.organizationId,
      actorId: userId,
      actorType: 'USER',
      message: 'user joined organization',
      event: 'organization.join',
      entityId: data.id,
      entityType: 'ORGANIZATION',
      metadata: {
        memberShipId: data.id,
        roleId: data.roleId,
      },
    });
    const orgOwner = await tenentDb.membership.findFirst({
      where: {
        organizationId: data.organizationId,
        role: {
          isSystem: true,
          name: 'OWNER',
        },
      },
    });

    if (orgOwner?.userId) {
      try {
        await NotificationService.sendNotification({
          recipientId: orgOwner.userId,
          userId: null,
          data: {
            organizationId: data.organizationId,
            channel: 'IN_APP',
            title: 'User accepted the invite',
            message: `User ${email} accepted the invite`,
            type: 'MEMBER',
            actorId: userId,
          },
        });
      } catch (error) {
        log.error(
          `Invite acceptance notification failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    return { organizationId: data.organizationId };
  };
  getInviteDetails = async (token: string) => {
    const verifyToken = await TokenService.verifyToken(token);
    if (!verifyToken?.organizationId || !verifyToken?.roleId)
      throw new appError(
        'Invite Link is Invalid or Expire',
        400,
        'INVALID_TOKEN',
      );
    const tenantdb = getTenantClient(verifyToken.organizationId);
    const inviteData = await tenantdb.token.findFirst({
      where: {
        token,
      },
      include: {
        organization: {
          select: {
            name: true,
          },
        },
        TokenCreatedBy: {
          select: {
            email: true,
          },
        },
        role: {
          select: {
            name: true,
          },
        },
      },
    });
    if (!inviteData) throw new appError('Invite not found', 404, 'NOT_FOUND');
    const data = {
      organization: inviteData?.organization?.name,
      role: inviteData?.role?.name,
      invitedTo: inviteData?.email,
      invitedBy: inviteData?.TokenCreatedBy?.email,
      expiresAt: inviteData?.expiresAt,
    };
    return data;
  };
}

export const InviteService = new InviteServiceClass();
