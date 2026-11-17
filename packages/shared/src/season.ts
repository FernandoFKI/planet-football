/**
 * Nome de exibição da temporada: "2024" para quem joga no ano civil (Brasileirão)
 * e "2024/25" para quem atravessa o ano (ligas europeias). As datas são a
 * primeira e a última partida (seasons.start_date / end_date, gravadas na importação).
 */
export function seasonLabel(
  name: string,
  startDate?: string | Date | null,
  endDate?: string | Date | null,
): string {
  if (!startDate || !endDate) return name;
  const year = (d: string | Date) =>
    typeof d === 'string' ? Number(d.slice(0, 4)) : d.getUTCFullYear();
  const [a, b] = [year(startDate), year(endDate)];
  return a && b && b > a ? `${a}/${String(b).slice(-2)}` : name;
}
