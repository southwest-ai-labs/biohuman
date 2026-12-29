# BioHuman — auditoría de realidad de features (2026-11-04)

## Resultado

`.gitcore/features.json` declara 82.1% (40 features). `xavier verify features` calcula 76.4% con su heurística de siete checks (brecha media 5.8 puntos): 20 sin brecha, 20 con alguna penalización, 0 stale, 1 sin pruebas declaradas y 1 con caveats. El comando identificó el proyecto como `Unknown`, aunque leyó las 40 entradas; por eso el porcentaje se trata como señal del inventario, no como medida de madurez ni garantía de calidad.

La última suite completa, en el commit actual `5a560704338d454c2fe3e55433e23d38bc412e4f`, pasó 59 archivos y 855 pruebas. El ledger anterior decía 850; `.gitcore/features.json` ya quedó sincronizado. No se cambió ningún `progress_pct`, `passes` o estado funcional por esta actualización.

## Detalle por feature

| ID | Feature | Declarado | Scanner | Brecha |
|---|---|---:|---:|---:|
| FEAT-001 | Biblioteca de ejercicios y buscador multilingüe | 100% | 90.0% | +10.0 pp |
| FEAT-002 | Detalle de ejercicio e ilustración SVG animada | 100% | 90.0% | +10.0 pp |
| FEAT-003 | Gestión de rutinas y plantillas predeterminadas | 100% | 90.0% | +10.0 pp |
| FEAT-004 | Ejecución de sesión de entrenamiento y temporizador de descanso | 100% | 90.0% | +10.0 pp |
| FEAT-005 | Partición de sesiones y emparejamiento de superseries | 50% | 50.0% | +0.0 pp |
| FEAT-006 | Escalas de esfuerzo subjetivo (RPE / RIR) y bandas cromáticas | 75% | 75.0% | +0.0 pp |
| FEAT-007 | Historial de entrenamientos y analíticas de volumen | 100% | 90.0% | +10.0 pp |
| FEAT-008 | Estimación de 1RM y calculadora de discos para barra | 50% | 50.0% | +0.0 pp |
| FEAT-009 | Motor de progresión y validación de rangos de repeticiones | 75% | 75.0% | +0.0 pp |
| FEAT-010 | Estimación energética MET (Adult Compendium 2024) | 100% | 90.0% | +10.0 pp |
| FEAT-011 | Intercambio de datos de salud y deep link OrionHealth | 95% | 90.0% | +5.0 pp |
| FEAT-012 | Gestión de perfil dietario consentido | 75% | 75.0% | +0.0 pp |
| FEAT-013 | Almacenamiento local-first e IndexedDB sin fuga remota | 100% | 90.0% | +10.0 pp |
| FEAT-014 | PWA offline-first y precaching de assets | 100% | 90.0% | +10.0 pp |
| FEAT-015 | Ajustes de usuario, temas e internacionalización (i18n) | 95% | 90.0% | +5.0 pp |
| FEAT-016 | Página de créditos, procedencia y licencias | 100% | 90.0% | +10.0 pp |
| FEAT-017 | Guardrail de seguridad para cambios de rutina por Coach/AI | 50% | 50.0% | +0.0 pp |
| FEAT-018 | Frontera E2EE para respaldo en nube (@swal/vault) | 50% | 50.0% | +0.0 pp |
| FEAT-019 | Integración de dominio agéntico y memoria cognitiva Xavier | 25% | 25.0% | +0.0 pp |
| FEAT-020 | Despliegue local-first sin bindings remotos de salud en la ruta crítica | 100% | 75.0% | +25.0 pp |
| FEAT-021 | Motor de UI agéntica (AUI) y renderizado dinámico | 50% | 50.0% | +0.0 pp |
| FEAT-022 | Scaffold de facturación y CreditMeter (A eliminar) | 75% | 75.0% | +0.0 pp |
| FEAT-023 | Métricas corporales y seguimiento real de calistenia | 100% | 90.0% | +10.0 pp |
| FEAT-024 | Despliegue público en producción (biohuman.swal.network) | 100% | 90.0% | +10.0 pp |
| FEAT-025 | Integración Continua (CI) en rama main | 100% | 60.0% | +40.0 pp |
| FEAT-026 | Suite de humo E2E (tester-army / e2e smoke) | 90% | 90.0% | +0.0 pp |
| FEAT-027 | Validación y edición de rutinas mediante funciones puras | 100% | 90.0% | +10.0 pp |
| FEAT-028 | Deduplicación y adopción de sujeto en importación de salud | 100% | 90.0% | +10.0 pp |
| FEAT-029 | Copia completa cifrada y restauración atómica | 100% | 90.0% | +10.0 pp |
| FEAT-030 | Fuerza, habilidades, metas y propuestas de progresión | 100% | 90.0% | +10.0 pp |
| FEAT-031 | Integración web segura de Strava | 75% | 75.0% | +0.0 pp |
| FEAT-032 | Privacidad y ayuda para uso local y Strava | 95% | 90.0% | +5.0 pp |
| FEAT-033 | Validación y publicación de la nueva versión | 90% | 90.0% | +0.0 pp |
| FEAT-034 | Onboarding de entrenamiento y programa semanal editable | 90% | 90.0% | +0.0 pp |
| FEAT-035 | Registro local de habilidades fuera del catálogo (equilibrio de pino libre) | 90% | 90.0% | +0.0 pp |
| FEAT-036 | Perfil comunitario independiente del perfil de salud | 75% | 75.0% | +0.0 pp |
| FEAT-037 | Actividades de grupo por invitación con allowlist, caducidad y lugar aproximado | 70% | 70.0% | +0.0 pp |
| FEAT-038 | Auditoria de @swal/ui y capa compartida de componentes | 40% | 40.0% | +0.0 pp |
| FEAT-039 | Consentimiento de metricas compartidas con compuerta de transporte apagada | 60% | 60.0% | +0.0 pp |
| FEAT-040 | Clasificacion local por metrica de reto con alias seudonimo y retirada | 45% | 45.0% | +0.0 pp |

