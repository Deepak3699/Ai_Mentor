
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  BookOpen,
  ChevronRight,
  CreditCard,
  GraduationCap,
  LayoutDashboard,
  MessageSquare,
  Settings,
  Users,
  Flag,
  X,
  LogOut,
} from "lucide-react";
import { NAV_ITEMS } from "../../constants/adminNavigation";

const ICONS = {
  dashboard: LayoutDashboard,
  courses: BookOpen,
  users: Users,
  enrollments: GraduationCap,
  payments: CreditCard,
  reports: Flag,
  discussions: MessageSquare,
};

function AdminSidebar({
  page,
  onPageChange,
  mobileOpen = false,
  onMobileClose,
  collapsed = false,
  onToggleCollapsed,
}) {
  const navigate = useNavigate();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Keep mobile drawer expanded even when desktop sidebar is collapsed.
  const isCompact = collapsed && !mobileOpen;

  const confirmLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setShowLogoutConfirm(false);
    navigate("/login", { replace: true });
  };

  const openSettings = () => {
    onPageChange("settings");
    navigate("/settings");
    onMobileClose?.();
  };

  return (
    <>
      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-md lg:hidden"
          onClick={onMobileClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`
          fixed top-0 left-0 z-[70] h-screen flex flex-col
          bg-[#0F172A] dark:bg-[#0B1120]
          border-r border-slate-800/80
          transition-all duration-300 ease-out
          lg:translate-x-0
          ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
          ${isCompact ? "lg:w-24" : "lg:w-80"} w-80
        `}
      >
        {/* Collapse Toggle */}
        <button
          onClick={onToggleCollapsed}
          className="hidden lg:flex absolute -right-5 top-8 w-10 h-10
            bg-slate-900 border border-slate-800 rounded-xl
            items-center justify-center hover:bg-blue-500/20
            hover:border-blue-500/30 hover:text-blue-400
            transition-all shadow-xl z-[80]"
          type="button"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <ChevronRight
            className={`w-5 h-5 transition-transform duration-300 ${
              collapsed ? "rotate-180" : ""
            }`}
            strokeWidth={2.5}
          />
        </button>

        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-center border-b border-slate-800/50 shrink-0">
          <Link
            to="/dashboard"
            onClick={() => {
              onPageChange("dashboard");
              onMobileClose?.();
            }}
            className="flex items-center justify-center gap-3"
          >
            <img
              src="/upto.png"
              alt="UptoSkills"
              className="h-9 w-auto"
            />
            {!isCompact && (
              <span className="text-xl font-bold text-white">
                UPTOSKILLS
              </span>
            )}
          </Link>

          <button
            onClick={onMobileClose}
            className="lg:hidden ml-auto w-9 h-9 rounded-xl border
              border-slate-700 bg-slate-900/60 hover:bg-slate-800
              transition-colors"
            type="button"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4 mx-auto text-slate-300" />
          </button>
        </div>

        {/* Navigation */}
        <nav
          className={`mt-4 px-3 flex-1 scrollbar-hide ${
            isCompact ? "overflow-visible" : "overflow-y-auto"
          }`}
        >
          <div className="space-y-1.5 pb-6">
            {NAV_ITEMS.map(([id, label]) => {
              const Icon = ICONS[id] || LayoutDashboard;
              const active = page === id;

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onPageChange(id);
                    navigate(`/${id}`);
                    onMobileClose?.();
                  }}
                  className={`
                    group relative w-full flex items-center gap-3
                    px-3 py-2.5 rounded-xl text-sm font-medium
                    transition-all duration-200
                    ${isCompact ? "justify-center" : "justify-start"}
                    ${
                      active
                        ? "bg-gradient-to-r from-blue-600/35 via-blue-600/15 to-transparent text-white"
                        : "text-slate-300 hover:text-white hover:bg-slate-800/50"
                    }
                  `}
                  aria-current={active ? "page" : undefined}
                  title={isCompact ? label : undefined}
                >
                  {/* Active Indicator */}
                  {active && (
                    <div
                      className="absolute left-0 top-1/2 -translate-y-1/2
                        w-1 h-8 bg-blue-500 rounded-r-full
                        shadow-[0_0_12px_#3b82f6]"
                      aria-hidden="true"
                    />
                  )}

                  {/* Icon Badge */}
                  <div
                    className={`
                      flex-shrink-0 w-9 h-9 rounded-lg
                      flex items-center justify-center
                      transition-colors duration-200
                      ${
                        active
                          ? "bg-white/10"
                          : "bg-slate-800/50 group-hover:bg-slate-700/70"
                      }
                    `}
                  >
                    <Icon
                      className={`w-5 h-5 ${
                        active ? "text-white" : "text-slate-400"
                      }`}
                      strokeWidth={2}
                    />
                  </div>

                  {/* Navigation Label */}
                  {!isCompact && (
                    <span className="truncate">{label}</span>
                  )}

                  {/* Collapsed Tooltip */}
                  {isCompact && (
                    <div
                      className="absolute left-full ml-3 px-3 py-1.5
                        bg-slate-900 border border-slate-800 rounded-lg
                        shadow-xl text-white text-sm font-medium
                        whitespace-nowrap opacity-0 group-hover:opacity-100
                        pointer-events-none transition-all z-50"
                    >
                      {label}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Footer */}
        <div className="p-3 border-t border-slate-800/50 space-y-3 shrink-0">

          {/* Super Admin Profile Card */}
          <div
            className={`flex items-center gap-3 p-3 bg-slate-900/60
              rounded-xl border border-slate-800/50
              ${isCompact ? "flex-col" : ""}`}
          >
            <div className="w-10 h-10 rounded-full bg-orange-500
              flex items-center justify-center text-white
              font-bold text-sm flex-shrink-0">
              SA
            </div>

            {!isCompact && (
              <div className="flex-1 min-w-0 text-left">
                <p className="text-sm font-semibold text-white truncate">
                  SUPER ADMIN
                </p>
                <p className="text-xs text-slate-400 truncate">
                  Administrator
                </p>
              </div>
            )}

            <button
              onClick={openSettings}
              type="button"
              className="p-2 text-slate-400 hover:text-white
                rounded-lg hover:bg-slate-800/50 transition-colors"
              aria-label="Settings"
              title="Settings"
            >
              <Settings className="w-4 h-4" strokeWidth={2.5} />
            </button>
          </div>

          {/* Dedicated Logout Button */}
          <button
            onClick={() => setShowLogoutConfirm(true)}
            type="button"
            className={`
              w-full flex items-center gap-2
              ${isCompact ? "justify-center p-2.5" : "justify-center px-4 py-2.5"}
              rounded-xl border border-slate-800
              bg-slate-900/60
              hover:bg-red-500/10 hover:border-red-500/30
              text-slate-300 hover:text-red-400
              font-medium text-sm transition-all duration-200
            `}
            aria-label="Logout"
            title="Logout"
          >
            <LogOut className="w-5 h-5" strokeWidth={2.5} />
            {!isCompact && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
        <div
          className="fixed inset-0 z-[200] flex items-center
            justify-center bg-black/60 backdrop-blur-sm px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-title"
        >
          <div className="bg-card border border-border/50
            rounded-3xl shadow-2xl p-8 w-full max-w-sm text-center">

            <LogOut className="w-10 h-10 text-red-500 mx-auto mb-4" />

            <h3
              id="logout-title"
              className="text-sm font-bold text-main mb-2"
            >
              Logout
            </h3>

            <p className="text-xs text-muted mb-6">
              Are you sure you want to logout?
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => setShowLogoutConfirm(false)}
                type="button"
                className="flex-1 py-3 rounded-xl text-sm font-medium
                  border border-border hover:bg-canvas-alt transition-all"
              >
                Cancel
              </button>

              <button
                onClick={confirmLogout}
                type="button"
                className="flex-1 py-3 rounded-xl text-sm font-medium
                  bg-red-500 text-white hover:bg-red-600 transition-all"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default AdminSidebar;
