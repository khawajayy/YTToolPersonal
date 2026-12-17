import React from "react";
import {
  CalendarClock,
  DollarSign,
  ExternalLink,
  Flame,
  TrendingUp,
  Users,
  Video,
} from "lucide-react";
import type { ChannelSummary } from "../types";
import { formatCompactNumber, formatCurrency } from "../utils";

interface ChannelComparisonViewProps {
  channels: ChannelSummary[];
}

export const ChannelComparisonView: React.FC<ChannelComparisonViewProps> = ({
  channels,
}) => {
  if (channels.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
        No channels to display.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Channel Cards Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {channels.map((ch) => {
          const m = ch.monetization;
          const totalVids = Math.max(ch.videos_analyzed, 1);
          const longPct = Math.round((ch.long_form_count / totalVids) * 100);
          const shortsPct = 100 - longPct;

          return (
            <div
              key={ch.channel_key}
              className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/75 p-5 shadow-lg shadow-black/20"
            >
              {/* Header */}
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {ch.avatar_url ? (
                      <img
                        src={ch.avatar_url}
                        alt={ch.channel_title}
                        className="h-12 w-12 rounded-full border border-slate-700 object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-700 bg-gradient-to-br from-rose-500/20 to-indigo-500/20 text-lg font-bold text-rose-300">
                        {ch.channel_title.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-white">
                          {ch.channel_title}
                        </h3>
                        {ch.channel_url && (
                          <a
                            href={ch.channel_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-slate-400 transition hover:text-rose-400"
                            title="Open Channel on YouTube"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-slate-500" />
                          {ch.subscriber_count !== null
                            ? `${formatCompactNumber(ch.subscriber_count)} subs`
                            : "Subs hidden"}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Video className="h-3.5 w-3.5 text-slate-500" />
                          {ch.videos_analyzed} analyzed ({ch.long_form_count} long,{" "}
                          {ch.shorts_count} shorts)
                        </span>
                      </div>
                    </div>
                  </div>

                  {ch.outlier_count > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300">
                      <Flame className="h-3.5 w-3.5" />
                      {ch.outlier_count} Outlier{ch.outlier_count > 1 ? "s" : ""}
                    </span>
                  )}
                </div>

                {/* Core Performance Metrics */}
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-xl border border-slate-800/80 bg-slate-950/70 p-3">
                    <div className="text-[11px] text-slate-400">Avg / Median Views</div>
                    <div className="mt-1 text-sm font-semibold text-white">
                      {formatCompactNumber(ch.avg_views)}
                      <span className="ml-1 text-xs font-normal text-slate-400">
                        / {formatCompactNumber(ch.median_views)}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-slate-950/70 p-3">
                    <div className="text-[11px] text-slate-400">Engagement Rate</div>
                    <div className="mt-1 text-sm font-semibold text-emerald-400">
                      {ch.avg_engagement_rate.toFixed(2)}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-slate-950/70 p-3">
                    <div className="text-[11px] text-slate-400">Views / Sub Ratio</div>
                    <div className="mt-1 text-sm font-semibold text-sky-400">
                      {ch.avg_views_to_sub_ratio !== null
                        ? `${ch.avg_views_to_sub_ratio.toFixed(2)}x`
                        : "—"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-slate-950/70 p-3">
                    <div className="flex items-center gap-1 text-[11px] text-slate-400">
                      <CalendarClock className="h-3 w-3" /> Cadence
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-100">
                      {ch.uploads_per_week > 0
                        ? `${ch.uploads_per_week.toFixed(1)}/wk`
                        : "—"}
                    </div>
                  </div>
                </div>

                {/* Monetization Panel */}
                <div className="mt-4 rounded-xl border border-emerald-500/20 bg-gradient-to-br from-emerald-950/35 to-slate-950/80 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                      <DollarSign className="h-4 w-4" />
                      Estimated Monetization Potential
                    </div>
                    <span className="text-[11px] text-slate-400">
                      Est. {formatCompactNumber(m.estimated_monthly_views)} views/mo · RPM $
                      {m.long_rpm_min}–${m.long_rpm_max}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <div className="text-[11px] text-slate-400">Monthly AdSense</div>
                      <div className="mt-0.5 text-sm font-bold text-white">
                        {formatCurrency(m.monthly_adsense_min, true)} –{" "}
                        {formatCurrency(m.monthly_adsense_max, true)}
                        <span className="text-xs font-normal text-slate-400">/mo</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Mid: {formatCurrency(m.monthly_adsense_mid, true)}/mo
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-slate-400">Monthly Sponsors</div>
                      <div className="mt-0.5 text-sm font-bold text-amber-300">
                        {formatCurrency(m.monthly_sponsor_min, true)} –{" "}
                        {formatCurrency(m.monthly_sponsor_max, true)}
                        <span className="text-xs font-normal text-slate-400">/mo</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Mid: {formatCurrency(m.monthly_sponsor_mid, true)}/mo
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-slate-400">Total Monthly Potential</div>
                      <div className="mt-0.5 text-sm font-bold text-emerald-400">
                        {formatCurrency(m.monthly_total_min, true)} –{" "}
                        {formatCurrency(m.monthly_total_max, true)}
                        <span className="text-xs font-normal text-slate-400">/mo</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Annual AdSense: {formatCurrency(m.annual_adsense_min, true)} –{" "}
                        {formatCurrency(m.annual_adsense_max, true)}
                      </div>
                    </div>
                  </div>

                  {/* Format split bar */}
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[11px] text-slate-400">
                      <span>Long-form ({longPct}% vids · {m.long_form_revenue_share_pct}% rev)</span>
                      <span>Shorts ({shortsPct}% vids · {m.shorts_revenue_share_pct}% rev)</span>
                    </div>
                    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="bg-emerald-500"
                        style={{ width: `${m.long_form_revenue_share_pct}%` }}
                      />
                      <div
                        className="bg-rose-500"
                        style={{ width: `${m.shorts_revenue_share_pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Top Tags */}
              {ch.top_tags.length > 0 && (
                <div className="mt-4">
                  <div className="mb-1.5 text-[11px] font-medium text-slate-400">
                    Top Channel Tags
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ch.top_tags.slice(0, 10).map((t) => (
                      <span
                        key={t.term}
                        className="rounded-md border border-slate-800 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-300"
                      >
                        #{t.term} <span className="text-slate-500">({t.count})</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Multi-Channel Comparison Table when 2+ channels */}
      {channels.length >= 2 && (
        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/75">
          <div className="flex items-center gap-2 border-b border-slate-800 px-5 py-3.5">
            <TrendingUp className="h-4 w-4 text-rose-400" />
            <h3 className="text-sm font-semibold text-white">
              Side-by-Side Channel Benchmark
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Channel</th>
                  <th className="px-4 py-3 font-medium">Subs</th>
                  <th className="px-4 py-3 font-medium">Avg Views</th>
                  <th className="px-4 py-3 font-medium">Median Views</th>
                  <th className="px-4 py-3 font-medium">Engagement</th>
                  <th className="px-4 py-3 font-medium">Cadence</th>
                  <th className="px-4 py-3 font-medium">Est. Monthly AdSense</th>
                  <th className="px-4 py-3 font-medium">Est. Monthly Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {channels.map((ch) => (
                  <tr key={ch.channel_key} className="hover:bg-slate-800/35">
                    <td className="px-4 py-3 font-medium text-white">
                      {ch.channel_title}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {formatCompactNumber(ch.subscriber_count)}
                    </td>
                    <td className="px-4 py-3 text-slate-200">
                      {formatCompactNumber(ch.avg_views)}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {formatCompactNumber(ch.median_views)}
                    </td>
                    <td className="px-4 py-3 text-emerald-400">
                      {ch.avg_engagement_rate.toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {ch.uploads_per_week > 0 ? `${ch.uploads_per_week.toFixed(1)}/wk` : "—"}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-100">
                      {formatCurrency(ch.monetization.monthly_adsense_min, true)} –{" "}
                      {formatCurrency(ch.monetization.monthly_adsense_max, true)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-emerald-400">
                      {formatCurrency(ch.monetization.monthly_total_min, true)} –{" "}
                      {formatCurrency(ch.monetization.monthly_total_max, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
