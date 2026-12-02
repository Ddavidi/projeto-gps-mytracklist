import { describe, it, expect, beforeEach } from 'vitest';
import { getCached, setCached } from './cache';

describe('cache offline (localStorage)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('salva e recupera dados válidos', () => {
    setCached('feed:following:all', [{ id: 1, item_name: 'Blonde' }]);
    expect(getCached('feed:following:all')).toEqual([{ id: 1, item_name: 'Blonde' }]);
  });

  it('retorna null quando o item expira', () => {
    localStorage.setItem('mtl_cache:expired', JSON.stringify({ ts: Date.now() - 10_000, data: [1, 2] }));
    expect(getCached('expired', 1000)).toBeNull();
  });
});
