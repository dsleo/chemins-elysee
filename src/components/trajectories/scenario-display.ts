export function retentionDescription(retention: number): string {
  if (retention === 1) return "Les effets d’un événement ne s’atténuent pas avec le temps : hypothèse non calibrée, que le backtest 2022 ne permet pas de tester.";
  return `Les effets ordinaires conservent ${Math.round(retention * 100)} % de leur amplitude chaque semaine : cette persistance est une hypothèse non calibrée.`;
}
