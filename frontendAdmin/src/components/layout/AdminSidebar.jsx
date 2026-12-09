import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import Flaticon from "../common/Flaticon";
import { NAV_ITEMS } from "../../constants/adminNavigation";
import { useTheme } from "../../context/ThemeContext";

const ICONS = {
  dashboard: "apps",
  courses: "book-alt",
  users: "users",
  enrollments: "graduation-cap",
  payments: "credit-card",
  reports: "flag",
  discussions: "comment-alt",
};

function AdminSidebar({
  page,
  onPageChange,
  mobileOpen = false,
  onMobileClose,
  collapsed = false,
  onNavigate,
  onLogoutClick,
  previewUser = null,
}) {
  const navigate = useNavigate();
  const isDark = Boolean(useTheme()?.isDark);

  const user = useMemo(() => {
    if (previewUser) return previewUser;
    try {
      const raw = localStorage.getItem("user");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, [previewUser]);

  const displayName = user?.name || user?.email?.split("@")[0] || "Super Admin";
  const roleLabel = user?.role || "Super Admin";
  const avatarUrl =
    user?.avatar_url ||
    `https://api.dicebear.com/8.x/initials/svg?seed=${encodeURIComponent(displayName)}`;

  const handleNav = (id) => {
    onPageChange?.(id);
    if (onNavigate) {
      onNavigate(id);
    } else {
      navigate(`/${id}`);
    }
    onMobileClose?.();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] lg:hidden"
          onClick={onMobileClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Admin navigation"
        className={`fixed top-0 left-0 z-[70] h-screen flex flex-col border-r transition-all duration-300 ease-out lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        } ${collapsed ? "lg:w-20" : "lg:w-64"} w-72 ${
          isDark
            ? "bg-[#18181b] border-zinc-800 text-zinc-100"
            : "bg-white border-slate-200 text-slate-900"
        }`}
      >
        <div
          className={`h-16 px-4 flex items-center justify-between border-b shrink-0 ${
            isDark ? "border-zinc-800" : "border-slate-200"
          }`}
        >
          {collapsed && (
            <button
              type="button"
              onClick={() => handleNav("dashboard")}
              aria-label="UptoSkills Admin Dashboard"
              className="hidden lg:flex mx-auto items-center justify-center w-9 h-9 rounded-lg"
            >
              <img src="/US.png" alt="UptoSkills" className="h-7 w-7 object-contain rounded-md" />
            </button>
          )}
          <button
            type="button"
            onClick={() => handleNav("dashboard")}
            className={`${collapsed ? "flex lg:hidden" : "flex"} items-center gap-2.5 text-left min-w-0`}
          >
            <img src="/upto.png" alt="UptoSkills" className="h-7 w-auto shrink-0" />
          </button>

          <button
            onClick={onMobileClose}
            aria-label="Close navigation menu"
            className={`lg:hidden w-9 h-9 rounded-lg border flex items-center justify-center transition-colors ${
              isDark
                ? "border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white hover:bg-zinc-800"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
            type="button"
          >
            <Flaticon name="cross" className="text-sm" />
          </button>
        </div>

        <nav
          className={`mt-4 px-3 flex-1 scrollbar-hide ${
            collapsed ? "overflow-y-auto lg:overflow-visible" : "overflow-y-auto"
          }`}
        >
          <div className="space-y-1.5 pb-6">
            {NAV_ITEMS.map(([id, label]) => {
              const iconName = ICONS[id] || "apps";
              const active = page === id;

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleNav(id)}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? label : undefined}
                  className={`group relative w-full flex items-center rounded-lg px-3 py-2.5 text-sm font-medium transition-all ${
                    collapsed ? "gap-3 lg:justify-center lg:gap-0" : "gap-3"
                  } ${
                    active
                      ? isDark
                        ? "bg-blue-600 text-white"
                        : "bg-blue-600 text-white"
                      : isDark
                        ? "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/80"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                  }`}
                >
                  <Flaticon
                    name={iconName}
                    className={`text-base shrink-0 ${
                      active
                        ? "text-white"
                        : isDark
                          ? "text-zinc-400 group-hover:text-zinc-100"
                          : "text-slate-500 group-hover:text-slate-900"
                    }`}
                  />
                  <span className={collapsed ? "truncate lg:hidden" : "truncate"}>{label}</span>

                  {collapsed && (
                    <div
                      className={`hidden lg:block absolute left-full ml-3 px-2.5 py-1.5 text-xs font-semibold rounded-md opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap shadow-lg z-50 border ${
                        isDark
                          ? "bg-zinc-900 text-zinc-100 border-zinc-700"
                          : "bg-slate-900 text-white border-slate-800"
                      }`}
                    >
                      {label}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        <div
          className={`p-3 border-t space-y-2 shrink-0 ${
            isDark ? "border-zinc-800" : "border-slate-200"
          }`}
        >
          <div
            className={`rounded-lg border transition-colors ${
              collapsed
                ? "p-2.5 flex items-center gap-2.5 lg:p-1.5 lg:justify-center lg:gap-0"
                : "p-2.5 flex items-center gap-2.5"
            } ${isDark ? "bg-zinc-900 border-zinc-800" : "bg-slate-50 border-slate-200"}`}
          >
            <img
              src={avatarUrl}
              className={`w-8 h-8 rounded-lg object-cover shrink-0 border ${
                isDark ? "border-zinc-700" : "border-slate-200"
              }`}
              alt={displayName}
            />
            <div
              className={
                collapsed ? "flex-1 min-w-0 text-left lg:hidden" : "flex-1 min-w-0 text-left"
              }
            >
              <p
                className={`text-xs font-semibold truncate uppercase tracking-tight ${
                  isDark ? "text-zinc-100" : "text-slate-900"
                }`}
              >
                {displayName}
              </p>
              <p
                className={`text-[10px] font-medium truncate uppercase tracking-wider ${
                  isDark ? "text-zinc-400" : "text-slate-500"
                }`}
              >
                {roleLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleNav("settings")}
              aria-label="Account settings"
              title="Settings"
              className={`${
                collapsed ? "w-8 h-8 flex lg:hidden" : "w-8 h-8 flex"
              } rounded-lg items-center justify-center transition-colors shrink-0 ${
                isDark
                  ? "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
                  : "text-slate-500 hover:text-slate-900 hover:bg-slate-200/70"
              }`}
            >
              <Flaticon name="settings" className="text-base" />
            </button>
          </div>

          {onLogoutClick && (
            <button
              type="button"
              onClick={onLogoutClick}
              aria-label="Logout"
              title={collapsed ? "Logout" : undefined}
              className={`w-full flex items-center rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                collapsed ? "justify-center gap-2 lg:gap-0" : "justify-center gap-2"
              } ${
                isDark
                  ? "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400"
                  : "border-slate-200 bg-white text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              }`}
            >
              <Flaticon name="exit" className="text-sm shrink-0" />
              <span className={collapsed ? "lg:hidden" : undefined}>Logout</span>
            </button>
          )}
        </div>
      </aside>
    </>
  );
}

export default AdminSidebar;
