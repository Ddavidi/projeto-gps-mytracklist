/** Frase de incentivo do painel de sequência. */
export function streakMessage(streak) {
  if (!streak || streak.current === 0) return 'Avalie algo hoje para começar uma sequência.';
  if (!streak.activeToday) return 'Avalie algo hoje para não perder a sequência.';
  if (streak.current >= streak.best && streak.best > 1) return 'Seu recorde! Volte amanhã para aumentar.';
  return 'Você já avaliou hoje. Volte amanhã para continuar.';
}
