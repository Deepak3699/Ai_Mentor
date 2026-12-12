import { useCallback, useEffect, useState, useRef } from "react";
import { MoreVertical, Trash2, ShieldAlert, UserX, UserCheck } from "lucide-react";
import { callApi } from "../utils/api";
import { useToast } from "../context/ToastContext";
import AddAdminModal from "../components/AddAdminModal";
import DetailDrawer from "../components/DetailDrawer";

function ActionMenu({ account, onAction, isSuperAdmin }) {
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState({
    top: 0,
    left: 0,
  });

  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target) &&
        !buttonRef.current?.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const toggleMenu = () => {
    if (!buttonRef.current) return;

    const rect = buttonRef.current.getBoundingClientRect();

    const menuWidth = 220;
    const menuHeight = 240;

    let left = rect.right - menuWidth;
    let top = rect.bottom + 10;

    // Prevent left overflow
    if (left < 10) {
      left = 10;
    }

    // Open upward if there is not enough space below
    if (window.innerHeight - rect.bottom < menuHeight) {
      top = rect.top - menuHeight - 10;
    }

    setPosition({ top, left });

    setIsOpen((prev) => !prev);
  };

  if (!isSuperAdmin) {
    return (
      <div className="flex justify-end pr-2 opacity-20">
        <MoreVertical className="w-5 h-5 text-muted" />
      </div>
    );
  }

  const status = account.status || "active";

  return (
    <>
      <button
        type="button"
        className="p-2 rounded-xl hover:bg-canvas-alt transition-all text-muted hover:text-main"
        ref={buttonRef}
        onClick={toggleMenu}
        aria-label={`Actions for ${account.name}`}
      >
        <MoreVertical className="w-5 h-5" />
      </button>

      {isOpen && (
        <div
          ref={menuRef}
          style={{
            position: "fixed",
            top: position.top,
            left: position.left,
            width: "220px",
          }}
          className="
            z-[9999]
            rounded-2xl
            bg-card
            border
            border-border
            shadow-2xl
            overflow-hidden
            py-2
            animate-in
            fade-in
            zoom-in-95
            duration-200
          "
        >
          <div className="text-center px-4 py-2 text-[10px] font-black uppercase tracking-widest text-muted border-b border-border/50">
            Actions
          </div>

          {/* Existing status action */}
          {status === "active" ? (
            <button
              type="button"
              onClick={() => {
                onAction(account, "on-hold");
                setIsOpen(false);
              }}
              className="w-full flex items-center gap-3 px-4 py-3 text-sm font-bold text-orange-500 hover:bg-orange-500/5"
            >
              <UserX className="w-4 h-4" />
              Dismiss
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onAction(account, "active");
                setIsOpen(false);
              }}
              className="w-full flex items-center gap-3 px-4 py-3 text-sm font-bold text-teal-500 hover:bg-teal-500/5"
            >
              <UserCheck className="w-4 h-4" />
              Activate
            </button>
          )}

          {/* Block / Unblock user */}
          {account.type === "user" && (
            <button
              type="button"
              onClick={() => {
                onAction(account, account.isBlocked ? "unblock" : "block");
                setIsOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-bold ${
                account.isBlocked
                  ? "text-teal-500 hover:bg-teal-500/5"
                  : "text-red-500 hover:bg-red-500/5"
              }`}
            >
              {account.isBlocked ? (
                <UserCheck className="w-4 h-4" />
              ) : (
                <UserX className="w-4 h-4" />
              )}

              {account.isBlocked ? "Unblock User" : "Block User"}
            </button>
          )}

          {/* Delete */}
          <button
            type="button"
            onClick={() => {
              onAction(account, "delete");
              setIsOpen(false);
            }}
            className="w-full flex items-center gap-3 px-4 py-3 text-sm font-bold text-red-500 hover:bg-red-500/5"
          >
            <Trash2 className="w-4 h-4" />
            Delete Account
          </button>
        </div>
      )}
    </>
  );
}

function UsersPage() {
  const { showToast } = useToast();

  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedAccountForDetails, setSelectedAccountForDetails] = useState(null);
  const closeDetailsDrawer = useCallback(() => {
    setSelectedAccountForDetails(null);
  }, []);

  const [isAddAdminOpen, setIsAddAdminOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const [activeFilter, setActiveFilter] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [deleteModal, setDeleteModal] = useState({
    open: false,
    account: null,
  });

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const currentAdmin = JSON.parse(localStorage.getItem("user") || "{}");
  const isSuperAdmin = currentAdmin?.role === "superadmin";

  const fetchAccounts = useCallback(async () => {
    try {
      setLoading(true);

      const [usersResult, adminsResult] = await Promise.allSettled([
        callApi(
          `/admin/users?page=${page}&limit=10&search=${debouncedSearch}&status=${statusFilter}`,
        ),
        callApi("/admin/admins"),
      ]);

      const usersList =
        usersResult.status === "fulfilled"
          ? Array.isArray(usersResult.value?.data)
            ? usersResult.value.data
            : []
          : [];

      if (usersResult.status === "fulfilled") {
        setTotalPages(usersResult.value?.totalPages || 1);
      }

      const adminsList =
        adminsResult.status === "fulfilled"
          ? Array.isArray(adminsResult.value?.data)
            ? adminsResult.value.data
            : []
          : [];

      if (usersResult.status === "rejected" && adminsResult.status === "rejected") {
        throw new Error(
          usersResult.reason?.message || adminsResult.reason?.message || "Unable to load accounts",
        );
      }

      const normalizedUsers = usersList.map((user) => ({
        id: `user-${user.id}`,
        rawId: user.id,
        name: user.name,
        email: user.email,
        role: user.role || "user",
        type: "user",
        status: user.status || "active",
        isBlocked: user.isBlocked || false,
        createdAt: user.createdAt,
      }));

      const normalizedAdmins = adminsList.map((admin) => ({
        id: `admin-${admin.id}`,
        rawId: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role || "admin",
        type: "admin",
        status: admin.status || "active",
        createdAt: admin.createdAt,
      }));

      const merged = [...normalizedAdmins, ...normalizedUsers].sort((a, b) => {
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      });

      setAccounts(merged);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter]);

  // Debounce search
  useEffect(() => {
    if (search === "") {
      setDebouncedSearch("");
      setPage(1);
      return;
    }

    setAccounts([]);
    setLoading(true);

    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 500);

    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter]);

  const handleAction = async (account, action) => {
    if (!isSuperAdmin) return;

    /* ---------------- DELETE ---------------- */
    if (action === "delete") {
      setDeleteModal({
        open: true,
        account,
      });
      return;
    }

    /* ---------------- BLOCK / UNBLOCK ---------------- */
    if (action === "block" || action === "unblock") {
      if (account.type !== "user") {
        return;
      }

      try {
        await callApi(`/admin/users/${account.rawId}/block`, {
          method: "PATCH",
        });

        showToast(
          action === "block" ? "User blocked successfully" : "User unblocked successfully",
          "success",
        );

        await fetchAccounts();
      } catch (err) {
        showToast(
          action === "block"
            ? "Failed to block user: " + err.message
            : "Failed to unblock user: " + err.message,
          "error",
        );
      }

      return;
    }

    /* ---------------- STATUS ---------------- */
    if (action === "active" || action === "on-hold") {
      try {
        if (account.type === "admin") {
          if (currentAdmin?.id && account.rawId === currentAdmin.id) {
            showToast("You cannot suspend yourself.", "warning");
            return;
          }

          if (account.role === "superadmin") {
            showToast("Super admin status cannot be changed.", "warning");
            return;
          }
        }

        const endpoint =
          account.type === "admin"
            ? `/admin/admins/${account.rawId}/status`
            : `/admin/users/${account.rawId}/status`;

        await callApi(endpoint, {
          method: "PATCH",
          body: JSON.stringify({
            status: action,
          }),
        });

        showToast(`Account status updated to ${action}`, "success");

        await fetchAccounts();
      } catch (err) {
        showToast("Failed to update status: " + err.message, "error");
      }
    }
  };

  const confirmDelete = async () => {
    const account = deleteModal.account;

    if (!account) return;

    try {
      // Prevent self delete
      if (currentAdmin?.id && account.rawId === currentAdmin.id) {
        showToast("You cannot delete yourself.", "warning");
        return;
      }

      // Prevent deleting superadmin
      if (account.role === "superadmin") {
        showToast("Super Admin cannot be deleted.", "warning");
        return;
      }

      const endpoint =
        account.type === "admin" ? `/admin/${account.rawId}` : `/admin/users/${account.rawId}`;

      await callApi(endpoint, {
        method: "DELETE",
      });

      showToast(`${account.name} deleted successfully`, "success");

      setDeleteModal({
        open: false,
        account: null,
      });

      await fetchAccounts();
    } catch (err) {
      showToast("Failed to delete account: " + err.message, "error");
    }
  };
  const handleClearSubmitError = useCallback(() => {
    setSubmitError(null);
  }, []);

  const handleCreateAdmin = async (payload) => {
    setSubmitError(null);

    if (!isSuperAdmin) {
      setSubmitError("Only superadmin can add other admins.");
      return false;
    }

    try {
      setIsSubmitting(true);
      await callApi("/admin/register", {
        method: "POST",
        body: JSON.stringify({
          name: payload.name,
          email: payload.email,
          role: payload.role,
          sendInvitation: payload.sendInvitation,
        }),
      });

      showToast("Admin created successfully", "success");
      await fetchAccounts();
      return true;
    } catch (err) {
      const message = err.message || "Unable to create admin";
      setSubmitError(message);
      showToast(message, "error");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const visibleAccounts = accounts.filter((item) => {
    // Type filter
    if (activeFilter && item.type !== activeFilter) {
      return false;
    }

    // Status filter
    if (statusFilter === "on-hold" && item.type === "admin") {
      return false;
    }

    // Search filter for admins on frontend
    if (search && item.type === "admin") {
      const q = search.toLowerCase();

      const nameMatch = item.name?.toLowerCase().includes(q);

      const emailMatch = item.email?.toLowerCase().includes(q);

      if (!nameMatch && !emailMatch) {
        return false;
      }
    }

    return true;
  });

  if (error && accounts.length === 0) {
    return <div className="p-10 text-center text-red-500">Error: {error}</div>;
  }

  return (
    <>
      {/* Page Header */}
      <div className="border-b border-border p-6 md:p-8 flex flex-wrap items-center justify-between gap-3 bg-linear-to-r from-canvas-alt/30 to-transparent">
        <h2 className="text-3xl font-black uppercase tracking-tight text-main">Manage Users</h2>

        <div className="flex items-center gap-2 p-1 bg-canvas rounded-2xl border border-border">
          <button
            type="button"
            onClick={() => setActiveFilter((prev) => (prev === "admin" ? null : "admin"))}
            className={`h-10 px-6 rounded-xl transition-all font-bold uppercase tracking-widest text-[10px] ${
              activeFilter === "admin"
                ? "bg-teal-500 text-white shadow-lg shadow-teal-500/20"
                : "text-muted hover:bg-canvas-alt"
            }`}
          >
            Admins
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter((prev) => (prev === "user" ? null : "user"))}
            className={`h-10 px-6 rounded-xl transition-all font-bold uppercase tracking-widest text-[10px] ${
              activeFilter === "user"
                ? "bg-teal-500 text-white shadow-lg shadow-teal-500/20"
                : "text-muted hover:bg-canvas-alt"
            }`}
          >
            Users
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setIsAddAdminOpen(true)}
            disabled={!isSuperAdmin}
            className="h-12 px-6 rounded-2xl text-white bg-teal-500 font-black uppercase tracking-widest text-[11px] hover:opacity-90 transition-all shadow-xl shadow-teal-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            <PlusIcon />
            Add Admin
          </button>
        </div>
      </div>

      {/* Search / Filters */}
      <div className="px-8 py-4 border-b border-border flex items-center gap-3 justify-between">
        <input
          type="text"
          placeholder="Search by name or email..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="h-10 px-4 rounded-xl border border-border bg-canvas text-sm font-medium text-main focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 outline-none transition-all flex-1"
        />

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 px-4 rounded-xl border border-border bg-canvas text-sm font-bold text-muted focus:border-teal-500 outline-none transition-all"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="on-hold">Dismissed</option>
        </select>

        {search && (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setDebouncedSearch("");
              setPage(1);
            }}
            className="h-10 px-4 rounded-xl border border-border text-sm font-bold text-muted hover:bg-canvas-alt transition-all"
          >
            ✕ Clear
          </button>
        )}

        {/* Count Summary */}
        <div className="flex items-center gap-4 ml-auto text-[11px] font-black uppercase tracking-widest text-muted">
          <span>
            Total: <span className="text-main">{visibleAccounts.length}</span>
          </span>

          <span className="text-border">|</span>

          <span>
            Users:{" "}
            <span className="text-blue-500">
              {visibleAccounts.filter((a) => a.type === "user").length}
            </span>
          </span>

          <span className="text-border">|</span>

          <span>
            Admins:{" "}
            <span className="text-teal-500">
              {visibleAccounts.filter((a) => a.type === "admin").length}
            </span>
          </span>
        </div>
      </div>

      {/* Users Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px]">
          <thead className="text-left text-[10px] font-black uppercase tracking-widest text-muted border-b border-border bg-canvas-alt/10">
            <tr>
              <th className="p-6">Name</th>
              <th>Email</th>
              <th>Type</th>
              <th>Role</th>
              <th>Created</th>
              <th>Status</th>
              <th className="pr-8 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="text-sm">
            {visibleAccounts.length > 0 ? (
              visibleAccounts.map((account) => (
                <tr
                  key={account.id}
                  className="border-b border-border hover:bg-canvas-alt/50 transition-all group"
                >
                  <td className="p-6">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-black uppercase text-[10px] ${
                          account.type === "admin"
                            ? "bg-teal-500/10 text-teal-500"
                            : "bg-blue-500/10 text-blue-500"
                        }`}
                      >
                        {account.name?.charAt(0)}
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedAccountForDetails(account)}
                        className="text-left font-bold text-main tracking-tight hover:text-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
                      >
                        {account.name}
                      </button>
                    </div>
                  </td>

                  <td className="text-muted font-medium">{account.email}</td>

                  <td>
                    <span
                      className={`inline-flex h-7 items-center px-3 rounded-lg border text-[10px] font-black uppercase tracking-widest ${
                        account.type === "admin"
                          ? "border-teal-500/30 bg-teal-500/5 text-teal-500"
                          : "border-border text-muted"
                      }`}
                    >
                      {account.type}
                    </span>
                  </td>

                  <td className="uppercase text-[10px] font-black tracking-widest text-muted">
                    {account.role}
                  </td>

                  <td className="text-muted font-bold text-[11px]">
                    {account.createdAt ? new Date(account.createdAt).toLocaleDateString() : "-"}
                  </td>

                  <td>
                    {account.type === "user" && account.isBlocked ? (
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-red-500" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-red-500">
                          Blocked
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-2 h-2 rounded-full ${
                            account.status === "on-hold" ? "bg-orange-500" : "bg-green-500"
                          } animate-pulse`}
                        />

                        <span
                          className={`text-[10px] font-black uppercase tracking-widest ${
                            account.status === "on-hold" ? "text-orange-500" : "text-green-500"
                          }`}
                        >
                          {account.status || "active"}
                        </span>
                      </div>
                    )}
                  </td>

                  <td className="pr-8 text-right">
                    <ActionMenu
                      account={account}
                      isSuperAdmin={isSuperAdmin}
                      onAction={handleAction}
                    />
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="7" className="p-20 text-center text-muted italic">
                  {loading ? (
                    <div className="flex flex-col items-center gap-4 opacity-50">
                      <div className="w-8 h-8 border-4 border-teal-500 border-t-transparent rounded-full animate-spin" />
                      <p className="text-sm font-black uppercase tracking-widest">Searching...</p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-4 opacity-30">
                      <ShieldAlert className="w-12 h-12" />
                      <p className="text-lg font-black uppercase tracking-widest">
                        No accounts matched.
                      </p>
                    </div>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-center gap-4 py-6">
        <button
          type="button"
          disabled={page === 1}
          onClick={() => setPage(page - 1)}
          className="px-4 py-2 rounded-lg border border-border disabled:opacity-50"
        >
          Prev
        </button>

        <span className="font-bold">
          Page {page} of {totalPages}
        </span>

        <button
          type="button"
          disabled={page === totalPages}
          onClick={() => setPage(page + 1)}
          className="px-4 py-2 rounded-lg border border-border disabled:opacity-50"
        >
          Next
        </button>
      </div>

      {/* Add Admin Modal */}
      <AddAdminModal
        isOpen={isAddAdminOpen}
        onClose={() => {
          setIsAddAdminOpen(false);
          setSubmitError(null);
        }}
        onSubmit={handleCreateAdmin}
        isSubmitting={isSubmitting}
        submitError={submitError}
        onClearError={handleClearSubmitError}
      />

      {/* Delete Modal */}
      {deleteModal.open && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg rounded-3xl border border-border bg-card shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-6 border-b border-border bg-linear-to-r from-red-500/5 to-transparent flex items-center justify-between">
              <div>
                <h2 className="text-xl font-black uppercase tracking-tight text-main">
                  Delete Account
                </h2>

                <p className="text-xs text-muted mt-1 font-medium">This action cannot be undone.</p>
              </div>

              <button
                type="button"
                onClick={() =>
                  setDeleteModal({
                    open: false,
                    account: null,
                  })
                }
                className="w-10 h-10 rounded-xl border border-border flex items-center justify-center hover:bg-red-500 hover:text-white transition-all"
              >
                <XIcon />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5">
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center shrink-0">
                  <Trash2 className="w-6 h-6" />
                </div>

                <div>
                  <h3 className="font-black text-main tracking-tight">
                    Are you sure you want to delete{" "}
                    <span className="text-red-500">{deleteModal.account?.name}</span>?
                  </h3>

                  <p className="text-sm text-muted mt-2 leading-relaxed">
                    Deleting this account will permanently remove access and related data. This
                    action cannot be undone.
                  </p>
                </div>
              </div>

              {/* User Info */}
              <div className="rounded-2xl border border-border bg-canvas p-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted font-bold uppercase text-[10px] tracking-widest">
                    Email
                  </span>

                  <span className="text-main font-semibold">{deleteModal.account?.email}</span>
                </div>

                <div className="flex justify-between text-sm">
                  <span className="text-muted font-bold uppercase text-[10px] tracking-widest">
                    Role
                  </span>

                  <span className="text-main font-semibold uppercase">
                    {deleteModal.account?.role}
                  </span>
                </div>
              </div>

              {/* Buttons */}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setDeleteModal({
                      open: false,
                      account: null,
                    })
                  }
                  className="flex-1 h-14 rounded-2xl border border-border font-black uppercase tracking-widest text-[11px] hover:bg-canvas-alt transition-all"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={confirmDelete}
                  className="flex-1 h-14 rounded-2xl bg-red-500 text-white font-black uppercase tracking-widest text-[11px] hover:bg-red-600 shadow-xl shadow-red-500/20 transition-all"
                >
                  Delete Account
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {selectedAccountForDetails && (
        <DetailDrawer
          title={selectedAccountForDetails.name || "Account Details"}
          description={`${selectedAccountForDetails.type === "admin" ? "Admin" : "User"} account information`}
          onClose={closeDetailsDrawer}
        >
          <div className="space-y-4">
            <div>
              <p className="text-sm text-muted">Name</p>
              <p className="font-semibold text-main">
                {selectedAccountForDetails.name || "Not available"}
              </p>
            </div>

            <div>
              <p className="text-sm text-muted">Email</p>
              <p className="font-semibold text-main">
                {selectedAccountForDetails.email || "Not available"}
              </p>
            </div>

            <div>
              <p className="text-sm text-muted">Account Type</p>
              <p className="font-semibold text-main">
                {selectedAccountForDetails.type}
              </p>
            </div>

            <div>
              <p className="text-sm text-muted">Role</p>
              <p className="font-semibold text-main">
                {selectedAccountForDetails.role || "Not available"}
              </p>
            </div>

            <div>
              <p className="text-sm text-muted">Status</p>
              <p className="font-semibold text-main">
                {selectedAccountForDetails.status || "Not available"}
              </p>
            </div>

            {selectedAccountForDetails.type === "user" && (
              <>
                <div>
                  <p className="text-sm text-muted">Blocked</p>
                  <p className="font-semibold text-main">
                    {selectedAccountForDetails.isBlocked === true
                      ? "Yes"
                      : selectedAccountForDetails.isBlocked === false
                        ? "No"
                        : "Not available"}
                  </p>
                </div>

                <div>
                  <p className="text-sm text-muted">Purchased Courses</p>
                  <p className="font-semibold text-main">
                    {Array.isArray(selectedAccountForDetails.purchasedCourses)
                      ? selectedAccountForDetails.purchasedCourses.length
                      : 0}
                  </p>
                </div>
              </>
            )}

            <div>
              <p className="text-sm text-muted">Created At</p>
              <p className="font-semibold text-main">
                {selectedAccountForDetails.createdAt
                  ? new Date(selectedAccountForDetails.createdAt).toLocaleString()
                  : "Not available"}
              </p>
            </div>
          </div>
        </DetailDrawer>
      )}
    </>
  );
}

const PlusIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="12" y1="5" x2="12" y2="19"></line>
    <line x1="5" y1="12" x2="19" y2="12"></line>
  </svg>
);

const XIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="18" y1="6" x2="6" y2="18"></line>
    <line x1="6" y1="6" x2="18" y2="18"></line>
  </svg>
);

export default UsersPage;
