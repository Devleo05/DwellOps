import request from 'supertest';
import app from '../app.js';
import Request from '../models/Request.js';
import { clearTestDB, startTestDB, stopTestDB } from './setupDb.js';

async function registerUser(name, email, role = 'tenant') {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'password123',
    role,
  });
  return { token: res.body.token, user: res.body.user };
}

describe('Requests API (CRUD, Visibility & Ownership)', () => {
  let tenantA;
  let tenantB;
  let manager;

  beforeAll(async () => {
    await startTestDB();
  }, 60000);

  beforeEach(async () => {
    tenantA = await registerUser('Tenant A', 'tenanta@example.com', 'tenant');
    tenantB = await registerUser('Tenant B', 'tenantb@example.com', 'tenant');
    manager = await registerUser('Manager M', 'manager@example.com', 'manager');
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await stopTestDB();
  });

  describe('POST /api/requests', () => {
    it('creates an Open request with initial statusHistory entry for a tenant', async () => {
      const res = await request(app)
        .post('/api/requests')
        .set('Authorization', `Bearer ${tenantA.token}`)
        .send({
          title: 'Leaking pipe under sink',
          description: 'Water is dripping steadily under the kitchen sink.',
          category: 'plumbing',
          priority: 'high',
        });

      expect(res.status).toBe(201);
      expect(res.body.request.status).toBe('Open');
      expect(res.body.request.priority).toBe('high');
      expect(res.body.request.createdBy._id).toBe(tenantA.user._id);
      expect(res.body.request.statusHistory).toHaveLength(1);
      expect(res.body.request.statusHistory[0]).toMatchObject({
        from: null,
        to: 'Open',
      });
    });

    it('returns 400 with field details for invalid payload', async () => {
      const res = await request(app)
        .post('/api/requests')
        .set('Authorization', `Bearer ${tenantA.token}`)
        .send({
          title: 'Hi',
          description: 'Too short',
          category: 'invalid-cat',
          priority: 'critical',
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      const fields = res.body.error.details.map((d) => d.field);
      expect(fields).toEqual(
        expect.arrayContaining(['title', 'description', 'category', 'priority'])
      );
    });

    it('returns 403 when a manager tries to create a request', async () => {
      const res = await request(app)
        .post('/api/requests')
        .set('Authorization', `Bearer ${manager.token}`)
        .send({
          title: 'Manager test request',
          description: 'Managers triage requests instead of creating them.',
          category: 'other',
        });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('GET /api/requests', () => {
    beforeEach(async () => {
      await request(app)
        .post('/api/requests')
        .set('Authorization', `Bearer ${tenantA.token}`)
        .send({
          title: 'Kitchen faucet leak',
          description: 'Faucet drips continuously even when turned off.',
          category: 'plumbing',
          priority: 'high',
        });

      await request(app)
        .post('/api/requests')
        .set('Authorization', `Bearer ${tenantA.token}`)
        .send({
          title: 'AC blowing warm air',
          description: 'Living room AC unit stopped cooling yesterday.',
          category: 'hvac',
          priority: 'urgent',
        });

      await request(app)
        .post('/api/requests')
        .set('Authorization', `Bearer ${tenantB.token}`)
        .send({
          title: 'Hallway bulb flickering',
          description: 'The light outside apartment 3B flickers constantly.',
          category: 'electrical',
          priority: 'low',
        });
    });

    it('returns only the tenant own requests and never leaks another tenant request', async () => {
      const res = await request(app)
        .get('/api/requests')
        .set('Authorization', `Bearer ${tenantA.token}`);

      expect(res.status).toBe(200);
      expect(res.body.requests).toHaveLength(2);
      expect(res.body.pagination.total).toBe(2);
      for (const item of res.body.requests) {
        expect(item.createdBy._id).toBe(tenantA.user._id);
      }
    });

    it('returns all requests for a manager and supports filters and pagination', async () => {
      const allRes = await request(app)
        .get('/api/requests?page=1&limit=2')
        .set('Authorization', `Bearer ${manager.token}`);

      expect(allRes.status).toBe(200);
      expect(allRes.body.requests).toHaveLength(2);
      expect(allRes.body.pagination).toEqual({
        total: 3,
        page: 1,
        limit: 2,
        totalPages: 2,
      });

      const filtered = await request(app)
        .get('/api/requests?category=electrical&priority=low')
        .set('Authorization', `Bearer ${manager.token}`);

      expect(filtered.status).toBe(200);
      expect(filtered.body.requests).toHaveLength(1);
      expect(filtered.body.requests[0].title).toBe('Hallway bulb flickering');
    });
  });

  describe('GET /api/requests/:id', () => {
    it('allows creator and manager, but returns 403 for another tenant', async () => {
      const created = await request(app)
        .post('/api/requests')
        .set('Authorization', `Bearer ${tenantA.token}`)
        .send({
          title: 'Broken dishwasher latch',
          description: 'Dishwasher door does not latch properly during wash.',
          category: 'appliance',
        });

      const id = created.body.request._id;

      const ownerRes = await request(app)
        .get(`/api/requests/${id}`)
        .set('Authorization', `Bearer ${tenantA.token}`);
      expect(ownerRes.status).toBe(200);

      const managerRes = await request(app)
        .get(`/api/requests/${id}`)
        .set('Authorization', `Bearer ${manager.token}`);
      expect(managerRes.status).toBe(200);

      const otherTenantRes = await request(app)
        .get(`/api/requests/${id}`)
        .set('Authorization', `Bearer ${tenantB.token}`);
      expect(otherTenantRes.status).toBe(403);
      expect(otherTenantRes.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('PATCH /api/requests/:id', () => {
    let requestId;

    beforeEach(async () => {
      const created = await request(app)
        .post('/api/requests')
        .set('Authorization', `Bearer ${tenantA.token}`)
        .send({
          title: 'Bathroom fan noisy',
          description: 'Exhaust fan rattles loudly whenever switched on.',
          category: 'electrical',
          priority: 'low',
        });
      requestId = created.body.request._id;
    });

    it('allows creator to edit title/description/category while Open', async () => {
      const res = await request(app)
        .patch(`/api/requests/${requestId}`)
        .set('Authorization', `Bearer ${tenantA.token}`)
        .send({ title: 'Bathroom exhaust fan very noisy' });

      expect(res.status).toBe(200);
      expect(res.body.request.title).toBe('Bathroom exhaust fan very noisy');
    });

    it('returns 403 when tenant B tries to edit tenant A request', async () => {
      const res = await request(app)
        .patch(`/api/requests/${requestId}`)
        .set('Authorization', `Bearer ${tenantB.token}`)
        .send({ title: 'Unauthorized edit attempt' });

      expect(res.status).toBe(403);
    });

    it('returns 403 when tenant tries to change priority after creation', async () => {
      const res = await request(app)
        .patch(`/api/requests/${requestId}`)
        .set('Authorization', `Bearer ${tenantA.token}`)
        .send({ priority: 'urgent' });

      expect(res.status).toBe(403);
    });

    it('returns 409 when tenant tries to edit a request that is no longer Open', async () => {
      await Request.findByIdAndUpdate(requestId, { status: 'In Progress' });

      const res = await request(app)
        .patch(`/api/requests/${requestId}`)
        .set('Authorization', `Bearer ${tenantA.token}`)
        .send({ title: 'Edit after in progress' });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('REQUEST_NOT_OPEN');
    });

    it('allows manager to update priority, but blocks edits on Closed requests', async () => {
      const managerUpdate = await request(app)
        .patch(`/api/requests/${requestId}`)
        .set('Authorization', `Bearer ${manager.token}`)
        .send({ priority: 'urgent' });

      expect(managerUpdate.status).toBe(200);
      expect(managerUpdate.body.request.priority).toBe('urgent');

      await Request.findByIdAndUpdate(requestId, { status: 'Closed' });

      const closedUpdate = await request(app)
        .patch(`/api/requests/${requestId}`)
        .set('Authorization', `Bearer ${manager.token}`)
        .send({ priority: 'low' });

      expect(closedUpdate.status).toBe(409);
      expect(closedUpdate.body.error.code).toBe('REQUEST_CLOSED');
    });
  });

  describe('DELETE /api/requests/:id', () => {
    let requestId;

    beforeEach(async () => {
      const created = await request(app)
        .post('/api/requests')
        .set('Authorization', `Bearer ${tenantA.token}`)
        .send({
          title: 'Window lock jammed',
          description: 'Bedroom window latch will not lock securely.',
          category: 'other',
        });
      requestId = created.body.request._id;
    });

    it('allows creator to hard delete while Open', async () => {
      const res = await request(app)
        .delete(`/api/requests/${requestId}`)
        .set('Authorization', `Bearer ${tenantA.token}`);

      expect(res.status).toBe(200);
      expect(res.body.deletedId).toBe(requestId);
      expect(await Request.findById(requestId)).toBeNull();
    });

    it('returns 403 when tenant B tries to delete tenant A request', async () => {
      const res = await request(app)
        .delete(`/api/requests/${requestId}`)
        .set('Authorization', `Bearer ${tenantB.token}`);

      expect(res.status).toBe(403);
    });

    it('returns 409 when creator tries to delete a non-Open request, but allows manager', async () => {
      await Request.findByIdAndUpdate(requestId, { status: 'In Progress' });

      const tenantDel = await request(app)
        .delete(`/api/requests/${requestId}`)
        .set('Authorization', `Bearer ${tenantA.token}`);
      expect(tenantDel.status).toBe(409);

      const managerDel = await request(app)
        .delete(`/api/requests/${requestId}`)
        .set('Authorization', `Bearer ${manager.token}`);
      expect(managerDel.status).toBe(200);
      expect(await Request.findById(requestId)).toBeNull();
    });
  });
});
