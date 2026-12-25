'use client';

import { ACCENT_THEMES } from '../homeCardTheme';
import { Icon } from '../Icon';
import {
  CardIcon,
  FlowCompareBar,
  HoverPreviewBanner,
  ProgressBar,
  SoonBadge,
  TONE,
  cardClasses,
  resolveAccentKey,
  type HomeModuleView,
} from './homeUi';

export function LargeModuleCard({ module }: { module: HomeModuleView }) {
  const safeColor = resolveAccentKey(module.config?.color);
  const accent = ACCENT_THEMES[safeColor];
  const { kpi } = module;

  return (
    <button
      type="button"
      onClick={module.onOpen}
      className={`group relative flex w-full cursor-pointer flex-col items-start overflow-hidden rounded-[2rem] p-8 text-left transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${cardClasses(
        module.config,
      )}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full opacity-40 blur-3xl transition-opacity duration-500 group-hover:opacity-70 ${
          accent?.glow ?? ''
        }`}
      />

      <CardIcon config={module.config} large />

      <span className="mb-7 mt-6">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-2xl font-bold text-ink">{module.title}</span>
          {module.status === 'soon' && <SoonBadge />}
        </span>
        <span className="mt-1 block text-sm text-muted">{module.description}</span>
      </span>

      {kpi ? (
        <span className="mt-auto block w-full border-t border-line pt-5">
          <span className="flex items-end justify-between gap-3">
            <span className="min-w-0">
              <span className="mb-1 block text-[0.7rem] font-bold uppercase tracking-wider text-muted">
                {kpi.label}
              </span>
              <span
                className={`block text-3xl font-bold tabular-nums tracking-tight ${
                  kpi.danger ? 'text-danger' : 'text-ink'
                }`}
              >
                {kpi.value}
              </span>
            </span>
            {kpi.secondary.length > 0 && (
              <span className="shrink-0 space-y-1 text-right">
                {kpi.secondary.map((item) => (
                  <span key={item.label} className="block leading-snug">
                    <span className="block text-[0.62rem] font-semibold uppercase tracking-wide text-muted">
                      {item.label}
                    </span>
                    <span
                      className={`block text-xs font-bold tabular-nums ${
                        item.tone ? TONE[item.tone] : 'text-ink'
                      }`}
                    >
                      {item.value}
                    </span>
                  </span>
                ))}
              </span>
            )}
          </span>
          {kpi.micro && (
            <span className="mt-3 flex items-center justify-between gap-2 text-[0.68rem]">
              <span className="font-semibold text-muted">{kpi.micro.label}</span>
              <span
                className={`font-bold tabular-nums ${
                  kpi.micro.tone ? TONE[kpi.micro.tone] : 'text-ink'
                }`}
              >
                {kpi.micro.value}
              </span>
            </span>
          )}
          {kpi.flow && <FlowCompareBar flow={kpi.flow} />}
          {!kpi.flow && kpi.progress && (
            <>
              <ProgressBar ratio={kpi.progress.ratio} tone={kpi.progress.tone} />
              {kpi.progress.label && (
                <span className="mt-1 block text-[0.65rem] font-semibold text-muted">
                  {kpi.progress.label}
                </span>
              )}
            </>
          )}
          <HoverPreviewBanner preview={kpi.hoverPreview} />
        </span>
      ) : (
        <span className="mt-auto block w-full border-t border-line pt-5 text-xs font-semibold text-muted">
          Disponible en próximas etapas
        </span>
      )}
    </button>
  );
}

export function CompactModuleCard({
  module,
  featured = false,
}: {
  module: HomeModuleView;
  featured?: boolean;
}) {
  const { kpi } = module;

  return (
    <button
      type="button"
      onClick={module.onOpen}
      className={`group flex w-full cursor-pointer flex-col gap-3 rounded-2xl text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg ${
        featured ? 'p-5 sm:p-6' : 'p-5'
      } ${cardClasses(module.config)}`}
    >
      <span className="flex w-full items-center gap-3">
        <CardIcon config={module.config} large={featured} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span
              className={`truncate font-bold text-ink ${
                featured ? 'text-base sm:text-lg' : 'text-base'
              }`}
            >
              {module.title}
            </span>
            {module.status === 'soon' && <SoonBadge />}
          </span>
        </span>
        <Icon
          name="chevron"
          size={14}
          className="-rotate-90 shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
        />
      </span>

      <span className="block w-full border-t border-line pt-3">
        {kpi ? (
          <>
            <span className="flex items-center justify-between gap-2">
              <span className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
                {kpi.label}
              </span>
              <span
                className={`font-bold tabular-nums ${
                  featured ? 'text-lg' : 'text-base'
                } ${kpi.danger ? 'text-danger' : 'text-ink'}`}
              >
                {kpi.value}
              </span>
            </span>
            {kpi.secondary[0] && (
              <span className="mt-1 flex items-center justify-between gap-2 text-[0.68rem] text-muted">
                <span>{kpi.secondary[0].label}</span>
                <span className="font-semibold text-ink tabular-nums">
                  {kpi.secondary[0].value}
                </span>
              </span>
            )}
            {kpi.micro && (
              <span className="mt-1 flex items-center justify-between gap-2 text-[0.66rem]">
                <span className="text-muted">{kpi.micro.label}</span>
                <span
                  className={`font-bold tabular-nums ${
                    kpi.micro.tone ? TONE[kpi.micro.tone] : 'text-ink'
                  }`}
                >
                  {kpi.micro.value}
                </span>
              </span>
            )}
            {kpi.progress && (
              <span className="mt-1 block">
                <ProgressBar ratio={kpi.progress.ratio} tone={kpi.progress.tone} />
              </span>
            )}
            <HoverPreviewBanner preview={kpi.hoverPreview} />
          </>
        ) : (
          <span className="text-[0.7rem] font-semibold text-muted">
            Disponible en próximas etapas
          </span>
        )}
      </span>
    </button>
  );
}

export function ListModuleCard({
  module,
  featured = false,
}: {
  module: HomeModuleView;
  featured?: boolean;
}) {
  const { kpi } = module;

  return (
    <button
      type="button"
      onClick={module.onOpen}
      className={`group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl px-4 text-left transition-colors hover:bg-surface-2 ${
        featured ? 'py-4' : 'py-3.5'
      } ${cardClasses(module.config)}`}
    >
      <CardIcon config={module.config} />

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-ink">{module.title}</span>
          {module.status === 'soon' && <SoonBadge />}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted">
          {[
            module.description,
            kpi?.secondary[0] ? `${kpi.secondary[0].label}: ${kpi.secondary[0].value}` : null,
            kpi?.micro ? `${kpi.micro.label}: ${kpi.micro.value}` : null,
            kpi?.progress?.label ?? null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
        {kpi?.hoverPreview && (
          <span className="mt-1 hidden truncate text-[0.66rem] font-medium text-accent-ink opacity-0 transition-opacity duration-200 group-hover:block group-hover:opacity-100 group-focus-visible:block group-focus-visible:opacity-100">
            {kpi.hoverPreview.label}: {kpi.hoverPreview.value}
          </span>
        )}
      </span>

      {kpi && (
        <span
          className={`shrink-0 text-sm font-bold tabular-nums ${
            kpi.danger ? 'text-danger' : 'text-ink'
          }`}
        >
          {kpi.value}
        </span>
      )}

      <Icon
        name="chevron"
        size={16}
        className="-rotate-90 shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
      />
    </button>
  );
}
