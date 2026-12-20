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

async function createSampleRequest(token) {
  const res = await request(app)
    .post('/api/requests')
    .set('Authorization', `Bearer ${token}`)
    .send({
      title: 'Corridor B water leak',
      description: 'Water is pooling near the stairwell on floor 2.',
      category: 'plumbing',
      priority: 'high',
    });
  return res.body.request;
}

describe('Status Workflow, Concurrency, Assignment & Comments', () => {
  let tenantA;
  let tenantB;
  let manager1;
  let manager2;

  beforeAll(async () => {
    await startTestDB();
  }, 60000);

  beforeEach(async () => {
    tenantA = await registerUser('Tenant A', 'tenanta@example.com', 'tenant');
    tenantB = await registerUser('Tenant B', 'tenantb@example.com', 'tenant');
    manager1 = await registerUser('Manager 1', 'mgr1@example.com', 'manager');
    manager2 = await registerUser('Manager 2', 'mgr2@example.com', 'manager');
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await stopTestDB();
  });

  describe('PATCH /api/requests/:id/status', () => {
    it('follows valid transitions including reopen and records full statusHistory', async () => {
      const created = await createSampleRequest(tenantA.token);
      const id = created._id;

      const s1 = await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'In Progress' });
      expect(s1.status).toBe(200);
      expect(s1.body.request.status).toBe('In Progress');

      const s2 = await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'Resolved' });
      expect(s2.status).toBe(200);
      expect(s2.body.request.status).toBe('Resolved');

      const s3 = await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'In Progress' });
      expect(s3.status).toBe(200);
      expect(s3.body.request.status).toBe('In Progress');

      const s4 = await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'Resolved' });
      expect(s4.status).toBe(200);

      const s5 = await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'Closed' });
      expect(s5.status).toBe(200);
      expect(s5.body.request.status).toBe('Closed');

      const transitions = s5.body.request.statusHistory.map((h) => [
        h.from,
        h.to,
      ]);
      expect(transitions).toEqual([
        [null, 'Open'],
        ['Open', 'In Progress'],
        ['In Progress', 'Resolved'],
        ['Resolved', 'In Progress'],
        ['In Progress', 'Resolved'],
        ['Resolved', 'Closed'],
      ]);
    });

    it('rejects skipping or disallowed backwards transitions with 409 and changes nothing', async () => {
      const created = await createSampleRequest(tenantA.token);
      const id = created._id;

      const openToClosed = await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'Closed' });
      expect(openToClosed.status).toBe(409);

      const openToResolved = await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'Resolved' });
      expect(openToResolved.status).toBe(409);

      const stillOpen = await Request.findById(id);
      expect(stillOpen.status).toBe('Open');
      expect(stillOpen.statusHistory).toHaveLength(1);

      await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'In Progress' });

      const inProgressToOpen = await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'Open' });
      expect(inProgressToOpen.status).toBe(409);

      const inProgressToClosed = await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'Closed' });
      expect(inProgressToClosed.status).toBe(409);

      await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'Resolved' });

      const resolvedToOpen = await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'Open' });
      expect(resolvedToOpen.status).toBe(409);

      await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'Closed' });

      const closedToInProgress = await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'In Progress' });
      expect(closedToInProgress.status).toBe(409);
      expect(closedToInProgress.body.error.code).toBe('REQUEST_CLOSED');
    });

    it('returns 403 when a tenant calls the status endpoint', async () => {
      const created = await createSampleRequest(tenantA.token);

      const res = await request(app)
        .patch(`/api/requests/${created._id}/status`)
        .set('Authorization', `Bearer ${tenantA.token}`)
        .send({ status: 'In Progress' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('handles two simultaneous status updates atomically: one 200, one 409', async () => {
      const created = await createSampleRequest(tenantA.token);
      const id = created._id;

      const [res1, res2] = await Promise.all([
        request(app)
          .patch(`/api/requests/${id}/status`)
          .set('Authorization', `Bearer ${manager1.token}`)
          .send({ status: 'In Progress' }),
        request(app)
          .patch(`/api/requests/${id}/status`)
          .set('Authorization', `Bearer ${manager2.token}`)
          .send({ status: 'In Progress' }),
      ]);

      const statuses = [res1.status, res2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      const stored = await Request.findById(id);
      expect(stored.status).toBe('In Progress');
      expect(stored.statusHistory).toHaveLength(2);
    });
  });

  describe('Manager-only assignment', () => {
    it('allows assigning to a manager and unassigning, but rejects tenant assignees', async () => {
      const created = await createSampleRequest(tenantA.token);
      const id = created._id;

      const assignMgr = await request(app)
        .patch(`/api/requests/${id}`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ assignedTo: manager2.user._id });
      expect(assignMgr.status).toBe(200);
      expect(assignMgr.body.request.assignedTo._id).toBe(manager2.user._id);

      const assignTenant = await request(app)
        .patch(`/api/requests/${id}`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ assignedTo: tenantB.user._id });
      expect(assignTenant.status).toBe(400);
      expect(assignTenant.body.error.code).toBe('INVALID_ASSIGNEE');

      const unassign = await request(app)
        .patch(`/api/requests/${id}`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ assignedTo: null });
      expect(unassign.status).toBe(200);
      expect(unassign.body.request.assignedTo).toBeNull();
    });
  });

  describe('POST /api/requests/:id/comments', () => {
    it('allows creator and manager to comment, blocks other tenants (403) and Closed requests (409)', async () => {
      const created = await createSampleRequest(tenantA.token);
      const id = created._id;

      const tenantComment = await request(app)
        .post(`/api/requests/${id}/comments`)
        .set('Authorization', `Bearer ${tenantA.token}`)
        .send({ text: 'Water is now reaching the elevator door.' });
      expect(tenantComment.status).toBe(201);
      expect(tenantComment.body.comment.text).toBe(
        'Water is now reaching the elevator door.'
      );

      const otherTenantComment = await request(app)
        .post(`/api/requests/${id}/comments`)
        .set('Authorization', `Bearer ${tenantB.token}`)
        .send({ text: 'Trying to comment on another tenant request.' });
      expect(otherTenantComment.status).toBe(403);

      const managerComment = await request(app)
        .post(`/api/requests/${id}/comments`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ text: 'Plumber scheduled for 2 PM.' });
      expect(managerComment.status).toBe(201);
      expect(managerComment.body.request.comments).toHaveLength(2);

      // Move request to Closed
      await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'In Progress' });
      await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'Resolved' });
      await request(app)
        .patch(`/api/requests/${id}/status`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ status: 'Closed' });

      const closedCommentTenant = await request(app)
        .post(`/api/requests/${id}/comments`)
        .set('Authorization', `Bearer ${tenantA.token}`)
        .send({ text: 'Comment after close' });
      expect(closedCommentTenant.status).toBe(409);
      expect(closedCommentTenant.body.error.code).toBe('REQUEST_CLOSED');

      const closedCommentManager = await request(app)
        .post(`/api/requests/${id}/comments`)
        .set('Authorization', `Bearer ${manager1.token}`)
        .send({ text: 'Manager comment after close' });
      expect(closedCommentManager.status).toBe(409);
    });
  });
});
