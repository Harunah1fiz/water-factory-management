import React from "react";
import { useFactory } from "../context/FactoryContext";
import type { Statement } from "../types";
import {
  formatLagosDate,
  formatLagosDateTime,
  formatNaira,
} from "../utils/formatters";

type PriceLine = { price: number; sold: number };
const currency = (value: string | number) => formatNaira(Number(value), true);
const heading = "text-xl leading-snug font-semibold text-slate-900";
const toggle =
  "cursor-pointer py-2 min-h-11 text-base font-semibold text-sky-800";
export function statementTitle(status: string) {
  return status
    ? status[0].toUpperCase() + status.slice(1) + " Sales Statement"
    : "Sales Statement";
}

function Amount({
  label,
  value,
  total = false,
}: {
  label: string;
  value: string;
  total?: boolean;
}) {
  return (
    <div
      className={
        "flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 " +
        (total ? "border-t border-slate-300 font-bold" : "")
      }
    >
      <dt>{label}</dt>
      <dd
        className={
          "ml-auto text-right tabular-nums " +
          (total ? "text-2xl" : "font-medium")
        }
      >
        {currency(value)}
      </dd>
    </div>
  );
}
function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-base font-medium text-slate-700">{label}</dt>
      <dd className="mt-1 text-2xl md:text-3xl leading-tight font-bold tabular-nums break-words">
        {value}
      </dd>
    </div>
  );
}

