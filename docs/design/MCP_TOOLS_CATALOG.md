# Catálogo Versionado de Herramientas MCP — BioHuman (`v1`)

- **Transporte:** Streamable HTTP (`POST /mcp`), revisiones `2025-11-25` y `2025-06-18`
- **Autorización:** OAuth 2.1 + PKCE con scopes granulares y conexiones independientes revocables (Fase 5)
- **Fuente de verdad:** Generado automáticamente desde `ActionRegistry` (`src/lib/biohuman-agent/actions.ts`) para garantizar paridad exacta con la UI y con la IA local WebGPU.

---

## 1. Matriz de herramientas

| Herramienta MCP | Acción en `ActionRegistry` | Riesgo | Scope OAuth requerido | Aprobación humana | Reversible (`Undo`) |
| :--- | :--- | :---: | :--- | :---: | :---: |
| `biohuman_profile_get` | `biohuman.profile.get` | `read` | `biohuman:profile:read` | No | N/A |
| `biohuman_exercises_search` | `biohuman.exercises.search` | `read` | *(público o cualquier scope)* | No | N/A |
| `biohuman_routines_list` | `biohuman.routines.list` | `read` | `biohuman:routines:read` | No | N/A |
| `biohuman_routine_get` | `biohuman.routines.get` | `read` | `biohuman:routines:read` | No | N/A |
| `biohuman_program_get` | `biohuman.program.get` | `read` | `biohuman:programs:read` | No | N/A |
| `biohuman_history_summary` | `biohuman.history.summary` | `read` | `biohuman:sessions:read` | No | N/A |
| `biohuman_progress_metrics` | `biohuman.progress.metrics` | `read` | `biohuman:sessions:read` | No | N/A |
| `biohuman_plan_validate` | `biohuman.plan.validate` | `read` | *(público o cualquier scope)* | No | N/A |
| `biohuman_plan_propose` | `biohuman.plan.propose` | `propose` | `biohuman:routines:propose` | **Sí (bandeja UI)** | Sí |
| `biohuman_routine_upsert` | `biohuman.routine.upsert` | `write` | `biohuman:routines:write` | Solo si grant es `propose-only` | **Sí (AuditLog + Undo)** |
| `biohuman_program_schedule` | `biohuman.program.schedule` | `write` | `biohuman:programs:write` | Solo si grant es `propose-only` | **Sí (AuditLog + Undo)** |
| `biohuman_custom_exercise_upsert` | `biohuman.exercise.upsertCustom` | `write` | `biohuman:routines:write` | Solo si grant es `propose-only` | **Sí** |
| `biohuman_workout_log_set` | `biohuman.workout.logSet` | `write` | `biohuman:sessions:write` | Opt-in sesión activa | **Sí** |

---

## 2. Operaciones explícitamente SIN herramienta MCP (por diseño)

Por seguridad y privacidad, las siguientes operaciones **nunca** se exponen por MCP:
- Eliminar cuenta o purgar historial completo (`sessions`).
- Exportar o modificar secretos de bóveda (`@swal/vault`) o contraseñas de respaldo.
- Leer o publicar actividades de **Strava** (permanece aislado).
- Leer o modificar perfil dietario médico/alérgenos de OrionHealth o notas marcadas como privadas.
- Ejecutar cambios de permisos/grants de otras conexiones MCP.

---

## 3. Contrato de idempotencia y auditoría

- Toda herramienta `propose` o `write` acepta `idempotencyKey` (UUID/ULID) para evitar duplicaciones por reintentos de agentes.
- Cada invocación autenticada registra un evento de auditoría:
  `{ id, timestamp, connectionId, clientName, toolName, scope, risk, status, entityIds, beforeHash, afterHash }`
- **Exclusión obligatoria en auditoría:** nunca guardar tokens, secretos ni texto libre sensible en el log.
