"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";

/**
 * Gráficas del panel de Dirección. SVG propio, una sola serie y un solo color por gráfica.
 *
 *  - Evolución por semana: línea de 2 px con un lavado debajo, punto final con anillo, retícula de un pelo.
 *    El puntero (o las flechas del teclado) mueve una guía vertical que se pega a la semana más cercana.
 *  - Barras por fila: nombre, barra y cifra; la cifra va siempre escrita, la ayuda al pasar solo añade detalle.
 *  - Todo lo que enseña una ayuda está también en «Ver como tabla».
 */

const nice = (max: number) => {
  if (max <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= max) return m * pow;
  return 10 * pow;
};

const fmt = (n: number) => n.toLocaleString("es-ES");

export type WeekSeries = { key: string; label: string; /** Qué se cuenta, en plural: «altas», «mensajes». */ unit: string; values: number[] };

export function WeekChart({ series, weeks }: { series: WeekSeries; /** Rótulo de cada semana: «3 nov». La última es la que está en curso. */ weeks: string[] }) {
  const [active, setActive] = useState<number | null>(null);
  const titleId = useId();
  const { values } = series;
  const n = values.length;
  const W = 320;
  const H = 104;
  const PAD = { top: 12, right: 10, bottom: 20, left: 6 };
  const top = nice(Math.max(...values, 1));
  const x = (i: number) => PAD.left + (n === 1 ? 0 : (i / (n - 1)) * (W - PAD.left - PAD.right));
  const y = (v: number) => PAD.top + (1 - v / top) * (H - PAD.top);
  const line = values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(n - 1).toFixed(1)} ${H} L${x(0).toFixed(1)} ${H} Z`;
  const last = values[n - 1] ?? 0;
  const prev = values[n - 2] ?? 0;
  const peak = values.indexOf(Math.max(...values));
  const shown = active ?? n - 1;

  const nearest = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setActive(best);
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const from = active ?? n - 1;
    setActive(e.key === "Home" ? 0 : e.key === "End" ? n - 1 : Math.min(n - 1, Math.max(0, from + (e.key === "ArrowLeft" ? -1 : 1))));
  };

  return (
    <figure className="dv-figure" data-chart={series.key}>
      <figcaption>
        <span id={titleId} className="eyebrow block">
          {series.label}
        </span>
        <span className="mt-2 flex items-baseline gap-2">
          <span className="dv-value">{fmt(last)}</span>
          <span className="text-sm text-[var(--ink-soft)]">esta semana · la anterior, {fmt(prev)}</span>
        </span>
      </figcaption>
      <div className="relative mt-3">
        <svg
          viewBox={`0 0 ${W} ${H + PAD.bottom}`}
          role="img"
          tabIndex={0}
          aria-labelledby={titleId}
          aria-describedby={`${titleId}-d`}
          onPointerMove={nearest}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((a) => a ?? n - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={onKey}
        >
          <desc id={`${titleId}-d`}>
            {`${series.label} por semana, últimas ${n} semanas. Esta semana: ${fmt(last)}. Máximo: ${fmt(values[peak] ?? 0)}, la semana del ${weeks[peak]}. Con las flechas se recorre semana a semana.`}
          </desc>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(top)} y2={y(top)} stroke="var(--dv-grid)" strokeWidth="1" />
          <line x1={PAD.left} x2={W - PAD.right} y1={y(top / 2)} y2={y(top / 2)} stroke="var(--dv-grid)" strokeWidth="1" />
          <line x1={PAD.left} x2={W - PAD.right} y1={H} y2={H} stroke="var(--dv-axis)" strokeWidth="1" />
          <text x={PAD.left} y={y(top) - 3} fill="rgb(255 244 252 / 0.6)" fontSize="10" fontFamily="var(--font-mono)">
            {fmt(top)}
          </text>
          <path d={area} fill="var(--dv-series)" opacity="0.1" />
          <path d={line} fill="none" stroke="var(--dv-series)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {active !== null && <line x1={x(active)} x2={x(active)} y1={PAD.top - 4} y2={H} stroke="var(--dv-axis)" strokeWidth="1" />}
          <circle cx={x(shown)} cy={y(values[shown] ?? 0)} r="4" fill="var(--dv-series)" stroke="var(--dv-surface)" strokeWidth="2" />
          <text x={x(0)} y={H + 15} fill="rgb(255 244 252 / 0.6)" fontSize="10" fontFamily="var(--font-mono)" textAnchor="start">
            {weeks[0]}
          </text>
          <text x={x(n - 1)} y={H + 15} fill="rgb(255 244 252 / 0.6)" fontSize="10" fontFamily="var(--font-mono)" textAnchor="end">
            {weeks[n - 1]}
          </text>
        </svg>
        {active !== null && (
          <div className="dv-tip" role="status" style={x(active) > W / 2 ? { right: `${100 - (x(active) / W) * 100 + 3}%` } : { left: `${(x(active) / W) * 100 + 3}%` }}>
            <strong>{fmt(values[active] ?? 0)}</strong>
            {series.unit} · semana del {weeks[active]}
            {active === n - 1 ? " (en curso)" : ""}
          </div>
        )}
      </div>
    </figure>
  );
}

/** La tabla de las cinco series: lo mismo que las gráficas, en cifras. */
export function WeekTable({ series, weeks }: { series: WeekSeries[]; weeks: string[] }) {
  return (
    <details className="mt-4 text-sm text-[var(--ink-soft)]">
      <summary className="cursor-pointer py-3">Ver como tabla</summary>
      <div className="overflow-x-auto" data-scroll-strip tabIndex={0} role="group" aria-label="Actividad por semana, en tabla">
        <table className="dv-table">
          <caption className="sr-only">Actividad por semana</caption>
          <thead>
            <tr>
              <th scope="col">Semana del</th>
              {series.map((s) => (
                <th key={s.key} scope="col">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((w, i) => (
              <tr key={w}>
                <th scope="row" className="font-normal">
                  {w}
                  {i === weeks.length - 1 ? " (en curso)" : ""}
                </th>
                {series.map((s) => (
                  <td key={s.key}>{fmt(s.values[i] ?? 0)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export type BarRow = { label: string; value: number; /** La cifra tal como se lee: «3», «75 %». */ display: string; /** Detalle para la ayuda y la tabla. */ note?: string };

/**
 * Barras horizontales, una por fila. `meter`: cada fila es una proporción sobre 100 y lleva pista.
 * Sin `meter`, las barras comparten línea base y escala (la mayor llena el ancho).
 */
export function BarRows({ title, rows, meter = false, noteHeader, valueHeader, labelHeader }: { title: string; rows: BarRow[]; meter?: boolean; labelHeader: string; valueHeader: string; noteHeader?: string }) {
  const [active, setActive] = useState<number | null>(null);
  const max = meter ? 100 : Math.max(...rows.map((r) => r.value), 1);
  const titleId = useId();
  return (
    <figure className="dv-figure" data-chart={title}>
      <figcaption id={titleId} className="eyebrow">
        {title}
      </figcaption>
      <ul className="mt-3 grid gap-1.5" aria-labelledby={titleId}>
        {rows.map((r, i) => (
          <li
            key={r.label}
            className="dv-row relative"
            data-meter={meter ? "" : undefined}
            tabIndex={r.note ? 0 : undefined}
            onPointerEnter={() => setActive(i)}
            onPointerLeave={() => setActive(null)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
          >
            <span className="min-w-0 text-sm [overflow-wrap:anywhere]">{r.label}</span>
            <span className="dv-barwrap" aria-hidden="true">
              <span className="dv-bar" style={{ width: `${Math.max(0, Math.min(100, (r.value / max) * 100))}%`, opacity: active === null || active === i ? 1 : 0.55 }} />
            </span>
            <span className="text-right text-sm font-semibold tabular-nums">{r.display}</span>
            {active === i && r.note && (
              <span className="dv-tip" role="status" style={{ right: 0, top: "-2.1rem" }}>
                <strong>{r.display}</strong>
                {r.label} · {r.note}
              </span>
            )}
          </li>
        ))}
      </ul>
      <details className="mt-2 text-sm text-[var(--ink-soft)]">
        <summary className="cursor-pointer py-3">Ver como tabla</summary>
        <table className="dv-table">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr>
              <th scope="col">{labelHeader}</th>
              <th scope="col">{valueHeader}</th>
              {noteHeader && <th scope="col">{noteHeader}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <th scope="row" className="font-normal !whitespace-normal">
                  {r.label}
                </th>
                <td>{r.display}</td>
                {noteHeader && <td>{r.note ?? ""}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
