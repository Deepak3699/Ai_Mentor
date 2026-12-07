import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Flaticon from "../components/common/Flaticon";
import Themetoggle from "../components/common/ThemeToggle";
import { NAV_ITEMS } from "../constants/adminNavigation";
import { useTheme } from "../context/ThemeContext";
import { callApi } from "../utils/api";

const EXTRA_SEARCH_ITEMS = [
  ["profile", "Profile Settings"],
  ["settings", "Account & Password Settings"],
];

const Header = ({
  title,
  onMenuClick,
  collapsed = false,
  onToggleCollapsed,
  searchQuery = "",
  onSearchChange,
  onNavigate,
  notificationsOverride = null,
  previewUser = null,
  logoutOpen = false,
  onOpenLogout,
  onCloseLogout,
  onPreviewLogout,
}) => {
  const navigate = useNavigate();
  const isDark = Boolean(useTheme()?.isDark);
  const isPreviewMode = Array.isArray(notificationsOverride);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [internalLogoutConfirm, setInternalLogoutConfirm] = useState(false);
  const [notifications, setNotifications] = useState(() => notificationsOverride || []);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState("");
  const [internalSearchQuery, setInternalSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);

  const dropdownRef = useRef(null);
  const notificationRef = useRef(null);
  const searchRef = useRef(null);
  const searchInputRef = useRef(null);

  const showLogoutConfirm = logoutOpen || internalLogoutConfirm;
  const openLogoutModal = () => {
    setDropdownOpen(false);
    if (onOpenLogout) {
      onOpenLogout();
    } else {
      setInternalLogoutConfirm(true);
    }
  };
  const closeLogoutModal = () => {
    setInternalLogoutConfirm(false);
    onCloseLogout?.();
  };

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
  const avatarUrl =
    user?.avatar_url ||
    `https://api.dicebear.com/8.x/initials/svg?seed=${encodeURIComponent(displayName)}`;
  const unreadCount = notifications.filter((item) => item.unread).length;
  const effectiveSearchQuery =
    typeof onSearchChange === "function" ? searchQuery : internalSearchQuery;

  const searchResults = useMemo(() => {
    const query = effectiveSearchQuery.trim().toLowerCase();
    const allItems = [...NAV_ITEMS, ...EXTRA_SEARCH_ITEMS].map(([id, label]) => ({
      id,
      label,
    }));
    if (!query) return allItems.slice(0, 5);
    return allItems.filter(
      (item) => item.label.toLowerCase().includes(query) || item.id.toLowerCase().includes(query),
    );
  }, [effectiveSearchQuery]);

  const navigateToPage = (id) => {
    if (onNavigate) {
      onNavigate(id);
    } else {
      navigate(`/${id}`);
    }
    setDropdownOpen(false);
    setSearchFocused(false);
  };

  const formatRelativeTime = (isoDate) => {
    if (!isoDate) return "just now";
    const now = Date.now();
    const created = new Date(isoDate).getTime();
    const diffMs = Math.max(0, now - created);
    const minute = 60 * 1000;
    const hour = 60 * minute;
    const day = 24 * hour;

    if (diffMs < hour) {
      const mins = Math.max(1, Math.floor(diffMs / minute));
      return `${mins}m ago`;
    }
    if (diffMs < day) {
      const hrs = Math.floor(diffMs / hour);
      return `${hrs}h ago`;
    }
    const days = Math.floor(diffMs / day);
    return `${days}d ago`;
  };

  const fetchNotifications = useCallback(async () => {
    if (isPreviewMode) return;
    try {
      setNotifLoading(true);
      const response = await callApi("/admin/notifications");
      const list = Array.isArray(response?.data) ? response.data : [];
      setNotifications(list);
      setNotifError("");
    } catch (error) {
      setNotifError(error.message || "Unable to load notifications");
    } finally {
      setNotifLoading(false);
    }
  }, [isPreviewMode]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
      if (notificationRef.current && !notificationRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setSearchFocused(false);
      }
    };
    const handleKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
      } else if (event.key === "Escape") {
        setDropdownOpen(false);
        setNotifOpen(false);
        setSearchFocused(false);
        searchInputRef.current?.blur();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (isPreviewMode) {
      setNotifications(notificationsOverride);
      return undefined;
    }
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 60000);
    return () => clearInterval(timer);
  }, [isPreviewMode, notificationsOverride, fetchNotifications]);

  const markAllRead = async () => {
    if (isPreviewMode) {
      setNotifications((prev) => prev.map((item) => ({ ...item, unread: false })));
      return;
    }
    try {
      await callApi("/admin/notifications/mark-all-read", { method: "PATCH" });
      setNotifications((prev) => prev.map((item) => ({ ...item, unread: false })));
    } catch (error) {
      setNotifError(error.message || "Unable to mark notifications as read");
    }
  };

  const clearAll = async () => {
    if (isPreviewMode) {
      setNotifications([]);
      return;
    }
    try {
      await callApi("/admin/notifications/clear", { method: "DELETE" });
      setNotifications([]);
    } catch (error) {
      setNotifError(error.message || "Unable to clear notifications");
    }
  };

  const handleNotificationClick = async (notification) => {
    if (!isPreviewMode) {
      try {
        if (notification.unread) {
          await callApi(`/admin/notifications/${notification.id}/read`, { method: "PATCH" });
        }
      } catch (error) {
        setNotifError(error.message || "Unable to update notification");
      }
    }

    setNotifications((prev) =>
      prev.map((item) => (item.id === notification.id ? { ...item, unread: false } : item)),
    );
    setNotifOpen(false);
  };

  const confirmLogout = () => {
    if (onPreviewLogout) {
      closeLogoutModal();
      onPreviewLogout();
      return;
    }
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    closeLogoutModal();
    navigate("/login", { replace: true });
  };

  const controlSurface = isDark
    ? "border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white hover:bg-zinc-800"
    : "border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100";

  const popoverSurface = isDark
    ? "bg-[#1f1f23] border-zinc-800 text-zinc-100 shadow-xl shadow-black/40"
    : "bg-white border-slate-200 text-slate-900 shadow-xl shadow-slate-900/10";

  return (
    <>
      <header
        className={`h-16 border-b px-4 md:px-6 sticky top-0 z-50 backdrop-blur-md transition-colors ${
          isDark
            ? "bg-[#18181b]/95 border-zinc-800 text-zinc-100"
            : "bg-white/95 border-slate-200 text-slate-900"
        }`}
      >
        <div className="h-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className={`lg:hidden w-9 h-9 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${controlSurface}`}
              onClick={onMenuClick}
              type="button"
              aria-label="Open navigation menu"
            >
              <Flaticon name="menu-burger" className="text-base" />
            </button>

            {onToggleCollapsed && (
              <button
                className={`hidden lg:inline-flex w-9 h-9 rounded-lg border items-center justify-center transition-colors shrink-0 ${controlSurface}`}
                onClick={onToggleCollapsed}
                type="button"
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                <Flaticon name={collapsed ? "sidebar-flip" : "sidebar"} className="text-base" />
              </button>
            )}

            <h1 className="text-base sm:text-lg font-bold tracking-tight truncate lg:hidden">
              {title}
            </h1>
          </div>

          <div className="flex-1 max-w-md hidden sm:block relative" ref={searchRef}>
            <div className="relative group">
              <Flaticon
                name="search"
                className={`text-sm absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors ${
                  isDark
                    ? "text-zinc-400 group-focus-within:text-zinc-200"
                    : "text-slate-400 group-focus-within:text-slate-700"
                }`}
              />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search users, courses, or anything..."
                value={effectiveSearchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(event) => {
                  const value = event.target.value;
                  setSearchFocused(true);
                  if (typeof onSearchChange === "function") {
                    onSearchChange(value);
                    return;
                  }
                  setInternalSearchQuery(value);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && searchResults.length > 0) {
                    event.preventDefault();
                    navigateToPage(searchResults[0].id);
                  }
                }}
                className={`w-full pl-10 pr-16 py-2 rounded-full border text-xs sm:text-sm outline-none transition-colors ${
                  isDark
                    ? "bg-zinc-900 border-zinc-800 text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600"
                    : "bg-slate-100/80 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white"
                }`}
              />
              <kbd
                className={`hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                  isDark
                    ? "bg-zinc-800 border-zinc-700 text-zinc-400"
                    : "bg-white border-slate-200 text-slate-500"
                }`}
              >
                ⌘K
              </kbd>
            </div>

            {searchFocused && (
              <div
                className={`absolute left-0 right-0 mt-2 rounded-lg border p-1.5 z-50 ${popoverSurface}`}
              >
                {searchResults.length === 0 ? (
                  <p
                    className={`px-3 py-2.5 text-xs ${isDark ? "text-zinc-400" : "text-slate-500"}`}
                  >
                    No matching sections found.
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    {searchResults.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateToPage(item.id)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                          isDark
                            ? "text-zinc-200 hover:bg-zinc-800 hover:text-white"
                            : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                        }`}
                      >
                        <span>{item.label}</span>
                        <Flaticon name="arrow-right" className="text-xs opacity-60" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="relative" ref={notificationRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  setDropdownOpen(false);
                }}
                aria-label="Notifications"
                aria-expanded={notifOpen}
                className={`relative w-9 h-9 rounded-lg border flex items-center justify-center transition-colors ${controlSurface}`}
              >
                <Flaticon name="bell" className="text-base" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-red-500 rounded-md flex items-center justify-center text-[10px] font-bold text-white shadow-sm">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  className={`fixed md:absolute right-4 left-4 md:right-0 md:left-auto mt-3 md:w-96 rounded-xl border z-[110] overflow-hidden ${popoverSurface}`}
                >
                  <div
                    className={`p-4 border-b flex items-center justify-between ${
                      isDark ? "border-zinc-800 bg-zinc-900" : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div>
                      <h4 className="text-sm font-bold">Notifications</h4>
                      <p
                        className={`text-[11px] font-medium mt-0.5 ${
                          isDark ? "text-zinc-400" : "text-slate-500"
                        }`}
                      >
                        {unreadCount > 0
                          ? `You have ${unreadCount} unread messages`
                          : "All caught up!"}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:opacity-80 transition-opacity"
                      >
                        Mark all read
                      </button>
                      {notifications.length > 0 && (
                        <button
                          type="button"
                          onClick={clearAll}
                          className="text-xs font-semibold text-red-500 hover:text-red-400 transition-colors"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="max-h-[320px] overflow-y-auto custom-scrollbar">
                    {notifLoading ? (
                      <div
                        className={`p-8 text-center text-xs ${
                          isDark ? "text-zinc-400" : "text-slate-500"
                        }`}
                      >
                        Loading notifications...
                      </div>
                    ) : notifError ? (
                      <div className="p-6 text-center">
                        <p className="text-xs text-red-500">{notifError}</p>
                        <button
                          type="button"
                          onClick={fetchNotifications}
                          className={`mt-3 h-8 px-3 rounded-lg border text-xs font-medium ${controlSurface}`}
                        >
                          Retry
                        </button>
                      </div>
                    ) : notifications.length > 0 ? (
                      notifications.map((notification) => (
                        <button
                          key={notification.id}
                          type="button"
                          onClick={() => handleNotificationClick(notification)}
                          className={`w-full text-left px-4 py-3 border-b transition-colors ${
                            isDark
                              ? "border-zinc-800/80 hover:bg-zinc-800/70"
                              : "border-slate-100 hover:bg-slate-50"
                          } ${
                            notification.unread ? (isDark ? "bg-zinc-800/40" : "bg-blue-50/60") : ""
                          }`}
                        >
                          <p className="text-xs font-semibold">{notification.title}</p>
                          <p
                            className={`text-xs mt-0.5 ${
                              isDark ? "text-zinc-400" : "text-slate-500"
                            }`}
                          >
                            {notification.message}
                          </p>
                          <p
                            className={`text-[10px] mt-1 ${
                              isDark ? "text-zinc-500" : "text-slate-400"
                            }`}
                          >
                            {notification.relativeTime ||
                              formatRelativeTime(notification.createdAt)}
                          </p>
                        </button>
                      ))
                    ) : (
                      <div className="p-10 text-center">
                        <Flaticon
                          name="bell"
                          className={`text-2xl mb-3 ${isDark ? "text-zinc-500" : "text-slate-400"}`}
                        />
                        <p className="text-sm font-semibold">No Notifications</p>
                        <p
                          className={`text-xs mt-1 ${isDark ? "text-zinc-400" : "text-slate-500"}`}
                        >
                          Check back later for updates.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <Themetoggle />

            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => {
                  setDropdownOpen((prev) => !prev);
                  setNotifOpen(false);
                }}
                aria-expanded={dropdownOpen}
                aria-haspopup="menu"
                className={`flex items-center gap-2.5 px-2 py-1 rounded-lg border transition-colors ${
                  isDark
                    ? "border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-100"
                    : "border-slate-200 bg-white hover:bg-slate-50 text-slate-900"
                }`}
                type="button"
              >
                <img
                  src={avatarUrl}
                  className={`w-7 h-7 rounded-md object-cover border ${
                    isDark ? "border-zinc-700" : "border-slate-200"
                  }`}
                  alt={displayName}
                />
                <span className="text-xs sm:text-sm font-semibold hidden md:inline">
                  {displayName}
                </span>
                <Flaticon
                  name="angle-small-down"
                  className={`text-sm transition-transform duration-200 ${
                    isDark ? "text-zinc-400" : "text-slate-500"
                  } ${dropdownOpen ? "rotate-180" : ""}`}
                />
              </button>

              {dropdownOpen && (
                <div
                  role="menu"
                  className={`absolute right-0 mt-2.5 w-60 rounded-xl border z-[110] overflow-hidden ${popoverSurface}`}
                >
                  <div
                    className={`p-4 border-b ${
                      isDark ? "border-zinc-800 bg-zinc-900" : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={avatarUrl}
                        className={`w-10 h-10 rounded-lg object-cover border ${
                          isDark ? "border-zinc-700" : "border-slate-200"
                        }`}
                        alt={displayName}
                      />
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold truncate uppercase">{displayName}</h4>
                        <p
                          className={`text-[10px] font-semibold truncate uppercase tracking-wider mt-0.5 ${
                            isDark ? "text-zinc-400" : "text-slate-500"
                          }`}
                        >
                          {user?.role || "ADMIN"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="p-1.5 space-y-0.5 text-left">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => navigateToPage("profile")}
                      className={`flex items-center gap-2.5 w-full px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors ${
                        isDark
                          ? "text-zinc-200 hover:bg-zinc-800 hover:text-white"
                          : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      <Flaticon name="user" className="text-sm" />
                      <span>Profile</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => navigateToPage("settings")}
                      className={`flex items-center gap-2.5 w-full px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors ${
                        isDark
                          ? "text-zinc-200 hover:bg-zinc-800 hover:text-white"
                          : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      <Flaticon name="settings" className="text-sm" />
                      <span>Settings</span>
                    </button>

                    <div
                      className={`my-1.5 border-t ${isDark ? "border-zinc-800" : "border-slate-200"}`}
                    />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={openLogoutModal}
                      className="flex items-center gap-2.5 w-full px-3 py-2.5 text-xs font-semibold text-red-500 hover:bg-red-500 hover:text-white rounded-lg transition-colors"
                    >
                      <Flaticon name="exit" className="text-sm" />
                      <span>Logout</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {showLogoutConfirm && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className={`border rounded-xl p-6 w-80 text-center ${popoverSurface}`}>
            <Flaticon name="exit" className="text-2xl text-red-500 mb-3" />
            <h3 className="text-base font-bold mb-1.5">Logout</h3>
            <p className={`text-xs mb-5 ${isDark ? "text-zinc-400" : "text-slate-500"}`}>
              Are you sure you want to logout?
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={closeLogoutModal}
                className={`flex-1 py-2.5 rounded-lg text-xs font-semibold border transition-colors ${controlSurface}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmLogout}
                className="flex-1 py-2.5 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-500 transition-colors"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Header;
