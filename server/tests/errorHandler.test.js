import express from 'express';
import request from 'supertest';
import { errorHandler, notFoundHandler } from '../middleware/errorHandler.js';

function createTestApp() {
  const app = express();

  app.get('/validation-error', (_req, _res, next) => {
    const err = new Error('Validation failed');
    err.name = 'ValidationError';
    err.errors = {
      title: { path: 'title', message: 'Title is required' },
      category: { path: 'category', message: 'Invalid category' },
    };
    next(err);
  });

  app.get('/cast-error', (_req, _res, next) => {
    const err = new Error('Cast to ObjectId failed');
    err.name = 'CastError';
    err.path = '_id';
    next(err);
  });

  app.get('/duplicate-key', (_req, _res, next) => {
    const err = new Error('E11000 duplicate key error');
    err.code = 11000;
    err.keyValue = { email: 'alice@dwellops.dev' };
    next(err);
  });

  app.get('/unexpected-error', (_req, _res, next) => {
    next(new Error('Sensitive internal failure detail'));
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

describe('Central errorHandler middleware', () => {
  const app = createTestApp();

  it('normalizes Mongoose ValidationError to 400 VALIDATION_ERROR with details', async () => {
    const res = await request(app).get('/validation-error');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: [
          { field: 'title', message: 'Title is required' },
          { field: 'category', message: 'Invalid category' },
        ],
      },
    });
  });

  it('normalizes Mongoose CastError to 400 INVALID_ID with field details', async () => {
    const res = await request(app).get('/cast-error');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: 'INVALID_ID',
        message: 'Invalid value for _id',
        details: [{ field: '_id', message: 'Invalid identifier format' }],
      },
    });
  });

  it('normalizes MongoDB duplicate key error (11000) to 409 CONFLICT with field details', async () => {
    const res = await request(app).get('/duplicate-key');

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: {
        code: 'CONFLICT',
        message: 'Duplicate value error',
        details: [{ field: 'email', message: 'email already exists' }],
      },
    });
  });

  it('normalizes unexpected errors to 500 INTERNAL_ERROR without leaking stack traces', async () => {
    const res = await request(app).get('/unexpected-error');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
        details: [],
      },
    });
    expect(JSON.stringify(res.body)).not.toContain('Sensitive internal failure');
    expect(JSON.stringify(res.body)).not.toContain('stack');
  });
});
