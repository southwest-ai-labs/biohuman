# BioHuman — manifests para las waves sociales y económicas

Fecha: 2026-11-03. Coordinación por tarea Hermes `t_3089a9a6`.

Estos manifests fijan límites de trabajo para preparar la siguiente wave sin confundir una interfaz local con una función social operativa. Wave 3 no queda autorizada para implementación o publicación hasta que pase la revisión independiente del modelo de amenazas de Wave 2 y se cierre la auditoría de los caminos heredados a Xavier/Mesh.

## Wave 3 — compartir métricas y leaderboard con Edge Mesh

**Estado:** preparada; implementación pendiente de gates Wave 2.

**Objetivo:** permitir compartir una métrica elegida con audiencia, campos, duración y revocación explícitos, manteniendo privado el entrenamiento por defecto. El leaderboard solo mostrará métricas de reto con alias optativo y reglas visibles.

**Archivos dueños previstos** (no editar antes de abrir la wave):

- Adaptador aislado: `src/lib/edgeMesh/` (nuevo); importar el API browser de `@swal/edge-mesh/web`, nunca `src/lib/mesh.ts`.
- Proyecciones y consentimiento: `src/lib/domain/sharing.ts` y `src/lib/domain/leaderboard.ts` (nuevos).
- Persistencia de permisos/cola/revocación: `src/lib/store/sharing.ts` (nuevo, separado del almacén de salud).
- Vistas: `src/pages/compartir.astro`, `src/pages/liderazgo.astro` y componentes `src/components/sharing/` (nuevos); usar tokens y primitivas existentes de `src/components/ui/` y `@swal/ui`.
- Límites y operación: `docs/plans/wave3-threat-model.md`, `docs/VERIFICATION.md`, pruebas de dominio/store/UI propias de esos módulos.
- Gate de consentimiento/privacidad/pagos: `docs/plans/consent-privacy-payout-gates.md` (referenciado por este manifiesto y por `wave3-threat-model.md`).

**Fuera de la wave:** cambiar el flujo personal de entrenamiento/Strava, sincronizar sesiones completas, peso, rutas, notas o historial, incorporar foro/DAO, activar publicación real, recoger consentimientos de investigación o emitir SWAL.

**Aceptación medible:**

1. `@swal/edge-mesh/web` se usa mediante un adaptador; ninguna pantalla ni store importa el core directamente.
2. Una proyección allowlist rechaza campos de salud no aprobados y no puede recibir el objeto de sesión completo; el permiso registra audiencia, campo, vencimiento y revocación.
3. El estado inicial es solo local. La compilación de producción tiene transporte apagado si falta la bandera explícita y el consentimiento válido; ningún módulo arranca una conexión al importarse.
4. Pruebas demuestran aislamiento entre audiencia pública/invitada/solo yo, autorización cruzada, invitación expirada/revocada, operación offline, reintento idempotente, conflicto visible y borrado verificable.
5. Leaderboard no muestra peso, diagnósticos, rutas, sesiones completas ni identificadores de salud. Incluye retirada/ocultamiento, reporte y límite de abuso antes de abrir audiencia pública.
6. E2E instrumentado confirma cero solicitudes/frames salientes antes del consentimiento y que retirar el permiso impide nuevas publicaciones; cobertura de lector de pantalla y móvil revisada.
7. `@swal/edge-mesh` no se actualiza a ciegas: validar API, licencia, versión instalada/lockfile, señalización aprobada, compatibilidad Cloudflare/browser y plan de revocación. No inventar un servidor de señalización.

**Gate de salida:** revisión independiente del modelo Wave 3 y autorización operativa del canal, señalización, moderación, abuso y privacidad por inferencia. Antes del gate solo se aceptan fixtures locales y pruebas deterministas con loopback; no datos reales ni tráfico de producción.

## Wave 4 — eventos sociales y foros moderables

**Dependencias:** Wave 3 autorizada e integrada; los eventos locales de Wave 2 no cuentan como invitaciones/remotos funcionales.

**Archivos dueños previstos:** `src/lib/domain/community-feed.ts`, `src/lib/domain/forum.ts`, `src/lib/store/forum.ts`, adaptadores aislados de `src/lib/edgeMesh/`, vistas nuevas `src/pages/actividades.astro` y `src/pages/foro.astro`, componentes de `src/components/community/`, además de `docs/plans/wave4-moderation.md` y pruebas específicas. No modificar los stores de entrenamiento o Strava.

