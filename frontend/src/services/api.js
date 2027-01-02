import axios from "axios";
import { jwtDecode } from "jwt-decode";
import { clearQueryCache } from "../utils/queryCache";

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || "http://127.0.0.1:5000",
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

// While CourseAi demonstrates something, nothing may be saved, whatever gets pressed.
let practiceMode = false;
export const setPracticeMode = (on) => {
  practiceMode = on;
};

// Check token validity
const isTokenValid = (token) => {
  try {
    const decoded = jwtDecode(token);
    return decoded.exp > Date.now() / 1000;
  } catch {
    return false;
  }
};

// Request interceptor
api.interceptors.request.use(
  (config) => {
    if (practiceMode && config.method !== "get") {
      return Promise.reject(new Error("This is a practice run, so nothing was saved."));
    }
    const token = localStorage.getItem("jwt_token");
    if (token && isTokenValid(token)) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => {
    console.error("Request setup error:", error);
    return Promise.reject(error);
  },
);

// Response interceptor
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Handle network errors
    if (!error.response) {
      console.error("Network error:", error);
      return Promise.reject(
        new Error("Network error occurred. Please check your connection."),
      );
    }

    // Handle specific HTTP errors
    switch (error.response.status) {
      case 400: {
        console.error("Bad request:", error.response.data);
        const d = error.response.data || {};
        const message =
          d.error ||
          (Array.isArray(d.errors) ? d.errors.join(" ") : d.errors) ||
          d.details ||
          d.message ||
          "Invalid request";
        return Promise.reject(new Error(message));
      }

      case 401:
        // A failed sign-in isn't an expired session.
        if (error.config?.url === "/api/auth/signin") {
          return Promise.reject(
            new Error(
              error.response.data?.message || "Incorrect email or password.",
            ),
          );
        }
        localStorage.removeItem("jwt_token");
        localStorage.removeItem("user");
        clearQueryCache();
        return Promise.reject(
          new Error("Session expired. Please login again."),
        );

      case 403: {
        const denied = new Error(
          error.response.data?.error ||
            error.response.data?.message ||
            "You do not have permission to perform this action.",
        );
        // Lets pages react to a specific case, e.g. "email_not_verified".
        denied.code = error.response.data?.code;
        if (!denied.code) {
          console.error("Permission denied:", error.response.data);
        }
        return Promise.reject(denied);
      }

      case 404:
        console.error("Resource not found:", error.response.data);
        return Promise.reject(
          Object.assign(
            new Error(
              error.response.data?.message ||
                error.response.data?.error ||
                "The requested resource was not found.",
            ),
            { status: 404, code: error.response.data?.code }, // gone, as opposed to a failed connection
          ),
        );

      case 409:
        return Promise.reject(
          new Error(error.response.data?.message || error.response.data?.error || "This already exists."),
        );

      case 422:
        console.error("Validation error:", error.response.data);
        return Promise.reject(
          new Error(error.response.data.error || "Validation failed"),
        );

      case 429:
        console.error("Too many requests:", error.response.data);
        return Promise.reject(
          new Error(
            error.response.data?.message ||
              "Too many requests. Please try again later.",
          ),
        );

      case 500:
        console.error("Server error:", error.response.data);
        return Promise.reject(
          new Error(
            "An internal server error occurred. Please try again later.",
          ),
        );

      case 402: {
        const unpaid = new Error(error.response.data?.message || "You have run out of credits.");
        unpaid.code = error.response.data?.code;
        return Promise.reject(unpaid);
      }

      default:
        console.error("API Error:", error.response.data);
        return Promise.reject(
          new Error(error.response.data?.message || "An unexpected error occurred. Please try again."),
        );
    }
  },
);

export default api;
