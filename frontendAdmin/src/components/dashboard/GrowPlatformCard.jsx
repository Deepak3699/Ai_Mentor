import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";

function PlatformBarsIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-5 h-5"
      aria-hidden="true"
    >
      <rect
        x="2.5"
        y="10.5"
        width="3.5"
        height="6.5"
        rx="1.2"
        fill="currentColor"
        fillOpacity="0.8"
      />
      <rect x="8.25" y="6.5" width="3.5" height="10.5" rx="1.2" fill="currentColor" />
      <rect x="14" y="3" width="3.5" height="14" rx="1.2" fill="#60a5fa" />
    </svg>
  );
}

function IsometricAnalyticsIllustration() {
  return (
    <div
      className="relative w-56 sm:w-64 h-44 shrink-0 select-none pointer-events-none flex items-center justify-center"
      aria-hidden="true"
    >
      {/* Ambient glow behind illustration */}
      <div className="absolute inset-4 rounded-full bg-blue-500/20 blur-2xl" />

      <svg
        viewBox="0 0 280 210"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 w-full h-full drop-shadow-[0_14px_28px_rgba(15,23,42,0.65)]"
      >
        <defs>
          <linearGradient
            id="gp-screen-bg"
            x1="60"
            y1="35"
            x2="205"
            y2="145"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#1e3a8a" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
          <linearGradient
            id="gp-base-top"
            x1="40"
            y1="128"
            x2="210"
            y2="185"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#334155" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
          <linearGradient id="gp-bar-1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#2563eb" />
          </linearGradient>
          <linearGradient id="gp-bar-2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#60a5fa" />
            <stop offset="100%" stopColor="#3b82f6" />
          </linearGradient>
          <linearGradient id="gp-bar-3" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#818cf8" />
            <stop offset="100%" stopColor="#4f46e5" />
          </linearGradient>
          <linearGradient
            id="gp-arrow"
            x1="120"
            y1="120"
            x2="208"
            y2="28"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#a855f7" />
          </linearGradient>
        </defs>

        {/* Orbital base rings */}
        <ellipse
          cx="140"
          cy="155"
          rx="108"
          ry="34"
          stroke="#3b82f6"
          strokeOpacity="0.22"
          strokeWidth="1.2"
          strokeDasharray="4 4"
        />
        <ellipse
          cx="140"
          cy="155"
          rx="84"
          ry="24"
          stroke="#60a5fa"
          strokeOpacity="0.28"
          strokeWidth="1"
        />

        {/* Floating mini analytics card (top right) */}
        <g transform="translate(208, 18)">
          <rect
            x="0"
            y="0"
            width="46"
            height="40"
            rx="9"
            fill="#0f172a"
            fillOpacity="0.88"
            stroke="#60a5fa"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
          <circle cx="23" cy="18" r="9" stroke="#334155" strokeWidth="3.5" />
          <path
            d="M23 9 A9 9 0 1 1 14.5 21"
            stroke="#38bdf8"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <rect x="11" y="31" width="24" height="3" rx="1.5" fill="#60a5fa" fillOpacity="0.6" />
        </g>

        {/* Isometric Laptop Screen Lid */}
        <path
          d="M112 50 L205 90 L195 144 L102 104 Z"
          fill="#1e293b"
          stroke="#475569"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Inner glowing display */}
        <path
          d="M116 56 L198 92 L190 137 L108 101 Z"
          fill="url(#gp-screen-bg)"
          stroke="#3b82f6"
          strokeOpacity="0.4"
          strokeWidth="1"
        />
        {/* Subtle grid lines on screen */}
        <line
          x1="114"
          y1="78"
          x2="194"
          y2="113"
          stroke="#60a5fa"
          strokeOpacity="0.18"
          strokeWidth="1"
        />
        <line
          x1="111"
          y1="90"
          x2="192"
          y2="125"
          stroke="#60a5fa"
          strokeOpacity="0.18"
          strokeWidth="1"
        />

        {/* Isometric Laptop Base / Keyboard Deck */}
        <path
          d="M102 104 L195 144 L132 180 L40 138 Z"
          fill="url(#gp-base-top)"
          stroke="#64748b"
          strokeOpacity="0.6"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Front thickness edge of laptop base */}
        <path
          d="M40 138 L132 180 L132 187 L40 144 Z"
          fill="#0f172a"
          stroke="#334155"
          strokeWidth="1"
        />
        <path
          d="M132 180 L195 144 L195 150 L132 187 Z"
          fill="#1e293b"
          stroke="#334155"
          strokeWidth="1"
        />
        {/* Keyboard & trackpad hint */}
        <path d="M96 116 L166 147 L138 163 L68 132 Z" fill="#0f172a" fillOpacity="0.55" />
        <path d="M84 146 L104 155 L94 161 L74 152 Z" fill="#475569" fillOpacity="0.65" />

        {/* Rising 3D Bar Chart Columns */}
        <g>
          {/* Bar 1 */}
          <rect x="118" y="96" width="14" height="32" rx="3" fill="url(#gp-bar-1)" />
          {/* Bar 2 */}
          <rect x="137" y="80" width="14" height="48" rx="3" fill="url(#gp-bar-2)" />
          {/* Bar 3 */}
          <rect x="156" y="62" width="14" height="66" rx="3" fill="url(#gp-bar-2)" />
          {/* Bar 4 (tallest glowing column) */}
          <rect x="175" y="42" width="14" height="86" rx="3" fill="url(#gp-bar-3)" />
        </g>

        {/* Upward Growth Arrow */}
        <path
          d="M110 112 C136 96, 162 68, 196 30"
          stroke="url(#gp-arrow)"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M185 31 L198 28 L195 41"
          stroke="#a855f7"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Ambient particles */}
        <circle cx="58" cy="96" r="2.5" fill="#38bdf8" fillOpacity="0.7" />
        <circle cx="80" cy="64" r="2" fill="#818cf8" fillOpacity="0.65" />
        <circle cx="236" cy="128" r="2.5" fill="#60a5fa" fillOpacity="0.6" />
        <circle cx="218" cy="156" r="1.8" fill="#38bdf8" fillOpacity="0.5" />
      </svg>
    </div>
  );
}

