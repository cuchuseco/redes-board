import { Timestamp } from 'firebase-admin/firestore';
import { ZodError } from 'zod';
import type { McpErrorCode } from '@redes-board/shared';

export class McpToolError extends Error {
  public readonly code: McpErrorCode;
  public readonly details?: unknown;

  constructor(code: McpErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'McpToolError';
    this.code = code;
    this.details = details;
  }
}

export interface ToolErrorPayload {
  error: {
    code: McpErrorCode;
    message: string;
    details?: unknown;
  };
}

export function toToolErrorPayload(err: unknown): ToolErrorPayload {
  if (err instanceof McpToolError) {
    return {
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {})
      }
    };
  }
  if (err instanceof ZodError) {
    return {
      error: {
        code: 'INVALID_ARGUMENT',
        message: 'Parámetros inválidos.',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message
        }))
      }
    };
  }
  return {
    error: {
      code: 'INTERNAL',
      message: err instanceof Error ? err.message : 'Error interno inesperado.'
    }
  };
}

export function serializeTimestamps<T>(value: T): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map((item) => serializeTimestamps(item));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = serializeTimestamps(v);
    }
    return out;
  }
  return value;
}

export function okToolResult(data: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(serializeTimestamps(data), null, 2)
      }
    ]
  };
}

export function errToolResult(err: unknown) {
  return {
    isError: true,
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(toToolErrorPayload(err), null, 2)
      }
    ]
  };
}
