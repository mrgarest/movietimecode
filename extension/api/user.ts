import { request } from "./client";
import { UserResponse } from "@/types/user";

/**
 * The logged in user.
 */
const me = () => request<UserResponse>("/user");

export const userApi = {
  me,
};
