# ADR-002: IA Local en GPU (`CapabilityRouter` de 4 Niveles estilo Shelf)

- **Estado:** Aceptado (Fase 1 — 2026-12-18)
- **Ámbito:** BioHuman (F3) → Portable a `@swal/agent-kit/runtime` (Shelf, Fize, Gara-G, WorldExams)
- **Antecedentes:** Runtime WebLLM en Worker de Shelf y `ADR-005` (separación de runtimes WebGPU para evitar `device-lost` y duplicación de dependencias).

## Contexto

Queremos que cualquier app SWAL funcione **100% agéntica incluso offline** aprovechando la GPU del dispositivo cuando esté disponible (`WebGPU`), igual que Shelf. Sin embargo, los dispositivos móviles reales tienen restricciones severas:

- Presencia de `navigator.gpu` no implica suficiente RAM/VRAM para cargar un modelo cuantizado de 3B sin cierre de pestaña (OOM).
- Descargar 500 MB – 2 GB automáticamente en el primer arranque destruye la experiencia PWA offline-first y consume datos móviles sin consentimiento.
- Mantener el contexto WebGPU cargado cuando el usuario cambia de app (o entra a `/entrenar` por 45 minutos) recalienta el teléfono y provoca `GPUDeviceLostInfo`.

## Decisión

Implementar un **`CapabilityRouter`** portable de 4 niveles que selecciona automáticamente la mejor capacidad disponible y degrada de forma elegante sin romper nunca la app:

| Nivel | Condición técnica | Runtime | Uso principal en BioHuman |
| :--- | :--- | :--- | :--- |
| **Tier 3 — WebGPU Full** | `navigator.gpu` + adaptador válido + `maxBufferSize >= 1 GiB` + dispositivo desktop o gama alta (`deviceMemory >= 8` o perfil validado) | WebLLM (`@mlc-ai/web-llm`) en Web Worker dedicado, modelo `q4f16_1` de 1.5B–3B | Diseño y ajuste completo de rutinas/programas, resumen de historial, tool calling multi-paso |
| **Tier 2 — WebGPU Móvil Ligero** | `navigator.gpu` + móvil con memoria moderada (`deviceMemory` 4–6 GB o límites WebGPU conservadores) | WebLLM en Web Worker dedicado, micro-modelo 0.5B–1B (`q4f16_1`) | *Intent routing* y tool calling puntual en `<AgentBar/>` (ajustar descanso, sustituir ejercicio, registrar serie por voz) |
| **Tier 1 — Cero Descarga (Default inmediato)** | Cualquier navegador (con o sin GPU), o usuario que no descargó modelo | Built-in AI del navegador (si existe `LanguageModel` / Prompt API) + motor determinista local (`rules.ts` + parser de comandos + búsqueda difusa) | Progresión automática, sugerencia de deload, registro rápido estructurado, sustitución por músculo/equipo 100% offline y 0 MB extra |
| **Tier 0 — Offload a Nodo Propio** | Usuario emparejado con su PC o nodo **Xavier** en LAN / Edge Mesh | Inferencia delegada cifrada (`swal-env/1`) hacia el nodo personal | Ejecutar modelos grandes locales del PC desde el teléfono sin gastar batería ni VRAM móvil |

## Reglas obligatorias de ingeniería y UX

1. **Cero descarga silenciosa (Opt-in estricto):** La app arranca en **Tier 1** en < 200 ms. Solo cuando el usuario abre `/agente` y pulsa **"Activar IA local en GPU"**, se ejecuta el diagnóstico real del adaptador, se muestra el tamaño exacto de descarga (ej. `~650 MB` o `~1.8 GB`), y se descarga en `Cache API` / OPFS con barra de progreso, botón de cancelar y botón de **Eliminar modelo y liberar espacio**.
2. **Aislamiento en Web Worker:** Todo el código de `@mlc-ai/web-llm` se carga por `import()` dinámico exclusivamente dentro de `webllm.worker.ts`. El bundle inicial de Astro/Svelte tiene **0 KB** de runtime LLM.
3. **Ciclo de vida de VRAM y recuperación:**
   - Si la pestaña pasa a segundo plano (`visibilitychange === "hidden"`) durante más de 120 s (configurable), el Worker descarga el motor para liberar memoria móvil; recarga desde caché local al volver a usar `<AgentBar/>`.
   - Ante `device-lost` o error OOM, el router degrada automáticamente a Tier 1, registra un evento local (sin telemetría externa) y notifica al usuario sin perder su entrenamiento activo.
4. **Salida estructurada y una sola ronda de reparación:** El prompt local exige JSON estricto contra las acciones del `ActionRegistry`. Si falla `validate()`, el router devuelve la lista exacta de errores al modelo una sola vez (máximo 1 *repair round*) antes de mostrar un fallback amigable.

## Consecuencias

- **Positivas:** Funciona en teléfonos viejos (Tier 1), teléfonos modernos con GPU (Tier 2), PCs con GPU como RX 6600 (Tier 3) y nodos Xavier (Tier 0) bajo una sola API.
- **Compromisos:** La calidad de generación libre en modelos 0.5B–1B es limitada; por eso Tier 2 se enfoca en *intent routing* y tool calling acotado, mientras la planificación pesada puede hacerse en Tier 3, Tier 0 (Xavier) o mediante un agente externo (`/agente` JSON o MCP).
