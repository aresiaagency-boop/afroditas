/**
 * Extracto bancario «Cuaderno 43» (Norma 43, también llamado Q43): el fichero de movimientos que el banco deja
 * descargar a sus clientes de empresa. Sirve para saber, sin teclear, qué transferencias han entrado.
 *
 * Es un fichero de texto de líneas de 80 caracteres. Las que importan aquí:
 *  - «11» cabecera de cuenta.
 *  - «22» un movimiento: fecha (AAMMDD) en 11-16, debe/haber en 28 (1 = cargo, 2 = abono), importe en 29-42
 *         (céntimos, sin coma), referencias en 53-64 y 65-80.
 *  - «23» líneas de concepto del movimiento anterior (dos tramos de 38 caracteres).
 *
 * Este lector solo extrae los abonos y su texto. No modifica nada: quién decide qué cobro es cuál es `matchTransfers`.
 * Está probado con ficheros construidos según la norma; hay que probarlo también con un extracto real de la cuenta.
 */
export type BankEntry = { date: string; amountCents: number; text: string };

export function parseNorma43(file: string): { entries: BankEntry[]; lines: number; skipped: number } {
  const entries: BankEntry[] = [];
  let current: BankEntry | null = null;
  let skipped = 0;
  const rows = file.split(/\r?\n/).filter((l) => l.trim() !== "");
  for (const row of rows) {
    const type = row.slice(0, 2);
    if (type === "22") {
      current = null;
      const yymmdd = row.slice(10, 16);
      const amount = row.slice(28, 42);
      if (!/^\d{6}$/.test(yymmdd) || !/^\d{14}$/.test(amount)) {
        skipped++;
        continue;
      }
      // Solo abonos: «2» es haber.
      if (row.slice(27, 28) !== "2") continue;
      current = { date: `20${yymmdd.slice(0, 2)}-${yymmdd.slice(2, 4)}-${yymmdd.slice(4, 6)}`, amountCents: Number(amount), text: `${row.slice(52, 64)} ${row.slice(64, 80)}`.trim() };
      entries.push(current);
    } else if (type === "23" && current) {
      current.text = `${current.text} ${row.slice(4, 42).trim()} ${row.slice(42, 80).trim()}`.replace(/\s+/g, " ").trim();
    } else if (type !== "11" && type !== "23" && type !== "24" && type !== "33" && type !== "88" && type !== "00") {
      skipped++;
    }
  }
  return { entries, lines: rows.length, skipped };
}

export type PendingTransfer = { code: string; amountCents: number };
export type TransferMatch = { code: string; entry: BankEntry };

/**
 * Casa abonos con cobros pendientes: tiene que aparecer la referencia del cobro en el texto del movimiento
 * (sin importar espacios ni guiones) y el importe tiene que ser exactamente el debido. Si no cuadra, no se casa:
 * queda para revisarlo a mano.
 */
export function matchTransfers(entries: readonly BankEntry[], pending: readonly PendingTransfer[]): { matched: TransferMatch[]; wrongAmount: TransferMatch[] } {
  const squash = (s: string) => s.toUpperCase().replace(/[^0-9A-Z]/g, "");
  const matched: TransferMatch[] = [];
  const wrongAmount: TransferMatch[] = [];
  const used = new Set<BankEntry>();
  for (const p of pending) {
    const hit = entries.find((e) => !used.has(e) && squash(e.text).includes(p.code));
    if (!hit) continue;
    used.add(hit);
    (hit.amountCents === p.amountCents ? matched : wrongAmount).push({ code: p.code, entry: hit });
  }
  return { matched, wrongAmount };
}
