import type {
  EntityRoutesResponse,
  FgApproval,
  ResolvedTuple,
  UserConnectionState,
} from '@fastgateway/plugin-backstage-common';

export interface FastGatewayApi {
  getInfo(): Promise<{ baseUrl: string; deepLinkBaseUrl: string; mappedClusters: string[] }>;
  listEntityRoutes(tuples: ResolvedTuple[]): Promise<EntityRoutesResponse>;
  getApproval(approvalId: string): Promise<FgApproval>;
  approveStage(approvalId: string, stageId: string, comment?: string): Promise<FgApproval>;
  rejectStage(approvalId: string, stageId: string, comment: string): Promise<FgApproval>;
  getMyConnection(): Promise<UserConnectionState>;
  connect(token: string): Promise<UserConnectionState>;
  disconnect(): Promise<void>;
}
