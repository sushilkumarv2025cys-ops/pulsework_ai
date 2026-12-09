# Pulsework

## Run locally

1. Configure `MONGO_URI` in `backend/.env` with your MongoDB Atlas connection string.
2. Set `JWT_SECRET` in `backend/.env` to a private random value of at least 32 characters, set `CLIENT_ORIGIN` to your website origin, and add your Cloudinary credentials and `GEMINI_API_KEY`. See `backend/.env.example`. Find Cloudinary credentials in the Cloudinary Console under **Settings → API Keys**, and create a Gemini key in [Google AI Studio](https://aistudio.google.com/apikey). Keep the Gemini key in the backend environment; do not put it in a `VITE_` variable.
3. Start the API in one terminal:

   ```sh
   cd backend
   npm install
   npm start
   ```

4. Start the website in another terminal:

   ```sh
   cd frontend
   npm install
   npm run dev
   ```

## Run the backend with Docker

After configuring `backend/.env` as described above, build and run the backend from the repository root:

```sh
docker build -t pulseworks-backend ./backend
docker run --name pulseworks-backend --env-file backend/.env -p 5000:5000 -v pulseworks-uploads:/app/uploads pulseworks-backend
```

The backend connects to the MongoDB URI and external services configured in `backend/.env`. The named volume preserves uploaded files across container restarts.

The Vite development server proxies `/api` requests to the backend on port `5000`. The backend stores users, tasks, teams, projects, task comments, legacy team roster entries, activity, contact-directory entries, audit records, and uploaded-file metadata in MongoDB Atlas. Uploaded files are stored in Cloudinary under `pulsework/uploads`, and a local copy is retained for the app's existing download route. Passwords are hashed before storage; login sessions use HTTP-only cookies. New visitors land on a public page with sign-in and registration forms. Register a new account there, since Supabase accounts are not automatically migrated.

## Roles and permissions

Only `admin` and `user` roles are supported. Public registration always creates a `user`; a role supplied by the browser is rejected. To bootstrap the first admin, update a trusted account's `role` to `admin` directly in MongoDB using private database access. Once signed in, admins can create accounts, assign either role, edit account details, and delete other accounts in **Directory**. The final active admin cannot be demoted or deleted, and an admin cannot delete their own signed-in account.

Admins can view and manage all tasks, users, teams, projects, files, legacy contacts, and audit logs. Users can view all tasks in their teams' projects, including titles, descriptions, assignee names, priorities, deadlines, and statuses. They can change status only on tasks assigned to their own account, comment on team tasks, view teams and projects they belong to, and access files they uploaded or files attached to accessible team tasks. Users cannot create, assign, edit task details, or delete tasks; manage registered accounts, teams, or projects; edit legacy contacts; or delete another person's files. API permissions are enforced on the server using the account role loaded from MongoDB, not a role supplied by the client. Unauthenticated protected API requests return `401`; authenticated users without permission receive `403`.

The real `Team` and `Project` collections use MongoDB ObjectId references to registered `User` records. A project belongs to a team; its members must belong to that team. Existing flat team-roster records (`TeamMember`) and contact-directory records (`Employee`) remain separate for compatibility. Only admins can manage the legacy roster and contacts. Existing records are preserved. Legacy tasks without a project remain admin-visible but are not exposed to users until an admin links them to a project in their team.

The server stores successful sign-ins/sign-outs, account registrations and changes, task changes, team/project changes, comments, legacy directory changes, and file uploads/downloads/deletions in MongoDB. Audit records include the actor, action, target, and changed field names, but never passwords, session tokens, or AI chat contents. Admins can view the latest 100 records from **Audit Logs**; records do not expire automatically.

Tasks are assigned to a login account separately from the legacy roster name. Admins can assign tasks to active accounts; assigning a regular user requires a project in that user's team. Users can update status only when a task is assigned to them and belongs to a team they can access; other team tasks are read-only to them. New task statuses are `todo`, `in_progress`, `review`, and `done`; the dashboard reports progress across the user's visible team tasks.

The main protected API endpoints are `/api/users`, `/api/teams`, `/api/projects`, `/api/dashboard/summary`, `/api/tasks`, `/api/tasks/:taskId/comments`, `/api/notifications`, `/api/uploads`, and `/api/audit-logs`. The existing `/api/employees` endpoints remain for admin-managed external contacts. The signed-in app includes a floating, read-only AI assistant; admins can ask about all tasks, while users' assistant context is limited to tasks they can access. It sends that task context and conversation to Google Gemini. `GEMINI_MODEL` is optional and defaults to `gemini-3.8-flash`; if you already have `GEMINI_MODEL` set in `backend/.env`, update it to a currently supported model.

## Realtime updates

The backend and Socket.IO share the same HTTP server on port `5000`; no separate realtime process is required. Install dependencies with `npm install` in the repository root and in `backend/`, then run the frontend with `npm run dev` and the backend with `npm start` from `backend/`. Vite proxies `/socket.io` to the backend for local development. For a separately hosted frontend/API, set frontend `VITE_SOCKET_URL` to the backend origin and configure backend `CLIENT_ORIGIN` to the frontend origin.

Socket connections authenticate with the existing HTTP-only `pulsework_session` JWT cookie. The browser does not need access to the token. Each connected user joins their own room and current team rooms; admins also join the admin room. `join_team` verifies current team membership, and `join_task` verifies task visibility before joining. Team membership changes remove affected sockets from previous rooms; logout, account deletion, and role changes disconnect existing sockets.

Server-to-client events:

- `task_created`, `task_assigned`, `task_updated`, `task_status_changed`, and `task_deleted` update the task board and notify authorized team members/admins.
- `task_removed` removes tasks from the previous team's board after a project/team move.
- `team_activity` updates the dashboard's Team Activity feed.
- `new_comment` and `comment_deleted` update open task discussions.
- `new_notification` adds a persisted notification and updates the unread count.
- `team_membership_updated` and `team_deleted` refresh team access and data.

Client-to-server events are `join_team`, `leave_team`, `join_task`, `leave_task`, and `send_comment`. Payloads accept only the required team/task IDs and comment text; identity is taken from the authenticated socket, never from client-provided user IDs. Comments can also be posted through the existing protected `POST /api/tasks/:taskId/comments` endpoint, which broadcasts the same `new_comment` event.

Notifications are stored in MongoDB and remain after logout. `GET /api/notifications` returns the signed-in user's inbox and unread count; `PATCH /api/notifications/:notificationId/read` and `PATCH /api/notifications/read-all` mark owned notifications as read. Deadline reminders are created once per assigned task/deadline when the deadline is within 24 hours; the backend checks every 15 minutes.

Run the database-independent authorization and socket checks from the repository root with `node --test backend/tests/*.test.js`. The app's production build and TypeScript checks are `npm run build` and `npm run typecheck`; a live login/CRUD/realtime check also requires the configured MongoDB and Cloudinary services.

The `backend/uploads/` directory is created automatically when the backend starts. Files in this directory are ignored by Git; configure persistent disk storage for this directory when deploying the backend.
