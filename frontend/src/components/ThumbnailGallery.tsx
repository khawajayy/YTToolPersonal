import React from "react";
import { ExternalLink, Eye, Flame } from "lucide-react";
import type { VideoAnalytics } from "../types";
import { formatCompactNumber, formatCurrency } from "../utils";

interface ThumbnailGalleryProps {
  videos: VideoAnalytics[];
  onSelectVideo: (video: VideoAnalytics) => void;
}

export const ThumbnailGallery: React.FC<ThumbnailGalleryProps> = ({
  videos,
  onSelectVideo,
}) => {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {videos.map((v) => (
        <div
          key={v.video_id}
          className="group flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/75 transition hover:border-slate-700"
        >
          <div
            className="relative cursor-pointer overflow-hidden bg-slate-950"
            onClick={() => onSelectVideo(v)}
          >
            <img
              src={v.thumbnail_url}
              alt={v.title}
              loading="lazy"
              className="aspect-video w-full object-cover transition duration-300 group-hover:scale-[1.03]"
            />
            <span className="absolute right-2 bottom-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[11px] text-white">
              {v.duration_formatted}
            </span>
            {v.is_outlier && (
              <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-amber-500/90 px-2.5 py-0.5 text-[11px] font-bold text-slate-950 shadow">
                <Flame className="h-3 w-3" /> {v.outlier_score}x Outlier
              </span>
            )}
            {v.is_short && (
              <span className="absolute top-2 right-2 rounded bg-rose-600/90 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                Short
              </span>
            )}
          </div>

          <div className="flex flex-1 flex-col justify-between p-4">
            <div>
              <div className="text-[11px] font-medium text-slate-400">
                {v.channel_title}
              </div>
              <h4
                onClick={() => onSelectVideo(v)}
                className="mt-1 line-clamp-2 cursor-pointer text-sm font-semibold text-slate-100 transition hover:text-rose-400"
              >
                {v.title}
              </h4>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs">
              <div className="flex items-center gap-3 text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Eye className="h-3.5 w-3.5 text-slate-500" />
                  {formatCompactNumber(v.view_count)}
                </span>
                <span className="text-emerald-400">
                  {formatCurrency(v.revenue.adsense_mid, true)}
                </span>
              </div>
              <a
                href={v.thumbnail_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
              >
                HD <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
