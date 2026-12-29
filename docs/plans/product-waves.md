# BioHuman: waves de producto

**Prioridad de producto:** primero una herramienta fiable para entrenar calistenia en solitario. Comunidad, DAO y economía de datos dependen de que ese ciclo personal sea útil y aceptado; no son sustitutos de él.

## Principios de arquitectura

- **Nodo primigenio y propagación:** por decisión del propietario, las aplicaciones SWAL usarán Cloudflare como medio de propagación y nodo primigenio. Para BioHuman, `biohuman.swal.network` es el punto principal inicial. La topología concreta, los servicios de Cloudflare, la identidad, la persistencia y la relación con otros nodos se diseñarán y verificarán antes de afirmar que están operativos.
- **BioHuman** conserva rutinas, sesiones, medidas y notas privadas en el dispositivo por defecto.
- **Xavier** puede orquestar capacidades agentic. No recibe historiales de salud, Strava ni notas por defecto. Cada uso futuro que necesite datos personales requiere una acción y consentimiento específicos, con alcance visible y revocable.
- **Edge Mesh** transporta únicamente contenido social o métricas que el usuario haya compartido. Una invitación privada debe identificar audiencia, campos, duración y revocación antes de publicar.
- **`@swal/ui`** es el sistema visual compartido. Los componentes existentes de la app se auditan para migrar de forma incremental, sin romper navegación, accesibilidad, tema ni modo offline.
- **SWAL y cualquier ledger** reciben recibos/compromisos económicos mínimos; nunca sesiones, medidas, rutas ni datos de salud en claro.
- Participar en funciones sociales, investigación o recompensas es opcional e independiente. No condiciona el registro personal ni sus copias.

## Wave 0 — Baseline y aceptación personal

**Estado:** baseline auditado; aceptación de uso diario pendiente. La rama actual contiene el ciclo local de calistenia, progreso, metas, sugerencias de progresión que requieren aceptación, copia cifrada y despliegue. La verificación automatizada previa pasó 722 pruebas unitarias/de integración, 10 E2E, tipos y build. Eso valida software, no aceptación de uso diario por el propietario.

**Cierre:** comprobar desde un dispositivo real que una persona puede crear/escoger rutina, entrenar, registrar repeticiones/lastre/asistencia/tiempo, recuperar una sesión, revisar progreso, corregir un error y restaurar una copia; validar idioma/unidades y uso sin conexión. Documentar bloqueos encontrados durante el uso real y resolverlos antes de añadir funciones sociales. No se importan ni se solicitan datos personales para esta validación.

**Gaps funcionales ya encontrados:** no hay onboarding conectado al modelo `UserProfile`; faltan calendario y programa semanal guiado; no hay registro de equilibrio de handstand libre; los respaldos son manuales y el almacenamiento local no está cifrado en reposo. El catálogo no ofrece instrucciones técnicas validadas. La sugerencia actual no sustituye una revisión del plan real del usuario. Estos puntos son alcance candidato de Wave 1, priorizados según la prueba de uso; no se deben llenar perfiles sensibles (lesiones, diagnósticos, edad/sexo) por defecto.

**Gate:** ningún entrenamiento desaparece tras recarga/offline/cambio de pestaña; métricas no mezclan Strava con la actividad propia; copia/restauración funciona; navegación usable en móvil; el propietario confirma el flujo de entrenamiento.

## Wave 1 — Terminar la experiencia de entrenamiento

**Estado (2026-11-04):** onboarding opcional y programa semanal implementados sobre el modelo canónico (`training-profile` en `meta`, plan en el store `programs`) con adherencia calculada contra las sesiones guardadas y edición por día; las habilidades fuera del catálogo, como el equilibrio de pino libre, se registran como marcas locales (`skill-measures`), nunca como ejercicios inventados. Los tres datos nuevos entran en la copia cifrada y quedan fuera del intercambio de salud, de Xavier y de Strava. El flujo registra RIR/RPE por serie con bandas visibles, conserva el esfuerzo equivalente al cambiar de escala y guarda la escala preferida en el perfil (migración segura a RIR). El historial añade cobertura y distribución RIR/RPE en el dispositivo, sin notas ni identidad en el estado analítico. Verificación local: 60 archivos / 860 pruebas unitarias e integración, 13 E2E, Astro check, TypeScript y build. Se verificó visualmente el runner en 1365 px y 390 px sin desbordamiento. **Pendiente para el gate:** uso sostenido por el propietario, revisión manual en Safari/iPhone y Android, lector de pantalla y decisión sobre las fricciones observadas.

