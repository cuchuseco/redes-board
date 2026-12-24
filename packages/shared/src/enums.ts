import { z } from 'zod';

export const MEMBER_ROLES = ['admin', 'paid', 'organic'] as const;
export const MemberRoleSchema = z.enum(MEMBER_ROLES);
export type MemberRole = z.infer<typeof MemberRoleSchema>;

export const VERTICALS = ['paid_media', 'social_organic'] as const;
export const VerticalSchema = z.enum(VERTICALS);
export type Vertical = z.infer<typeof VerticalSchema>;

export const INITIATIVE_STATUSES = [
  'briefing',
  'active',
  'paused',
  'review',
  'closed'
] as const;
export const InitiativeStatusSchema = z.enum(INITIATIVE_STATUSES);
export type InitiativeStatus = z.infer<typeof InitiativeStatusSchema>;

export const STALE_ELIGIBLE_STATUSES = [
  'briefing',
  'active',
  'review'
] as const satisfies readonly InitiativeStatus[];

export const INITIATIVE_HEALTHS = ['on_track', 'attention', 'blocked'] as const;
export const InitiativeHealthSchema = z.enum(INITIATIVE_HEALTHS);
export type InitiativeHealth = z.infer<typeof InitiativeHealthSchema>;

export const LINK_KINDS = [
  'plan_sheet',
  'grid_sheet',
  'hub_report',
  'drive',
  'ad_account',
  'other'
] as const;
export const LinkKindSchema = z.enum(LINK_KINDS);
export type LinkKind = z.infer<typeof LinkKindSchema>;

export const CHANGE_SOURCES = ['mcp_agent', 'web_ui', 'platform_audit'] as const;
export const ChangeSourceSchema = z.enum(CHANGE_SOURCES);
export type ChangeSource = z.infer<typeof ChangeSourceSchema>;

export const MCP_CHANGE_SOURCES = ['mcp_agent', 'platform_audit'] as const;
export const McpChangeSourceSchema = z.enum(MCP_CHANGE_SOURCES);
export type McpChangeSource = z.infer<typeof McpChangeSourceSchema>;

export const CLIENT_IDES = [
  'claude-code',
  'cursor',
  'antigravity',
  'other',
  'web'
] as const;
export const ClientIdeSchema = z.enum(CLIENT_IDES);
export type ClientIde = z.infer<typeof ClientIdeSchema>;

export const MCP_CLIENT_IDES = [
  'claude-code',
  'cursor',
  'antigravity',
  'other'
] as const;
export const McpClientIdeSchema = z.enum(MCP_CLIENT_IDES);
export type McpClientIde = z.infer<typeof McpClientIdeSchema>;

export const CHANGE_CATEGORIES = [
  'brief',
  'config',
  'budget',
  'creative',
  'grid',
  'analysis',
  'decision',
  'status'
] as const;
export const ChangeCategorySchema = z.enum(CHANGE_CATEGORIES);
export type ChangeCategory = z.infer<typeof ChangeCategorySchema>;

export const NEXT_STEP_PRIORITIES = ['high', 'medium', 'low'] as const;
export const NextStepPrioritySchema = z.enum(NEXT_STEP_PRIORITIES);
export type NextStepPriority = z.infer<typeof NextStepPrioritySchema>;

export const NEXT_STEP_STATUSES = [
  'suggested',
  'accepted',
  'done',
  'dismissed'
] as const;
export const NextStepStatusSchema = z.enum(NEXT_STEP_STATUSES);
export type NextStepStatus = z.infer<typeof NextStepStatusSchema>;

export const NEXT_STEP_ORIGINS = ['ai_suggested', 'human'] as const;
export const NextStepOriginSchema = z.enum(NEXT_STEP_ORIGINS);
export type NextStepOrigin = z.infer<typeof NextStepOriginSchema>;

export const MCP_ERROR_CODES = [
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'INVALID_ARGUMENT',
  'CONFLICT',
  'INTERNAL'
] as const;
export const McpErrorCodeSchema = z.enum(MCP_ERROR_CODES);
export type McpErrorCode = z.infer<typeof McpErrorCodeSchema>;

export const DEFAULT_STALE_DAYS = 7;
export const INITIATIVE_ID_SEPARATOR = '__';