**Aceptación medible:** creación/invitación/RSVP/cupo/cancelación/revocación sincronizados idempotentemente; invitaciones permiten elegir público, grupo o persona y caducidad; ubicación aproximada y campos con allowlist; feed sin datos personales de salud; reportar/bloquear/ocultar funciona local y remotamente; moderadores, permisos, rate limits, anti-spam, retirada/takedown y canal/SLA tienen responsables y procedimientos comprobables; fallos de red no pierden borradores ni duplican acciones; E2E prueba abusos, moderación, privacidad y offline; vistas accesibles con `@swal/ui`.

**Gate de salida:** operaciones de moderación asignadas, canal seguro para denuncias, política publicada, proceso de apelación/takedown ensayado y auditoría independiente de exposición. Sin gate, solo preview local/no indexable.

## Wave 5 — gobernanza, investigación y compensación SWAL

**Dependencias:** Waves 1–4 cerradas; seguridad, privacidad, ética y revisión legal del programa aprobado antes de activar cualquier estudio o pago.

**Archivos dueños previstos:** diseño de dominio en `src/lib/domain/research-consent.ts`, `src/lib/domain/governance.ts`, `src/lib/domain/rewards.ts`; adaptador económico aislado `src/lib/economy/` que consume el core/SDK canónico aprobado; vistas nuevas bajo `src/pages/estudios/`, `src/pages/gobernanza.astro`, `src/pages/recompensas.astro`; políticas, threat model, DPIA/registro de consentimiento y pruebas en `docs/plans/wave5-*` y archivos de test correspondientes. No guardar datos de salud en ledger, eventos Econ ni Xavier por defecto.

**Aceptación medible:** cada estudio presenta responsable, propósito, variables, destinatario, retención, agregación, riesgos, compensación y retirada; consentimiento granular por estudio, con versión y recibo auditable; retirar detiene nuevas contribuciones; publicación solo de cohortes agregadas con umbrales y evaluación de reidentificación; cálculo federado considerado; pagos con idempotencia, reglas públicas, saldo verificable y mecanismo de disputa; gobernanza separa decisiones comunitarias de autorización de uso de datos personales; pruebas prueban no filtración de salud al ledger, retirada, doble pago y cambios de política.

**Gate de salida:** revisión legal/ética, auditoría de privacidad/reidentificación, seguridad, reglas económicas y contingencia aprobadas y documentadas. Hasta entonces, sin investigación con participantes, exportación de cohortes ni recompensas asociadas a datos reales.

## Orden de ejecución

1. Esperar terminalidad de la sesión Jules de revisión Wave 1 ya abierta; no iniciar otra sesión mientras siga activa. **Estado 2026-11-03 23:20 UTC:** sesión `12718037566457735302` sigue `IN_PROGRESS` desde 22:09 UTC (≈70 min, solo lectura, sin PR). Tercer recordatorio enviado pidiendo el veredicto como mensaje final. No se abrió otra sesión.
2. Despachar una sesión independiente para revisar `docs/plans/wave2-threat-model.md` y sus riesgos residuales; registrar aceptación o hallazgos. **Hecho 2026-11-03.** Revisor independiente (modelo que no escribió el código) → veredicto **FAIL** con F1 (bloqueante), F2, F3, F4 y F7. Registro en `docs/VERIFICATION.md` §Round 3 y en el threat model §8.
3. Corregir hallazgos de Wave 2 y cerrar revisión visual/lector de pantalla disponible; mantener pendiente la aceptación física del propietario en Safari/iPhone/Android. **Parcial:** F1–F4 corregidos con pruebas de regresión observadas en fallo; **F3 completado en la ronda 4** (el mínimo de 1 día se valida ahora en el registro, no solo el máximo; dos pruebas de regresión fallaron antes del arreglo); F7 documentado como riesgo residual. La revisión humana sigue pendiente; el pase visual no se puede cerrar porque `vision_analyze` devuelve `Model is unavailable` (capturas reales en `test-results/community-*.png`).
4. Auditar y cerrar los flujos heredados de `agentDomain`/`mesh.ts` antes de incorporar transporte social. **Corrección ronda 6:** la primera compuerta de la ronda 4 no era suficiente: omitía `exercise` y `routine`, y una variable global no representa consentimiento individual. El facade ahora es solo local para las siete entidades configuradas: create/update/delete/search no importan ni llaman Xavier o el bus Yjs, incluso si `PUBLIC_AGENT_SYNC_ENABLED=true`. `mesh.ts` no se importa desde una superficie de la app; la integración futura requiere el adaptador canónico y una proyección con audiencia explícita.
5. Abrir Wave 3 con un manifiesto de ejecución específico, propietarios de archivos actualizados y consentimiento/transporte apagados por defecto. Ver §"Wave 3 — manifiesto de ejecución" abajo. **Mitad local hecha 2026-11-03 (ronda 5):** pasos 2–4 del manifiesto escritos y probados (`src/lib/domain/sharing.ts`, `src/lib/domain/leaderboard.ts`, `src/lib/store/sharing.ts`, 38 pruebas nuevas) con la publicación apagada (`PUBLIC_EDGE_MESH_ENABLED` + `PUBLIC_EDGE_MESH_SIGNALING_URL`, ambas requeridas) y `docs/plans/wave3-threat-model.md` escrito. **No hechos:** paso 1 (dependencia `@swal/edge-mesh@0.1.1`), paso 5 (adaptador), paso 6 (vistas) y la revisión humana de privacidad que el threat model de Wave 3 pone como condición previa al adaptador.
6. No iniciar Wave 4 ni Wave 5 hasta que el gate inmediatamente anterior se documente como aprobado.

