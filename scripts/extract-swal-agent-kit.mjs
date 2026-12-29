#!/usr/bin/env node
/**
 * Extracts and verifies the standalone Apache-2.0 package `packages/swal-agent-kit/`
 * directly from `src/lib/agent-kit/` (excluding *.test.ts), ready to be consumed
 * by Shelf, Fize, Gara-G, WorldExams and BioHuman.
 *
 * Usage:
 *   node scripts/extract-swal-agent-kit.mjs          # sync packages/swal-agent-kit
 *   node scripts/extract-swal-agent-kit.mjs --check  # fail if out of sync
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import process from 'node:process';

const ROOT = process.cwd();
const SRC_DIR = join(ROOT, 'src', 'lib', 'agent-kit');
const PKG_DIR = join(ROOT, 'packages', 'swal-agent-kit');
const CHECK_ONLY = process.argv.includes('--check');

function walkTsFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...walkTsFiles(full));
    } else if (entry.endsWith('.ts') && !entry.endsWith('.test.ts')) {
      out.push(full);
    }
  }
  return out.sort();
}

const packageJson = {
  name: '@swal/agent-kit',
  version: '0.2.0',
  description: 'Portable Tool-First ActionRegistry, 5-Tier WebGPU/BYOK CapabilityRouter, GpuLease, Voice STT/TTS, Vision Pose 3D & Streamable HTTP MCP kit for SWAL local-first apps.',
  license: 'Apache-2.0',
  type: 'module',
  sideEffects: false,
  exports: {
    '.': './src/index.ts',
    './registry': './src/registry.ts',
    './proposals': './src/proposals.ts',
    './safety': './src/safety.ts',
    './runtime': './src/runtime/index.ts',
    './providers': './src/runtime/providers/index.ts',
    './voice': './src/voice/index.ts',
    './vision': './src/vision/index.ts',
    './auth': './src/auth/index.ts',
    './mcp': './src/mcp/index.ts',
  },
  keywords: ['swal', 'agentic', 'mcp', 'webgpu', 'webllm', 'byok', 'voice', 'mediapipe', 'local-first', 'oauth2'],
  peerDependencies: {
    '@mlc-ai/web-llm': '>=0.2.80',
    '@mediapipe/tasks-vision': '>=0.10.0',
    '@huggingface/transformers': '>=3.0.0',
    'kokoro-js': '>=1.0.0',
  },
  peerDependenciesMeta: {
    '@mlc-ai/web-llm': { optional: true },
    '@mediapipe/tasks-vision': { optional: true },
    '@huggingface/transformers': { optional: true },
    'kokoro-js': { optional: true },
  },
};

const tsconfigJson = {
  compilerOptions: {
    target: 'ES2022',
    module: 'ESNext',
    moduleResolution: 'Bundler',
    strict: true,
    skipLibCheck: true,
    noEmit: true,
    lib: ['ES2022', 'DOM', 'WebWorker'],
  },
  include: ['src/**/*.ts'],
};

const apacheNotice = `Apache License
Version 2.0, January 2004
http://www.apache.org/licenses/

Copyright 2026 Software AI Labs (SWAL)

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
`;

const pkgReadme = `# @swal/agent-kit

Kit agéntico portable (cero dependencias obligatorias, licencia Apache-2.0) nacido en **BioHuman** y diseñado para todas las aplicaciones local-first del ecosistema SWAL (**Shelf, Fize, Gara-G, WorldExams**).

## Módulos incluidos

- \`@swal/agent-kit/registry\`: \`ActionRegistry\` Tool-First con JSON Schema estricto, cola de propuestas aprobables, \`UndoReceipt\` y \`AuditEntry\`.
- \`@swal/agent-kit/runtime\`: \`CapabilityRouter\` de 5 tiers (Xavier/Mesh -> BYOK/OpenCode Go -> WebGPU Full/Móvil -> Built-in/Reglas), \`GpuLeaseManager\` (ADR-005) y Worker WebLLM aislado.
- \`@swal/agent-kit/providers\`: Conector OpenAI-compatible (OpenCode Go, Ollama/Xavier LAN, Gemini, OpenAI) con soporte texto, visión multimodal y STT.
- \`@swal/agent-kit/voice\`: Notas de voz bidireccionales (\`VoiceNoteRecorder\` + \`VoiceOutputController\` con cooldown + Workers lazy Whisper/Kokoro).
- \`@swal/agent-kit/vision\`: Biomecánica 3D invariante a distancia, máquina de 4 keyframes automáticos, guía postural por voz, blur facial local en \`<canvas>\`, esqueleto SVG anónimo y cargador lazy MediaPipe coordinado con \`GpuLeaseManager\`.
- \`@swal/agent-kit/auth\` y \`@swal/agent-kit/mcp\`: WebCrypto PKCE \`S256\`, frontera E2EE y \`PortableMcpServer\` Streamable HTTP multi-conexión fail-closed.
`;

const expectedFiles = new Map([
  [join(PKG_DIR, 'package.json'), JSON.stringify(packageJson, null, 2) + '\n'],
  [join(PKG_DIR, 'tsconfig.json'), JSON.stringify(tsconfigJson, null, 2) + '\n'],
  [join(PKG_DIR, 'LICENSE'), apacheNotice],
  [join(PKG_DIR, 'README.md'), pkgReadme],
]);

for (const absSrc of walkTsFiles(SRC_DIR)) {
  const rel = relative(SRC_DIR, absSrc);
  expectedFiles.set(join(PKG_DIR, 'src', rel), readFileSync(absSrc, 'utf8'));
}

let drift = false;
for (const [absTarget, content] of expectedFiles.entries()) {
  const relLabel = relative(ROOT, absTarget).replace(/\\/g, '/');
  if (CHECK_ONLY) {
    if (!existsSync(absTarget) || readFileSync(absTarget, 'utf8') !== content) {
      console.error(`[DRIFT] ${relLabel} is missing or out of sync. Run: pnpm run agent-kit:extract`);
      drift = true;
    } else {
      console.log(`[OK] ${relLabel}`);
    }
  } else {
    mkdirSync(dirname(absTarget), { recursive: true });
    writeFileSync(absTarget, content, 'utf8');
    console.log(`[SYNC] ${relLabel}`);
  }
}

if (CHECK_ONLY && drift) {
  process.exit(1);
}
