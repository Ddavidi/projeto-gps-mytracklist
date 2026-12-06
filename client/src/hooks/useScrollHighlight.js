import { useEffect, useState } from 'react';

/**
 * Quando `ready` fica verdadeiro, rola até o elemento `elementId` (centralizado) e devolve
 * true por alguns segundos, para o elemento se destacar. Usado ao abrir uma notificação
 * (comentário, menção) para cair direto no conteúdo.
 */
export default function useScrollHighlight(elementId, ready, durationMs = 3500) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!elementId || !ready) return undefined;
    let raf = 0;
    let tries = 0;
    let timer;
    const attempt = () => {
      const el = document.getElementById(elementId);
      if (!el) {
        if (tries++ < 20) raf = requestAnimationFrame(attempt); // espera o conteúdo aparecer (animações, Collapse)
        return;
      }
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView?.({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      setActive(true);
      timer = setTimeout(() => setActive(false), durationMs);
    };
    attempt();
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [elementId, ready, durationMs]);

  return active;
}
