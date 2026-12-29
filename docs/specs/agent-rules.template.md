# BioHuman — Reglas Oficiales para Agentes Generadores de Rutinas (`biohuman/agent-plan-v1`)

> **URL canónica en producción (F2+):** `https://biohuman.swal.network/agent-rules.md`
> **Índice compacto de ejercicios (302 slugs exactos):** `https://biohuman.swal.network/exercises-index.json`
> **Propósito:** Cualquier agente de IA (Gemini, Claude, ChatGPT, Xavier o modelo local WebGPU) debe seguir estas reglas para emitir un archivo JSON 100% importable en BioHuman (`/agente`) sin errores de validación.

---

## 1. Formato obligatorio de salida

Devuelve **un único bloque JSON válido** (sin comentarios, sin comas colgantes, sin claves desconocidas) que cumpla el esquema `biohuman/agent-plan-v1`:

- `"schema"`: DEBE ser exactamente `"biohuman/agent-plan-v1"`.
- `"generatedAt"`: Timestamp ISO-8601 UTC (ej. `"2026-12-18T17:15:00Z"`).
- `"generatedBy"`: Identificador corto del agente (ej. `"gemini"`, `"claude"`, `"chatgpt"`, `"xavier"`, `"webllm-local"`).
- `"summary"`: Resumen claro de 1–2 frases en el idioma del usuario.
- `"safetyNotes"`: Array de 1–3 notas breves de uso responsable (no médicas).
- `"customExercises"`: Array opcional de ejercicios nuevos **solo** cuando el ejercicio no exista en `exercises-index.json`.
- `"routines"`: Array no vacío (1 a 14 rutinas) en formato `RoutineV2`.
- `"program"`: Objeto opcional que distribuye las rutinas en semanas y días.

---

## 2. Reglas de referencias de ejercicios (`ref`)

1. **Prioriza siempre el catálogo oficial (`wg:<slug>`):**
   - Consulta `/exercises-index.json` y usa el `id` exacto (ej. `"wg:pull-up"`, `"wg:inverted-row"`, `"wg:push-up"`).
   - **Prohibido inventar slugs `wg:*`.** Si un `wg:<slug>` no existe en el índice, BioHuman rechazará el plan.
2. **Cuando el ejercicio no exista en los 302 oficiales, usa `custom:<slug>`:**
   - El `<slug>` debe ser `kebab-case` ASCII en minúsculas (`^[a-z0-9]+(?:-[a-z0-9]+)*$`), ej. `"custom:wall-chin-tuck"`.
   - Declara obligatoriamente ese ejercicio dentro de `"customExercises"` con:
     - `"slug"` (sin prefijo `custom:`)
     - `"name"` (inglés o internacional)
     - `"name_es"` (español)
     - `"muscleGroup"` (ej. `"back"`, `"chest"`, `"shoulders"`, `"core"`, `"legs"`, `"arms"`, `"neck"`, `"full_body"`)
     - `"equipment"` (ej. `"Bodyweight"`, `"Pull-up Bar"`, `"Parallel Bars"`, `"Resistance Band"`, `"Wall"`, `"Dumbbells"`)
     - `"exerciseType"`: uno de `"weight_reps" | "bodyweight_reps" | "assisted_bodyweight" | "duration" | "distance_duration"`
     - `"instructions"`: descripción técnica breve (máx. 400 caracteres).

---

## 3. Reglas de `routines[]` (`RoutineV2`) e `items[]`

Cada rutina en `"routines"` DEBE contener:
- `"v"`: `2` (entero literal)
- `"id"`: identificador único `kebab-case` (ej. `"ag-espalda-a"`)
- `"name"`: nombre legible (2–80 caracteres)
- `"kind"`: `"strength" | "hypertrophy" | "calisthenics" | "mobility" | "cardio" | "mixed"`
- `"updatedAt"`: ISO-8601 UTC
- `"items"`: array de 1 a 25 ejercicios

Cada ítem en `"items"` DEBE contener:
- `"ref"`: `"wg:<slug>"` o `"custom:<slug>"`
- `"mode"`: `"reps" | "time" | "cardio"`
- `"sets"`: entero `1..20`
- `"reps"`: entero `1..200` si `mode === "reps"` (de lo contrario `0`)
- `"repsMin"`: opcional; si se incluye, entero `1 <= repsMin <= reps`
- `"weightKg"`: número `>= 0` (`0` si es peso corporal)
- `"durationS"`: entero `1..7200` si `mode === "time"`, `1..28800` si `mode === "cardio"`, `0` si `mode === "reps"`
- `"distanceM"`: número `>= 0` (`0` si no aplica)
- `"restS"`: entero `0..600` (segundos de descanso entre series)
- `"prog"`: `"none" | "linear" | "double" | "greyskull" | "time"`
- `"goal"`: `"strength" | "hypertrophy" | "endurance" | "mobility" | "skill"`
- `"notes"`: opcional (máx. 240 caracteres, técnica o RIR objetivo; nunca datos médicos)

---

## 4. Reglas de `program` (opcional)

- `"id"`: `kebab-case` único (ej. `"program-ag-2026-12-21"`)
- `"name"`: nombre del bloque (2–80 caracteres)
- `"goal"`: `"strength" | "hypertrophy" | "endurance" | "mobility" | "skill"`
- `"startDate"`: `"YYYY-MM-DD"`
- `"weeks"`: entero `1..52`
- `"daysPerWeek"`: entero `1..7`
- `"days"`: array de `{ "week": 1..weeks, "day": 1..7, "routineId": "<id en routines[]>" }`
- `"deload"`: opcional `{ "everyNWeeks": 3..12, "factor": 0.5..0.9, "reactive": boolean }`
- `"source"`: `"user"`

---

## 5. Prohibiciones estrictas (seguridad y privacidad)

- **Cero campos médicos:** No incluyas campos como `injuries`, `diagnosis`, `medications`, `symptoms`, `medicalNotes` ni prescripciones clínicas. BioHuman es una herramienta de entrenamiento general, no un dispositivo médico.
- **Cero claves inventadas:** Todo campo fuera del contrato será rechazado por el validador.
- **Auto-reparación:** Si el usuario te pega un reporte de errores del validador de BioHuman, corrige únicamente los campos señalados y devuelve el JSON completo corregido.