1. Implementar onboarding mínimo optativo para objetivo, nivel, días, duración y equipo; evitar recopilar información médica innecesaria.
2. Convertir preferencias en programa semanal simple, visible y editable, con adherencia; no asignar cargas ni afirmar diagnóstico/coaching clínico.
3. Revisar el flujo con sesiones reales de calistenia y corregir fricciones observadas, no añadir indicadores sin necesidad.
4. Pulir inicio para que metas, rutina siguiente, temporizador y registro sean rápidos desde móvil.
5. Verificar progresiones, récords y medidas con ejercicios dinámicos e isométricos; decidir cómo registrar habilidades no representadas, como equilibrio de handstand libre.
6. Completar accesibilidad, estados vacíos/errores, privacidad de respaldo y recuperación en Safari/iPhone y Android.
7. Acordar con el propietario una prueba de uso sostenido y convertir cada hallazgo en criterio reproducible.

**Gate de salida:** suite automatizada verde, revisión manual móvil y aprobación del propietario tras usar el ciclo de entrenamiento. “100 %” significa satisfacer este alcance y sus criterios, no que la app nunca requiera mejoras.

## Wave 2 — Sistema visual y cimientos sociales

**Estado (2026-11-03):** auditoría de `@swal/ui` medida y documentada (`docs/SWAL_UI_AUDIT.md`) y capa compartida `src/components/ui/` (Panel sobre `Card`, Status, EmptyState, Field con `aria-describedby`, ConfirmDialog sobre `Modal`). El perfil comunitario existe separado del perfil de salud (`biohuman-community-v1`, ids `com_*`, sin clave que los una) con alias seudónimo, visibilidad e invitaciones desactivadas por defecto, bloqueos y reportes locales. Las actividades de grupo son por invitación, con zona horaria explícita, lugar aproximado sin direcciones ni coordenadas, cupo, allowlist de campos por actividad y por invitación, caducidad de 1–90 días, revocación, RSVP y cancelación. El modelo de permisos y amenazas está escrito en `docs/plans/wave2-threat-model.md` con su tabla de riesgos residuales. Verificación local: 806 pruebas unitarias/de integración y 13 ejecuciones E2E (12 journeys declarados), con aserción de cero peticiones salientes. **Revisión independiente ronda 1 (2026-11-03): FAIL con hallazgos, corregidos.** El revisor no había escrito el código y auditó §5–§7 contra las fuentes: F1 (BLOQUEANTE) el `description`/`title` compartibles aceptaban una dirección exacta y los teléfonos con separadores no se detectaban; F2 una actividad pasada seguía proyectándose; F3 el límite de caducidad 1–90 días no se revalidaba al releer; F4 los bloqueos no impedían invitar ni responder; F7 un nombre real es un alias válido. F1–F4 corregidos con pruebas de regresión que se observaron fallar contra el commit anterior; F7 queda documentado como control no verificable (§7.6 del threat model). **Pendiente para el gate:** revisión humana del modelo de amenazas (un revisor debe aceptar los seis riesgos residuales o abrir hallazgos), revisión con lector de pantalla y pase visual (capturas en `test-results/community-*.png`; `vision_analyze` sigue devolviendo `Model is unavailable`); no hay transporte, actividades públicas, foros ni canal de moderación — cada uno queda detrás de su wave.

- Auditar qué pantallas usan de verdad `@swal/ui`; definir componentes comunes para navegación, tarjetas, formularios, diálogos, estados y notificaciones.
- Diseñar grupos/actividades con creación, invitación, RSVP, cambios/cancelación, zona horaria y ubicación con precisión mínima.
- Definir perfil comunitario independiente del perfil de salud; nombre visible/seudónimo, bloqueo, denuncia, moderación y eliminación.

**Gate:** especificación de permisos y amenazas revisada; vistas accesibles y consistentes; no compartir nada por defecto.

## Wave 3 — Edge Mesh: invitaciones y métricas compartidas

- Conectar el core canónico `edge-mesh` mediante un adaptador de BioHuman, no copiar su protocolo.
- Compartir por separado: público, grupo/invitación, solo yo. Mostrar campos, audiencia, caducidad y efecto de revocar antes de confirmar.
- Para el leaderboard, usar métricas mínimas de reto, alias opcional, reglas antiabuso y controles de retiro/ocultamiento. No publicar peso, sesiones completas, diagnósticos, rutas ni medidas por defecto.
- Mantener la actividad local aunque Mesh no esté disponible; sincronización idempotente y conflictos visibles.

