# Arquitectura de Base de Datos - Simracing Hub

Motor: PostgreSQL (Supabase)
ORM: Prisma

## Entidades y Relaciones

### 1. `profiles` (Usuarios de la comunidad)
Extiende el usuario autenticado de Supabase Auth.
- `id`: String (UUID, Primary Key, coincide con `auth.users.id`)
- `username`: String (Unique, requerido — ej: "marto36")
- `twitch_username`: String (Unique, opcional — canal de Twitch para detectar si está en vivo)
- `iracing_name`: String (Opcional — nombre en pista para identificar pilotos)
- `avatar_url`: String (Opcional)
- `role`: Enum (`ADMIN`, `STREAMER`, `MEMBER` — default: `MEMBER`)
- `created_at`: DateTime (default: `now()`)

### 2. `stream_statuses` (Radar "En Vivo" de amigos)
Relación 1 a 1 con `profiles`. Permite saber rápido quién está stremeando sin consultar la API de Twitch en cada carga de página.
- `id`: String (UUID, Primary Key)
- `user_id`: String (Unique, Foreign Key -> `profiles.id`, `onDelete: Cascade`)
- `is_live`: Boolean (default: `false`)
- `stream_title`: String (Opcional — ej: "Practica GT3 en Spa")
- `game_name`: String (Opcional — ej: "iRacing")
- `source`: Enum (`MANUAL`, `TWITCH_WEBHOOK` — indica si avisó a mano o lo detectó la API)
- `updated_at`: DateTime (`@updatedAt`)

### 3. `posts` (Publicaciones del feed estilo mini-Reddit)
- `id`: String (UUID, Primary Key)
- `author_id`: String (Foreign Key -> `profiles.id`, `onDelete: Cascade`)
- `title`: String (Requerido, máx. 140 caracteres)
- `content`: Text (Opcional — descripción o contexto del post)
- `category`: Enum (`CLIP`, `INCIDENTE`, `SETUP`, `MEME`, `DEBATE`)
- `media_url`: String (Opcional — link a clip de Twitch/YouTube o captura en Supabase Storage)
- `score`: Int (default: `0` — caché del conteo neto de votos para ordenar rápido el feed)
- `created_at`: DateTime (default: `now()`)
- `updated_at`: DateTime (`@updatedAt`)

### 4. `comments` (Comentarios con soporte para respuestas)
- `id`: String (UUID, Primary Key)
- `post_id`: String (Foreign Key -> `posts.id`, `onDelete: Cascade`)
- `author_id`: String (Foreign Key -> `profiles.id`, `onDelete: Cascade`)
- `parent_id`: String (Opcional, Foreign Key -> `comments.id` — permite respuestas anidadas de 1 nivel)
- `content`: Text (Requerido)
- `created_at`: DateTime (default: `now()`)

### 5. `votes` (Sistema de Upvotes / Downvotes)
- `id`: String (UUID, Primary Key)
- `user_id`: String (Foreign Key -> `profiles.id`, `onDelete: Cascade`)
- `post_id`: String (Foreign Key -> `posts.id`, `onDelete: Cascade`)
- `value`: Int (Solo permite `1` para upvote o `-1` para downvote)
- `created_at`: DateTime (default: `now()`)
- **Restricción crítica:** `@@unique([user_id, post_id])` -> Impide a nivel de base de datos que un mismo usuario vote dos veces el mismo post.

## Índices recomendados para rendimiento
- `posts(category, created_at DESC)`: Acelera el filtrado por etiquetas y orden cronológico.
- `posts(score DESC)`: Acelera el ordenamiento por "Destacados / Hot".
- `comments(post_id, created_at ASC)`: Acelera la carga del hilo de comentarios de un post.	