# Protocolo de Entrega Incremental por ZIPs (Arquitecto ↔ Agente Local)

Este archivo define el contrato operativo entre las entregas en ZIP (diseño + código modular por fases) y el agente integrador local (Hermes / Claude Code / OpenCode).

## Regla de estado (máquina de fases)

```text
[ZIP F1] -> Integración local -> Verificación + Snapshot -> [Reporte F1 OK]
                                                                 │
                                                                 ▼
[ZIP F2] -> Integración local -> Verificación + Snapshot -> [Reporte F2 OK]
                                                                 │
                                                                 ▼
[ZIP F3] -> ... -> [ZIP F4] -> [Prueba real móvil 7 días] -> [ZIP F5]
```

## Contrato obligatorio del agente local al integrar cada ZIP

1. **Rama limpia:** Nunca aplicar un ZIP directamente sobre `main` sin rama de trabajo (`feat/biohuman-agentic-f<N>`).
2. **Backup / Checkpoint:** Antes de aplicar archivos, comprobar `git status` limpio y crear un tag local `checkpoint/pre-f<N>`.
3. **Respetar `MANIFEST.json`:**
   - `create`: crear archivo nuevo (si ya existe, comparar diff antes de sobrescribir).
   - `replace`: reemplazar archivo tras revisar si hubo ediciones locales recientes.
   - `merge-json`: fusionar por ID sin borrar campos existentes ni falsificar `passes`/`progress_pct`.
   - `review-and-apply`: leer instrucciones de delta y aplicar quirúrgicamente.
4. **Cero adelantos:** No inventar ni adelantar código de fases futuras que vendrá en el siguiente ZIP.
5. **Reporte de salida estructurado:** Al terminar cada fase, generar un bloque compacto con:
   - `BRANCH` y `HEAD` resultante.
   - Salida cruda (últimas 20 líneas) de `vitest`, `astro check`, `type-check` y `build`.
   - Lista exacta de archivos y firmas relevantes para la **siguiente fase** (para que el siguiente ZIP encaje con cero conflictos de tipos o imports).
   - Bloqueadores o decisiones requeridas del owner.
