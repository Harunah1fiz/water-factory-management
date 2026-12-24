import React, { useRef, useState, useEffect } from "react";
import { PackageCheck, Receipt, TrendingUp, Wallet } from "lucide-react";
import { useFactory } from "../context/FactoryContext";
import { Modal, ConfirmDialog } from "../components/ui/Modal";
import { DateNavigation } from "../components/ui/DateNavigation";
import { formatLagosDate, formatLagosDateTime } from "../utils/formatters";
import {
  StatementDetails,
  StatementHistory,
  statementTitle,
} from "./StatementDetails";
import { fleetApi } from "../services/api";
import {
  CURRENT_LAGOS_DATE,
  formatCompactNaira,
  formatNaira,
  isWithinDateFilter,
} from "../utils/formatters";
import type {
  DispatchTrip,
  DayRecord,
  FactoryState,
  Statement,
  Policy,
  DateFilterState,
} from "../types";

const box = "data-surface rounded-2xl p-5 sm:p-6 space-y-5 text-xs";
const button =
  "inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs cursor-pointer whitespace-nowrap disabled:opacity-50";
const link =
  "text-xs text-sky-700 font-semibold px-2 py-1 hover:underline cursor-pointer";
const input =
  "block bg-white text-slate-900 w-full mt-1 p-2 border border-slate-200 rounded-lg";
const grid = "grid sm:grid-cols-2 gap-3";
const money = (n: string | number) => formatNaira(Number(n), true);
type Close = { close: () => void };
type Options = [string | number, string][];
function Field({
  name,
  label,
  value,
  options,
  type = "text",
  optional = false,
}: {
  name: string;
  label: string;
  value?: string | number;
  options?: Options;
  type?: string;
  optional?: boolean;
}) {
  const props = {
    name,
    defaultValue: value,
    className: input,
    required: !optional,
  };
  return (
    <label className="text-base font-medium text-slate-700">
      {label}
      {options ? (
        <select {...props}>
          {options.map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      ) : (
        <input
          {...props}
          type={type === "money" ? "number" : type}
          min={type === "number" || type === "money" ? 0 : undefined}
          step={type === "money" ? "0.01" : undefined}
        />
      )}
    </label>
  );
}

type Values = Record<string, string>;
function Editor({
  title,
  close,
  children,
  save,
  submit = "Save",
  onChange,
}: Close & {
  title: string;
  children: React.ReactNode;
  save: (data: Values) => Promise<unknown>;
  submit?: string;
  onChange?: (form: HTMLFormElement) => void;
}) {
  const formId = React.useId();
  const { reloadFleet, pushToast } = useFactory();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <Modal
      open
      title={title}
      busy={busy}
      footer={
        <button
          type="submit"
          form={formId}
          disabled={busy}
          className={
            button +
            " min-h-11 !text-base !whitespace-normal justify-center !bg-sky-700"
          }
        >
          {busy ? "Saving…" : submit}
        </button>
      }
      onClose={() => !busy && close()}
      maxWidthClass="max-w-2xl"
    >
      <form
        id={formId}
        className="space-y-4 text-base leading-relaxed [&_label]:text-base [&_button]:min-h-11 [&_input:not([type=checkbox])]:min-h-11 [&_select]:min-h-11"
        onChange={(e) => onChange?.(e.currentTarget)}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError("");
          try {
            await save(
              Object.fromEntries(new FormData(e.currentTarget)) as Values,
            );
            close();
            pushToast({ type: "success", title: title + " · saved" });
            await reloadFleet().catch(() =>
              pushToast({
                type: "warning",
                title: "Saved. Refresh to see updated data.",
              }),
            );
          } catch (err) {
            setError(String(err));
            setBusy(false);
          }
        }}
      >
        {children}
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

export function LoadTrip({ close }: Close) {
  const { state, currentFinishedStock, activeUser } = useFactory();
  const [id, select] = useState("");
  const [ref] = useState(
    () =>
      "DSP-" +
      Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join(""),
  );
  const truck = state.trucks.find((t) => t.id === id);
  const carry = openingStock(state, id, "9999-12-31");
  if (["accountant", "supervisor"].includes(activeUser.role))
    return (
      <Modal open title="Dispatch restricted" onClose={close}>
        Only dispatch and management can load trucks.
      </Modal>
    );
  return (
    <Editor
      title="Add trip"
      close={close}
      submit="Dispatch truck"
      save={(data) =>
        fleetApi("dispatches/", { ...data, dispatch_number: ref })
      }
    >
      <p>Factory stock: {currentFinishedStock.toLocaleString()} bags</p>
      <select
        className={input}
        name="truck_external_id"
        required
        value={id}
        onChange={(e) => select(e.target.value)}
      >
        <option value="">Choose available truck</option>
        {state.trucks
          .filter(
            (t) =>
              t.status === "available" &&
              !state.daily?.some(
                (d) => d.truck === t.id && d.date === CURRENT_LAGOS_DATE,
              ) &&
              !state.settlements?.some(
                (r) =>
                  r.truck === t.id &&
                  r.date === CURRENT_LAGOS_DATE &&
                  r.status !== "voided",
              ),
          )
          .map((t) => (
            <option value={t.id} key={t.id}>
              {t.truckCode} ·{" "}
              {state.drivers.find((d) => d.id === t.assignedDriverId)?.name ||
                "No driver assigned"}
            </option>
          ))}
      </select>
      {truck && (
        <p>
          Capacity {truck.capacityBags} · On board {carry} · Can load{" "}
          {truck.capacityBags - carry}
        </p>
      )}
      <div className={grid}>
        <Field
          name="route"
          label="Route · price per bag"
          options={[
            ["", "Choose route"],
            ...(state.routes || [])
              .filter((r) => r.active)
              .map(
                (r) =>
                  [r.id, r.name + " · " + money(r.price)] as Options[number],
              ),
          ]}
        />
        <Field name="bags_loaded" label="New bags loaded" type="number" />
        <Field name="customer_summary" label="Customer notes" optional />
      </div>
    </Editor>
  );
}

function ReturnTrip({ trip, close }: Close & { trip: DispatchTrip }) {
  const total = trip.bagsLoaded + (trip.carry_in || 0);
  return (
    <Editor
      title={"Complete trip " + trip.trip_number + " · " + trip.truckCode}
      close={close}
      save={(data) => fleetApi("dispatches/" + trip.id + "/complete/", data)}
    >
      <p>
        Account for {total} bags. Only good returns go back into factory stock.
      </p>
      <div className={grid}>
        {["sold", "returned", "damaged", "missing", "carry"].map((k, i) => (
          <Field
            key={k}
            name={k}
            label={
              ["Sold", "Good returns", "Damaged", "Missing", "Keep on truck"][i]
            }
            type="number"
            value={i ? 0 : total}
          />
        ))}
        <Field name="notes" label="Notes / missing stock reason" optional />
      </div>
    </Editor>
  );
}

