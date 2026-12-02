# Pulsework

## Run locally

1. Configure `MONGO_URI` in `backend/.env` with your MongoDB Atlas connection string.
2. Set `JWT_SECRET` in `backend/.env` to a private random value of at least 32 characters and set `CLIENT_ORIGIN` to your website origin. See `backend/.env.example`.
3. Start the API in one terminal:

   ```sh
   cd backend
   npm install
   npm start
   ```

4. Start the website in another terminal:

   ```sh
   npm install
   npm run dev
   ```

The Vite development server proxies `/api` requests to the backend on port `5000`. The backend stores users, tasks, team members, activity, directory entries, and uploaded-file metadata in MongoDB Atlas. Uploaded files are stored privately in the repository's `upload/` directory and can only be accessed through authenticated API routes. Passwords are hashed before storage; login sessions use HTTP-only cookies. Register a new account in the app, since Supabase accounts are not automatically migrated.

The `upload/` directory is created automatically when the backend starts. Files in this directory are ignored by Git; configure persistent disk storage for this directory when deploying the backend.
