const PREFIX = 'mtl_cache:';

/** Salva um valor JSON no localStorage com timestamp (ignora erros de quota). */
export function setCached(key, data) {
  try {
    localStorage.setItem(`${PREFIX}${key}`, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // ignora quota excedida ou modo privado
  }
}

/** Lê um valor salvo no cache local (retorna null se expirado ou ausente). */
export function getCached(key, maxAgeMs = 1000 * 60 * 60 * 24) {
  try {
    const raw = localStorage.getItem(`${PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || Date.now() - Number(parsed.ts || 0) > maxAgeMs) return null;
    return parsed.data;
  } catch {
    return null;
  }
}
