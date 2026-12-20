import Request, { REQUEST_STATUSES } from '../models/Request.js';

export async function getDashboardStats() {
  const now = new Date();

  const [statusCountsRaw, oldestUnresolvedRaw, resolutionAgg] =
    await Promise.all([
      Request.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
      Request.find({ status: { $in: ['Open', 'In Progress'] } })
        .sort({ createdAt: 1 })
        .limit(5)
        .select('title category priority status createdAt createdBy assignedTo')
        .populate('createdBy', 'name email')
        .populate('assignedTo', 'name email')
        .lean(),
      Request.aggregate([
        {
          $match: {
            status: { $in: ['Resolved', 'Closed'] },
            'statusHistory.to': 'Resolved',
          },
        },
        {
          $project: {
            openEntries: {
              $filter: {
                input: '$statusHistory',
                as: 'entry',
                cond: { $eq: ['$$entry.to', 'Open'] },
              },
            },
            resolvedEntries: {
              $filter: {
                input: '$statusHistory',
                as: 'entry',
                cond: { $eq: ['$$entry.to', 'Resolved'] },
              },
            },
            createdAt: 1,
          },
        },
        {
          $project: {
            openedAt: {
              $ifNull: [{ $arrayElemAt: ['$openEntries.at', 0] }, '$createdAt'],
            },
            resolvedAt: {
              $arrayElemAt: ['$resolvedEntries.at', -1],
            },
          },
        },
        {
          $project: {
            resolutionMs: { $subtract: ['$resolvedAt', '$openedAt'] },
          },
        },
        {
          $match: {
            resolutionMs: { $gte: 0 },
          },
        },
        {
          $group: {
            _id: null,
            avgResolutionMs: { $avg: '$resolutionMs' },
            resolvedCount: { $sum: 1 },
          },
        },
      ]),
    ]);

  const countsByStatus = Object.fromEntries(
    REQUEST_STATUSES.map((status) => [status, 0])
  );
  for (const row of statusCountsRaw) {
    if (row._id in countsByStatus) {
      countsByStatus[row._id] = row.count;
    }
  }

  const oldestUnresolved = oldestUnresolvedRaw.map((item) => {
    const ageMs = Math.max(0, now.getTime() - new Date(item.createdAt).getTime());
    const ageHours = Math.round((ageMs / (1000 * 60 * 60)) * 10) / 10;
    return {
      ...item,
      ageMs,
      ageHours,
    };
  });

  const avgEntry = resolutionAgg[0] || null;
  const averageResolutionMs = avgEntry
    ? Math.round(avgEntry.avgResolutionMs)
    : null;
  const averageResolutionHours = avgEntry
    ? Math.round((avgEntry.avgResolutionMs / (1000 * 60 * 60)) * 100) / 100
    : null;

  return {
    countsByStatus,
    oldestUnresolved,
    averageResolutionTime: {
      averageResolutionMs,
      averageResolutionHours,
      resolvedCount: avgEntry ? avgEntry.resolvedCount : 0,
    },
  };
}
