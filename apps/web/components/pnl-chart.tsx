"use client";
import { BaselineSeries, ColorType, createChart, type IChartApi } from "lightweight-charts";
import { useEffect, useRef } from "react";
import { dayMonth, gbp } from "@/lib/format";

/**
 * Cumulative realised PnL across the tax year (TradingView Lightweight Charts, §6.2).
 * Display-only: points are converted to numbers for plotting; figures shown elsewhere stay decimal.
 * A tabular alternative is rendered for screen readers (§9.8).
 */
export function PnlChart({ series, height = 240 }: { series: { day: string; cumulative: string }[]; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const css = getComputedStyle(document.documentElement);
    const v = (n: string) => css.getPropertyValue(n).trim();
    const chart = createChart(el, {
      height,
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: v("--text-faint"), fontFamily: "var(--font-geist-sans)", fontSize: 11, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { color: v("--border") } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true },
      crosshair: { vertLine: { color: v("--border-strong"), labelBackgroundColor: v("--panel-2") }, horzLine: { color: v("--border-strong"), labelBackgroundColor: v("--panel-2") } },
      localization: { priceFormatter: (p: number) => gbp(p.toFixed(2), { dp: 0 }) },
      handleScroll: false,
      handleScale: false,
    });
    const s = chart.addSeries(BaselineSeries, {
      baseValue: { type: "price", price: 0 },
      topLineColor: v("--gain"),
      bottomLineColor: v("--loss"),
      topFillColor1: "transparent",
      topFillColor2: "transparent",
      bottomFillColor1: "transparent",
      bottomFillColor2: "transparent",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    s.setData(series.map((p) => ({ time: p.day, value: Number(p.cumulative) })));
    chart.timeScale().fitContent();
    chartRef.current = chart;
    return () => chart.remove();
  }, [series, height]);

  const last = series[series.length - 1];
  return (
    <>
      <div ref={ref} style={{ height }} aria-hidden />
      <table className="sr-only">
        <caption>Cumulative realised profit and loss by day</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Cumulative</th>
          </tr>
        </thead>
        <tbody>
          {series.map((p) => (
            <tr key={p.day}>
              <td>{dayMonth(p.day)}</td>
              <td>{gbp(p.cumulative, { signed: true })}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {last ? null : null}
    </>
  );
}
