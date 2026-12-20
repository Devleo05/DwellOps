import { Router } from 'express';
import { body, param, query } from 'express-validator';
import {
  addComment,
  create,
  getById,
  list,
  remove,
  similar,
  update,
  updateStatus,
} from '../controllers/request.controller.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  REQUEST_CATEGORIES,
  REQUEST_PRIORITIES,
  REQUEST_STATUSES,
} from '../models/Request.js';

const router = Router();

const idParamValidation = [
  param('id').isMongoId().withMessage('Invalid request ID'),
];

const createRequestValidation = [
  body('title')
    .trim()
    .isLength({ min: 5, max: 100 })
    .withMessage('Title must be between 5 and 100 characters'),
  body('description')
    .trim()
    .isLength({ min: 10, max: 1000 })
    .withMessage('Description must be between 10 and 1000 characters'),
  body('category')
    .isIn(REQUEST_CATEGORIES)
    .withMessage(`Category must be one of: ${REQUEST_CATEGORIES.join(', ')}`),
  body('priority')
    .optional()
    .isIn(REQUEST_PRIORITIES)
    .withMessage(`Priority must be one of: ${REQUEST_PRIORITIES.join(', ')}`),
];

const updateRequestValidation = [
  ...idParamValidation,
  body('title')
    .optional()
    .trim()
    .isLength({ min: 5, max: 100 })
    .withMessage('Title must be between 5 and 100 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ min: 10, max: 1000 })
    .withMessage('Description must be between 10 and 1000 characters'),
  body('category')
    .optional()
    .isIn(REQUEST_CATEGORIES)
    .withMessage(`Category must be one of: ${REQUEST_CATEGORIES.join(', ')}`),
  body('priority')
    .optional()
    .isIn(REQUEST_PRIORITIES)
    .withMessage(`Priority must be one of: ${REQUEST_PRIORITIES.join(', ')}`),
  body('assignedTo')
    .optional({ nullable: true })
    .custom((value) => {
      if (value === null || value === '') return true;
      return /^[0-9a-fA-F]{24}$/.test(String(value));
    })
    .withMessage('assignedTo must be a valid user ID or null'),
];

const updateStatusValidation = [
  ...idParamValidation,
  body('status')
    .isIn(REQUEST_STATUSES)
    .withMessage(`Status must be one of: ${REQUEST_STATUSES.join(', ')}`),
];

const addCommentValidation = [
  ...idParamValidation,
  body('text')
    .trim()
    .isLength({ min: 1, max: 1000 })
    .withMessage('Comment text must be between 1 and 1000 characters'),
];

const listRequestValidation = [
  query('status')
    .optional()
    .isIn(REQUEST_STATUSES)
    .withMessage(`Status must be one of: ${REQUEST_STATUSES.join(', ')}`),
  query('priority')
    .optional()
    .isIn(REQUEST_PRIORITIES)
    .withMessage(`Priority must be one of: ${REQUEST_PRIORITIES.join(', ')}`),
  query('category')
    .optional()
    .isIn(REQUEST_CATEGORIES)
    .withMessage(`Category must be one of: ${REQUEST_CATEGORIES.join(', ')}`),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage('Limit must be between 1 and 50'),
];

const similarRequestValidation = [
  query('q')
    .trim()
    .isLength({ min: 3, max: 100 })
    .withMessage('Search query q must be between 3 and 100 characters'),
];

router.use(authenticate);

router.get('/', listRequestValidation, validate, list);
router.post(
  '/',
  requireRole('tenant'),
  createRequestValidation,
  validate,
  create
);
router.get('/similar', similarRequestValidation, validate, similar);
router.get('/:id', idParamValidation, validate, getById);
router.patch('/:id', updateRequestValidation, validate, update);
router.patch(
  '/:id/status',
  requireRole('manager'),
  updateStatusValidation,
  validate,
  updateStatus
);
router.post('/:id/comments', addCommentValidation, validate, addComment);
router.delete('/:id', idParamValidation, validate, remove);

export default router;
