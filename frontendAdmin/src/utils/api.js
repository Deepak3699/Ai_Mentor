/**
 * Common API fetcher for Admin Panel.
 * Uses the /api proxy configured in vite.config.js.
 * Automatically attaches the JWT token from localStorage if available.
 */
export const callApi = async (path, options = {}) => {
  const token = localStorage.getItem("token");

  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

 if (!response.ok) {
  const message =
    response.status === 401
      ? "Your session has expired. Please log in again."
      : data?.message || `Request failed with status ${response.status}`;

  const error = new Error(message);
  error.status = response.status;

  if (response.status === 401) {
    window.dispatchEvent(new CustomEvent("admin-session-expired"));
  }

  throw error;
}
  return data;
};
