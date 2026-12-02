import { Router, Request, Response } from 'express';
import { IDatabase } from '../interfaces/IDatabase';
import { requireAuth } from '../middleware/auth';
import {
  getVapidPublicKey,
  isPushEnabled,
  isNativePushEnabled,
  savePushSubscription,
  removePushSubscription,
  saveNativePushToken,
  removeNativePushToken,
} from '../services/NotificationService';

/** Inscrição em notificações push (Web Push + FCM nativo Android/iOS). */
export function createPushRouter(getDb: () => IDatabase): Router {
  const router = Router();

  /** GET /push/public-key — chave pública VAPID; 404 se o Web Push estiver desligado no servidor. */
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

  /** GET /push/native/status — informa se o FCM nativo está ativo no servidor. */
  router.get('/native/status', (_req: Request, res: Response) => {
    res.json({ enabled: isNativePushEnabled() });
  });

  /** POST /push/native/register — registra token FCM do aparelho Android/iOS. */
  router.post('/native/register', requireAuth, async (req: Request, res: Response) => {
    const result = await saveNativePushToken(
      getDb(),
      req.user!.userId,
      req.body?.token,
      req.body?.platform || 'android'
    );
    if (result.success) res.status(201).json(result);
    else res.status(400).json({ error: result.message });
  });

  /** POST /push/native/unregister — remove token FCM ao desativar notificações ou sair da conta. */
  router.post('/native/unregister', requireAuth, async (req: Request, res: Response) => {
    res.json(await removeNativePushToken(getDb(), req.user!.userId, req.body?.token));
  });

  return router;
}
