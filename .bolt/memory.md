# Project memory

## Product intent & audience

- **Pulse Work AI** — AI-powered work/productivity platform.
- Audience: teams managing tasks, workflow, and collaboration.
- Core sections: Home (marketing landing), Dashboard (stats/insights), Tasks (kanban), Team (members).
- "Task 3" from an external task list was intentionally skipped; the other tasks were consolidated into one site.

## Brand personality & voice

- Name implies energy/pulse + AI + work.
- Custom logo: pulsing radio-wave icon in a blue-to-green gradient badge.
- Tone: professional, modern, productivity-focused.

## Visual design & UX direction

- Light theme.
- Blue-to-green gradient accents (logo and likely UI highlights).
- Dashboard: stat cards, completion-rate bar, task distribution, AI suggestions, recent-activity feed.
- Tasks: kanban board — To Do, In Progress, Review, Done; create/move/complete/delete; fields include priority, assignee, due date.
- Team: member cards with initials avatars, roles, completion counts; add-member capability.
- Icons from `lucide-react`.

## Decisions, constraints & rationale

- Stack: Vite + React + JavaScript, Tailwind CSS, Lucide React, `@/` path alias.
- Data persists via database (seeded with sample tasks, 4 team members, activity entries).
- No extra UI/icon packages installed.
- Production build passed; no in-environment visual preview was performed.
- Built without an explicit task list — assistant inferred structure since the referenced tasks weren't in the project.

## Open questions & assumptions

- The external "task list" the user referenced isn't stored in the project; exact scope of tasks 1, 2, 4+ is assumed/inferred.
- "Task 3" content is unknown — may need to be clarified if user wants it added later.
- Visual/UI adjustments may be requested after user reviews each section.