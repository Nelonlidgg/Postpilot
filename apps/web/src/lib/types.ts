
export type WorkspaceRole =
  | 'OWNER'
  | 'EDITOR'
  | 'VIEWER';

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

// ---------------------------------------------
// Phase 05 — Social account connections
// ---------------------------------------------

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
  scopes: string[];
  connectedById: string;
  createdAt: string;
  updatedAt: string;
}

export interface SocialConnectResponse {
  authorizationUrl: string;
}

// ---------------------------------------------
// Phase 06–07 — Content and background processing
// ---------------------------------------------


export type ContentStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'PROCESSING'
  | 'SIMULATED'
  | 'FAILED';

export interface ContentPost {
  id: string;
  workspaceId: string;
  authorId: string;
  socialAccountId: string | null;

  title: string;
  body: string;
  status: ContentStatus;

  scheduledAt: string | null;
  processedAt: string | null;
  lastPublishError: string | null;

  // Phase 08 reliability metadata
  attemptCount: number;
  processingStartedAt: string | null;
  lastAttemptAt: string | null;
  nextRetryAt: string | null;
  processingLeaseUntil: string | null;

  createdAt: string;
  updatedAt: string;

  socialAccount: {
    id: string;
    provider: SocialProvider;
    displayName: string;
    status: SocialConnectionStatus;
  } | null;
}
