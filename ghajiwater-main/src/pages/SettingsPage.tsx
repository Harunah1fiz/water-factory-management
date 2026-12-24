import { Plus, Save, Trash2 } from "lucide-react";
import React, { useEffect, useState } from "react";
import { useFactory } from "../context/FactoryContext";
import { FactorySettings } from "../types";

export const SettingsPage: React.FC = () => {
  const { state, updateSettings, saveTruck } = useFactory();

  const [draft, setDraft] = useState<FactorySettings>(() => ({
    ...state.settings,
    leatherSpecs: state.settings.leatherSpecs.map((s) => ({ ...s })),
    notifications: { ...state.settings.notifications },
  }));

  useEffect(() => {
    setDraft({ ...state.settings, leatherSpecs: state.settings.leatherSpecs.map((s) => ({ ...s })), notifications: { ...state.settings.notifications } });
  }, [state.settings]);

  return (
    <div className="space-y-6 max-w-4xl">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await updateSettings(draft);
        }}
        className="space-y-6"
      >
        {/* 1. General Factory Identity & Regional Config */}
        <section className="data-surface rounded-2xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Factory Identity &amp; Regional Defaults
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Displayed across financial statements, waybills, and local time
              stamps
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                High Fuel Alert Threshold (â‚¦)
              </label>
              <input
                type="number"
                min="10000"
                value={draft.highFuelAlertThreshold}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    highFuelAlertThreshold: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Low-Stock Raw Leather Threshold (kg)
              </label>
              <input
                type="number"
                min="10"
                value={draft.lowStockLeatherKg}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    lowStockLeatherKg: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Low-Stock Finished Bags Buffer
              </label>
              <input
                type="number"
                min="100"
                value={draft.lowStockFinishedBags}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    lowStockFinishedBags: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Low-Stock Packing Bags Buffer</label>
              <input type="number" min="0" value={draft.lowStockPackingBags}
                onChange={(e) => setDraft({ ...draft, lowStockPackingBags: Number(e.target.value) })}
                className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Packing Bags on Hand</label>
              <input type="number" min="0" value={draft.outerPackingBagsStock}
                onChange={(e) => setDraft({ ...draft, outerPackingBagsStock: Number(e.target.value) })}
                className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200" />
            </div>
          </div>
        </section>

        {/* 3. Expected Production Yield by Leather Specification */}
        <section className="data-surface rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Expected Production Yield by Film Specification
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Used to calculate expected sachet bag output per kilogram issued
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  leatherSpecs: [
                    ...draft.leatherSpecs,
                    {
                      id: `spec-${Date.now()}`,
                      name: "New LDPE Film Specification",
                      expectedYieldPerKg: 980,
                      standardRollWeightKg: 25,
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Specification
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            {draft.leatherSpecs.map((spec, idx) => (
              <div
                key={spec.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
              >
                <div className="sm:col-span-4">
                  <input
                    type="text"
                    value={spec.name}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        leatherSpecs: draft.leatherSpecs.map((s, i) =>
                          i === idx ? { ...s, name: e.target.value } : s,
                        ),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div className="sm:col-span-4 flex items-center gap-2">
                  <input
                    type="number"
                    min="200"
                    value={spec.expectedYieldPerKg}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        leatherSpecs: draft.leatherSpecs.map((s, i) =>
                          i === idx
                            ? {
                                ...s,
                                expectedYieldPerKg: Number(e.target.value),
                              }
                            : s,
                        ),
                      })
                    }
                    className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                  />
                  <span className="text-slate-500 whitespace-nowrap">
                    bags / kg
                  </span>
                </div>
                <div className="sm:col-span-3 flex items-center gap-2">
                  <input type="number" min="1" step="0.1" value={spec.standardRollWeightKg}
                    onChange={(e) => setDraft({ ...draft, leatherSpecs: draft.leatherSpecs.map((s, i) => i === idx ? { ...s, standardRollWeightKg: Number(e.target.value) } : s) })}
                    className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200" aria-label={`${spec.name} standard roll weight in kilograms`} />
                  <span className="text-slate-500 whitespace-nowrap">kg / roll</span>
                </div>
                <div className="sm:col-span-1 text-right">
                  {draft.leatherSpecs.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          leatherSpecs: draft.leatherSpecs.filter(
                            (_, i) => i !== idx,
                          ),
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Fleet Truck Capacities & Notification Preferences */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="data-surface rounded-2xl p-5 sm:p-6 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">
              Fleet Carrying Capacities (Bags)
            </h3>
            {state.trucks.map((trk) => (
              <div
                key={trk.id}
                className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 last:border-0"
              >
                <div>
                  <span className="font-mono font-bold text-slate-900">
                    {trk.truckCode}
                  </span>{" "}
                  <span className="text-slate-500">
                    ({trk.registrationNumber})
                  </span>
                </div>
                <input
                  type="number"
                  min="1"
                  disabled={trk.status==="on_trip"}
                  defaultValue={trk.capacityBags}
                  onBlur={(e) => {
                    const nextCap = Number(e.target.value);
                    if (nextCap > 0 && nextCap !== trk.capacityBags) {
                      saveTruck({ ...trk, capacityBags: nextCap });
                    }
                  }}
                  className="w-28 px-2.5 py-1 text-right font-mono rounded-lg border border-slate-200"
                />
              </div>
            ))}
          </div>

          <div className="data-surface rounded-2xl p-5 sm:p-6 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">
              Alert &amp; Notification Preferences
            </h3>
            {(
              [
                {
                  key: "productionVariance",
                  label: "Production yield shortfall alerts",
                },
                {
                  key: "lowStock",
                  label: "Raw & finished low-stock warnings",
                },
                {
                  key: "unreconciledDispatch",
                  label: "Truck trip discrepancy notifications",
                },
                {
                  key: "unusualSpending",
                  label: "Duplicate and unusual spending alerts",
                },
                {
                  key: "customerDebts",
                  label: "Customer credit balance reminders",
                },
              ] as const
            ).map((pref) => (
              <label
                key={pref.key}
                className="flex items-center justify-between py-1 cursor-pointer"
              >
                <span className="text-slate-700">{pref.label}</span>
                <input
                  type="checkbox"
                  checked={draft.notifications[pref.key]}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      notifications: {
                        ...draft.notifications,
                        [pref.key]: e.target.checked,
                      },
                    })
                  }
                  className="w-4 h-4 accent-sky-600"
                />
              </label>
            ))}
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs cursor-pointer"
          >
            <Save className="w-4 h-4" /> Save Factory Settings
          </button>
        </div>
      </form>

</div>
  );
};
