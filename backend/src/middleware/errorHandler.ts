import type { Request, Response, NextFunction } from 'express';

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  console.error(`[ERROR] ${req.method} ${req.path} →`, err.message);
  if (process.env.NODE_ENV !== 'production') console.error(err.stack);

  const isAxiosError = (err as { isAxiosError?: boolean }).isAxiosError;

  if (isAxiosError) {
    const axiosErr = err as { response?: { status: number; data: unknown }; message: string };
    if (axiosErr.response?.status === 429) {
      return res.status(429).json({
        success: false,
        error: 'Rate limit exceeded. Please wait before making another request.',
      });
    }
    if (axiosErr.response?.status === 401) {
      return res.status(401).json({
        success: false,
        error: 'Invalid API key. Check your HELIUS_API_KEY.',
      });
    }
    return res.status(502).json({
      success: false,
      error: 'Blockchain provider error. Please try again.',
    });
  }

  const isDev = process.env.NODE_ENV !== 'production';
  res.status(500).json({
    success: false,
    error: isDev ? err.message : 'Internal server error',
    ...(isDev && { stack: err.stack?.split('\n').slice(0, 5).join(' | ') }),
  });
}

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.path}`,
  });
}
