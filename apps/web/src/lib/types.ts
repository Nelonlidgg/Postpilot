
export type WorkspaceRole = 'OWNER' | 'EDITOR' | 'VIEWER';

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface Workspace {
  id: string;
  name: string;
  role: WorkspaceRole;
  createdAt: string;
  updatedAt?: string;
}

export interface Member {
  id: string;
  role: WorkspaceRole;
  joinedAt: string;
  user: User;
}

export interface Invitation {
  id: string;
  email: string;
  role: WorkspaceRole;
  createdAt: string;
  expiresAt: string;
}

export interface CreatedInvitation {
  message: string;
  invitation: Invitation;
  invitationToken: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
}
