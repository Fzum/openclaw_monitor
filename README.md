# OpenClaw Monitor

A SvelteKit dashboard for inspecting a local OpenClaw installation in development mode.

It is designed for the workflow where the app runs locally on the OpenClaw host, and you reach it through an SSH tunnel instead of deploying a static production build.

## What it shows

- OpenClaw runtime basics such as install version, default model, ACP backend, gateway mode, and tool profile
- Workspace facts such as memory file count and workspace state
- Channel and device summaries without exposing secrets
- Parsed highlights from `openclaw status`
- Installed skills discovered from workspace skills, built-in OpenClaw skills, and extension skills
- Cron jobs discovered from local OpenClaw cron state
- A sanitized OpenClaw config snapshot with secret-like fields redacted

## How it works

The app reads local files at request time on the server side. Machine-specific data is not committed to the repository.

By default it looks here:

- `OPENCLAW_HOME=/root/.openclaw`
- `OPENCLAW_WORKSPACE=/root/.openclaw/workspace`

Override those paths with environment variables if you want to point the monitor at another OpenClaw installation.

## Development

Install dependencies:

```bash
npm install
```

Run the dev server:

```bash
npm run dev -- --host 0.0.0.0 --port 4173
```

Then forward the port from your local machine, for example:

```bash
ssh -L 4173:127.0.0.1:4173 your-server
```

## Environment

Copy `.env.example` if you want explicit paths:

```bash
cp .env.example .env
```

Example:

```env
OPENCLAW_HOME=/root/.openclaw
OPENCLAW_WORKSPACE=/root/.openclaw/workspace
```

## Validation

```bash
npm run check
npm run build
```

## Notes

- The dashboard is intentionally local-first.
- Secret-like fields in `openclaw.json` are redacted before being returned to the UI.
- The monitor currently focuses on visibility and foundation for future dashboards rather than write actions.
