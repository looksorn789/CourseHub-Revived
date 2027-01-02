import api from "./api";

// The free backend sleeps when idle and needs about a minute to wake up.
// Giving up sooner shows an error even though the account gets created.
const AUTH_TIMEOUT = { timeout: 90000 };

/** Start waking the backend before it's needed. Nothing depends on the answer. */
export const wakeServer = () => {
  api.get("/api/health", AUTH_TIMEOUT).catch(() => {});
};

export const signup = async (userData) => {
  try {
    const response = await api.post("/api/auth/signup", userData, AUTH_TIMEOUT);
    return response.data;
  } catch (error) {
    throw error;
  }
};

export const verifyEmailCode = async (email, code) => {
  try {
    const response = await api.post(
      "/api/auth/verify-email",
      { email, code },
      AUTH_TIMEOUT,
    );
    return response.data;
  } catch (error) {
    throw error;
  }
};

/** Email a new code. Returns a session instead if already verified. */
export const resendVerification = async (email, password) => {
  const response = await api.post(
    "/api/auth/resend-verification",
    { email, password },
    AUTH_TIMEOUT,
  );
  return response.data;
};

export const signin = async (email, password) => {
  try {
    const response = await api.post(
      "/api/auth/signin",
      { email, password },
      AUTH_TIMEOUT,
    );
    return response.data;
  } catch (error) {
    throw error;
  }
};

/**
 * Store the session returned by /api/auth/signin so PrivateRoute and the
 * rest of the app see the user as signed in.
 */
export const saveSession = (data) => {
  localStorage.setItem("jwt_token", data.jwt_token);
  localStorage.setItem(
    "user",
    JSON.stringify({
      user_id: data.user_id,
      username: data.username,
      email: data.email,
      first_name: data.first_name,
      last_name: data.last_name,
      profile_completed: data.profile_completed,
      avatar: data.avatar,
    }),
  );
};

export const requestResetPassword = async (email) => {
  try {
    const response = await api.post("/api/auth/request-reset-password", {
      email,
    });
    return response.data;
  } catch (error) {
    throw error;
  }
};

export const resetPassword = async (token, password) => {
  try {
    const response = await api.post(`/api/auth/reset-password/${token}`, {
      password,
    });
    return response.data;
  } catch (error) {
    throw error;
  }
};

// Deletes the signed-in account; the email is only a confirmation check.
export const deleteAccount = async (email, deleteContent) => {
  const response = await api.delete("/api/auth/delete_account", {
    data: { email, delete_content: deleteContent },
    timeout: 120000, // may have to remove everything they ever posted
  });
  return response.data;
};
