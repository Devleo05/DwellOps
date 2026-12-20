import app from './app.js';
import env from './config/env.js';
import { connectDB } from './config/db.js';

async function startServer() {
  try {
    if (env.mongodbUri) {
      await connectDB(env.mongodbUri);
      console.log('Connected to MongoDB');
    } else {
      console.warn('MONGODB_URI is not set; starting without DB connection');
    }

    app.listen(env.port, () => {
      console.log(`DwellOps API listening on port ${env.port}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}

startServer();
