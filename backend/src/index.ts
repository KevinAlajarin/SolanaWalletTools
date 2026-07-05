import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { PrismaClient } from '@prisma/client';

import { HeliusProvider } from './services/blockchain/HeliusProvider.js';
import { WalletRepository } from './repositories/WalletRepository.js';
import { CacheService } from './services/cache/CacheService.js';
import { WalletAnalyzer } from './services/analyzer/WalletAnalyzer.js';
import { PathFinder } from './services/analyzer/PathFinder.js';
import { WalletController } from './controllers/WalletController.js';
import { createWalletRouter } from './routes/wallet.routes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

async function bootstrap() {
  const heliusApiKey = process.env.HELIUS_API_KEY;
  if (!heliusApiKey) {
    console.error('FATAL: HELIUS_API_KEY environment variable is not set.');
    process.exit(1);
  }

  const prisma = new PrismaClient();
  await prisma.$connect();
  console.log('Database connected.');

  const provider = new HeliusProvider(heliusApiKey);
  const repository = new WalletRepository(prisma);
  const cache = new CacheService(prisma);
  const analyzer = new WalletAnalyzer(provider, repository, cache);
  const pathFinder = new PathFinder(analyzer);
  const controller = new WalletController(analyzer, pathFinder);

  const app = express();

  app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  }));
  app.use(express.json());
  app.use(morgan('dev'));

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    message: { success: false, error: 'Too many requests, slow down.' },
  });
  app.use('/api', limiter);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/api/wallet', createWalletRouter(controller));

  app.use(notFoundHandler);
  app.use(errorHandler);

  const PORT = parseInt(process.env.PORT || '3001', 10);
  app.listen(PORT, () => {
    console.log(`Backend running on http://localhost:${PORT}`);
  });

  setInterval(() => {
    cache.cleanup().catch((err) => console.error('[cleanup] Error:', err.message));
  }, 10 * 60 * 1000);

  process.on('SIGTERM', async () => {
    await prisma.$disconnect();
    process.exit(0);
  });

  // Log instead of crashing on unhandled async errors
  process.on('unhandledRejection', (reason) => {
    console.error('[FATAL] Unhandled Rejection:', reason);
  });
  process.on('uncaughtException', (err) => {
    console.error('[FATAL] Uncaught Exception:', err.message, err.stack);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
