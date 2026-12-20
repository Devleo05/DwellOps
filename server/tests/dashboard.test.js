import request from 'supertest';
import app from '../app.js';
import Request from '../models/Request.js';
import { clearTestDB, startTestDB, stopTestDB } from './setupDb.js';

const HOUR_MS = 60 * 60 * 1000;

async function registerUser(name, email, role = 'tenant') {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'password123',
    role,
  });
  return { token: res.body.token, user: res.body.user };
}

describe('GET /api/dashboard (Manager Aggregation)', () => {
  let tenant;
  let manager;

  beforeAll(async () => {
    await startTestDB();
  }, 60000);

  beforeEach(async () => {
    tenant = await registerUser('Tenant T', 'tenant@example.com', 'tenant');
    manager = await registerUser('Manager M', 'manager@example.com', 'manager');
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await stopTestDB();
  });

  it('returns 403 when a tenant calls /api/dashboard', async () => {
    const res = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${tenant.token}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('computes status counts, 5 oldest unresolved with age, and hand-verified avg resolution time', async () => {
    const now = Date.now();
    const ago = (hours) => new Date(now - hours * HOUR_MS);

    // 6 unresolved requests (4 Open, 2 In Progress) with staggered ages: 60h, 50h, 40h, 30h, 20h, 10h
    const unresolvedSpecs = [
      { title: 'Oldest issue 60h', status: 'Open', hoursAgo: 60 },
      { title: 'Second issue 50h', status: 'In Progress', hoursAgo: 50 },
      { title: 'Third issue 40h', status: 'Open', hoursAgo: 40 },
      { title: 'Fourth issue 30h', status: 'In Progress', hoursAgo: 30 },
      { title: 'Fifth issue 20h', status: 'Open', hoursAgo: 20 },
      { title: 'Newest issue 10h', status: 'Open', hoursAgo: 10 },
    ];

    for (const spec of unresolvedSpecs) {
      await Request.create({
        title: spec.title,
        description: 'Seeded unresolved request for dashboard aggregation test.',
        category: 'plumbing',
        priority: 'medium',
        status: spec.status,
        createdBy: tenant.user._id,
        createdAt: ago(spec.hoursAgo),
        updatedAt: ago(spec.hoursAgo),
        statusHistory: [
          {
            from: null,
            to: 'Open',
            changedBy: tenant.user._id,
            at: ago(spec.hoursAgo),
          },
        ],
      });
    }

    // 2 resolved/closed requests with exact Open->Resolved durations:
    // Request R1: 2 hours (20h ago -> 18h ago)
    // Request R2: 6 hours (30h ago -> 24h ago)
    // Hand-calculated average = (2 + 6) / 2 = 4.00 hours (14,400,000 ms)
    await Request.create({
      title: 'Resolved in 2 hours',
      description: 'Seeded resolved request with exact 2-hour turnaround.',
      category: 'electrical',
      status: 'Resolved',
      createdBy: tenant.user._id,
      statusHistory: [
        { from: null, to: 'Open', changedBy: tenant.user._id, at: ago(20) },
        { from: 'Open', to: 'In Progress', changedBy: manager.user._id, at: ago(19) },
        { from: 'In Progress', to: 'Resolved', changedBy: manager.user._id, at: ago(18) },
      ],
    });

    await Request.create({
      title: 'Resolved in 6 hours then closed',
      description: 'Seeded closed request with exact 6-hour Open-to-Resolved time.',
      category: 'hvac',
      status: 'Closed',
      createdBy: tenant.user._id,
      statusHistory: [
        { from: null, to: 'Open', changedBy: tenant.user._id, at: ago(30) },
        { from: 'Open', to: 'In Progress', changedBy: manager.user._id, at: ago(28) },
        { from: 'In Progress', to: 'Resolved', changedBy: manager.user._id, at: ago(24) },
        { from: 'Resolved', to: 'Closed', changedBy: manager.user._id, at: ago(22) },
      ],
    });

    const res = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${manager.token}`);

    expect(res.status).toBe(200);
    expect(res.body.countsByStatus).toEqual({
      Open: 4,
      'In Progress': 2,
      Resolved: 1,
      Closed: 1,
    });

    expect(res.body.oldestUnresolved).toHaveLength(5);
    expect(res.body.oldestUnresolved.map((r) => r.title)).toEqual([
      'Oldest issue 60h',
      'Second issue 50h',
      'Third issue 40h',
      'Fourth issue 30h',
      'Fifth issue 20h',
    ]);
    expect(res.body.oldestUnresolved[0].ageHours).toBeGreaterThanOrEqual(59.9);

    expect(res.body.averageResolutionTime).toEqual({
      averageResolutionMs: 4 * HOUR_MS,
      averageResolutionHours: 4,
      resolvedCount: 2,
    });
  });

  it('excludes reopened tickets that are currently In Progress from averageResolutionTime', async () => {
    const now = Date.now();
    const ago = (hours) => new Date(now - hours * HOUR_MS);

    // 1 resolved ticket: 2h turnaround
    await Request.create({
      title: 'Resolved electrical switch',
      description: 'Wall switch repaired and confirmed working.',
      category: 'electrical',
      status: 'Resolved',
      createdBy: tenant.user._id,
      statusHistory: [
        { from: null, to: 'Open', changedBy: tenant.user._id, at: ago(10) },
        { from: 'Open', to: 'In Progress', changedBy: manager.user._id, at: ago(9) },
        { from: 'In Progress', to: 'Resolved', changedBy: manager.user._id, at: ago(8) },
      ],
    });

    // 1 reopened ticket (was resolved in 10h, then reopened to In Progress)
    await Request.create({
      title: 'Reopened plumbing leak',
      description: 'Leak returned after initial repair.',
      category: 'plumbing',
      status: 'In Progress',
      createdBy: tenant.user._id,
      statusHistory: [
        { from: null, to: 'Open', changedBy: tenant.user._id, at: ago(20) },
        { from: 'Open', to: 'In Progress', changedBy: manager.user._id, at: ago(18) },
        { from: 'In Progress', to: 'Resolved', changedBy: manager.user._id, at: ago(10) },
        { from: 'Resolved', to: 'In Progress', changedBy: manager.user._id, at: ago(5) },
      ],
    });

    const res = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${manager.token}`);

    expect(res.status).toBe(200);
    expect(res.body.averageResolutionTime).toEqual({
      averageResolutionMs: 2 * HOUR_MS,
      averageResolutionHours: 2,
      resolvedCount: 1,
    });
  });
});
