import { Capacitor } from '@capacitor/core';

/**
 * Feedback tátil (vibração sutil) no Android/iOS via @capacitor/haptics.
 * Na web (navegador desktop/mobile) é um no-op silencioso.
 */
async function getHaptics() {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    return await import('@capacitor/haptics');
  } catch {
    return null;
  }
}

export async function hapticLight() {
  const mod = await getHaptics();
  if (!mod) return;
  mod.Haptics.impact({ style: mod.ImpactStyle.Light }).catch(() => {});
}

export async function hapticMedium() {
  const mod = await getHaptics();
  if (!mod) return;
  mod.Haptics.impact({ style: mod.ImpactStyle.Medium }).catch(() => {});
}

export async function hapticSuccess() {
  const mod = await getHaptics();
  if (!mod) return;
  mod.Haptics.notification({ type: mod.NotificationType.Success }).catch(() => {});
}
