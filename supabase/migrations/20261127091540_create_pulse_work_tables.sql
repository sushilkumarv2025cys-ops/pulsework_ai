/*
# Pulse Work AI initial schema

1. New Tables
- `tasks`: work items with title, description, status (todo/in_progress/review/done), priority, assignee name, due date, completion flag.
- `team_members`: name, role, avatar seed color, tasks completed count, active flag.
- `activity_log`: feed of recent work events with actor, action, target, and timestamp.

2. Security
- Enable RLS on all three tables.
- This is a single-tenant app with no sign-in, so policies allow anon + authenticated CRUD with USING/WITH CHECK (true), documented as intentionally shared data.
- Grant SELECT/INSERT/UPDATE/DELETE to anon + authenticated on all tables.
*/

CREATE TABLE IF NOT EXISTS tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text DEFAULT '',
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'review', 'done')),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  assignee text DEFAULT 'Unassigned',
  due_date date,
  completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  role text NOT NULL DEFAULT 'Member',
  color text NOT NULL DEFAULT '#0EA5E9',
  tasks_completed integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor text NOT NULL,
  action text NOT NULL,
  target text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON tasks TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON team_members TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON activity_log TO anon, authenticated;

DROP POLICY IF EXISTS "tasks_select" ON tasks;
CREATE POLICY "tasks_select" ON tasks FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "tasks_insert" ON tasks;
CREATE POLICY "tasks_insert" ON tasks FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "tasks_update" ON tasks;
CREATE POLICY "tasks_update" ON tasks FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "tasks_delete" ON tasks;
CREATE POLICY "tasks_delete" ON tasks FOR DELETE
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "team_select" ON team_members;
CREATE POLICY "team_select" ON team_members FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "team_insert" ON team_members;
CREATE POLICY "team_insert" ON team_members FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "team_update" ON team_members;
CREATE POLICY "team_update" ON team_members FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "team_delete" ON team_members;
CREATE POLICY "team_delete" ON team_members FOR DELETE
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "activity_select" ON activity_log;
CREATE POLICY "activity_select" ON activity_log FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "activity_insert" ON activity_log;
CREATE POLICY "activity_insert" ON activity_log FOR INSERT
TO anon, authenticated WITH CHECK (true);
