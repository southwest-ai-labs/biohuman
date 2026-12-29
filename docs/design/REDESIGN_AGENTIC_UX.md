# Rediseño UX/UI — BioHuman 100% Agentic (Mobile-First sobre `@swal/ui` Bone)

- **Fecha:** 2026-12-18
- **Sistema de diseño:** `@swal/ui` (tema **Bone Warm Minimalist**, claro/oscuro/sistema)
- **Resolución prioritaria:** Móvil vertical (`390x844`) con uso a una mano en parque de calistenia / gimnasio, escalando limpiamente a desktop (`1440x900`).

---

## 1. Diagnóstico de la UI actual y objetivos del rediseño

La UI vigente cubre bien las funciones básicas pero arrastra fricciones acumuladas del template inicial:
- `TrainingApp.svelte` conserva ~46 paneles `.panel` manuales, `window.confirm` nativos y navegación fragmentada en 7+ destinos.
- No existe punto de entrada agéntico visible ni flujo para importar/exportar rutinas generadas por agentes.
- Existe un bug conocido de contraste en botones *ghost* en modo oscuro (`FEAT-038`).

**Objetivo del rediseño:** Pasar a una interfaz calmada, táctil y centrada en la acción donde el agente es un **co-piloto de primera clase** (barra de intención + tarjetas de diff aprobables), no un chat invasivo.

---

## 2. Arquitectura de información (4 vistas principales)

Se consolida la navegación móvil en una **barra inferior de 4 pestañas** (`AppTabs.svelte`) y barra lateral/superior compacta en desktop:

| Pestaña | Ruta | Propósito principal | Acciones clave |
| :--- | :--- | :--- | :--- |
| **1. Hoy** | `/` | Tablero diario accionable | Tarjeta de la sesión programada hoy (botón grande **"Iniciar entrenamiento"**), racha y fatiga/recuperación, bandeja de propuestas pendientes del agente (`ProposalDiffCard`) y `<AgentBar/>` fija al alcance del pulgar. |
| **2. Entrenar** | `/entrenar` | Modo foco libre de distracciones | Registro rápido por modalidad (reps, lastre, asistencia, tiempo, cardio), temporizador de descanso persistente, botón rápido de voz/texto en `<AgentBar/>` compacto (*"hice 10 reps RIR 2, descansa 90s"*), corrección y deshacer sin `window.confirm`. |
| **3. Plan** | `/rutinas` (subvistas: Programa, Biblioteca 302+`custom:*`, Historial/Progreso) | Gestión de rutinas, catálogo y analíticas | Editor limpio, botón **"Exportar JSON"** por rutina/programa, biblioteca filtrable con los 906 SVG `currentColor`, gráficos SVG de volumen/1RM y propuestas de doble progresión. |
| **4. Agente** | `/agente` (subsección: Ajustes, Intercambio `.swalhealth.json`, Respaldo cifrado, Strava, Créditos) | Centro de control de IA y datos soberanos | 1) Intercambio universal con agentes (**Copiar Prompt + Reglas**, **Exportar contexto seguro**, **Pegar/Subir JSON**). 2) **IA local en GPU** (diagnóstico WebGPU, descarga/borrado opt-in del modelo). 3) **Conexiones MCP y cuenta opcional** (F5: scopes, interruptor maestro, auditoría). |

*(Las rutas existentes `/historial`, `/intercambio`, `/ajustes`, `/actividades`, `/privacidad`, `/creditos` y `/biblioteca/<slug>` se preservan sin romper deep links ni marcadores; se integran visualmente bajo el nuevo shell.)*

---

## 3. Componentes portables del Agentic UI Kit (`src/components/agent/`)

### A. `<AgentBar />`
- **Ubicación:** Anclada sobre el `TabBar` en **Hoy** y colapsable en **Entrenar**.
- **Modos:** Campo de texto corto + botón de dictado por voz (Web Speech API con fallback silencioso si no existe) + 3 chips contextuales rápidos (*"Ajustar a 20 min"*, *"Cambiar por calistenia"*, *"Analizar última semana"*).
- **Indicador de motor activo:** Píldora discreta que muestra el Tier real sin mentir (`Local · Reglas`, `GPU · 0.5B`, `GPU · 3B`, `Xavier`).

### B. `<ProposalDiffCard />`
- Renderiza cualquier propuesta pendiente (venga de WebGPU local, JSON pegado o MCP remoto).
- Muestra:
  - Origen (`Gemini JSON`, `IA Local GPU`, `MCP · Claude`), fecha y resumen en 1 frase.
  - **Diff estructurado:** ejercicios añadidos (`+`), eliminados (`-`), modificados (`~`, ej. `3x8 → 4x10`, `descanso 90s → 120s`) y ejercicios `custom:*` nuevos a crear.
  - Advertencias si hay colisión de ID con una rutina existente (*Crear copia* vs. *Reemplazar*).
  - Botones accesibles: **Aplicar cambios**, **Descartar** y (tras aplicar) toast con **Deshacer**.

### C. `<AgentSettingsPanel />`
- **Bloque 1 — Intercambio rápido con cualquier agente externo:**
  - Botón **"Copiar Prompt + Reglas"** (copia texto listo para pegar en Gemini/Claude/ChatGPT con el enlace `/agent-rules.md` + reglas inline compactas).
  - Botón **"Copiar mi contexto seguro (JSON)"** (solo equipo, nivel, rutinas actuales y resumen de últimas 4 semanas; excluye PII, notas privadas y Strava).
  - Zona **"Importar plan JSON"** (textarea + selector de archivo `.json`) con validación en vivo y botón **"Copiar reporte de errores para el agente"** si el JSON tiene fallos.
- **Bloque 2 — IA Local en tu GPU (WebGPU):**
  - Diagnóstico en vivo del navegador/dispositivo (`Tier` recomendado, soporte WebGPU, memoria estimada, estado de caché).
  - Selector de perfil (Ligero ~650 MB / Completo ~1.8 GB) con descarga manual, pausa/cancelar y borrado completo.
- **Bloque 3 — Acceso MCP y Auditoría (F5):**
  - Estado de cuenta opcional (Anónimo Local vs. Cuenta SWAL).
  - Interruptor maestro MCP, lista de conexiones activas con revocación en 1 toque y tabla de auditoría con botón **Revertir**.

---

## 4. Criterios visuales y de accesibilidad obligatorios (Gate F4)

1. **Contraste Dark Mode:** Corregir la especificidad CSS de botones *ghost* y secundarios contra `@swal/ui` para lograr ratio `>= 4.5:1` verificado en Playwright.
2. **Cero diálogos nativos:** Eliminar todo `window.confirm` / `window.alert` y usar `ConfirmDialog.svelte`.
3. **Objetivo táctil móvil:** Todos los botones de `/entrenar` y `AppTabs` con área mínima `44x44 px` y `0 px` de overflow horizontal en `390x844`.
4. **Movimiento reducido:** Respetar `prefers-reduced-motion` en animaciones de SVG de ejercicios y transiciones de tarjetas.
