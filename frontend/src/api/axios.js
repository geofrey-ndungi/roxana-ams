import axios from "axios";
import { answerFromServer } from "../i18n/server";
import { expireSession } from "../utils/session";
import { API_URL } from "./url";

const api = axios.create({
  baseURL: API_URL,
});

// Runs before every request — attaches the current access token.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Runs after every response. If a request failed with 401 (expired/invalid
// access token), try to use the refresh token to get a new one, then
// retry the original request. If that also fails, the session is truly
// over — clear tokens and let the app know so it can show the login page.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      const refreshToken = localStorage.getItem("refresh_token");

      if (refreshToken) {
        try {
          const response = await axios.post(`${API_URL}/token/refresh/`, {
            refresh: refreshToken,
          });

          // Logged out while we were waiting: don't log back in
          if (localStorage.getItem("refresh_token") !== refreshToken) {
            return Promise.reject(error);
          }

          const newAccessToken = response.data.access;
          localStorage.setItem("access_token", newAccessToken);

          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
          return api(originalRequest);
        } catch (refreshError) {
          // The password was changed on this device while we were waiting, so
          // there are new tokens. The request goes out again with those.
          const latest = localStorage.getItem("refresh_token");
          if (latest && latest !== refreshToken) return api(originalRequest);

          expireSession({ reason: refreshError.response?.data?.code });
          return Promise.reject(refreshError);
        }
      } else {
        expireSession();
      }
    }

    return Promise.reject(error);
  }
);

// Runs last: what went wrong, in the language of the app
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response) error.response.data = answerFromServer(error.response.data);
    return Promise.reject(error);
  },
);

export default api;
