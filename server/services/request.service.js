import Request from '../models/Request.js';
import AppError from '../middleware/AppError.js';

const USER_PUBLIC_FIELDS = 'name email role';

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
