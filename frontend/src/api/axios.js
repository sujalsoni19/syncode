import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
});

const NO_REFRESH = ["/login", "/register", "/refresh-token"];
let refreshPromise = null;

const callRefresh = () =>
  axios.post(
    `${import.meta.env.VITE_API_URL}/api/v1/users/refresh-token`,
    {},
    { withCredentials: true },
  );

const refreshTokens = () => {
  if (!refreshPromise) {
    // the lock also makes other tabs wait their turn
    refreshPromise = (
      navigator.locks
        ? navigator.locks.request("token-refresh", callRefresh)
        : callRefresh()
    ).finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config;

    if (
      error.response?.status !== 401 ||
      request._retry ||
      NO_REFRESH.some((path) => request.url.endsWith(path))
    ) {
      return Promise.reject(error);
    }

    request._retry = true;

    try {
      await refreshTokens();
    } catch (refreshError) {
      const isAuthCheck =
        request.method === "get" && request.url.endsWith("/users/me");

      if (
        refreshError.response?.status === 401 &&
        !isAuthCheck &&
        !window.location.pathname.includes("/login")
      ) {
        window.location.href = "/login";
      }
      return Promise.reject(error);
    }

    return api(request);
  },
);

export default api;
