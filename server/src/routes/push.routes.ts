import { Router, Request, Response } from 'express';
import { IDatabase } from '../interfaces/IDatabase';
import { requireAuth } from '../middleware/auth';
import {
  getVapidPublicKey,
  isPushEnabled,
  savePushSubscription,
  removePushSubscription,
} from '../services/NotificationService';

/** Inscrição em notificações push (Web Push). */
export function createPushRouter(getDb: () => IDatabase): Router {
  const router = Router();

  /** GET /push/public-key — chave pública VAPID; 404 se o push estiver desligado no servidor. */
  router.get('/public-key', (_req: Request, res: Response) => {
    const key = getVapidPublicKey();
    if (!key || !isPushEnabled()) {
      res.status(404).json({ error: 'Notificações push não estão configuradas.' });
      return;
    }
    res.json({ publicKey: key });
  });

  router.post('/subscribe', requireAuth, async (req: Request, res: Response) => {
    const result = await savePushSubscription(getDb(), req.user!.userId, req.body?.subscription);
    if (result.success) res.status(201).json(result);
    else res.status(400).json({ error: result.message });
  });

  router.post('/unsubscribe', requireAuth, async (req: Request, res: Response) => {
    res.json(await removePushSubscription(getDb(), req.user!.userId, req.body?.endpoint));
  });

  return router;
}
