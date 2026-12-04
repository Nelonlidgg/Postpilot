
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

export type SocialProvider =
  | 'YOUTUBE'
  | 'INSTAGRAM'
  | 'TIKTOK';

export type SocialConnectionStatus =
  | 'CONNECTED'
  | 'EXPIRED'
  | 'REVOKED'
  | 'ERROR';

export interface SocialAccount {
  id: string;
  workspaceId: string;
  provider: SocialProvider;
  providerAccountId: string;
  displayName: string;
  avatarUrl: string | null;
  status: SocialConnectionStatus;
  tokenExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SocialConnectResponse {
  authorizationUrl: string;
}


export type ContentStatus =
  | 'DRAFT'
  | 'SCHEDULED';

export interface ContentPost {
  id: string;
  workspaceId: string;
  authorId: string;
  socialAccountId: string | null;
  title: string;
  body: string;
  status: ContentStatus;
  scheduledAt: string | null;
  createdAt: string;
  updatedAt: string;
  socialAccount: {
    id: string;
    provider: string;
    displayName: string;
    status: string;
  } | null;
}
