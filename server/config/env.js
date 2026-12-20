import dotenv from 'dotenv';

dotenv.config();

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5001,
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
};

export function getJwtSecret() {
  return process.env.JWT_SECRET || env.jwtSecret;
}

export function getJwtExpiresIn() {
  return process.env.JWT_EXPIRES_IN || env.jwtExpiresIn || '7d';
}

export default env;