Un PR abierto, la falta de cupo de GitHub Actions o la indisponibilidad temporal de Xavier no equivalen a aprobación ni justifican activar datos reales; deben registrarse como gates pendientes y continuar solo trabajo local seguro.

## Wave 3 — manifiesto de ejecución (valores verificados 2026-11-03)

Lo que sigue convierte el manifiesto anterior en algo ejecutable. Los datos de dependencia se
verificaron contra el registry y el core local, no contra la memoria del proyecto.

**Dependencia (verificada):** `@swal/edge-mesh@0.1.1` es el paquete publicado
(`npm view` → versión `0.1.1`, `dist-tags.latest = 0.1.1`, licencia `Apache-2.0`), con `exports`
`"."`, `"./web"`, `"./web/trust"`, `"./web/oplog"`, `"./web/merge"`. **BioHuman no lo tiene instalado
hoy**: `package.json` solo declara `@swal/ui@^0.2.0` y `@swal/vault@^0.2.0`, y `pnpm-lock.yaml` no
contiene `@swal/edge-mesh`. Añadirlo es parte de la wave, en un commit aislado.

**Bandera dura, apagada por defecto.** La superficie pública se compila apagada y no arranca al
importarse:

| Pieza | Nombre | Valor por defecto | Efecto cuando falta o es inválida |
|---|---|---|---|
| Build/runtime flag | `PUBLIC_EDGE_MESH_ENABLED` | sin definir = apagado | Ningún módulo abre una conexión; `meshEnabled()` devuelve `false` |
| Señalización | `PUBLIC_EDGE_MESH_SIGNALING_URL` | sin definir = apagado | El adaptador no construye peer; error explícito, no fallback silencioso |
| Consentimiento | registro `share_consent` en `src/lib/store/sharing.ts` | no existe = nada compartido | La proyección devuelve `null` y la UI muestra el estado vacío |

**Orden de trabajo dentro de la wave (un commit por paso, todos verificables en local):**

1. Añadir la dependencia `@swal/edge-mesh@0.1.1` (lockfile cambia solo, sin tocar `@swal/ui`).
2. `src/lib/domain/sharing.ts`: consentimiento con audiencia, campos, vencimiento y revocación;
   allowlist cerrada sobre las métricas permitidas (sin peso, sin sesiones completas, sin rutas,
   sin identificadores de salud).
3. `src/lib/domain/leaderboard.ts`: métricas de reto, alias optativo, retirada y ocultamiento.
4. `src/lib/store/sharing.ts`: base de datos propia, separada de `biohuman-v1` y de
   `biohuman-community-v1`, con validadores estrictos de campos desconocidos.
5. `src/lib/edgeMesh/`: adaptador único. Ninguna vista ni store importa el core directamente; el
   adaptador consume `invitationProjection`/proyecciones propias, nunca el registro crudo.
6. Vistas `src/pages/compartir.astro` y `src/pages/liderazgo.astro` con `@swal/ui` y `src/components/ui/`.
7. `docs/plans/wave3-threat-model.md` con matriz de permisos, autorización cruzada, abuso por
   inferencia y riesgos residuales; `docs/VERIFICATION.md` con la evidencia real.

**Fuera de alcance hasta su gate:** publicar con datos reales, abrir audiencia pública, exportar
cohortes, pagos SWAL, foros y moderación (Wave 4), DAO/investigación (Wave 5).

**Criterio de parada:** si el adaptador no puede demostrar con pruebas que no hay solicitud saliente
antes del consentimiento, la wave no se integra. El transporte apagado no es un detalle de
configuración: es la prueba de que la app sigue siendo local-first.

