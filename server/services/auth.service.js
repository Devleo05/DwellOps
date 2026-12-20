import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getJwtExpiresIn, getJwtSecret } from '../config/env.js';
import User from '../models/User.js';
import AppError from '../middleware/AppError.js';

const SALT_ROUNDS = 10;

function requireJwtSecret() {
  const secret = getJwtSecret();
  if (!secret) {
    throw new AppError(500, 'CONFIG_ERROR', 'JWT_SECRET is not configured');
  }
  return secret;
}

function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    requireJwtSecret(),
    { expiresIn: getJwtExpiresIn() }
  );
}

function sanitizeUser(userDoc) {
  return {
    _id: userDoc._id,
    name: userDoc.name,
    email: userDoc.email,
    role: userDoc.role,
    createdAt: userDoc.createdAt,
    updatedAt: userDoc.updatedAt,
  };
}

export async function registerUser({ name, email, password, role = 'tenant' }) {
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await User.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'Email is already registered', [
      { field: 'email', message: 'Email is already registered' },
    ]);
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role,
  });

  const token = signToken(user);
  return { token, user: sanitizeUser(user) };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail }).select(
    '+passwordHash'
  );
  if (!user) {
    throw new AppError(
      401,
      'INVALID_CREDENTIALS',
      'Invalid email or password'
    );
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError(
      401,
      'INVALID_CREDENTIALS',
      'Invalid email or password'
    );
  }

  const token = signToken(user);
  return { token, user: sanitizeUser(user) };
}

export async function getCurrentUser(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }
  return sanitizeUser(user);
}

export async function findAuthUserById(userId) {
  const user = await User.findById(userId).select('name email role').lean();
  if (!user) {
    return null;
  }
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
  };
}
