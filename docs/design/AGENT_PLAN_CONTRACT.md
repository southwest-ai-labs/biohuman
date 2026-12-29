# Contrato de Intercambio de Planes con Agentes (`biohuman/agent-plan-v1`)

- **Versión:** `1.0.0` (`biohuman/agent-plan-v1`)
- **Schema JSON formal:** `docs/specs/agent-plan-v1.schema.json`
- **Alineación:** Envuelve directamente `RoutineV2`, `Program` y `CustomExercise` de `src/lib/model/types.ts` y reutiliza `src/lib/store/validate.ts`.

---

## 1. Estructura del sobre JSON

```json
{
  "schema": "biohuman/agent-plan-v1",
  "generatedAt": "2026-12-18T17:15:00Z",
  "generatedBy": "gemini",
  "summary": "Bloque de 4 semanas para postura, espalda media y calistenia base (3 días/semana).",
  "safetyNotes": [
    "Plan editable de entrenamiento general; ajusta carga o detén cualquier ejercicio si hay molestia."
  ],
  "customExercises": [
    {
      "slug": "wall-chin-tuck",
      "name": "Wall Chin Tuck",
      "name_es": "Retracción cervical en pared",
      "muscleGroup": "neck",
      "equipment": "Wall",
      "exerciseType": "duration",
      "instructions": "Apoya occipucio y espalda alta contra la pared, lleva la barbilla suave hacia atrás sin inclinar la cabeza."
    }
  ],
  "routines": [
    {
      "v": 2,
      "id": "ag-espalda-postura-a",
      "name": "Espalda Media y Postura A",
      "kind": "strength",
      "updatedAt": "2026-12-18T17:15:00Z",
      "items": [
        {
          "ref": "wg:scapular-pull-up",
          "mode": "reps",
          "sets": 3,
          "repsMin": 8,
          "reps": 12,
          "weightKg": 0,
          "durationS": 0,
          "distanceM": 0,
          "restS": 90,
          "prog": "double",
          "goal": "strength"
        },
        {
          "ref": "wg:inverted-row",
          "mode": "reps",
          "sets": 4,
          "repsMin": 6,
          "reps": 10,
          "weightKg": 0,
          "durationS": 0,
          "distanceM": 0,
          "restS": 120,
          "prog": "double",
          "goal": "strength"
        },
        {
          "ref": "custom:wall-chin-tuck",
          "mode": "time",
          "sets": 3,
          "reps": 0,
          "weightKg": 0,
          "durationS": 20,
          "distanceM": 0,
          "restS": 45,
          "prog": "time",
          "goal": "mobility"
        }
      ]
    }
  ],
  "program": {
    "id": "program-ag-2026-12-21",
    "name": "Postura y Calistenia (4 semanas)",
    "goal": "strength",
    "startDate": "2026-12-21",
    "weeks": 4,
    "daysPerWeek": 3,
    "days": [
      { "week": 1, "day": 1, "routineId": "ag-espalda-postura-a" },
      { "week": 1, "day": 3, "routineId": "ag-espalda-postura-a" },
      { "week": 1, "day": 5, "routineId": "ag-espalda-postura-a" }
    ],
    "deload": { "everyNWeeks": 4, "factor": 0.7, "reactive": true },
    "source": "user"
  }
}
```

---

## 2. Reglas duras de validación (`src/lib/biohuman-agent/agent-plan.ts`)

1. **Higiene de árbol JSON (`safeTree`):** Prohibido `__proto__`, `constructor`, `prototype`, profundidad excesiva (> 12) o payload mayor a `512 KB`.
2. **Prohibición de campos médicos:** El validador recorre todas las claves y rechaza cualquier objeto que incluya `injuries`, `injury`, `diagnosis`, `medications`, `medication`, `symptoms`, `clinical`, `medical`, `prescription`.
3. **Resolución estricta de ejercicios:**
   - Si `ref` empieza por `wg:`, el `<slug>` debe existir exactamente en `src/data/exercises.json`. Si no existe, se recolecta el error con hasta **3 sugerencias** del buscador difuso (`search()`).
   - Si `ref` empieza por `custom:`, el `<slug>` (kebab-case `^[a-z0-9]+(?:-[a-z0-9]+)*$`) debe estar declarado en `customExercises[]` del mismo sobre o ya existir en el store local `customExercises`.
   - Cualquier otro prefijo se rechaza.
4. **Coherencia de modalidad por ítem:**
   - `sets`: entero `1..20`.
   - `restS`: entero `0..600`.
   - `mode === "reps"`: `reps` entero `1..200`; si `repsMin` existe, `1 <= repsMin <= reps`.
   - `mode === "time"`: `durationS` entero `1..7200`.
   - `mode === "cardio"`: `durationS` entero `1..28800` y `distanceM` número `>= 0` (si `distanceM === 0`, permitido solo en cardio estacionario).
5. **Integridad de `program` (opcional):**
   - Cada `days[].routineId` debe coincidir con un `id` presente en `routines[]` del sobre o en las rutinas locales existentes.
   - `weeks`: entero `1..52`, `daysPerWeek`: entero `1..7`, `day`: entero `1..7`.
6. **Recolección total de errores (1 ronda de reparación):**
   - Nunca lanzar en el primer error; acumular todos los errores con ruta JSON exacta (ej. `routines[0].items[2].ref`) y sugerencias de corrección para que el usuario o el `CapabilityRouter` los devuelvan al agente en una sola ronda.

---

## 3. Dependencia técnica a resolver en Fase 2 (`FEAT-041`)

En el código actual, `src/lib/store/validate.ts` y `src/lib/model/catalogue.ts` ya contemplan referencias `custom:<slug>`, pero `src/lib/session.ts` todavía consulta únicamente los 302 ejercicios `wg:*` de `training.ts`. **Antes de activar el importador de planes en F2**, `session.ts` debe unificarse sobre `exByRef()` de `model/catalogue.ts` alimentado con el store `customExercises` de `biohuman-v1`.
