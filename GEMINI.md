# Reglas del Proyecto - Simracing Hub

## Stack Tecnológico Obligatorio
- Framework: Next.js (App Router) con TypeScript estricto (`strict: true`, prohibido usar `any`).
- Estilos: Tailwind CSS (estética oscura tipo telemetría / esports).
- Base de datos y Auth: Supabase (PostgreSQL) + Prisma ORM.
- Validación: Zod en todos los Server Actions y Route Handlers.

## Flujo de Trabajo y Mentoría (Obligatorio)
1. **Planificación antes de codificar:** Antes de crear o modificar más de 2 archivos, presentá un breve plan de qué archivos vas a tocar y por qué.
2. **Explicación de Backend:** Cada vez que modifiques `prisma/schema.prisma`, crees una migración o escribas una consulta compleja, explicame en 3 o 4 puntos qué hace a nivel SQL y qué problemas de integridad o rendimiento resuelve.
3. **Transacciones y Seguridad:** Toda operación que afecte más de una tabla (como registrar un voto y actualizar `post.score`) debe ir dentro de `prisma.$transaction`. Validá siempre que el usuario esté autenticado en el servidor antes de mutar datos.
4. **Entregas chicas:** Implementá una funcionalidad vertical completa por vez, sin agregar librerías innecesarias.