export function StatementDetails({
  row,
  previewPrices,
}: {
  row: Statement;
  previewPrices?: PriceLine[];
}) {
  const { state } = useFactory();
  // Use only transaction snapshots. Never infer a price from the current route
  // register or a weighted average, particularly when viewing a voided version.
  const daily = state.daily?.find((d) => d.id === row.distribution);
  const lines =
    previewPrices ??
    (row.distribution
      ? daily?.lines.map((l) => ({ price: Number(l.price), sold: l.sold }))
      : state.dispatches
          .filter((t) => row.trips.includes(Number(t.id)))
          .map((t) => ({
            price: t.sellingPricePerBag,
            sold: t.outcome?.sold ?? 0,
          })));
  const prices = new Map<number, number>();
  for (const line of lines ?? [])
    if (line.sold > 0)
      prices.set(line.price, (prices.get(line.price) ?? 0) + line.sold);
  const entries = Array.from(prices);
  const complete =
    entries.length > 0 &&
    entries.reduce((n, [, q]) => n + q, 0) === row.sold &&
    entries.reduce((n, [p, q]) => n + Math.round(p * 100) * q, 0) ===
      Math.round(Number(row.gross) * 100);
  const variance = Number(row.variance);
  const tripCount =
    row.trip_count === null
      ? "Not recorded"
      : (row.trip_count ?? row.trips.length);
  return (
    <article className="space-y-6 text-base leading-relaxed text-slate-800">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <strong className="text-lg">{row.code}</strong> ·{" "}
          {row.drivers.join(", ")}
          <p>{formatLagosDate(row.date)}</p>
        </div>
        <span className="rounded-full bg-sky-50 text-sky-900 px-3 py-1 font-semibold capitalize">
          {row.status || "Preview"}
        </span>
      </header>
      <section>
        <h3 className={heading}>Sales summary</h3>
        <dl className="my-3 grid gap-4 sm:grid-cols-2 rounded-xl bg-sky-50 p-4">
          <Metric label="Total bags sold" value={row.sold.toLocaleString()} />
          <Metric label="Gross sales revenue" value={currency(row.gross)} />
        </dl>
        {complete ? (
          entries.length === 1 ? (
            <p>
              Selling price per bag: <b>{currency(entries[0][0])}</b>
            </p>
          ) : (
            <ul
              aria-label="Sales by selling price"
              className="divide-y divide-slate-100"
            >
              {entries.map(([p, q]) => (
                <li
                  key={p}
                  className="flex flex-wrap justify-between gap-x-3 py-1"
                >
                  <span>
                    {q.toLocaleString()} bags at {currency(p)} each
                  </span>
                  <b className="tabular-nums">{currency(p * q)}</b>
                </li>
              ))}
            </ul>
          )
        ) : (
          row.sold > 0 && <p>Price breakdown unavailable for this record.</p>
        )}
      </section>
      <section>
        <h3 className={heading}>Distribution summary</h3>
        <dl className="mt-2 grid grid-cols-2 md:grid-cols-3 gap-3">
          {Object.entries({
            "Bags loaded": row.loaded,
            "Bags returned": row.returned,
            "Damaged bags": row.damaged,
            "Missing bags": row.missing,
            "Stock remaining on truck": row.carry,
          }).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd className="font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h3 className={heading}>Expenses and commissions</h3>
        <dl>
          <Amount label="Fueling" value={row.fuel} />
          <Amount label="Sales commission" value={row.sales} />
          <Amount label="Loading commission" value={row.loading} />
          <Amount label="Feeding allowance" value={row.feeding} />
          <Amount label="Other expenses" value={row.other} />
          <Amount total label="Total expenses" value={row.deductions} />
        </dl>
      </section>
      <section>
        <h3 className={heading}>Cash reconciliation</h3>
        <dl>
          <Amount label="Sales after expenses" value={row.expected} />
          {Number(row.transfer) > 0 && (
            <Amount label="Paid by bank transfer" value={row.transfer} />
          )}
          {Number(row.credit) > 0 && (
            <Amount label="Sold on credit (not cash due)" value={row.credit} />
          )}
          <div className="grid gap-4 sm:grid-cols-2 rounded-xl bg-slate-50 p-4">
            <Metric
              label="Expected cash from driver"
              value={currency(row.cash_due)}
            />
            <Metric label="Actual cash received" value={currency(row.actual)} />
          </div>
        </dl>
        <div
          className={
            "mt-3 rounded-xl border px-4 py-3 " +
            (variance < 0
              ? "border-red-200 bg-red-50 text-red-900"
              : variance > 0
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-teal-200 bg-teal-50 text-teal-900")
          }
        >
          <strong>
            {variance < 0
              ? "Cash shortage"
              : variance > 0
                ? "Excess cash received"
                : "Balanced"}{" "}
            · {currency(Math.abs(variance))}
          </strong>
          <p>
            {variance < 0
              ? "The driver handed in less cash than expected. Check the remittance and recorded expenses."
              : variance > 0
                ? "More cash was received than expected. Check the payment record before treating the difference as sales."
                : "The cash received matches the amount due."}
          </p>
        </div>
      </section>
      {row.adjustment_reason && (
        <p>
          <b>Commission adjustment:</b> {row.adjustment_reason}
        </p>
      )}
      {row.notes && (
        <p>
          <b>Remarks:</b> {row.notes}
        </p>
      )}
      <details className="border-t border-slate-200">
        <summary className={toggle}>Additional transaction details</summary>
        <p>Number of trips: {tripCount}</p>
        {(["sales", "loading"] as const).map((k) => (
          <p key={k} className="capitalize">
            {k} commission:{" "}
            {currency(row.policy[(k + "_rate") as keyof typeof row.policy])} per
            bag {row.policy[(k + "_basis") as keyof typeof row.policy]}
          </p>
        ))}
        <dl>
          <Amount label="Bank transfers" value={row.transfer} />
          <Amount label="Credit sales" value={row.credit} />
        </dl>
        {row.fuel_receipt && <p>Fuel receipt: {row.fuel_receipt}</p>}
        {row.extras.map((x, i) => (
          <p key={i}>
            {x.description}: {currency(x.amount)} {x.receipt}
          </p>
        ))}
      </details>
    </article>
  );
}

export function StatementHistory({ row }: { row: Statement }) {
  if (!row.events?.length) return null;
  return (
    <details className="mt-4 border-t border-slate-200 text-base">
      <summary className={toggle}>
        Activity and audit history ({row.events.length})
      </summary>
      <ol className="divide-y divide-slate-200">
        {row.events.map((event, i) => (
          <li key={i}>
            <details>
              <summary className="cursor-pointer py-3 leading-relaxed">
                <strong className="capitalize">{event.action}</strong> ·{" "}
                {event.actor} · {formatLagosDateTime(event.created)} WAT
                {event.reason && (
                  <span className="block pl-4">Reason: {event.reason}</span>
                )}
              </summary>
              <StatementDetails row={event.snapshot} />
              <details>
                <summary className={toggle}>Complete recorded snapshot</summary>
                <pre className="whitespace-pre-wrap break-words text-sm">
                  {JSON.stringify(event.snapshot, null, 2)}
                </pre>
              </details>
            </details>
          </li>
        ))}
      </ol>
    </details>
  );
}
