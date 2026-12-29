# BioHuman

[![CI](https://github.com/iberi22/biohuman/actions/workflows/ci.yml/badge.svg)](https://github.com/iberi22/biohuman/actions/workflows/ci.yml)

PWA de entrenamiento local-first del ecosistema de salud SWAL. Astro 7 + Svelte 5 + @swal/ui (Bone Warm Minimalist), desplegable en Cloudflare. Rutinas, sesiones, perfil dietario consentido y ajustes permanecen en IndexedDB; no se envían al backend.

## Security

Please refer to our [Security Policy](SECURITY.md) for information on supported versions and how to report vulnerabilities.

La nueva versión está desplegada en https://biohuman.swal.network. Procedimiento, evidencia y rollback: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Strava requiere activación separada.

## Desarrollo

Requiere Node 24+ y pnpm 11. `@swal/ui` y `@swal/vault` se consumen del registro npm (no hay dependencias `file:`), así que el repositorio instala y construye en cualquier clon.

```sh
xavier exec "pnpm install --offline"
xavier exec "pnpm dev --port 4327"
xavier exec "pnpm check"
xavier exec "pnpm test"
xavier exec "pnpm build"
xavier exec "pnpm test:e2e"
```

Astro 7 detecta agentes y arranca dev en segundo plano. Para ver un error de arranque: `.astro/dev.log`; para parar: `xavier exec "pnpm exec astro dev stop"`. El smoke sirve el build prerenderizado con Python 3 (ejecutar build primero) y usa Chromium local, sin descargar navegadores; en NixOS usa el Chromium del sistema o PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH. La compatibilidad de Wrangler es 2026-09-04, soportada por el workerd instalado. El despliegue lo hace `.github/workflows/deploy.yml` en cada push a `main` (requiere los secretos `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`); no hay push automático de código.

## Funciones

- `/`: 302 ejercicios, búsqueda es/en sin acentos y filtros por músculo, equipo y modalidad.
- `/biblioteca/<slug>`: silueta inline currentColor de tres frames, con movimiento reducido respetado, músculos, equipo y dificultad heurística.
- `/rutinas`: editor con orden y objetivos (series, reps, peso, duración, distancia y descanso); Full body principiante, Push/Pull/Legs y Movilidad 15 min.
- `/entrenar`: series por modalidad, descanso con deadline persistente, recuperación tras recarga y finalización guardada.
- `/historial`: sesiones, mejores valores por serie, volumen externo por ejercicio en SVG y volumen semanal (lunes UTC).
- `/intercambio`: arrays `.swalhealth.json`, deduplicación por ULID, restauración de sujeto en dispositivos vacíos con consentimiento, deep link OrionHealth gzip/base64url (máximo 8 KB), perfil dietario opcional con aceptación explícita.
- `/ajustes`: tema claro/oscuro/sistema, kg/lb, español/inglés, masa corporal para MET.
- `/creditos`: licencias, modificaciones del arte y fuente MET.

## Arquitectura y datos

La interfaz utiliza exclusivamente el modelo v2 (`src/lib/model`) y el repositorio por registro (`src/lib/store`). Al abrir por primera vez se migra la base v1 de forma transaccional. El cierre de sesión guarda historial y elimina el borrador en una sola transacción; revisiones persistentes evitan sobrescribir cambios de otras pestañas, incluso después de cancelar o restaurar una copia. `localStorageAdapter.ts`, `repository.ts` y los helpers v1 permanecen como compatibilidad de la plantilla, fuera de la ruta de escritura de salud.

Las notas y el esfuerzo se guardan durante la sesión. Las series se pueden corregir o eliminar y las sesiones cancelar con deshacer mientras continúas en la pantalla. Las series avanzadas restauradas conservan sus extensiones; el editor sencillo rechaza corregir estructuras de drops/clusters/lados que no sabe representar.

En Historial se muestran repeticiones, lastre, asistencia y segundos por separado, propuestas de progresión que requieren aceptación, metas y tendencia de peso por semana. La zona predeterminada es `America/Bogota`, configurable en Ajustes. Las plantillas de calistenia se añaden explícitamente desde Rutinas. Véase [CALISTHENICS.md](docs/CALISTHENICS.md).

En Intercambio, la copia completa cifra rutinas, historial, sesión activa, metas, pesajes y ajustes con contraseña; su restauración valida todos los datos antes de reemplazarlos atómicamente. Es un formato distinto del intercambio `.swalhealth.json`, que es un resumen sin cifrar con pérdida de detalles avanzados. La contraseña nunca se persiste. Límite: 8 MiB de contenido antes del cifrado, 16 MiB de archivo cifrado. Los tokens y actividades de Strava se excluyen.

Contrato de intercambio: [docs/CONTRACT.md](docs/CONTRACT.md), paquete vendorizado en `vendor/health-contract`. No se cambia el contrato SWAL v1. Fuente y método MET: [docs/MET.md](docs/MET.md).

## Strava opcional

`/actividades` permite conectar una cuenta, consultar actividades y actualizar al abrir o manualmente. Las actividades permanecen aisladas en memoria un máximo de 24 horas; no se incorporan a estadísticas, respaldos, Xavier ni IA. La publicación de una sesión propia exige vista previa y confirmación; incluye tipo, fecha local, duración y descripción. La zona de la vista previa debe coincidir con el perfil de Strava.

Las rutas `/api/strava/*` se ejecutan en el Worker. Credenciales cifradas, sesiones HttpOnly, CSRF, OAuth de un solo uso, renovación con control de concurrencia y deduplicación de publicación se implementan sin añadir servicios a la ruta del entrenamiento local. La integración se desactiva cuando falta la configuración. Consulta [docs/STRAVA.md](docs/STRAVA.md) para D1 dedicado, migración, secretos y webhook de revocación. No se han provisionado recursos ni autorizado cuentas reales en esta entrega.

## Catálogo y licencias

Se incluyen **906 SVG** vendorizados: la aplicación no usa CDN. Para regenerar desde el clon auditado:

```sh
WORKOUT_GUIDE_PATH=/ruta/workout-guide node scripts/vendor-exercises.mjs
```

El script exige 302 entradas y 302 traducciones (`scripts/names-es.txt`), minifica con SVGO, cambia `fill="#fff"` a `currentColor` y genera `src/data/exercises.json`. Conserva músculo original, jerarquía normalizada, provenance y `difficulty_source: heuristic`. Upstream: @bryllim/workout-guide 1.0.0, commit aac5992. El catálogo y SVG se versionan; no es necesario el clon para construir.

**Art © Bryl Lim, based on Everkinetic, CC BY-SA 4.0.** Adaptaciones bajo la misma licencia, código upstream MIT. Véase [LICENSES.md](LICENSES.md) y [atribución](public/exercises/ATTRIBUTION.md).

## Offline y límites

La PWA precachea las páginas y JS/CSS y guarda ilustraciones al visitarlas (máximo 1200 entradas); no descarga las 906 ilustraciones al instalar. El entrenamiento funciona sin red. Las APIs de Strava requieren conexión y nunca se cachean en el Service Worker.

Los datos locales no están cifrados en reposo. Genera una copia cifrada y conserva el archivo y su contraseña antes de borrar datos del navegador o cambiar de origen. Las sugerencias no son una evaluación técnica personalizada; el catálogo incluye flexiones de pino, pero no un registro de equilibrio de pino libre. La recepción del enlace de OrionHealth y las pruebas físicas en Safari/iPhone quedan pendientes.

El despliegue actual es un Worker SSR con assets prerenderizados. El build incluye `ASSETS` e `IMAGES`; no hay bindings de salud remotos en la configuración base. El respaldo en nube, el coach agéntico y las funciones avanzadas de barra/superseries siguen siendo ampliaciones no conectadas a esta interfaz.

## Verificación

```sh
xavier exec "pnpm exec vitest run --maxWorkers=2"
xavier exec "pnpm run type-check"
xavier exec "pnpm run build"
xavier exec "pnpm run test:e2e"
```

Ejecutar las suites unitarias y de navegador secuencialmente en equipos ocupados. El límite de workers evita competir con el navegador y con los procesos CLI de los tests de contrato. Usar Chromium instalado, sin descargas. Evidencia y límites de la entrega: [docs/VERIFICATION.md](docs/VERIFICATION.md). El ledger se mantiene en [.gitcore/features.json](.gitcore/features.json); distingue implementación local, módulos aislados y activación externa pendiente.