function Registers({ tab }: { tab: string }) {
  const { state } = useFactory();
  const [edit, set] = useState<{ kind: string; id?: string | number }>();
  const [policy, setPolicy] = useState<Policy>();
  const [error, fail] = useState("");
  const close = () => set(undefined);
  const truck = state.trucks.find((t) => t.id === edit?.id),
    driver = state.drivers.find((d) => d.id === edit?.id);
  const route = state.routes?.find((r) => r.id === edit?.id);
  const headings: Record<string, string[]> = {
    trucks: [
      "Truck ID",
      "Registration & Model",
      "Capacity (Bags)",
      "Assigned Driver",
      "Status",
      "Maintenance Notes",
      "Edit",
    ],
    drivers: ["Driver Name", "Truck", "Phone", "Licence", "Edit"],
    routes: ["Route", "Price per bag", "Status", "Edit"],
  };
  const items =
    tab === "trucks"
      ? state.trucks.map((t) => ({
          id: t.id,
          cells: [
            t.truckCode,
            t.registrationNumber + " " + t.model,
            t.capacityBags,
            state.drivers.find((d) => d.id === t.assignedDriverId)?.name ||
              "Unassigned",
            t.status,
            t.maintenanceNotes,
          ],
        }))
      : tab === "drivers"
        ? state.drivers.map((d) => ({
            id: d.id,
            cells: [
              d.name,
              state.trucks.find((t) => t.assignedDriverId === d.id)
                ?.truckCode || "—",
              d.phone,
              d.licenseNumber,
            ],
          }))
        : (state.routes || []).map((r) => ({
            id: r.id,
            cells: [r.name, money(r.price), r.active ? "Active" : "Inactive"],
          }));
  return (
    <div className={box}>
      {tab === "commissions" ? (
        <button
          className={button}
          onClick={async () => {
            try {
              setPolicy(await fleetApi<Policy>("commission-policy/"));
              set({ kind: "commission-policy" });
            } catch (e) {
              fail(String(e));
            }
          }}
        >
          Commission settings
        </button>
      ) : (
        <>
          <button className={button} onClick={() => set({ kind: tab })}>
            + Add {tab.slice(0, -1)}
          </button>
          <CompactTable headers={headings[tab]}>
            {items.map((item) => (
              <tr key={item.id}>
                {item.cells.map((cell, i) => (
                  <td key={i}>{cell || "—"}</td>
                ))}
                <td>
                  <button
                    className={link}
                    onClick={() => set({ kind: tab, id: item.id })}
                  >
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </CompactTable>
        </>
      )}
      {error && <p>{error}</p>}
      {edit && (
        <Editor
          title={
            edit.kind === "commission-policy"
              ? "Commission settings"
              : (edit.id ? "Edit " : "Add ") + edit.kind.slice(0, -1)
          }
          close={close}
          save={(data) =>
            fleetApi(
              edit.kind +
                "/" +
                (edit.id ? encodeURIComponent(edit.id) + "/" : ""),
              data,
              edit.id || edit.kind === "commission-policy" ? "PATCH" : "POST",
            )
          }
        >
          <div className={grid}>
            {edit.kind === "trucks" && (
              <>
                <Field
                  name="truck_code"
                  label="Truck code"
                  value={truck?.truckCode}
                />
                <Field
                  name="registration_number"
                  label="Registration"
                  value={truck?.registrationNumber}
                />
                <Field
                  name="model"
                  label="Model"
                  value={truck?.model}
                  optional
                />
                <Field
                  name="capacity_bags"
                  label="Capacity (bags)"
                  type="number"
                  value={truck?.capacityBags}
                />
                <Field
                  name="assigned_driver_id"
                  label="Driver"
                  value={truck?.assignedDriverId}
                  optional
                  options={[
                    ["", "Unassigned"],
                    ...state.drivers.map(
                      (d) => [d.id, d.name] as Options[number],
                    ),
                  ]}
                />
                <Field
                  name="status"
                  label="Status"
                  value={truck?.status}
                  options={[
                    ["available", "Available"],
                    ["maintenance", "Maintenance"],
                  ]}
                />
                <Field
                  name="maintenance_notes"
                  label="Maintenance notes"
                  value={truck?.maintenanceNotes}
                  optional
                />
              </>
            )}
            {edit.kind === "drivers" && (
              <>
                <Field name="name" label="Driver name" value={driver?.name} />
                <Field
                  name="phone"
                  label="Phone"
                  value={driver?.phone}
                  optional
                />
                <Field
                  name="license_number"
                  label="Licence number"
                  value={driver?.licenseNumber}
                  optional
                />
              </>
            )}
            {edit.kind === "routes" && (
              <>
                <Field name="name" label="Route" value={route?.name} />
                <Field
                  name="price"
                  label="Price per bag (₦)"
                  type="money"
                  value={route?.price}
                />
                <Field
                  name="active"
                  label="Status"
                  value={String(route?.active ?? true)}
                  options={[
                    ["true", "Active"],
                    ["false", "Inactive"],
                  ]}
                />
              </>
            )}
            {edit.kind === "commission-policy" &&
              policy &&
              (["sales", "loading"] as const).map((k) => (
                <React.Fragment key={k}>
                  <Field
                    name={k + "_rate"}
                    label={k + " rate (₦ per bag)"}
                    type="money"
                    value={policy[(k + "_rate") as keyof Policy]}
                  />
                  <Field
                    name={k + "_basis"}
                    label={k + " basis"}
                    value={policy[(k + "_basis") as keyof Policy]}
                    options={[
                      ["sold", "Sold"],
                      ["loaded", "Newly loaded"],
                    ]}
                  />
                </React.Fragment>
              ))}
          </div>
        </Editor>
      )}
    </div>
  );
}

const amounts = {
  gross: "Gross sales",
  fuel: "Fuel",
  sales: "Sales commission",
  loading: "Loading commission",
  feeding: "Feeding",
  other: "Other expenses",
  deductions: "Total expenses",
  expected: "Sales after expenses",
  transfer: "Transfers",
  credit: "Credit sales",
  cash_due: "Expected cash from driver",
  actual: "Actual cash received",
  variance: "Variance",
};
const actions = {
  submit: {
    label: "Submit reconciliation",
    description:
      "Send this statement for financial review. Its amounts are not finalized yet.",
  },
  finalize: {
    label: "Finalize reconciliation",
    description:
      "Approve this statement and include its amounts in financial reports.",
  },
  void: {
    label: "Void reconciliation",
    description:
      "Remove this statement from active financial totals and release the distribution for reconciliation again. Inventory will not change. The statement and reason will remain in the audit history.",
  },
} as const;
type StatementAction = keyof typeof actions;

function SettlementForm({
  row,
  daily = false,
  old,
  truck: initialTruck,
  date: initialDate,
  close,
  manager,
}: Close & {
  row?: Statement;
  truck: string;
  date: string;
  manager: boolean;
  daily?: boolean;
  old?: DayRecord;
}) {
  const [truck, setTruck] = useState(initialTruck);
  const [date, setDate] = useState(initialDate || CURRENT_LAGOS_DATE);
  const [submit, setSubmit] = useState(false);
  const [request_id] = useState(() =>
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join(""),
  );
  const [changes, setChanges] = useState<{
    load_delta: number;
    return_delta: number;
    gross: string;
  }>();
  const { state } = useFactory();
  const existingDay =
    old ??
    (daily
      ? state.daily?.find((d) => d.truck === truck && d.date === date)
      : undefined);
  const trips = state.dispatches.filter(
    (t) => t.truckId === truck && t.date === date && t.trip_number,
  );
  const [preview, show] = useState<Statement>(),
    [error, fail] = useState("");
  const [extras, setExtras] = useState(row?.extras || []);
  const form = React.useRef<HTMLDivElement>(null);
  const body = (data: Values) => {
    const payload = { ...data };
    for (const k of ["sales_adjusted", "loading_adjusted"])
      if (!payload[k]) delete payload[k];
    if (row && !manager)
      Object.assign(payload, {
        sales_adjusted: row.sales_adjusted,
        loading_adjusted: row.loading_adjusted,
        adjustment_reason: row.adjustment_reason,
      });
    return {
      ...payload,
      truck,
      date,
      ...(daily
        ? {
            request_id,
            previous: existingDay?.id,
            submit,
            recorded_ids: trips.map((t) => Number(t.id)),
            trip_count: data.trip_count || null,
            lines: Object.keys(data)
              .filter((k) => /^route[0-9]+$/.test(k))
              .map((k) => ({
                route: data[k],
                price: data["price" + k.slice(5)],
                sold: data["qty" + k.slice(5)],
                override_reason: data["overrideReason" + k.slice(5)] || "",
              })),
          }
        : {}),
      version: row?.version,
      extras: extras.map((_, i) => ({
        description: data["desc" + i],
        amount: data["amount" + i],
        receipt: data["receipt" + i],
      })),
    };
  };
  const [prices, setPrices] = useState<{ price: number; sold: number }[]>();
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const el = form.current?.closest("form");
    if (!el || !truck || !date) return;
    const requestBody = body(Object.fromEntries(new FormData(el)) as Values);
    if (daily) {
      setPrices(
        requestBody.lines?.map((line) => ({
          price: Number(line.price),
          sold: Number(line.sold),
        })),
      );
    }
    if (!el.matches(":valid")) return;
    let active = true;
    const timer = setTimeout(
      () =>
        fleetApi<
          Statement & {
            statement?: Statement;
            load_delta: number;
            return_delta: number;
          }
        >(
          daily
            ? "daily-distributions/preview/"
            : row
              ? "settlements/" + row.id + "/recalculate/"
              : "settlements/preview/",
          requestBody,
        )
          .then((value) => {
            if (active) {
              if (daily) {
                setChanges(value);
                show(
                  value.statement ? { ...value.statement, date } : undefined,
                );
              } else show({ ...value, date });
              fail("");
            }
          })
          .catch((err) => {
            if (active) fail(String(err));
          }),
      300,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [revision, extras, truck, date, submit]);
  return (
    <Editor
      title={
        daily
          ? existingDay
            ? "Correct daily distribution"
            : "Record Daily Distribution"
          : row
            ? "Edit statement"
            : "Reconcile truck · " + date
      }
      close={close}
      submit={
        daily
          ? submit
            ? "Save & Submit Reconciliation"
            : "Save Distribution"
          : row
            ? "Save changes"
            : "Save draft"
      }
      onChange={() => {
        show(undefined);
        setChanges(undefined);
        fail("");
        refresh((v) => v + 1);
      }}
      save={(data) =>
        fleetApi(
          daily
            ? "daily-distributions/"
            : row
              ? "settlements/" + row.id + "/"
              : "settlements/",
          body(data),
          row ? "PATCH" : "POST",
        )
      }
    >
      <div ref={form} />
      {daily && (
        <>
          <div className={grid}>
            <label>
              Truck
              <select
                disabled={!!existingDay}
                required
                className={input}
                value={truck}
                onChange={(e) => setTruck(e.target.value)}
              >
                <option value="">Choose truck</option>
                {state.trucks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.truckCode}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Business date
              <input
                type="date"
                required
                className={input}
                disabled={!manager || !!existingDay}
                max={CURRENT_LAGOS_DATE}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          </div>
          {truck && date && (
            <DailyFields
              key={truck + date}
              truck={truck}
              date={date}
              old={existingDay}
              manager={manager}
              trips={trips}
            />
          )}
          {changes && (
            <p className="font-semibold">
              Load change: {changes.load_delta} · Return change:{" "}
              {changes.return_delta}
            </p>
          )}
          {prices && (
            <p className="font-semibold text-teal-800">
              Gross sales:{" "}
              {money(
                prices.reduce(
                  (total, line) =>
                    total + Math.round(line.price * 100) * line.sold,
                  0,
                ) / 100,
              )}
            </p>
          )}
          <label className="flex gap-2 items-center font-semibold">
            <input
              type="checkbox"
              checked={submit}
              onChange={(e) => setSubmit(e.target.checked)}
            />
            Reconcile and submit now
          </label>
        </>
      )}
      {(!daily || submit) && (
        <>
          <div className={grid}>
            {(["fuel", "feeding", "transfer", "credit", "actual"] as const).map(
              (k) => (
                <Field
                  key={k}
                  name={k}
                  type="money"
                  label={amounts[k] + " (₦)"}
                  value={row?.[k] || 0}
                />
              ),
            )}
            <Field
              name="fuel_receipt"
              label="Fuel receipt reference"
              optional
              value={row?.fuel_receipt}
            />
            <Field
              name="customer"
              label="Credit customer"
              optional
              value={row?.customer}
              options={[
                ["", "No credit"],
                ...state.customers.map(
                  (c) => [c.id, c.name] as Options[number],
                ),
              ]}
            />
            {!daily && (
              <Field name="notes" label="Notes" value={row?.notes} optional />
            )}
            {row && <Field name="reason" label="Reason for editing" />}
          </div>
          {extras.map((x, i) => (
            <div className={grid} key={i}>
              <Field
                label="Other expense"
                name={"desc" + i}
                value={x.description}
              />
              <Field
                label="Receipt reference"
                name={"receipt" + i}
                value={x.receipt}
                optional
              />
              <Field
                label="Amount (₦)"
                name={"amount" + i}
                type="money"
                value={x.amount}
              />
            </div>
          ))}
          <p className="text-xs text-slate-500">
            Enter only costs paid from truck proceeds. Do not repeat general
            expenses. Use receipt references to prevent duplicates.
          </p>
          <button
            type="button"
            className={link}
            onClick={() =>
              setExtras([...extras, { description: "", amount: "" }])
            }
          >
            + Expense
          </button>
          {!!extras.length && (
            <button
              type="button"
              className={link}
              onClick={() => setExtras(extras.slice(0, -1))}
            >
              Remove last expense
            </button>
          )}
          {manager && (
            <details>
              <summary>Adjust commissions</summary>
              <div className={grid}>
                <Field
                  name="sales_adjusted"
                  label="Override sales (₦)"
                  type="money"
                  optional
                  value={row?.sales_adjusted}
                />
                <Field
                  name="loading_adjusted"
                  label="Override loading (₦)"
                  type="money"
                  optional
                  value={row?.loading_adjusted}
                />
                <Field
                  name="adjustment_reason"
                  label="Reason for adjustment"
                  value={row?.adjustment_reason}
                  optional
                />
              </div>
            </details>
          )}
        </>
      )}
      {error && <p className="text-red-700">{error}</p>}
      {preview && <StatementDetails row={preview} previewPrices={prices} />}
    </Editor>
  );
}

export function Distribution({
  legacy,
}: {
  legacy: (t: DispatchTrip) => void;
}) {
  const {
    state,
    activeUser,
    setQuickModal,
    reloadFleet,
    pushToast,
    driverCommissions,
    focusedRecordId,
    clearFocusedRecord,
  } = useFactory();
  const role = activeUser.role,
    manager = ["owner", "manager"].includes(role);
  const [date, setDate] = useState(CURRENT_LAGOS_DATE),
    [truck, setTruck] = useState(""),
    [driver, setDriver] = useState(""),
    [status, setStatus] = useState("");
  const [dateLoading, setDateLoading] = useState(false);
  const dateRequestId = useRef(0);
  const [admin, toggle] = useState(""),
    [trip, finish] = useState<DispatchTrip>(),
    [details, show] = useState<Statement>();
  const [editing, edit] = useState<{
    truck: string;
    date: string;
    row?: Statement;
    daily?: boolean;
    old?: DayRecord;
  }>();
  const [busy, setBusy] = useState(false);
  const rows = state.settlements || [];
  useEffect(() => {
    const t = state.dispatches.find((t) => t.id === focusedRecordId);
    if (t) {
      toggle("");
      setDate(t.date);
      setTruck(t.truckId);
      setDriver("");
      setStatus("");
      clearFocusedRecord();
    }
  }, [focusedRecordId, state.dispatches]);
  const days = distributionDays(state).filter(
    (d) =>
      (!date || d.date === date) &&
      (!truck || d.truck === truck) &&
      (!driver ||
        d.bulk?.driver === driver ||
        d.trips.some((t) => t.driverId === driver)) &&
      (!status || d.status === status),
  );
  const [expanded, expand] = useState("");
  const [confirmation, setConfirmation] = useState<{
    row: Statement;
    action: StatementAction;
  }>();
  const [reason, setReason] = useState("");
  async function changeDate(nextDate: string) {
    if (!nextDate || nextDate > CURRENT_LAGOS_DATE || nextDate === date) return;
    setDate(nextDate);
    const requestId = ++dateRequestId.current;
    setDateLoading(true);
    try {
      await reloadFleet();
    } catch (error) {
      pushToast({
        type: "error",
        title: "Could not refresh distribution records",
        description: String(error),
      });
    } finally {
      if (requestId === dateRequestId.current) setDateLoading(false);
    }
  }
  async function act(r: Statement, action: StatementAction | "") {
    if (busy) return;
    if (action) {
      setReason("");
      setConfirmation({ row: r, action });
      return;
    }
    setBusy(true);
    try {
      show(
        role === "dispatch"
          ? r
          : await fleetApi<Statement>("settlements/" + r.id + "/"),
      );
    } catch (error) {
      pushToast({
        type: "error",
        title: "Could not open the statement",
        description: String(error),
      });
    } finally {
      setBusy(false);
    }
  }
  async function confirmAction() {
    if (!confirmation) return false;
    const { row, action } = confirmation;
    await fleetApi("settlements/" + row.id + "/" + action + "/", {
      version: row.version,
      reason: reason.trim(),
    });
    pushToast({
      type: "success",
      title:
        "Reconciliation " +
        { submit: "submitted", finalize: "finalized", void: "voided" }[action],
    });
    await reloadFleet().catch(() =>
      pushToast({
        type: "warning",
        title: "Statement saved. Refresh to see updated figures.",
      }),
    );
  }
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          [
            "Active Fleet Status",
            state.trucks.filter((t) => t.status !== "maintenance").length +
              " / " +
              state.trucks.length,
            state.trucks.filter((t) => t.status === "on_trip").length +
              " currently out on route",
          ],
          [
            "Total Fleet Bags Sold",
            days.reduce((n, d) => n + d.sold, 0).toLocaleString(),
            "Selected distribution records",
          ],
          [
            "Gross Route Sales",
            formatCompactNaira(days.reduce((n, d) => n + d.gross, 0)),
            "Before deductions · includes pending",
          ],
          [
            "Outstanding",
            days.filter((d) => !["finalized", "reconciled"].includes(d.status))
              .length,
            "Awaiting completion or review",
          ],
        ].map(([title, value, note], i) => (
          <div key={title} className="glass-panel rounded-2xl p-5">
            <div className="text-xs font-medium text-slate-500">{title}</div>
            <div
              className={
                "text-2xl font-bold font-mono mt-1 " +
                (i === 2
                  ? "text-teal-700"
                  : i === 3
                    ? "text-amber-700"
                    : "text-slate-900")
              }
            >
              {value}
            </div>
            <div className="text-xs text-slate-500 mt-2">{note}</div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="inline-flex flex-wrap items-center p-1 rounded-xl bg-slate-100 self-start">
          {Object.entries({
            "": "Dispatches & Reconciliation",
            ...(manager
              ? {
                  trucks: "Truck Register",
                  drivers: "Drivers",
                  routes: "Routes",
                  commissions: "Commissions",
                }
              : {}),
          }).map(([k, title]) => (
            <button
              key={k}
              type="button"
              onClick={() => toggle(k)}
              className={
                "px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer " +
                (admin === k
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900")
              }
            >
              {title}
            </button>
          ))}
        </div>
        <button
          className={link}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await reloadFleet();
            } catch (err) {
              pushToast({ type: "error", title: String(err) });
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Loading…" : "Refresh"}
        </button>
        {!admin && role !== "accountant" && (
          <div className="flex flex-wrap gap-2">
            <button
              className={button}
              onClick={() => setQuickModal("dispatch")}
            >
              + Record Individual Trip
            </button>
            <button
              className={button}
              onClick={() => {
                const distributionDate = manager
                  ? date
                  : CURRENT_LAGOS_DATE;
                const old = state.daily?.find(
                  (d) => d.truck === truck && d.date === distributionDate,
                );
                edit({
                  truck,
                  date: distributionDate,
                  daily: true,
                  old,
                });
              }}
            >
              {state.daily?.some(
                (d) =>
                  d.truck === truck &&
                  d.date === (manager ? date : CURRENT_LAGOS_DATE),
              )
                ? "+ Correct Daily Distribution"
                : "+ Record Daily Distribution"}
            </button>
          </div>
        )}
      </div>
      {admin ? (
        <Registers key={admin} tab={admin} />
      ) : (
        <>
          <div className={box}>
            <DateNavigation
              date={date}
              loading={dateLoading}
              onChange={changeDate}
            />
            {dateLoading && (
              <p role="status" className="text-xs text-slate-500">
                Refreshing distribution records…
              </p>
            )}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <label>
                Truck
                <select
                  className={input}
                  value={truck}
                  onChange={(e) => setTruck(e.target.value)}
                >
                  <option value="">All trucks</option>
                  {state.trucks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.truckCode}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Driver
                <select
                  className={input}
                  value={driver}
                  onChange={(e) => setDriver(e.target.value)}
                >
                  <option value="">All drivers</option>
                  {state.drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Status
                <select
                  className={input}
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="">All statuses</option>
                  {[
                    "on trip",
                    "pending",
                    "draft",
                    "submitted",
                    "finalized",
                    "voided",
                    "dispatched",
                    "reconciled",
                    "discrepancy",
                  ].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="space-y-4">
              {!days.length && (
                <p role={dateLoading ? "status" : "note"} className="py-6 text-center text-slate-500">
                  {dateLoading
                    ? "Loading distributions for this date…"
                    : "No distributions for this date and filter selection."}
                </p>
              )}
              {days.map((d) => {
                const statement = d.row || d.statement;
                const statusStyle =
                  d.status === "discrepancy"
                    ? "border-red-300 bg-red-50 text-red-800"
                    : ["finalized", "reconciled"].includes(d.status)
                      ? "border-teal-200 bg-teal-50 text-teal-800"
                      : d.status === "on trip" || d.status === "dispatched"
                        ? "border-sky-200 bg-sky-50 text-sky-800"
                        : "border-amber-200 bg-amber-50 text-amber-800";
                return (
                  <article
                    key={d.key}
                    className={
                      "space-y-4 rounded-2xl border bg-white p-4 sm:p-5 " +
                      (d.status === "discrepancy"
                        ? "border-red-300"
                        : d.open
                          ? "border-sky-300"
                          : "border-slate-200/90")
                    }
                  >
                    <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {d.trips[0] && (
                            <span className="font-mono font-bold text-slate-900">
                              {d.trips[0].dispatchNumber}
                              {d.trips.length > 1
                                ? ` + ${d.trips.length - 1} trip(s)`
                                : ""}
                            </span>
                          )}
                          <span className="font-semibold text-sky-700">
                            {d.code} · {d.drivers || "Driver not recorded"}
                          </span>
                          <span className="text-slate-500">
                            {formatLagosDate(d.date)}
                          </span>
                        </div>
                        <h4 className="mt-1 text-sm font-bold text-slate-900">
                          {d.routes || "Route not recorded"}
                        </h4>
                        <p className="mt-1 text-xs text-slate-500">
                          {d.bulk
                            ? d.trips.length
                              ? "Daily bulk totals with individual trips"
                              : "Daily bulk distribution"
                            : "Individual trip record"}
                          {" · "}
                          {d.count === null || d.count === undefined
                            ? "Trip count not recorded"
                            : `${d.count} trip(s)`}
                          {d.capacity ? ` · Capacity ${d.capacity} bags` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={
                            "rounded-full border px-3 py-1 text-xs font-semibold capitalize " +
                            statusStyle
                          }
                        >
                          {d.status}
                        </span>
                        <button
                          type="button"
                          className={link}
                          onClick={() => expand(expanded === d.key ? "" : d.key)}
                        >
                          {expanded === d.key
                            ? "Hide trip details"
                            : "Inspect trip details"}
                        </button>
                      </div>
                    </header>

                    <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs sm:grid-cols-3 xl:grid-cols-6">
                      {[
                        ["Bags loaded", d.loaded, "text-slate-900"],
                        ["Bags sold", d.sold, "text-slate-900"],
                        ["Returned", d.returned, "text-teal-700"],
                        ["Damaged", d.damaged, "text-amber-700"],
                        ["Missing", d.missing, "text-red-700"],
                        ["Gross sales", money(d.gross), "text-teal-800"],
                      ].map(([label, value, color]) => (
                        <div key={String(label)}>
                          <dt className="text-slate-500">{label}</dt>
                          <dd
                            className={
                              "mt-0.5 font-mono font-bold " + String(color)
                            }
                          >
                            {value}
                          </dd>
                        </div>
                      ))}
                    </dl>

                    {d.row ? (
                      <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-100 px-3 py-2 text-xs sm:grid-cols-3">
                        <p>
                          Expected cash:{" "}
                          <strong>{money(d.row.cash_due)}</strong>
                        </p>
                        <p>
                          Actual cash received:{" "}
                          <strong>{money(d.row.actual)}</strong>
                        </p>
                        <p
                          className={
                            Number(d.row.variance) === 0
                              ? "text-teal-700"
                              : "text-red-700"
                          }
                        >
                          Cash discrepancy:{" "}
                          <strong>{money(d.row.variance)}</strong>
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">
                        {statement?.status === "voided"
                          ? "The latest statement was voided; a new reconciliation may be recorded."
                          : "Cash reconciliation not recorded."}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                      {d.open && role !== "accountant" && (
                        <button
                          type="button"
                          className={button}
                          onClick={() => finish(d.open)}
                        >
                          Complete Trip
                        </button>
                      )}
                      {d.legacy && (
                        <button
                          type="button"
                          className={button}
                          onClick={() => legacy(d.legacy!)}
                        >
                          {d.legacy.reconciliation
                            ? "Inspect / Update"
                            : "Reconcile Trip"}
                        </button>
                      )}
                      {!d.legacy && !d.open && !d.row && (
                        <>
                          <button
                            type="button"
                            className={button}
                            onClick={() => edit({ truck: d.truck, date: d.date })}
                          >
                            Reconcile
                          </button>
                          {d.bulk && manager && (
                            <button
                              type="button"
                              className={link}
                              onClick={() =>
                                edit({
                                  truck: d.truck,
                                  date: d.date,
                                  daily: true,
                                  old: d.bulk,
                                })
                              }
                            >
                              Correct Daily Totals
                            </button>
                          )}
                          {!d.bulk &&
                            role !== "accountant" &&
                            (manager || d.date === CURRENT_LAGOS_DATE) && (
                              <button
                                type="button"
                                className={link}
                                onClick={() =>
                                  edit({
                                    truck: d.truck,
                                    date: d.date,
                                    daily: true,
                                  })
                                }
                              >
                                Enter Daily Totals
                              </button>
                            )}
                        </>
                      )}
                      {statement && (
                        <button
                          type="button"
                          className={d.row ? button : link}
                          onClick={() => act(statement, "")}
                        >
                          View Statement
                        </button>
                      )}
                      {d.row && d.row.status !== "voided" && (
                        <>
                          {(manager || d.row.status === "draft") && (
                            <button
                              type="button"
                              className={link}
                              onClick={() =>
                                edit({
                                  row: d.row!,
                                  date: d.row!.date,
                                  truck: d.row!.truck,
                                })
                              }
                            >
                              Update Statement
                            </button>
                          )}
                          {d.row.status === "draft" && (
                            <button
                              type="button"
                              className={link}
                              onClick={() => act(d.row!, "submit")}
                            >
                              Submit
                            </button>
                          )}
                          {d.row.status === "submitted" &&
                            role !== "dispatch" && (
                              <button
                                type="button"
                                className={link}
                                onClick={() => act(d.row!, "finalize")}
                              >
                                Finalize
                              </button>
                            )}
                          {role === "owner" && (
                            <button
                              type="button"
                              className="px-2 py-1 text-xs font-semibold text-red-700 hover:underline"
                              onClick={() => act(d.row!, "void")}
                            >
                              Void
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    {expanded === d.key && (
                      <div className="max-h-64 space-y-3 overflow-y-auto overscroll-contain rounded-xl bg-slate-50 p-3 pr-2">
                        {d.bulk && (
                          <section className="space-y-1 text-xs">
                            <h5 className="font-bold text-slate-900">
                              {d.trips.length
                                ? "Daily cumulative totals"
                                : "Daily distribution totals"}{" "}
                              · {d.bulk.driver_name}
                            </h5>
                            <p>
                              Opening {d.bulk.opening} · Closing {d.bulk.carry} ·
                              {" "}Notes: {d.bulk.notes || "—"}
                            </p>
                            <div className="space-y-1">
                              {d.bulk.lines.map((line, index) => (
                                <p key={`${line.route}-${index}`}>
                                  {line.destination} · {line.sold} sold at{" "}
                                  {money(line.price)} · {line.recorded} included
                                  in individual trips
                                  {line.override_reason
                                    ? ` · Price override: ${line.override_reason}`
                                    : ""}
                                </p>
                              ))}
                            </div>
                          </section>
                        )}
                        {d.trips.map((t) => (
                          <section
                            key={t.id}
                            className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
                          >
                            <div className="flex flex-wrap justify-between gap-2">
                              <strong className="font-mono text-slate-900">
                                {t.dispatchNumber} · Trip{" "}
                                {t.trip_number ?? "Legacy"}
                              </strong>
                              <span>{formatLagosDateTime(t.dateTime)}</span>
                            </div>
                            <p className="mt-1">
                              {t.truckCode} · {t.driverName} · {t.destination} ·{" "}
                              {money(t.sellingPricePerBag)} per bag
                            </p>
                            <p className="mt-1">
                              Loaded {t.bagsLoaded} · Sold{" "}
                              {t.outcome?.sold ??
                                t.reconciliation?.bagsSold ??
                                "Pending"}{" "}
                              · Returned{" "}
                              {t.outcome?.returned ??
                                t.reconciliation?.goodBagsReturned ??
                                "—"}{" "}
                              · Damaged{" "}
                              {t.outcome?.damaged ??
                                t.reconciliation?.damagedBags ??
                                "—"}{" "}
                              · Missing {t.outcome?.missing ?? "—"} · Closing
                              stock {t.outcome?.carry ?? "—"}
                            </p>
                            {(t.outcome?.notes ||
                              t.reconciliation?.notes ||
                              t.reconciliation?.adjustmentNotes) && (
                              <p className="mt-1 text-slate-500">
                                Notes:{" "}
                                {t.outcome?.notes ||
                                  t.reconciliation?.notes ||
                                  t.reconciliation?.adjustmentNotes}
                              </p>
                            )}
                          </section>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
          <details className={box}>
            <summary>Historical commissions</summary>
            {driverCommissions
              .filter(
                (c) =>
                  (!driver || driver === c.driverId) &&
                  (!date || date === c.deliveryDate),
              )
              .map((c) => (
                <p key={c.id}>
                  {c.deliveryDate} · {c.driverName} · {c.dispatchNumber} ·{" "}
                  {money(c.totalCommission)}
                </p>
              ))}
          </details>
        </>
      )}
      {confirmation && (
        <ConfirmDialog
          open
          onClose={() => setConfirmation(undefined)}
          onConfirm={confirmAction}
          title={actions[confirmation.action].label}
          confirmLabel={actions[confirmation.action].label}
          description={
            confirmation.row.code +
            " · " +
            confirmation.row.date +
            ". " +
            actions[confirmation.action].description
          }
          variant={confirmation.action === "void" ? "danger" : "primary"}
          confirmDisabled={confirmation.action === "void" && !reason.trim()}
        >
          {confirmation.action === "void" && (
            <label className="block mt-4 font-medium">
              Reason for voiding (required)
              <textarea
                className={input}
                required
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          )}
        </ConfirmDialog>
      )}
      {details && (
        <Modal
          open
          onClose={() => show(undefined)}
          title={statementTitle(details.status)}
          maxWidthClass="max-w-3xl"
        >
          <StatementDetails row={details} />
          <StatementHistory row={details} />
        </Modal>
      )}
      {trip && <ReturnTrip trip={trip} close={() => finish(undefined)} />}
      {editing && (
        <SettlementForm
          {...editing}
          manager={manager}
          close={() => edit(undefined)}
        />
      )}
    </div>
  );
}

export function DistributionSummary({ filter }: { filter: DateFilterState }) {
  const { state, activeUser } = useFactory();
  if (!["owner", "manager", "accountant"].includes(activeUser.role))
    return null;
  const rows = (state.settlements || []).filter(
    (r) => r.status === "finalized" && isWithinDateFilter(r.date, filter),
  );
  const pending =
    state.distributionReport?.pending.filter((t) =>
      isWithinDateFilter(t.date, filter),
    ) || [];
  const sum = (key: keyof Statement) =>
    rows.reduce((n, r) => n + Math.round(Number(r[key]) * 100), 0) / 100;
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-lg font-bold tracking-tight text-slate-900">
            Distribution Performance
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Finalized statements · selected dashboard period
          </p>
        </div>
        <p className="text-xs text-slate-500">
          {pending.length} truck day(s) awaiting reconciliation
        </p>
      </header>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Total bags sold",
            value: sum("sold").toLocaleString(),
            icon: PackageCheck,
            tone: "text-slate-900",
          },
          {
            label: "Gross distribution sales",
            value: formatCompactNaira(sum("gross")),
            icon: TrendingUp,
            tone: "text-teal-700",
          },
          {
            label: "Total distribution expenses",
            value: formatCompactNaira(sum("deductions")),
            icon: Receipt,
            tone: "text-amber-700",
          },
          {
            label: "Actual cash received",
            value: formatCompactNaira(sum("actual")),
            icon: Wallet,
            tone: "text-sky-700",
          },
        ].map((metric) => {
          const Icon = metric.icon;
          return (
            <article
              key={metric.label}
              className="glass-panel flex min-w-0 items-start justify-between gap-3 rounded-2xl p-5"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">
                  {metric.label}
                </p>
                <p
                  className={
                    "mt-2 break-words text-2xl font-bold font-mono leading-tight md:text-3xl " +
                    metric.tone
                  }
                >
                  {metric.value}
                </p>
              </div>
              <div className="shrink-0 rounded-xl bg-sky-500/10 p-2.5 text-sky-700">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
            </article>
          );
        })}
      </div>
      {!rows.length && (
        <p className="text-xs text-slate-500">
          No finalized distribution statements in this period yet.
        </p>
      )}
    </section>
  );
}

function openingStock(state: FactoryState, truck: string, date: string) {
  const trip = state.dispatches.find(
    (t) => t.truckId === truck && t.date < date && t.trip_number,
  );
  const bulk = state.daily?.find((d) => d.truck === truck && d.date < date);
  return bulk && (!trip || bulk.date >= trip.date)
    ? bulk.carry
    : trip?.outcome?.carry || 0;
}

type LineInput = {
  route: string;
  price: string;
  sold: string;
  recorded: number;
  overrideReason: string;
  originalPrice?: string;
};
function initialLines(trips: DispatchTrip[], old?: DayRecord): LineInput[] {
  if (old)
    return old.lines.map((l) => ({
      ...l,
      route: String(l.route),
      sold: String(l.sold),
      overrideReason: l.override_reason || "",
      originalPrice: String(l.price),
    }));
  const lines: LineInput[] = [];
  for (const t of trips) {
    const existing = lines.find(
      (l) =>
        l.route === String(t.route_id) &&
        Number(l.price) === t.sellingPricePerBag,
    );
    const n = t.outcome?.sold || 0;
    if (existing) {
      existing.recorded += n;
      existing.sold = String(existing.recorded);
    } else
      lines.push({
        route: String(t.route_id),
        price: String(t.sellingPricePerBag),
        recorded: n,
        sold: String(n),
        overrideReason: "",
        originalPrice: String(t.sellingPricePerBag),
      });
  }
  return lines.length
    ? lines
    : [{ route: "", price: "", recorded: 0, sold: "", overrideReason: "" }];
}

function DailyFields({
  truck,
  date,
  old,
  manager,
  trips,
}: {
  truck: string;
  date: string;
  old?: DayRecord;
  manager: boolean;
  trips: DispatchTrip[];
}) {
  const { state } = useFactory();
  const vehicle = state.trucks.find((t) => t.id === truck);
  const [lines, setLines] = useState(() => initialLines(trips, old));
  const recorded = trips.reduce((s, t) => s + t.bagsLoaded, 0);
  const sum = (k: "sold" | "returned" | "damaged" | "missing") =>
    trips.reduce((s, t) => s + (t.outcome?.[k] || 0), 0);
  const [loaded, setLoaded] = useState(String(old?.loaded ?? (recorded || "")));
  const [sold, setSold] = useState(String(old?.sold ?? (sum("sold") || "")));
  const opening =
    old?.opening ??
    trips[trips.length - 1]?.carry_in ??
    openingStock(state, truck, date);
  const change = (i: number, patch: Partial<LineInput>) =>
    setLines(lines.map((l, j) => (i === j ? { ...l, ...patch } : l)));
  return (
    <>
      <div className="rounded-xl bg-sky-50 p-3 text-sky-900 space-y-1">
        <p>
          Capacity per trip: <b>{old?.capacity ?? vehicle?.capacityBags}</b> ·
          Opening truck stock: <b>{opening}</b>
        </p>
        <p>
          Recorded trips: {trips.length} · {recorded} loaded · {sum("sold")}{" "}
          sold · {sum("returned")} returned · {sum("damaged")} damaged ·{" "}
          {sum("missing")} missing
        </p>
        <p>
          Enter full-day totals, including these trips.{" "}
          <b>
            Change to loading:{" "}
            {loaded ? Number(loaded) - (old?.loaded ?? recorded) : "—"} bags
          </b>
        </p>
      </div>
      {trips.some((t) => !t.outcome) && (
        <p role="alert">Complete open trips before saving this day.</p>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <label>
          Driver
          <select
            required
            name="driver"
            className={input}
            defaultValue={old?.driver || vehicle?.assignedDriverId || ""}
          >
            <option value="">Choose driver</option>
            {state.drivers
              .filter((d) => manager || d.id === vehicle?.assignedDriverId)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Total loaded today
          <input
            required
            type="number"
            min={recorded}
            name="loaded"
            className={input}
            value={loaded}
            onChange={(e) => setLoaded(e.target.value)}
          />
        </label>
        <label>
          Total sold today
          <input
            required
            type="number"
            min={sum("sold")}
            name="sold"
            className={input}
            value={sold}
            onChange={(e) => setSold(e.target.value)}
          />
        </label>
        {(["returned", "damaged", "missing"] as const).map((k) => (
          <Field
            key={k}
            name={k}
            label={"Total " + k}
            type="number"
            value={old?.[k] ?? sum(k)}
          />
        ))}
        <Field
          name="carry"
          label="Closing truck stock"
          type="number"
          value={old?.carry ?? 0}
        />
        <Field
          name="trip_count"
          label="Actual trips (optional)"
          type="number"
          optional
          value={old?.trip_count ?? ""}
        />
        <Field
          name="notes"
          label="Notes / missing stock reason"
          optional
          value={old?.notes}
        />
        {old && <Field label="Correction reason" name="reason" />}
      </div>
      <h4 className="font-semibold">Full-day sales by route</h4>
      {lines.map((line, i) => {
        const route = state.routes?.find((r) => String(r.id) === line.route);
        const configuredPrice = Number(route?.price);
        const validRoutePrice =
          !!route && Number.isFinite(configuredPrice) && configuredPrice > 0;
        const priceDiffers =
          validRoutePrice && Number(line.price) !== configuredPrice;
        const preservesRecordedPrice =
          line.originalPrice !== undefined &&
          Number(line.price) === Number(line.originalPrice);
        const lineSold =
          lines.length === 1 ? Number(sold || 0) : Number(line.sold || 0);
        const needsOverrideReason =
          priceDiffers &&
          !preservesRecordedPrice &&
          (line.recorded === 0 || lineSold > line.recorded);
        return (
          <div key={i} className="grid gap-2 items-end sm:grid-cols-3">
            <label>
              Route
              {line.recorded ? (
                <>
                  <div className={input + " flex min-h-11 items-center"}>
                    {route?.name || "Recorded trip route"}
                  </div>
                  <input
                    type="hidden"
                    name={"route" + i}
                    value={line.route}
                  />
                </>
              ) : (
                <select
                  required
                  className={input}
                  name={"route" + i}
                  value={line.route}
                  onChange={(e) =>
                    change(i, {
                      route: e.target.value,
                      price:
                        state.routes?.find(
                          (r) => String(r.id) === e.target.value,
                        )?.price ?? "",
                      overrideReason: "",
                      originalPrice: undefined,
                    })
                  }
                >
                  <option value="">Select route</option>
                  {state.routes
                    ?.filter(
                      (r) => r.active || String(r.id) === line.route,
                    )
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </select>
              )}
              {line.recorded > 0 && (
                <span className="mt-1 block text-xs text-slate-500">
                  {line.recorded} bags are tied to completed trips on this
                  route. Add a sales line to record sales on another route.
                </span>
              )}
            </label>
            <label>
              Selling price per bag (₦)
              <input
                className={input}
                type="number"
                step="0.01"
                min="0.01"
                name={"price" + i}
                required
                readOnly={!manager || !!line.recorded}
                value={line.price}
                onChange={(e) => change(i, { price: e.target.value })}
              />
            </label>
            <label>
              Sold ({line.recorded} recorded)
              <input
                className={input}
                required
                type="number"
                name={"qty" + i}
                min={line.recorded}
                readOnly={lines.length === 1}
                value={lines.length === 1 ? sold : line.sold}
                onChange={(e) => change(i, { sold: e.target.value })}
              />
            </label>
            {route && !validRoutePrice && (
              <p role="alert" className="text-sm text-red-700 sm:col-span-3">
                {route.name} has no valid configured selling price. Update its
                route price before recording sales.
              </p>
            )}
            {(needsOverrideReason || !!line.overrideReason) && manager && (
              <label className="sm:col-span-2">
                Reason for price override
                <input
                  className={input}
                  name={"overrideReason" + i}
                  required={needsOverrideReason}
                  maxLength={1000}
                  value={line.overrideReason}
                  onChange={(e) =>
                    change(i, { overrideReason: e.target.value })
                  }
                />
              </label>
            )}
            {needsOverrideReason && !manager && (
              <p role="alert" className="text-sm text-red-700 sm:col-span-3">
                This price differs from the configured route price. Only
                management can approve a selling-price override.
              </p>
            )}
          </div>
        );
      })}
      <button
        type="button"
        className={link}
        onClick={() =>
          setLines([
            ...lines,
            { route: "", sold: "", price: "", recorded: 0, overrideReason: "" },
          ])
        }
      >
        + Add sales line
      </button>
      {lines.length > 1 && !lines[lines.length - 1].recorded && (
        <button
          type="button"
          className={link}
          onClick={() => setLines(lines.slice(0, -1))}
        >
          Remove last line
        </button>
      )}
    </>
  );
}

function distributionDays(state: FactoryState) {
  const groups = new Map<
    string,
    { date: string; truck: string; bulk?: DayRecord; trips: DispatchTrip[] }
  >();
  const group = (date: string, truck: string, legacy = "") => {
    const key = JSON.stringify([date, truck, legacy]);
    if (!groups.has(key)) groups.set(key, { date, truck, trips: [] });
    return groups.get(key)!;
  };
  for (const t of state.dispatches)
    group(t.date, t.truckId, t.trip_number ? "" : t.id).trips.push(t);
  for (const d of state.daily || []) group(d.date, d.truck).bulk = d;
  return Array.from(groups, ([key, { date, truck, bulk, trips }]) => {
    const first = trips[0];
    const legacy = first && !first.trip_number ? first : undefined;
    const statements = legacy
      ? []
      : (state.settlements || [])
          .filter((r) => r.date === date && r.truck === truck)
          .sort((a, b) => b.id - a.id);
    const row = statements.find((r) => r.status !== "voided");
    const statement = row || statements[0];
    const open = trips.find((t) => !t.outcome && t.trip_number);
    const sold = (t: DispatchTrip) =>
      t.outcome?.sold ?? t.reconciliation?.bagsSold ?? 0;
    return {
      key,
      date,
      truck,
      bulk,
      trips,
      legacy,
      open,
      row,
      statement,
      code: bulk?.code ?? first.truckCode,
      capacity: bulk?.capacity ?? first.truckCapacity,
      count: bulk ? bulk.trip_count : trips.length,
      status: legacy?.status ?? row?.status ?? (open ? "on trip" : "pending"),
      drivers: [
        ...new Set([
          ...trips.map((t) => t.driverName),
          ...(bulk ? [bulk.driver_name] : []),
        ]),
      ].join(", "),
      routes: [
        ...new Set([
          ...trips.map((t) => t.destination),
          ...(bulk?.lines.map((l) => l.destination) ?? []),
        ]),
      ].join(", "),
      loaded: bulk?.loaded ?? trips.reduce((n, t) => n + t.bagsLoaded, 0),
      sold: bulk?.sold ?? trips.reduce((n, t) => n + sold(t), 0),
      returned:
        bulk?.returned ??
        trips.reduce(
          (n, t) =>
            n +
            (t.outcome?.returned ?? t.reconciliation?.goodBagsReturned ?? 0),
          0,
        ),
      damaged:
        bulk?.damaged ??
        trips.reduce(
          (n, t) =>
            n +
            (t.outcome?.damaged ?? t.reconciliation?.damagedBags ?? 0),
          0,
        ),
      missing:
        bulk?.missing ?? trips.reduce((n, t) => n + (t.outcome?.missing || 0), 0),
      gross: bulk
        ? Number(bulk.gross)
        : trips.reduce((n, t) => n + sold(t) * t.sellingPricePerBag, 0),
    };
  }).sort((a, b) => b.date.localeCompare(a.date));
}

function CompactTable({
  headers,
  children,
}: {
  headers: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse whitespace-nowrap text-xs">
        <thead>
          <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
            {headers.map((h) => (
              <th className="py-3 px-2 first:pl-0 last:pr-0" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 [&_td]:px-2 [&_td]:py-3 [&_td:first-child]:pl-0 [&_td:last-child]:pr-0">
          {children}
        </tbody>
      </table>
    </div>
  );
}
