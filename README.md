# sqlui

<img width="500" alt="sql-query-editor" src="https://github.com/user-attachments/assets/cef46304-3e62-4bb3-ba34-548dbc0baad4" />

<img width="500" alt="json-editor" src="https://github.com/user-attachments/assets/53d9a46f-8c0c-4d47-9e37-fa7255baa44c" />


A small, free web app for browsing PostgreSQL tables and running SQL queries. It is meant to stay **simple** and **easy to use**—nothing more than a lightweight editor and viewer when you need one.

## Why this exists

I wanted a **free**, **simple**, and **easy-to-use** SQL editor and viewer for everyday work. Modern AI coding tools work well for this kind of project, and this app **does what I need** in practice. Your mileage may vary; treat it as a personal utility that happens to be shared.

## Features

- **Connection profiles** — Save PostgreSQL connection strings in the browser (local storage); pick an active connection from the UI.
- **Table browser** — List schemas and tables, open a table to inspect structure and sample rows.
- **SQL workspace** — Monaco-based editor, run queries, view result grids, optional query history (stored locally).
- **Theming** — Light/dark UI.

**Database support:** PostgreSQL only (via `pg`).

## Tech stack

- [Next.js](https://nextjs.org/) (App Router)
- [React](https://react.dev/)
- [Monaco Editor](https://microsoft.github.io/monaco-editor/) (`@monaco-editor/react`)
- [Tailwind CSS](https://tailwindcss.com/) and UI primitives (e.g. Radix-style components)
- [node-postgres](https://node-postgres.com/) (`pg`)

## Getting started

**Requirements:** Node.js 18+ (or any version compatible with Next.js 16).

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment (optional)

Copy `.env.example` to `.env.local` if you want server-side defaults:

- `DATABASE_URL` — Optional default database URL (connections can also be configured entirely in the UI and sent with API requests).
- `QUERY_TIMEOUT_MS` — Statement timeout in milliseconds (default `30000`).

### Scripts

| Command        | Description              |
| -------------- | ------------------------ |
| `npm run dev`  | Development server       |
| `npm run build`| Production build         |
| `npm run start`| Run production server    |
| `npm run lint` | ESLint                   |
| `npm run typecheck` | TypeScript check    |

## Security and privacy

- Connection strings and queries involve **sensitive data**. Run this app in environments you trust; do not expose it to the public internet without proper authentication and network controls.
- Saved connections live in **browser local storage** on the machine that runs the UI.

## AI-generated code

**This repository was produced with substantial help from AI assistants.** It may contain imperfections. Review and test before using it with production data or in regulated environments.

## License and use

You are **free to use, download, fork, and modify** this project for any purpose. If you redistribute your own version, consider adding an explicit open-source license file (for example MIT) so others know the terms clearly.

---

*sqlui — a minimal SQL editor and viewer for PostgreSQL.*
