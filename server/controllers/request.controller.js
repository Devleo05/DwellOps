import {
  createRequest,
  deleteRequest,
  getRequestById,
  listRequests,
  updateRequest,
} from '../services/request.service.js';

export async function create(req, res, next) {
  try {
    const request = await createRequest(req.body, req.user);
    res.status(201).json({ request });
  } catch (error) {
    next(error);
  }
}

export async function list(req, res, next) {
  try {
    const result = await listRequests(req.query, req.user);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getById(req, res, next) {
  try {
    const request = await getRequestById(req.params.id, req.user);
    res.status(200).json({ request });
  } catch (error) {
    next(error);
  }
}

export async function update(req, res, next) {
  try {
    const request = await updateRequest(req.params.id, req.body, req.user);
    res.status(200).json({ request });
  } catch (error) {
    next(error);
  }
}

export async function remove(req, res, next) {
  try {
    const result = await deleteRequest(req.params.id, req.user);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
