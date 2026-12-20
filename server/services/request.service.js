import Request from '../models/Request.js';
import User from '../models/User.js';
import AppError from '../middleware/AppError.js';

const USER_PUBLIC_FIELDS = 'name email role';

export const ALLOWED_TRANSITIONS = {
  Open: ['In Progress'],
  'In Progress': ['Resolved'],
  Resolved: ['Closed', 'In Progress'],
  Closed: [],
};

function populateRequest(query) {
  return query
    .populate('createdBy', USER_PUBLIC_FIELDS)
    .populate('assignedTo', USER_PUBLIC_FIELDS)
    .populate('comments.author', USER_PUBLIC_FIELDS)
    .populate('statusHistory.changedBy', USER_PUBLIC_FIELDS);
}

function getCreatorId(requestDoc) {
  if (!requestDoc.createdBy) return '';
  if (typeof requestDoc.createdBy === 'object' && requestDoc.createdBy._id) {
    return requestDoc.createdBy._id.toString();
  }
  return requestDoc.createdBy.toString();
}

export async function createRequest(payload, user) {
  const { title, description, category, priority = 'medium' } = payload;

  const created = await Request.create({
    title: title.trim(),
    description: description.trim(),
    category,
    priority,
    status: 'Open',
    createdBy: user.id,
    statusHistory: [
      {
        from: null,
        to: 'Open',
        changedBy: user.id,
        at: new Date(),
      },
    ],
  });

  return populateRequest(Request.findById(created._id));
}

export async function listRequests(queryParams, user) {
  const {
    status,
    priority,
    category,
    page = 1,
    limit = 10,
  } = queryParams;

  const filter = {};
  if (user.role === 'tenant') {
    filter.createdBy = user.id;
  }
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (category) filter.category = category;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 10));
  const skip = (pageNum - 1) * limitNum;

  const [requests, total] = await Promise.all([
    populateRequest(
      Request.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
    ),
    Request.countDocuments(filter),
  ]);

  return {
    requests,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    },
  };
}

export async function getRequestById(requestId, user) {
  const requestDoc = await populateRequest(Request.findById(requestId));
  if (!requestDoc) {
    throw new AppError(404, 'REQUEST_NOT_FOUND', 'Maintenance request not found');
  }

  if (user.role === 'tenant' && getCreatorId(requestDoc) !== user.id) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'You can only view your own maintenance requests'
    );
  }

  return requestDoc;
}

export async function updateRequest(requestId, payload, user) {
  const requestDoc = await Request.findById(requestId);
  if (!requestDoc) {
    throw new AppError(404, 'REQUEST_NOT_FOUND', 'Maintenance request not found');
  }

  if (requestDoc.status === 'Closed') {
    throw new AppError(
      409,
      'REQUEST_CLOSED',
      'Closed requests are read-only and cannot be modified'
    );
  }

  if (payload.status !== undefined) {
    throw new AppError(
      400,
      'USE_STATUS_ENDPOINT',
      'Use PATCH /api/requests/:id/status to change request status'
    );
  }

  if (user.role === 'tenant') {
    if (getCreatorId(requestDoc) !== user.id) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'You can only edit your own maintenance requests'
      );
    }

    if (
      payload.priority !== undefined ||
      payload.assignedTo !== undefined
    ) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Only managers can change priority or assignment after creation'
      );
    }

    if (requestDoc.status !== 'Open') {
      throw new AppError(
        409,
        'REQUEST_NOT_OPEN',
        'Tenants can only edit requests while status is Open'
      );
    }
  }

  if (user.role === 'manager' && payload.assignedTo !== undefined) {
    if (payload.assignedTo === null || payload.assignedTo === '') {
      requestDoc.assignedTo = null;
    } else {
      const assignee = await User.findById(payload.assignedTo).lean();
      if (!assignee || assignee.role !== 'manager') {
        throw new AppError(
          400,
          'INVALID_ASSIGNEE',
          'Requests can only be assigned to users with the manager role',
          [
            {
              field: 'assignedTo',
              message: 'Assignee must be an existing manager',
            },
          ]
        );
      }
      requestDoc.assignedTo = assignee._id;
    }
  }

  const allowedFields =
    user.role === 'manager'
      ? ['title', 'description', 'category', 'priority']
      : ['title', 'description', 'category'];

  for (const field of allowedFields) {
    if (payload[field] !== undefined) {
      requestDoc[field] =
        typeof payload[field] === 'string'
          ? payload[field].trim()
          : payload[field];
    }
  }

  await requestDoc.save();
  return populateRequest(Request.findById(requestDoc._id));
}

