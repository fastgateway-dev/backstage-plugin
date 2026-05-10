// Mirrors a subset of FastGateway's Route schema
// (docs/openapi/schemas/route.yaml in the FastGateway repo).
// Only fields the plugin actually uses are typed; FG can return extra fields.

export type FgRouteStatus =
  | 'pending_create'
  | 'pending_update'
  | 'pending_delete'
  | 'approved'
  | 'pending_deploy'
  | 'active'
  | 'rejected';

export type FgRouteProtocol = 'http' | 'grpc';

export type FgBackendType = 'kubernetes' | 'external';

export interface FgBackend {
  type: FgBackendType;
  service?: string;
  namespace?: string;
  port?: number;
  weight?: number;
  fallback?: boolean;
  address?: string;
  addressType?: 'fqdn' | 'ip';
}

export interface FgMirror {
  type: 'kubernetes';
  service: string;
  namespace: string;
  port: number;
}

export interface FgRouteConfig {
  routeType?: 'backend' | 'redirect' | 'directResponse';
  backends?: FgBackend[];
  mirrors?: FgMirror[];
}

export interface FgPendingApproval {
  id: string;
  status: string;
  stages: {
    id: string;
    order: number;
    requiredPermission: string;
    status: 'pending' | 'approved' | 'rejected';
  }[];
}

export interface FgRoute {
  id: string;
  domainId: string;
  teamId?: string | null;
  name: string;
  description?: string;
  protocol?: FgRouteProtocol;
  status: FgRouteStatus;
  config: FgRouteConfig;
  pendingApproval?: FgPendingApproval;
  createdAt: string;
  updatedAt: string;
  // Joined via plugin backend, not FG:
  domainHostname?: string;
  projectId?: string;
}

export interface FgPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface FgRouteList {
  data: FgRoute[];
  pagination: FgPagination;
}

// What the plugin frontend asks the plugin backend to query for.
export interface ResolvedTuple {
  projectId: string;
  namespace: string;
  service: string;
  // The Backstage cluster name the tuple was discovered from, if any.
  clusterName?: string;
}

export type MatchRole = 'primary' | 'weighted' | 'fallback' | 'mirror';

export interface MatchedRoute extends FgRoute {
  matchRole: MatchRole;
  matchWeight?: number; // when matchRole is 'weighted'
  matchedTuple: ResolvedTuple;
}

// Approval domain types
export interface FgApprovalStage {
  id: string;
  order: number;
  requiredPermission: string;
  status: 'pending' | 'approved' | 'rejected';
  approverUserId?: string;
  approvedAt?: string;
  comment?: string;
}

export interface FgApproval {
  id: string;
  entityType: 'route' | 'client_attachment';
  entityId: string;
  entityName?: string;
  projectId: string;
  domainId?: string;
  submittedBy: string;
  submitterName?: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  stages: FgApprovalStage[];
  createdAt: string;
}

// Backend plugin response for "give me routes for this entity"
export interface EntityRoutesResponse {
  matched: MatchedRoute[];
  // Per-cluster diagnostics so the UI can show "cluster X has no FG mapping".
  clusters: {
    name: string;
    projectId?: string;
    routesFound: number;
    error?: string;
  }[];
  // Tuples the plugin tried to match against (for empty-state UX).
  tuplesTried: ResolvedTuple[];
}

// User PAT connection state, returned to the user-settings card.
export interface UserConnectionState {
  connected: boolean;
  fgUserEmail?: string;
  fgUserId?: string;
  tokenLastFour?: string;
  lastValidatedAt?: string;
  stale?: boolean;
}

// Scaffolder action input shape (also used by the action package).
export interface CreateRouteActionInput {
  projectId: string;
  domainId: string;
  routeName: string;
  teamId: string;
  pathType?: 'Exact' | 'Prefix' | 'RegularExpression';
  pathValue: string;
  backendService: string;
  backendNamespace: string;
  backendPort: number;
  description?: string;
  securityMode?: 'general' | 'client';
}

export interface CreateRouteActionOutput {
  routeId: string;
  routeUrl: string;
  approvalUrl?: string;
}
