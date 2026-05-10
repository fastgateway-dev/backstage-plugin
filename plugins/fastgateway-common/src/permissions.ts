import { createPermission } from '@backstage/plugin-permission-common';

export const fastgatewayRoutesReadPermission = createPermission({
  name: 'fastgateway.routes.read',
  attributes: { action: 'read' },
});

export const fastgatewayApprovalsReadPermission = createPermission({
  name: 'fastgateway.approvals.read',
  attributes: { action: 'read' },
});

export const fastgatewayApprovalsApprovePermission = createPermission({
  name: 'fastgateway.approvals.approve',
  attributes: { action: 'update' },
});

export const fastgatewayAdminReadPermission = createPermission({
  name: 'fastgateway.admin.read',
  attributes: { action: 'read' },
});

export const fastgatewayPermissions = [
  fastgatewayRoutesReadPermission,
  fastgatewayApprovalsReadPermission,
  fastgatewayApprovalsApprovePermission,
  fastgatewayAdminReadPermission,
];
