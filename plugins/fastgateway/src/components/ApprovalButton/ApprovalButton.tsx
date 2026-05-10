import { useState } from 'react';
import { Button } from '@material-ui/core';
import { useApi } from '@backstage/frontend-plugin-api';
import { fastgatewayApiRef } from '../../api/refs';
import type { MatchedRoute } from '@fastgateway/plugin-backstage-common';

export function ApprovalButton({ route, onChanged }: { route: MatchedRoute; onChanged: () => void }) {
  const fg = useApi(fastgatewayApiRef);
  const [busy, setBusy] = useState(false);

  if (!route.pendingApproval) return null;
  const pendingStage = route.pendingApproval.stages.find(s => s.status === 'pending');
  if (!pendingStage) return null;

  const onClick = async () => {
    setBusy(true);
    try {
      await fg.approveStage(route.pendingApproval!.id, pendingStage.id);
      onChanged();
    } catch (e: unknown) {
      const err = e as { body?: { code?: string }; message?: string };
      const code = err?.body?.code;
      if (code === 'TOKEN_NOT_CONFIGURED' || code === 'TOKEN_STALE') {
        window.open('/settings/user', '_blank');
        // eslint-disable-next-line no-alert
        alert('Connect your FastGateway account in user settings, then retry.');
      } else {
        // eslint-disable-next-line no-alert
        alert(err.message ?? 'Approve failed');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button size="small" variant="outlined" color="primary" disabled={busy} onClick={onClick}>
      {busy ? '...' : 'Approve'}
    </Button>
  );
}