**Gate:** pruebas de autorización cruzada, invitación vencida/revocada, sincronización offline y borrado; revisión de abuso y exposición por inferencia.

**Estado (2026-11-03, modelo local incompleto):** `src/lib/domain/sharing.ts` limita los valores a un catálogo cerrado, valida consentimiento y proyección, y exige un id opaco de destinatario para `invited`/`group`; `public` sigue rechazado. `src/lib/domain/leaderboard.ts` exige consentimiento de grupo, etiqueta la fila con su destino y filtra cada consulta por ese grupo para impedir mezclar audiencias. `src/lib/store/sharing.ts` conserva datos en una base aislada y una eliminación bloqueada por otra pestaña ahora falla explícitamente, sin prometer un borrado que no ocurrió. Todo sigue local: no hay consumidor de `publishableShare()`, adaptador a `@swal/edge-mesh`, vistas, membresía/grupo verificable ni tráfico. La bandera de build no es consentimiento. **Pendiente:** revisión humana de privacidad, identidad/membresía de destinatarios, adaptador canónico, vistas `/compartir` y `/liderazgo`, controles de abuso para público (Wave 4) y pruebas de revocación/borrado entre dispositivos. Este modelo no habilita compartir todavía.

## Wave 4 — Actividades y foros

- Actividades grupales sobre permisos de Wave 3, con organizadores, cupos, asistencia y ubicación controlada.
- Foros con reportes, bloqueo, moderación, protección contra spam, privacidad y reglas comunitarias antes de abrir publicación.

**Gate:** procesos operativos de moderación y seguridad listos, no solo interfaz.

## Wave 5 — Gobernanza y economía SWAL

- Definir qué decisiones puede tomar la comunidad y cuáles siguen siendo decisiones del laboratorio/operador. Separar DAO de decisiones sobre datos de personas.
- Integrar el `@swal/econ-sdk`/core canónico solo cuando BioHuman tenga eventos y políticas aprobados; recompensas transparentes, idempotentes, auditables y revocables cuando proceda.
- Para investigación: cada estudio declara responsable, propósito, variables, plazo, destinatario, método de agregación, riesgos, compensación y retirada. El opt-in de un estudio no autoriza otro uso.
- No vender ni publicar historiales individuales. Validar anonimización frente a reidentificación; aplicar agregación, umbral de cohortes y controles estadísticos antes de cualquier entrega. Considerar cálculo federado y revisión independiente.
- Obtener revisión legal/ética y seguridad antes de habilitar tratamiento o recompensas por datos de salud.

**Gate:** consentimiento informado verificable, flujo de acceso/retirada, reglas de pago aprobadas, auditoría de privacidad y prueba de que el ledger no contiene datos de salud.

## Estado de adopción de cores al iniciar estas waves

| Core | Evidencia en BioHuman | Próximo uso previsto |
|---|---|---|
| `@swal/ui` | Dependencia y uso real en componentes y tokens; hay pantallas con estilos propios. | Estandarización incremental en Wave 2. |
| Xavier | Clientes/módulos parciales; `startXavierSync` no se inicia desde la app y no es una integración de salud operativa. | Orquestar funciones sin sacar datos personales del dispositivo por defecto. |
| Edge Mesh | No hay conexión con el core canónico. Existen módulos heredados de Yjs/y-webrtc y scaffolding de `meshPublish`, pero no son un flujo social de BioHuman ni implementan autorización de invitaciones. | Evaluar un adaptador al core canónico para transporte social opt-in en Wave 3; no exponer el módulo legacy como acceso privado. |
| `swal-econ` | Existe el core/SDK, pero BioHuman no lo consume ni emite `EconEvent`. | Recompensas solo después de reglas y privacidad, Wave 5. |

## Reglas de ejecución de waves

- Xavier PRE antes de una wave y POST al cerrar decisiones/resultados, sin incluir actividad personal ni secretos.
- Cada wave tiene una tarea acotada, archivos dueños, criterios verificables y gate de revisión; no paralelizar cambios sobre los mismos archivos.
- No mergear, publicar datos ni activar infraestructura externa como efecto implícito de una wave.
- Después de cada ola: validar el diff, correr verificaciones aplicables, actualizar GitCore con evidencia real y registrar bloqueos/dependencias.
