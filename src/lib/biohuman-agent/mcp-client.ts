// BioHuman — Local-first persistence for optional SWAL account & MCP connection preferences
import {
  DEFAULT_LOCAL_MCP_CONFIG,
  type LocalMcpClientConfig,
  type PublicMcpConnection,
  type SyncPrivacyMode,
} from '../agent-kit/auth/types';
import { getMeta, setMeta } from '../store/repo';

const META_MCP_CONFIG = 'mcp-config' as const;
export const BIOHUMAN_DEFAULT_MCP_ENDPOINT = 'https://mcp.biohuman.swal.network/mcp';

export const BIOHUMAN_MCP_SCOPES = [
  { id: 'biohuman:profile:read', label: 'Perfil de entrenamiento (sin PII ni datos médicos)' },
  { id: 'biohuman:routines:read', label: 'Leer rutinas' },
  { id: 'biohuman:routines:propose', label: 'Proponer cambios en rutinas (requiere aprobación)' },
  { id: 'biohuman:routines:write', label: 'Editar rutinas directamente (con Auditoría + Undo)' },
  { id: 'biohuman:programs:read', label: 'Leer programa semanal' },
  { id: 'biohuman:programs:propose', label: 'Proponer cambios de programa' },
  { id: 'biohuman:sessions:read', label: 'Leer resumen de historial (sin Strava ni notas privadas)' },
] as const;

export async function loadLocalMcpConfig(): Promise<LocalMcpClientConfig> {
  try {
    const saved = (await getMeta(META_MCP_CONFIG as any)) as Partial<LocalMcpClientConfig> | undefined;
    if (!saved || typeof saved !== 'object') {
      return { ...DEFAULT_LOCAL_MCP_CONFIG, mcpEndpointUrl: BIOHUMAN_DEFAULT_MCP_ENDPOINT, connections: [] };
    }
    return {
      accountMode: saved.accountMode === 'swal-account' ? 'swal-account' : 'local-only',
      userHandle: typeof saved.userHandle === 'string' ? saved.userHandle : undefined,
      mcpEndpointUrl:
        typeof saved.mcpEndpointUrl === 'string' && saved.mcpEndpointUrl.trim().length > 0
          ? saved.mcpEndpointUrl
          : BIOHUMAN_DEFAULT_MCP_ENDPOINT,
      privacyMode: saved.privacyMode === 'scoped-mcp-cloud' ? 'scoped-mcp-cloud' : 'strict-e2ee',
      masterEnabled: Boolean(saved.masterEnabled),
      connections: Array.isArray(saved.connections) ? (saved.connections as PublicMcpConnection[]) : [],
    };
  } catch {
    return { ...DEFAULT_LOCAL_MCP_CONFIG, mcpEndpointUrl: BIOHUMAN_DEFAULT_MCP_ENDPOINT, connections: [] };
  }
}

export async function saveLocalMcpConfig(config: LocalMcpClientConfig): Promise<void> {
  await setMeta(META_MCP_CONFIG as any, config as any);
}

export function buildMcpClientConfigSnippet(endpointUrl: string, privacyMode: SyncPrivacyMode): string {
  return JSON.stringify(
    {
      mcpServers: {
        biohuman: {
          transport: 'streamable-http',
          url: endpointUrl,
          auth: { type: 'oauth2.1-pkce', pkceMethod: 'S256' },
          privacyMode,
        },
      },
    },
    null,
    2,
  );
}
