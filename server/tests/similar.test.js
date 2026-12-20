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

describe('GET /api/requests/similar (Duplicate Detection)', () => {
  let tenantA;
  let tenantB;
  let manager;

  beforeAll(async () => {
    await startTestDB();
    await Request.syncIndexes();
  }, 60000);

  beforeEach(async () => {
    tenantA = await registerUser('Tenant A', 'tenanta@example.com', 'tenant');
    tenantB = await registerUser('Tenant B', 'tenantb@example.com', 'tenant');
    manager = await registerUser('Manager M', 'manager@example.com', 'manager');

    const openReq = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${tenantA.token}`)
      .send({
        title: 'Leak in corridor B ceiling',
        description: 'Private details about corridor B water dripping.',
        category: 'plumbing',
        priority: 'high',
      });

    const closedReq = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${tenantA.token}`)
      .send({
        title: 'Old corridor B leak already fixed',
        description: 'Corridor B leak from last month.',
        category: 'plumbing',
      });

    await Request.findByIdAndUpdate(closedReq.body.request._id, {
      status: 'Resolved',
    });

    expect(openReq.status).toBe(201);
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await stopTestDB();
  });

  it('returns 400 when q is missing or shorter than 3 characters', async () => {
    const missing = await request(app)
      .get('/api/requests/similar')
      .set('Authorization', `Bearer ${tenantB.token}`);
    expect(missing.status).toBe(400);

    const short = await request(app)
      .get('/api/requests/similar?q=ab')
      .set('Authorization', `Bearer ${tenantB.token}`);
    expect(short.status).toBe(400);
  });

  it('returns only Open matches and exposes only _id, title, status to tenants', async () => {
    const res = await request(app)
      .get('/api/requests/similar?q=corridor%20leak')
      .set('Authorization', `Bearer ${tenantB.token}`);

    expect(res.status).toBe(200);
    expect(res.body.requests).toHaveLength(1);

    const match = res.body.requests[0];
    expect(Object.keys(match).sort()).toEqual(['_id', 'status', 'title']);
    expect(match.title).toBe('Leak in corridor B ceiling');
    expect(match.status).toBe('Open');
    expect(match.description).toBeUndefined();
    expect(match.createdBy).toBeUndefined();
  });

  it('returns full populated Open documents to managers', async () => {
    const res = await request(app)
      .get('/api/requests/similar?q=corridor%20leak')
      .set('Authorization', `Bearer ${manager.token}`);

    expect(res.status).toBe(200);
    expect(res.body.requests).toHaveLength(1);
    expect(res.body.requests[0].description).toBe(
      'Private details about corridor B water dripping.'
    );
    expect(res.body.requests[0].createdBy._id).toBe(tenantA.user._id);
  });
});