## Gaps comprobados y siguiente orden

- **FEAT-025 CI (100% declarado, `passes=false`, sin pruebas declaradas):** el workflow existe y hubo un run exitoso histórico en `main`, pero el Actions budget impide iniciar jobs en el PR actual. Las gates locales pasan; falta evidencia CI exact-head y recuperar una ejecución permitida. No es correcto convertir el `passes` en true solo por tener el YAML.
- **FEAT-031 Strava (75%, launch blocker):** OAuth, cifrado y flujos están implementados localmente, pero Cloudflare D1, secretos Worker, suscripción webhook y OAuth/publicación con una cuenta real no están configurados ni verificados. `/api/strava/status` público sigue `configured=false, connected=false`. Comprobaciones de solo lectura del 2026-11-04: `/api/strava/status` público respondió HTTP 200 con `configured=false, connected=false`; `wrangler secret list` devolvió `[]`; `wrangler d1 list` enumeró 9 bases y ninguna `biohuman-strava`; no hay claves STRAVA en `~/.hermes/.env` ni referencias en el vault local, y Bitwarden/1Password están desactivados. No se consultaron ni mostraron valores secretos, ni se crearon recursos.
- **FEAT-034/035 (90%):** código y pruebas locales completos; falta aceptación sostenida del propietario y revisión física en Safari/iPhone/Android.
- **FEAT-036/037:** perfil social y actividades solo locales; faltan transporte/membresía verificable y canal/proceso de moderación.
- **FEAT-038:** capa `@swal/ui` medida e iniciada; la migración general de pantallas sigue pendiente de la aceptación de Wave 1.
- **FEAT-039/040:** consentimiento y leaderboard son modelos locales. Faltan adaptador Edge Mesh, vistas, verificación de miembros y controles de abuso; permanecen apagados y sin publicación real.
- **Wave 4/5:** foros/moderación, DAO/gobernanza, investigación y recompensas SWAL no están implementados; su orden depende de los gates de privacidad, abuso, ética/legal y economía descritos en `docs/plans/product-waves.md`.

Las penalizaciones de 10 puntos en varias entradas declaradas al 100% corresponden al check `status=stable` del scanner, que espera `stable` mientras el ledger usa `implemented`. No se normalizaron estados automáticamente: requieren reconciliar la semántica del ledger, no cambiar código ni inventar una brecha funcional.

## Automatización y estado de integración

- Jules read-only session `12515778074141660608`: `COMPLETED`, archivada; watcher terminó con exit 0.
- PR #42 permanece `OPEN/DRAFT`, head `5a560704338d454c2fe3e55433e23d38bc412e4f`; no se fusionó ni desplegó.
- La tarea duradera Hermes `t_3089a9a6` sigue `ready`; `biohuman-kanban-dispatch.timer` la retiene con `Guarded(active_pr)` mientras #42 está abierto. No se inicia otra ola encima del PR ni se habilita auto-merge.
- El auto-integrador global está activo, pero no contiene BioHuman en su mapa de repositorios. Añadir BioHuman a una ruta que fusiona automáticamente requiere una decisión explícita; esta auditoría no la habilita.

## Evidencia y límites

- Scanner: `xavier exec "xavier verify features"` → claimed 82.1%, heuristic real 76.4%, 40 features.
- Suite completa: `xavier exec "./node_modules/.bin/vitest run --maxWorkers=2"` → 59 archivos / 855 pruebas.
- Revisión de estados: `.gitcore/features.json`, `docs/plans/product-waves.md`, `docs/plans/remaining-waves-manifests.md`, `docs/STRAVA.md`, `wrangler.toml`, estado Jules, PR #42 y Hermes Kanban. Estado remoto Strava y nombres de secretos/D1 verificados en modo lectura.
- El porcentaje del scanner no sustituye pruebas de producto, seguridad humana, accesibilidad, autorización Strava ni aceptación del propietario.
