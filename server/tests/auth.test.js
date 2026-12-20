import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../app.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { errorHandler } from '../middleware/errorHandler.js';
import { clearTestDB, startTestDB, stopTestDB } from './setupDb.js';

describe('Auth API & Role Guard', () => {
  beforeAll(async () => {
    await startTestDB();
  }, 60000);

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await stopTestDB();
  });

  describe('POST /api/auth/register', () => {
    it('registers a tenant, returns 201 with expiring JWT, and omits passwordHash', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Alice Tenant',
        email: 'alice@example.com',
        password: 'password123',
      });

      expect(res.status).toBe(201);
      expect(typeof res.body.token).toBe('string');
      expect(res.body.user).toMatchObject({
        name: 'Alice Tenant',
        email: 'alice@example.com',
        role: 'tenant',
      });
      expect(res.body.user.passwordHash).toBeUndefined();

      const decoded = jwt.decode(res.body.token);
      expect(decoded.sub).toBe(res.body.user._id);
      expect(decoded.role).toBe('tenant');
      expect(typeof decoded.exp).toBe('number');
      expect(decoded.exp).toBeGreaterThan(decoded.iat);
    });

    it('returns 409 when registering with a duplicate email', async () => {
      const payload = {
        name: 'Alice Tenant',
        email: 'alice@example.com',
        password: 'password123',
      };

      await request(app).post('/api/auth/register').send(payload);
      const res = await request(app).post('/api/auth/register').send(payload);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EMAIL_EXISTS');
    });

    it('returns 400 with field details on invalid input', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'A',
        email: 'not-an-email',
        password: 'short',
        role: 'admin',
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      const fields = res.body.error.details.map((d) => d.field);
      expect(fields).toEqual(
        expect.arrayContaining(['name', 'email', 'password', 'role'])
      );
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Bob Manager',
        email: 'bob@example.com',
        password: 'secretpassword',
        role: 'manager',
      });
    });

    it('logs in with valid credentials and omits passwordHash', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'bob@example.com',
        password: 'secretpassword',
      });

      expect(res.status).toBe(200);
      expect(typeof res.body.token).toBe('string');
      expect(res.body.user.email).toBe('bob@example.com');
      expect(res.body.user.role).toBe('manager');
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it('returns 401 on wrong password', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'bob@example.com',
        password: 'wrongpassword',
      });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('returns 401 on unknown email', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'nobody@example.com',
        password: 'secretpassword',
      });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns current user when authenticated and omits passwordHash', async () => {
      const reg = await request(app).post('/api/auth/register').send({
        name: 'Carol Tenant',
        email: 'carol@example.com',
        password: 'password123',
      });

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${reg.body.token}`);

      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe('carol@example.com');
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it('returns 401 when no token is provided', async () => {
      const res = await request(app).get('/api/auth/me');

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('returns 401 when token is invalid', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid.jwt.token');

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_TOKEN');
    });
  });

  describe('requireRole middleware', () => {
    const roleApp = express();
    roleApp.get(
      '/manager-only',
      authenticate,
      requireRole('manager'),
      (_req, res) => res.status(200).json({ ok: true })
    );
    roleApp.use(errorHandler);

    it('returns 403 when a tenant accesses a manager-only route', async () => {
      const tenant = await request(app).post('/api/auth/register').send({
        name: 'Tenant User',
        email: 'tenant@example.com',
        password: 'password123',
        role: 'tenant',
      });

      const res = await request(roleApp)
        .get('/manager-only')
        .set('Authorization', `Bearer ${tenant.body.token}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('returns 200 when a manager accesses a manager-only route', async () => {
      const manager = await request(app).post('/api/auth/register').send({
        name: 'Manager User',
        email: 'manager@example.com',
        password: 'password123',
        role: 'manager',
      });

      const res = await request(roleApp)
        .get('/manager-only')
        .set('Authorization', `Bearer ${manager.body.token}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
    });
  });
});
