import { PrismaClient } from '@prisma/client';

export class CacheService {
  constructor(private readonly prisma: PrismaClient) {}

  async get<T>(key: string): Promise<T | null> {
    const entry = await this.prisma.analysisCache.findUnique({
      where: { cacheKey: key },
    });

    if (!entry) return null;
    if (entry.expiresAt < new Date()) {
      await this.prisma.analysisCache.delete({ where: { cacheKey: key } });
      return null;
    }

    return JSON.parse(entry.data) as T;
  }

  async set<T>(key: string, data: T, ttlSeconds = 300): Promise<void> {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    await this.prisma.analysisCache.upsert({
      where: { cacheKey: key },
      create: { cacheKey: key, data: JSON.stringify(data), expiresAt },
      update: { data: JSON.stringify(data), expiresAt },
    });
  }

  async invalidate(key: string): Promise<void> {
    await this.prisma.analysisCache.deleteMany({ where: { cacheKey: key } });
  }

  async cleanup(): Promise<void> {
    await this.prisma.analysisCache.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
  }

  buildKey(...parts: string[]): string {
    return parts.join(':');
  }
}
