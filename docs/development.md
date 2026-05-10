# Development

This guide covers running the dev Backstage app locally and contributing to the plugin packages.

## Prerequisites

- Node.js 18+ and Yarn 4 (the repo uses Yarn Berry with PnP disabled)
- A running FastGateway instance (local or remote)
- Docker (optional, for running FastGateway locally)

## 1. Clone and install

```bash
git clone https://github.com/fastgateway-io/backstage-plugin.git
cd backstage-plugin
yarn install
```

## 2. Set up environment variables

Copy the example file and fill in your values:

```bash
cp .env.local.example .env.local
```

Edit `.env.local`. The required variables are:

```bash
FASTGATEWAY_BASE_URL=http://localhost:8080
FASTGATEWAY_INTEGRATION_USER_TOKEN=<token from step 3>
FASTGATEWAY_TOKEN_ENCRYPTION_KEY=<output of: openssl rand -hex 32>
```

See [configuration.md](configuration.md) for the full reference.

## 3. Bootstrap a local FastGateway (optional)

If you don't have a FastGateway instance already, run one locally:

```bash
# In the FastGateway repository
docker-compose up
```

Once it's up, create a `backstage-integration` user in the FastGateway UI, assign it Viewer access on at least one project, and generate an API token under Settings > API Tokens. Paste the token into `.env.local` as `FASTGATEWAY_INTEGRATION_USER_TOKEN`.

## 4. Run the dev app

```bash
set -a; source .env.local; set +a
yarn dev
```

This starts both the frontend (port 3000) and backend (port 7007) with hot reload. Open `http://localhost:3000`.

The dev app (`packages/app`) is a minimal Backstage instance with all four plugin packages wired. Changes to source files in `plugins/` are picked up immediately by the TypeScript compiler watcher.

## 5. Run tests

Run tests for a specific package (recommended during development):

```bash
CI=true yarn workspace @fastgateway/plugin-backstage-backend test
CI=true yarn workspace @fastgateway/plugin-backstage test
CI=true yarn workspace @fastgateway/plugin-backstage-scaffolder test
```

`CI=true` disables Jest's interactive watch mode so tests run once and exit.

Run all tests across all packages:

```bash
CI=true yarn test:all
```

## 6. Type-check

```bash
yarn tsc
```

This runs `tsc --noEmit` across all packages. Fix all reported errors before opening a pull request; the CI pipeline runs the same check.

## 7. Package structure

```
plugins/
  fastgateway/          # Frontend: React components, API client, plugin.ts
  fastgateway-backend/  # Backend: Express router, FgClient, PatStore, ClusterMapper
  fastgateway-common/   # Shared: TypeScript types, API ref, constants
  fastgateway-scaffolder/ # Scaffolder: createRouteAction
packages/
  app/                  # Dev Backstage app (not published)
  backend/              # Dev Backstage backend (not published)
```

Published packages are the four under `plugins/`. The `packages/` directory is for local development only.

## 8. Opening a pull request

- Run `yarn tsc` and `CI=true yarn test:all` locally before pushing.
- Add or update tests for any changed logic.
- Keep commits focused; one logical change per commit.
- Reference the relevant issue or plan task in the PR description.
