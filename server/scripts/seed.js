import bcrypt from 'bcryptjs';
import env from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import User from '../models/User.js';
import Request from '../models/Request.js';

const HOURS = 60 * 60 * 1000;

async function seed() {
  await connectDB(env.mongodbUri);

  await Promise.all([User.deleteMany({}), Request.deleteMany({})]);

  const passwordHash = await bcrypt.hash('password123', 10);

  const [alice, bob, priya, david] = await User.create([
    {
      name: 'Alice Chen',
      email: 'alice@dwellops.dev',
      passwordHash,
      role: 'tenant',
    },
    {
      name: 'Bob Rivera',
      email: 'bob@dwellops.dev',
      passwordHash,
      role: 'tenant',
    },
    {
      name: 'Priya Nair',
      email: 'priya@dwellops.dev',
      passwordHash,
      role: 'manager',
    },
    {
      name: 'David Kim',
      email: 'david@dwellops.dev',
      passwordHash,
      role: 'manager',
    },
  ]);

  const now = Date.now();
  const ago = (hours) => new Date(now - hours * HOURS);

  await Request.create([
    {
      title: 'Water leak in corridor B near elevator',
      description: 'Steady dripping from ceiling panel outside unit 2B.',
      category: 'plumbing',
      priority: 'urgent',
      status: 'Open',
      createdBy: alice._id,
      createdAt: ago(48),
      updatedAt: ago(48),
      statusHistory: [{ from: null, to: 'Open', changedBy: alice._id, at: ago(48) }],
    },
    {
      title: 'Flickering hallway light on 3rd floor',
      description: 'Overhead LED fixture blinks rapidly every few seconds.',
      category: 'electrical',
      priority: 'medium',
      status: 'Open',
      createdBy: bob._id,
      createdAt: ago(30),
      updatedAt: ago(30),
      statusHistory: [{ from: null, to: 'Open', changedBy: bob._id, at: ago(30) }],
    },
    {
      title: 'Kitchen sink drainage slow in 4A',
      description: 'Sink takes several minutes to drain after washing dishes.',
      category: 'plumbing',
      priority: 'low',
      status: 'Open',
      createdBy: alice._id,
      createdAt: ago(12),
      updatedAt: ago(12),
      statusHistory: [{ from: null, to: 'Open', changedBy: alice._id, at: ago(12) }],
    },
    {
      title: 'Living room AC blowing warm air',
      description: 'Thermostat set to 21C but vents blow room-temperature air.',
      category: 'hvac',
      priority: 'high',
      status: 'In Progress',
      createdBy: bob._id,
      assignedTo: priya._id,
      createdAt: ago(36),
      updatedAt: ago(20),
      comments: [
        {
          author: priya._id,
          text: 'HVAC technician booked for tomorrow morning.',
          createdAt: ago(20),
        },
      ],
      statusHistory: [
        { from: null, to: 'Open', changedBy: bob._id, at: ago(36) },
        { from: 'Open', to: 'In Progress', changedBy: priya._id, at: ago(24) },
      ],
    },
    {
      title: 'Washing machine vibration in laundry room',
      description: 'Unit #2 shakes loudly during spin cycle.',
      category: 'appliance',
      priority: 'medium',
      status: 'In Progress',
      createdBy: alice._id,
      assignedTo: david._id,
      createdAt: ago(18),
      updatedAt: ago(10),
      statusHistory: [
        { from: null, to: 'Open', changedBy: alice._id, at: ago(18) },
        { from: 'Open', to: 'In Progress', changedBy: david._id, at: ago(10) },
      ],
    },
    {
      title: 'Broken lobby intercom buzzer',
      description: 'Visitors cannot buzz apartment 1C from the front entrance.',
      category: 'electrical',
      priority: 'high',
      status: 'Resolved',
      createdBy: alice._id,
      assignedTo: priya._id,
      createdAt: ago(60),
      updatedAt: ago(54),
      comments: [
        {
          author: priya._id,
          text: 'Replaced wiring relay and tested successfully.',
          createdAt: ago(54),
        },
      ],
      statusHistory: [
        { from: null, to: 'Open', changedBy: alice._id, at: ago(60) },
        { from: 'Open', to: 'In Progress', changedBy: priya._id, at: ago(58) },
        { from: 'In Progress', to: 'Resolved', changedBy: priya._id, at: ago(54) },
      ],
    },
    {
      title: 'Garage gate remote sensor misaligned',
      description: 'Gate stops halfway when closing after vehicles enter.',
      category: 'other',
      priority: 'medium',
      status: 'Closed',
      createdBy: bob._id,
      assignedTo: david._id,
      createdAt: ago(80),
      updatedAt: ago(68),
      statusHistory: [
        { from: null, to: 'Open', changedBy: bob._id, at: ago(80) },
        { from: 'Open', to: 'In Progress', changedBy: david._id, at: ago(76) },
        { from: 'In Progress', to: 'Resolved', changedBy: david._id, at: ago(70) },
        { from: 'Resolved', to: 'Closed', changedBy: david._id, at: ago(68) },
      ],
    },
  ]);

  await Request.syncIndexes();

  console.log('Seeded 4 users and 7 maintenance requests.');
  console.log('Demo credentials (password: password123):');
  console.log('  Tenant:  alice@dwellops.dev | bob@dwellops.dev');
  console.log('  Manager: priya@dwellops.dev | david@dwellops.dev');

  await disconnectDB();
}

seed().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
