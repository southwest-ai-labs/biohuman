// llm.ts — capa agentica LLM local de BioHuman (sin monetización ni facturación; FEAT-022 retirado)
// En Fase 3 se conectará al CapabilityRouter (WebGPU/WebLLM Worker + fallback determinista).

import { xavierSearch } from './xavier';

export type LLMRequest = {
  prompt: string;
  system?: string;
  model?: string;
  useMemory?: boolean;
};

export type LLMResponse = {
  text: string;
  model: string;
  fromCache?: boolean;
  via?: 'local';
  remoteDisabled?: boolean;
};

export async function llmComplete(req: LLMRequest): Promise<LLMResponse> {
  let context = '';
  if (req.useMemory) {
    const mem = await xavierSearch(req.prompt, 3);
    context = (mem.memories ?? []).map((m: any) => m.content).join('\n---\n');
  }
  const system = req.system ? req.system + '\n' : '';
  const ctx = context ? `Context:\n${context}\n\n` : '';
  return {
    text: `${system}${ctx}LLM local stub (sin runtime remoto): pendiente CapabilityRouter WebGPU en Fase 3.`,
    model: req.model ?? 'stub',
    via: 'local',
    remoteDisabled: true,
  };
}
