export type SnippetIde = 'claude-code' | 'cursor' | 'antigravity';

export interface IdeSnippetInfo {
  id: SnippetIde;
  label: string;
  fileHint: string;
  note: string;
  json: string;
}

export function buildIdeSnippet(ide: SnippetIde, mcpUrl: string): IdeSnippetInfo {
  const url = mcpUrl.trim() || 'https://<MCP_BASE_URL>/mcp';

  if (ide === 'claude-code') {
    const config = {
      mcpServers: {
        'redes-board': {
          type: 'http',
          url,
          headers: {
            Authorization: 'Bearer ${REDES_BOARD_TOKEN}'
          }
        }
      }
    };
    return {
      id: 'claude-code',
      label: 'Claude Code',
      fileHint: '.mcp.json o configuración MCP de usuario',
      note: 'Definí la variable de entorno REDES_BOARD_TOKEN en tu sistema. Nunca commitees el token real.',
      json: JSON.stringify(config, null, 2)
    };
  }

  if (ide === 'cursor') {
    const config = {
      mcpServers: {
        'redes-board': {
          url,
          headers: {
            Authorization: 'Bearer ${env:REDES_BOARD_TOKEN}'
          }
        }
      }
    };
    return {
      id: 'cursor',
      label: 'Cursor',
      fileHint: '.cursor/mcp.json',
      note: 'Cursor resuelve ${env:REDES_BOARD_TOKEN} desde las variables de entorno de tu máquina.',
      json: JSON.stringify(config, null, 2)
    };
  }

  const config = {
    mcpServers: {
      'redes-board': {
        serverUrl: url,
        headers: {
          Authorization: 'Bearer <REDES_BOARD_TOKEN>'
        }
      }
    }
  };
  return {
    id: 'antigravity',
    label: 'Antigravity',
    fileHint: 'Configuración MCP de Antigravity',
    note: 'Reemplazá <REDES_BOARD_TOKEN> por tu PAT personal (verificá la clave de transporte HTTP en tu versión).',
    json: JSON.stringify(config, null, 2)
  };
}
