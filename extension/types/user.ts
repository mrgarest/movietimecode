export interface User {
  id: number;
  roleId: number;
  username: string;
  picture?: string | null;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}
