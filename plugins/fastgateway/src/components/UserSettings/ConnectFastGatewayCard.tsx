import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Link,
  TextField,
  Typography,
} from '@material-ui/core';
import { useApi } from '@backstage/frontend-plugin-api';
import { fastgatewayApiRef } from '../../api/refs';
import type { UserConnectionState } from '@fastgateway/plugin-backstage-common';

export function ConnectFastGatewayCard() {
  const fg = useApi(fastgatewayApiRef);
  const [state, setState] = useState<UserConnectionState | null>(null);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<{ deepLinkBaseUrl: string } | null>(null);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function load() {
    try {
      const [s, i] = await Promise.all([fg.getMyConnection(), fg.getInfo()]);
      setState(s);
      setInfo({ deepLinkBaseUrl: i.deepLinkBaseUrl });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const next = await fg.connect(token.trim());
      setState(next);
      setToken('');
    } catch (e) {
      const err = e as { body?: { error?: string }; message?: string };
      setError(err?.body?.error ?? err.message ?? 'failed');
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try {
      await fg.disconnect();
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="FastGateway connection" subheader="Required to approve routes from Backstage" />
      <CardContent>
        {state?.connected && !state.stale && (
          <Box>
            <Typography>
              Connected as <strong>{state.fgUserEmail}</strong> (token …{state.tokenLastFour})
            </Typography>
            <Box mt={2}>
              <Button onClick={disconnect} disabled={busy} variant="outlined">
                Disconnect
              </Button>
            </Box>
          </Box>
        )}
        {state?.stale && (
          <Box mb={2}>
            <Typography color="error">
              Your FastGateway token has expired or been revoked. Please paste a fresh one.
            </Typography>
          </Box>
        )}
        {(!state?.connected || state.stale) && (
          <Box>
            <Typography variant="body2" gutterBottom>
              <Link href={`${info?.deepLinkBaseUrl ?? ''}/users/me/tokens`} target="_blank" rel="noopener noreferrer">
                Generate a token in FastGateway
              </Link>{' '}
              then paste it below.
            </Typography>
            <TextField
              label="FastGateway PAT"
              fullWidth
              value={token}
              onChange={e => setToken(e.target.value)}
              type="password"
              margin="normal"
            />
            {error && (
              <Typography color="error" variant="body2">
                {error}
              </Typography>
            )}
            <Box mt={2}>
              <Button variant="contained" color="primary" onClick={save} disabled={busy || !token}>
                {busy ? 'Saving...' : 'Connect'}
              </Button>
            </Box>
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