function GrowPlatformCard({ reportsTo = "/reports" }) {
  const navigate = useNavigate();

  return (
    <section
      aria-label="Grow Your Platform"
      className="h-full relative overflow-hidden rounded-2xl border border-blue-500/25 bg-[#07142c] bg-[radial-gradient(ellipse_at_top_right,_rgba(37,99,235,0.35),_transparent_58%),radial-gradient(ellipse_at_bottom_left,_rgba(30,64,175,0.28),_transparent_60%)] p-6 sm:p-7 shadow-lg flex flex-col md:flex-row items-center justify-between gap-6"
    >
      {/* Subtle decorative glow accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-16 w-52 h-52 rounded-full bg-blue-500/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 -left-16 w-48 h-48 rounded-full bg-indigo-600/20 blur-3xl"
      />

      {/* Left Content */}
      <div className="relative z-10 flex-1 min-w-0 space-y-4 text-left w-full">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-400/30 text-blue-400 shadow-[0_0_20px_rgba(59,130,246,0.25)] shrink-0">
            <PlatformBarsIcon />
          </span>
          <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Grow Your <span className="text-blue-400">Platform</span>
          </h3>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed max-w-md">
          Monitor performance, manage users, and unlock more growth opportunities.
        </p>

        <div className="pt-1">
          <button
            type="button"
            onClick={() => navigate(reportsTo)}
            className="inline-flex items-center gap-2 rounded-full bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 text-xs font-semibold shadow-lg shadow-blue-600/30 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
          >
            <span>View Detailed Reports</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Right Illustration */}
      <div className="relative z-10 flex items-center justify-center">
        <IsometricAnalyticsIllustration />
      </div>
    </section>
  );
}

export default GrowPlatformCard;
