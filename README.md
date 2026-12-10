# SimuHub

Full-stack community platform built for a simracing group—designed to keep clips, setups, short voice notes, polls, and quick multiplayer minigames out of endless group chat scroll.

> **Live Demo:** [simuhub.vercel.app](https://simuhub.vercel.app)  
> *Note: The live instance is actively used by a real friend group, so feed posts contain unfiltered user-generated community banter.*

<!-- Replace with a clean screenshot or short GIF recorded from a clean feed state -->
<!-- ![SimuHub Preview](./docs/preview.png) -->

---

## Core Features

- **Flat, Mobile-First Feed:** Reddit-inspired layout built with theme-aware CSS variables (dark/light mode) and tuned for iOS Safari (no input auto-zoom, safe-area support, zero horizontal overflow).
- **Rich Post Composer:** Supports text, lightweight clickable Twitch clip previews, image uploads (up to 5 MB with `Ctrl+V` clipboard paste and native `<dialog>` zoom lightbox), polls, and smart category auto-detection (`Clip`, `Incidente`, `Setup`, `Meme`, `Debate`).
- **20-Second Browser Voice Notes:** Built-in `MediaRecorder` capture paired with a custom `PostAudioPlayer` (exclusive playback across the feed, seeking, and `1x / 1.5x / 2x` speed toggle).
- **Automatic Twitch Live Detection:** OAuth + Twitch EventSub webhooks automatically surface live community streams with zero manual status toggles.
- **Profiles, Steam-Style Wall & Notifications:** Activity tabs (`Posts` / `Comments`), always-visible profile wall, iRacing driver handle display, independent avatar/banner uploads, and an in-app notifications modal for post comments and wall messages.
- **Full Account Lifecycle:** Server-side self-service account deletion with transactional Postgres cleanup, Supabase Storage file removal, and Supabase Auth admin deletion.
- **Community Moderation (`Comisarios`):** Peer-driven post flagging and voting workflow.
- **Real-Time Minigames (`/play`):** Reaction-time challenges (*Largada de Semáforo* and *Clavá el Freno*) with Postgres-backed leaderboards and ephemeral multiplayer rooms powered by Supabase Realtime.

---

## Key Technical Decisions

- **Solving broken WebM audio durations:** Chrome's `MediaRecorder` emits WebM files without duration headers (`audio.duration === Infinity`). Recording duration is tracked client-side, persisted in Postgres, and used by `PostAudioPlayer` as a reliable fallback for progress bars and scrubbing.
- **Performance over heavy embeds:** Replaced heavyweight Twitch `<iframe>` embeds in the feed with lightweight clickable previews, and used native lazy-loaded `<img>` elements to keep scrolling smooth on mobile and avoid image-optimization quota spikes.
- **Client-side timing for multiplayer reflex games:** Reaction times in `/play` are measured locally on the client to prevent network latency and clock skew from corrupting results, while Supabase Realtime handles room presence and state sync.
- **Strict server-side account deletion:** Account removal authenticates via `supabase.auth.getUser()` (never trusting a client-supplied user ID), cleans up Storage buckets on a best-effort basis, deletes relational records inside `prisma.$transaction`, and removes the auth user through a server-only `service_role` client.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Framework & Language** | Next.js (App Router), React, TypeScript |
| **Styling & UI** | Tailwind CSS, CSS Variables (Light/Dark), Native `<dialog>` modals |
| **Database & ORM** | PostgreSQL, Prisma ORM |
| **Backend Services** | Supabase (Auth, Storage, Realtime), Next.js Server Actions |
| **Validation & Integrations** | Zod, Twitch API (OAuth & Webhooks) |
| **Deployment** | Vercel |

---

## Author

**Martín Videla** — [Portfolio](https://martin-videla-portfolio.vercel.app/)
