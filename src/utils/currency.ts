export function formatMoney(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return safe < 0 ? `-$${formatted}` : `$${formatted}`;
}

export function formatMoneyCompact(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const hasDecimals = Math.abs(safe % 1) > 0.004;
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('es-MX', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return safe < 0 ? `-$${formatted}` : `$${formatted}`;
}
