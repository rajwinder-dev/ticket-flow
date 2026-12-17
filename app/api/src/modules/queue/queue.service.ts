import { CreateQueueInput, UpdateQueueInput } from '@org/zod';
import { appError } from '../../core/utils/appError.js';
import { ActivityService } from '../activity/activity.service.js';
import { getTenantClient } from '@org/database';
import { APIFeatures } from '../../core/utils/apiFeatures.js';
import { ParsedQs } from 'qs';
export class QueueService {
  static getQueues = async ({
    queryString,
    organizationId,
    groupId,
  }: {
    organizationId: string;
    groupId: string;
    queryString: ParsedQs;
  }) => {
    const { filterOptions, limit, offset } = new APIFeatures(queryString)
      .filter()
      .limitFields()
      .pagination();
    const tenantDb = getTenantClient(organizationId);
    const queues = await tenantDb.queue.findMany({
      where: {
        organizationId,
        queueGroupId: groupId,
        ...filterOptions.where,
        active: true,
      },
      select: {
        name: true,
        description: true,
        order: true,
        createdAt: true,
        id: true,
        _count: {
          select: {
            queueAgents: {
              where: { active: true },
            },
            ticket: true,
          },
        },
      },

      orderBy: {
        order: 'asc',
      },
      skip: offset,
      take: limit,
    });
    const total = await tenantDb.queue.count({
      where: {
        organizationId,
        queueGroupId: groupId,
        ...filterOptions.where,
        active: true,
      },
    });
    const data = queues.map((queue) => ({
      id: queue.id,
      name: queue.name,
      description: queue.description,
      order: queue.order,
      agentsCount: queue._count.queueAgents,
      ticketsCount: queue._count.ticket,
      createdAt: queue.createdAt,
    }));
    return { data, pagination: { total, limit, offset } };
  };
  static create = async ({
    organizationId,
    queueGroupId,
    input,
    userId,
  }: {
    organizationId: string;
    queueGroupId: string;
    input: CreateQueueInput;
    userId: string;
  }) => {
    const tenentdb = getTenantClient(organizationId);
    const queueOrder = await tenentdb.queue.count({
      where: {
        organizationId,
        queueGroupId,
      },
    });

    const queue = await tenentdb.queue.create({
      data: {
        organizationId,
        queueGroupId,
        order: queueOrder + 1,
        ...input,
      },
    });
    await ActivityService.lagActivity({
      organizationId,
      actorId: userId,
      actorType: 'USER',
      message: 'new queue is created ',
      event: 'queue.create',
      entityId: queue.id,
      entityType: 'ORGANIZATION',
    });
    return queue;
  };
  static getDetails = async ({
    queueId,
    organizationId,
  }: {
    queueId: string;
    organizationId: string;
  }) => {
    const tenentdb = getTenantClient(organizationId);
    const data = await tenentdb.queue.findUnique({
      where: {
        id: queueId,
        organizationId,
      },
      include: {
        queueGroup: {
          select: {
            name: true,
            id: true,
          },
        },
      },
    });
    return data;
  };
  static getQueueSummary = async ({
    queueId,
    organizationId,
  }: {
    queueId: string;
    organizationId: string;
  }) => {
    const tenantdb = getTenantClient(organizationId);
    const [totalTickets, openTickets, highPriorityTickets, activeAgents] =
      await Promise.all([
        tenantdb.ticket.count({
          where: {
            queueId,
            organizationId,
          },
        }),
        tenantdb.ticket.count({
          where: {
            queueId,
            status: 'OPEN',
            organizationId,
          },
        }),
        tenantdb.ticket.count({
          where: {
            queueId,
            priority: {
              in: ['HIGH', 'URGENT'],
            },
            organizationId,
          },
        }),
        tenantdb.queueAgent.count({
          where: {
            queueId,
            active: true,
            organizationId,
          },
        }),
      ]);

    return {
      totalTickets,
      openTickets,
      highPriorityTickets,
      activeAgents,
    };
  };
  static addAgents = async ({
    queueId,
    organizationId,
    agentIds,
    userId,
  }: {
    queueId: string;
    organizationId: string;
    agentIds: string[];
    userId: string;
  }) => {
    const uniqueAgentIds = [...new Set(agentIds)];
    const tenantdb = getTenantClient(organizationId);

    // Multi-queue enabled: only inspect existing rows for THIS specific queue
    const existingInThisQueue = await tenantdb.queueAgent.findMany({
      where: {
        organizationId,
        queueId,
        agentId: { in: uniqueAgentIds },
      },
    });

    const inactiveIds = existingInThisQueue
      .filter((qa) => !qa.active)
      .map((qa) => qa.agentId);
    const existingIds = new Set(existingInThisQueue.map((qa) => qa.agentId));
    const newQueueAgents = uniqueAgentIds
      .filter((id) => !existingIds.has(id))
      .map((agentId) => ({
        queueId,
        agentId,
        organizationId,
        active: true,
      }));

    if (inactiveIds.length > 0) {
      await tenantdb.queueAgent.updateMany({
        where: {
          organizationId,
          queueId,
          agentId: { in: inactiveIds },
        },
        data: { active: true },
      });
    }

    if (newQueueAgents.length > 0) {
      await tenantdb.queueAgent.createMany({
        data: newQueueAgents,
        skipDuplicates: true,
      });
    }

    const updatedAgents = await tenantdb.queueAgent.findMany({
      where: {
        organizationId,
        queueId,
        agentId: { in: uniqueAgentIds },
        active: true,
      },
    });

    await ActivityService.lagActivity({
      organizationId,
      actorId: userId,
      actorType: 'USER',
      message: 'agents added in queue',
      event: 'queue.agents.added',
      entityId: queueId,
      oldData: existingInThisQueue,
      newData: updatedAgents,
      entityType: 'ORGANIZATION',
    });
    return updatedAgents;
  };
  static removeAgents = async ({
    queueId,
    organizationId,
    agentIds,
    userId,
  }: {
    queueId: string;
    organizationId: string;
    agentIds: string[];
    userId: string;
  }) => {
    const tenantdb = getTenantClient(organizationId);
    const currentState = await tenantdb.queueAgent.findMany({
      where: {
        queueId,
        organizationId,
        agentId: {
          in: agentIds,
        },
        active: true,
      },
    });
    const deletedAgents = await tenantdb.queueAgent.updateManyAndReturn({
      where: {
        queueId,
        organizationId,
        agentId: {
          in: agentIds,
        },
        active: true,
      },
      data: {
        active: false,
      },
    });
    await ActivityService.lagActivity({
      organizationId,
      actorId: userId,
      actorType: 'USER',
      message: 'agents removed from queue ',
      event: 'queue.agent.remove',
      entityId: queueId,
      oldData: currentState,
      newData: deletedAgents,
      entityType: 'ORGANIZATION',
    });
    return deletedAgents;
  };
  static getQueueAgents = async ({
    queueId,
    organizationId,
  }: {
    queueId: string;
    organizationId: string;
  }) => {
    const tenantdb = getTenantClient(organizationId);

    const queueAgents = await tenantdb.queueAgent.findMany({
      where: {
        queueId,
        organizationId,
        active: true,
      },
      include: {
        user: {
          select: {
            name: true,
            active: true,
            email: true,
            id: true,

            _count: {
              select: {
                ticketsAssigned: {
                  where: {
                    queueId,
                    status: {
                      not: 'CLOSED',
                    },
                  },
                },
              },
            },

            membership: {
              where: { organizationId },
              select: {
                role: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    return queueAgents.map((item) => ({
      id: item.user?.id,
      name: item.user?.name,
      email: item.user?.email,
      active: item.user?.active,
      role: item.user?.membership[0]?.role?.name,
      roleId: item.user?.membership[0]?.role?.id,
      ticketCount: item.user?._count.ticketsAssigned || 0,
    }));
  };
  static update = async ({
    queueId,
    organizationId,
    input,
    userId,
  }: {
    queueId: string;
    organizationId: string;
    input: UpdateQueueInput;
    userId: string;
  }) => {
    const tenantdb = getTenantClient(organizationId);
    const existingQueue = await tenantdb.queue.findUnique({
      where: {
        id: queueId,
        organizationId,
        active: true,
      },
    });
    const updatedQueue = await tenantdb.queue.update({
      where: {
        id: queueId,
        organizationId,
        active: true,
      },
      data: input,
    });
    await ActivityService.lagActivity({
      organizationId,
      actorId: userId,
      actorType: 'USER',
      message: 'queue details updated ',
      event: 'queue.update',
      entityId: queueId,
      oldData: existingQueue,
      newData: updatedQueue,
      entityType: 'ORGANIZATION',
    });
    return updatedQueue;
  };
  static delete = async ({
    queueId,
    organizationId,
    userId,
  }: {
    queueId: string;
    organizationId: string;
    userId: string;
  }) => {
    const tenantdb = getTenantClient(organizationId);
    const exitingQueue = await tenantdb.queue.findUnique({
      where: { id: queueId },
      select: {
        active: true,
        _count: {
          select: {
            queueAgents: {
              where: {
                active: true,
              },
            },
          },
        },
      },
    });

    if (!exitingQueue) throw new appError('Queue not found', 404, 'NOT_FOUND');
    if (!exitingQueue?.active)
      throw new appError('Queue is already deleted', 409, 'CONFLICT_ERROR');
    const activeTickets = await tenantdb.ticket.count({
      where: {
        queueId,
        organizationId,
        status: {
          not: 'CLOSED',
        },
      },
    });
    if (activeTickets > 0) {
      throw new appError(
        'Cannot delete queue with active tickets',
        409,
        'CONFLICT_ERROR',
      );
    }
    if (exitingQueue._count.queueAgents > 0) {
      throw new appError(
        'Cannot delete queue with active agents',
        409,
        'CONFLICT_ERROR',
      );
    }
    const deletedQueue = await tenantdb.queue.update({
      where: {
        id: queueId,
        organizationId,
      },
      data: {
        active: false,
      },
      select: {
        active: true,
        queueGroupId: true,
      },
    });
    // rearrange queue order
    const unorderedQueues = await tenantdb.queue.findMany({
      where: { queueGroupId: deletedQueue.queueGroupId, active: true },
    });
    for (const [index, value] of unorderedQueues.entries()) {
      const newOrder = index + 1;
      if (newOrder !== value.order)
        await tenantdb.queue.update({
          where: { id: value.id },
          data: { order: newOrder },
        });
    }

    await ActivityService.lagActivity({
      organizationId,
      actorId: userId,
      actorType: 'USER',
      message: 'queue deleted successfully ',
      event: 'queue.delete',
      entityId: queueId,
      oldData: exitingQueue,
      newData: deletedQueue,
      entityType: 'ORGANIZATION',
    });
  };
  static getLowerOrderQueue = async ({
    queueGroupId,
    organizationId,
  }: {
    queueGroupId: string;
    organizationId: string;
  }) => {
    const tenantdb = getTenantClient(organizationId);
    const queue = await tenantdb.queue.findFirst({
      where: {
        queueGroupId,
        organizationId,
        active: true,
      },
      orderBy: {
        order: 'asc',
      },
      select: {
        id: true,
      },
    });
    // if (!queue?.id) throw new appError("Queue Id not found ", 400);
    return queue?.id;
  };
}
