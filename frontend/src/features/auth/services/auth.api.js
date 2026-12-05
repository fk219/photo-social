import { authApi } from "../../shared/api/client";

export const login = async (username, password) => {
  const response = await authApi.post("/login", {
    username,
    password,
  });
  return response.data;
};

export const register = async (name, email, username, password) => {
  const response = await authApi.post("/register", {
    name,
    email,
    username,
    password,
  });
  return response.data;
};

export const getMe = async () => {
  const response = await authApi.get("/get-me");
  return response.data;
};

export const logout = async () => {
  const response = await authApi.post("/logout");
  return response.data;
};

export const submitAppeal = async ({ email, password, reason }) => {
  const response = await authApi.post("/appeal", { email, password, reason });
  return response.data;
};

export const forgotPassword = async (email) => {
  const response = await authApi.post("/forgot-password", { email });
  return response.data;
};

export const validateResetToken = async (token) => {
  const response = await authApi.get("/reset-password/validate", {
    params: { token },
  });
  return response.data;
};

export const resetPassword = async (token, newPassword) => {
  const response = await authApi.post("/reset-password", {
    token,
    newPassword,
  });
  return response.data;
};