export async function updateRequestStatus(requestId, nextStatus, user) {
  const existing = await Request.findById(requestId).select('status').lean();
  if (!existing) {
    throw new AppError(404, 'REQUEST_NOT_FOUND', 'Maintenance request not found');
  }

  const currentStatus = existing.status;
  if (currentStatus === 'Closed') {
    throw new AppError(
      409,
      'REQUEST_CLOSED',
      'Closed requests are read-only and cannot change status'
    );
  }

  const allowedNext = ALLOWED_TRANSITIONS[currentStatus] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new AppError(
      409,
      'INVALID_STATUS_TRANSITION',
      `Cannot transition status from ${currentStatus} to ${nextStatus}`
    );
  }

  const updated = await Request.findOneAndUpdate(
    { _id: requestId, status: currentStatus },
    {
      $set: { status: nextStatus },
      $push: {
        statusHistory: {
          from: currentStatus,
          to: nextStatus,
          changedBy: user.id,
          at: new Date(),
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError(
      409,
      'CONFLICT',
      'Request status was changed concurrently; please refresh and retry'
    );
  }

  return populateRequest(Request.findById(updated._id));
}

export async function addRequestComment(requestId, text, user) {
  const requestDoc = await Request.findById(requestId);
  if (!requestDoc) {
    throw new AppError(404, 'REQUEST_NOT_FOUND', 'Maintenance request not found');
  }

  if (user.role === 'tenant' && getCreatorId(requestDoc) !== user.id) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'You can only comment on your own maintenance requests'
    );
  }

  if (requestDoc.status === 'Closed') {
    throw new AppError(
      409,
      'REQUEST_CLOSED',
      'Closed requests are read-only and cannot accept comments'
    );
  }

  requestDoc.comments.push({
    author: user.id,
    text: text.trim(),
    createdAt: new Date(),
  });

  await requestDoc.save();
  const populated = await populateRequest(Request.findById(requestDoc._id));
  const latestComment = populated.comments[populated.comments.length - 1];

  return { request: populated, comment: latestComment };
}

export async function findSimilarRequests(searchQuery, user) {
  const trimmed = searchQuery.trim();
  const filter = {
    status: 'Open',
    $text: { $search: trimmed },
  };

  if (user.role === 'tenant') {
    const matches = await Request.find(filter, {
      title: 1,
      status: 1,
      score: { $meta: 'textScore' },
    })
      .sort({ score: { $meta: 'textScore' } })
      .limit(5)
      .lean();

    return matches.map(({ _id, title, status }) => ({ _id, title, status }));
  }

  return populateRequest(
    Request.find(filter, { score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' } })
      .limit(5)
  );
}

export async function deleteRequest(requestId, user) {
  const requestDoc = await Request.findById(requestId);
  if (!requestDoc) {
    throw new AppError(404, 'REQUEST_NOT_FOUND', 'Maintenance request not found');
  }

  if (user.role === 'tenant') {
    if (getCreatorId(requestDoc) !== user.id) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'You can only delete your own maintenance requests'
      );
    }

    if (requestDoc.status !== 'Open') {
      throw new AppError(
        409,
        'REQUEST_NOT_OPEN',
        'Tenants can only delete requests while status is Open'
      );
    }
  }

  await requestDoc.deleteOne();
  return { deletedId: requestId };
}
