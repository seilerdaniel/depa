'use client';

import { ALERT_STYLES, type RadarAlert } from './homeUi';

export function HomeAlertsRadar({ alerts }: { alerts: RadarAlert[] }) {
  return (
    <section aria-label="Radar de alertas" className="mb-4 space-y-2">
      <h3 className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
        Radar contextual
      </h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {alerts.map((alert) => {
          const st = ALERT_STYLES[alert.tone];
          return (
            <div
              key={alert.id}
              className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${st.box}`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[0.6rem] font-bold uppercase ${st.badge}`}
                  >
                    Aviso
                  </span>
                  <p className="truncate text-xs font-bold text-ink">{alert.title}</p>
                </div>
                <p className="mt-0.5 truncate text-[0.7rem] text-muted">{alert.detail}</p>
              </div>
              <button
                type="button"
                onClick={alert.onAction}
                className={`shrink-0 cursor-pointer rounded-xl border px-3 py-1.5 text-[0.7rem] font-bold transition-colors ${st.btn}`}
              >
                {alert.actionLabel}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
