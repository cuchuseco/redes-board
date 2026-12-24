import { z } from 'zod';
import {
  ChangeCategorySchema,
  ChangeSourceSchema,
  ClientIdeSchema,
  InitiativeHealthSchema,
  InitiativeStatusSchema,
  LinkKindSchema,
  McpChangeSourceSchema,
  McpClientIdeSchema,
  MemberRoleSchema,
  NextStepOriginSchema,
  NextStepPrioritySchema,
  NextStepStatusSchema,
  VerticalSchema
} from './enums.js';
import {
  buildInitiativeId,
  ISO_DATE_REGEX,
  PERIOD_REGEX,
  SHA256_HEX_REGEX,
  SLUG_REGEX
} from './utils.js';

// ===============================================================
// Primitive & reusable schemas (DOC-REF-024 / DOC-REF-025)
// ===============================================================

export const SlugSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(SLUG_REGEX, 'Debe ser slug en minúsculas, números y guiones (^[a-z0-9-]+$).');

export const IsoDateSchema = z
  .string()
  .regex(ISO_DATE_REGEX, 'Debe usar formato ISO YYYY-MM-DD.');

export const PeriodSchema = z
  .string()
  .regex(PERIOD_REGEX, 'Debe usar formato YYYY-MM o "always-on".');

export const HttpsUrlSchema = z
  .string()
  .max(2048)
  .url('Debe ser una URL válida.')
  .refine((val) => {
    try {
      return new URL(val).protocol === 'https:';
    } catch {
      return false;
    }
  }, 'La URL debe usar protocolo https://.');

export const TimestampLikeSchema = z.union([
  z.date(),
  z.string().datetime({ offset: true }),
  z.object({
    toDate: z.function().returns(z.date())
  }),
  z.object({
    seconds: z.number().int(),
    nanoseconds: z.number().int().optional()
  })
]);
export type TimestampLike = z.infer<typeof TimestampLikeSchema>;

// ===============================================================
// Firestore collection schemas (DOC-REF-024)
// ===============================================================

export const MemberSchema = z.object({
  uid: z.string().min(1).max(128),
  name: z.string().min(1).max(80),
  email: z.string().email().max(254),
  role: MemberRoleSchema,
  active: z.boolean(),
  createdAt: TimestampLikeSchema,
  updatedAt: TimestampLikeSchema
});
export type Member = z.infer<typeof MemberSchema>;

export const ApiTokenSchema = z.object({
  tokenHash: z.string().regex(SHA256_HEX_REGEX, 'Debe ser SHA-256 hex de 64 caracteres.'),
  ownerUid: z.string().min(1).max(128),
  label: z.string().min(1).max(60),
  prefix: z.string().min(3).max(20),
  createdAt: TimestampLikeSchema,
  expiresAt: TimestampLikeSchema.nullable().optional(),
  lastUsedAt: TimestampLikeSchema.nullable().optional(),
  revokedAt: TimestampLikeSchema.nullable().optional(),
  revokedBy: z.string().min(1).max(128).nullable().optional()
});
export type ApiToken = z.infer<typeof ApiTokenSchema>;

export const ClientSchema = z.object({
  clientId: SlugSchema,
  name: z.string().min(1).max(80),
  hubClientId: z.string().max(120).nullable().optional(),
  driveUrl: HttpsUrlSchema.nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  createdBy: z.string().min(1).max(128),
  createdAt: TimestampLikeSchema,
  updatedAt: TimestampLikeSchema
});
export type Client = z.infer<typeof ClientSchema>;

export const LinkItemSchema = z.object({
  label: z.string().min(1).max(80),
  url: HttpsUrlSchema,
  kind: LinkKindSchema
});
export type LinkItem = z.infer<typeof LinkItemSchema>;

export const PaidAuditSummarySchema = z.object({
  lastAuditedAt: TimestampLikeSchema.nullable().optional(),
  blockers: z.number().int().nonnegative(),
  highs: z.number().int().nonnegative(),
  mediums: z.number().int().nonnegative()
});
export type PaidAuditSummary = z.infer<typeof PaidAuditSummarySchema>;

export const PaidMetaSchema = z.object({
  platforms: z.array(z.string().min(1).max(40)).max(20),
  budget: z.number().nonnegative().nullable().optional(),
  currency: z.string().min(3).max(10).nullable().optional(),
  startDate: IsoDateSchema.nullable().optional(),
  endDate: IsoDateSchema.nullable().optional(),
  objective: z.string().max(120).nullable().optional(),
  kpiTarget: z.string().max(160).nullable().optional(),
  adAccountIds: z.array(z.string().min(1).max(80)).max(30),
  externalCampaignIds: z.array(z.string().min(1).max(100)).max(100),
  auditSummary: PaidAuditSummarySchema.nullable().optional()
});
export type PaidMeta = z.infer<typeof PaidMetaSchema>;

export const OrganicMetaSchema = z.object({
  channels: z.array(z.string().min(1).max(40)).max(20),
  period: PeriodSchema,
  gridSheetUrl: HttpsUrlSchema.nullable().optional(),
  gridSheetId: z.string().max(120).nullable().optional(),
  contentPillars: z.array(z.string().min(1).max(80)).max(20),
  cadence: z.string().max(160).nullable().optional(),
  pendingApprovalsCount: z.number().int().nonnegative().nullable().optional()
});
export type OrganicMeta = z.infer<typeof OrganicMetaSchema>;

export const InitiativeSchema = z
  .object({
    initiativeId: z.string().min(3).max(162),
    clientId: SlugSchema,
    slug: SlugSchema,
    vertical: VerticalSchema,
    title: z.string().min(1).max(120),
    ownerId: z.string().min(1).max(128),
    collaboratorIds: z.array(z.string().min(1).max(128)).max(30),
    status: InitiativeStatusSchema,
    health: InitiativeHealthSchema,
    currentStateSummary: z.string().max(2000),
    links: z.array(LinkItemSchema).max(30),
    paid: PaidMetaSchema.nullable(),
    organic: OrganicMetaSchema.nullable(),
    lastChangeAt: TimestampLikeSchema.nullable(),
    lastChangeById: z.string().min(1).max(128).nullable(),
    lastChangeByName: z.string().min(1).max(80).nullable(),
    lastChangeSummary: z.string().max(200).nullable(),
    openNextStepsCount: z.number().int().nonnegative(),
    suggestedNextStepsCount: z.number().int().nonnegative(),
    highPriorityStepsCount: z.number().int().nonnegative(),
    createdAt: TimestampLikeSchema,
    updatedAt: TimestampLikeSchema
  })
  .superRefine((data, ctx) => {
    const expectedId = buildInitiativeId(data.clientId, data.slug);
    if (data.initiativeId !== expectedId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['initiativeId'],
        message: `initiativeId debe coincidir con "${expectedId}".`
      });
    }
    if (data.vertical === 'paid_media') {
      if (data.paid === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['paid'],
          message: 'El bloque paid es obligatorio cuando vertical es "paid_media".'
        });
      }
      if (data.organic !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['organic'],
          message: 'El bloque organic debe ser null cuando vertical es "paid_media".'
        });
      }
    } else if (data.vertical === 'social_organic') {
      if (data.organic === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['organic'],
          message: 'El bloque organic es obligatorio cuando vertical es "social_organic".'
        });
      }
      if (data.paid !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['paid'],
          message: 'El bloque paid debe ser null cuando vertical es "social_organic".'
        });
      }
    }
  });
export type Initiative = z.infer<typeof InitiativeSchema>;

export const ChangeSchema = z
  .object({
    occurredAt: TimestampLikeSchema,
    createdAt: TimestampLikeSchema,
    actorId: z.string().min(1).max(128),
    actorName: z.string().min(1).max(80),
    platformActorName: z.string().min(1).max(120).nullable().optional(),
    source: ChangeSourceSchema,
    ide: ClientIdeSchema,
    category: ChangeCategorySchema,
    summary: z.string().min(1).max(240),
    details: z.string().max(4000).nullable().optional()
  })
  .superRefine((data, ctx) => {
    if (
      data.platformActorName !== undefined &&
      data.platformActorName !== null &&
      data.source !== 'platform_audit'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['platformActorName'],
        message: 'platformActorName solo se permite cuando source es "platform_audit".'
      });
    }
  });
export type Change = z.infer<typeof ChangeSchema>;

export const NextStepSchema = z.object({
  dedupeKey: SlugSchema,
  title: z.string().min(1).max(200),
  rationale: z.string().max(1000).nullable().optional(),
  priority: NextStepPrioritySchema,
  status: NextStepStatusSchema,
  origin: NextStepOriginSchema,
  assigneeId: z.string().min(1).max(128).nullable().optional(),
  dueDate: IsoDateSchema.nullable().optional(),
  createdBy: z.string().min(1).max(128),
  createdAt: TimestampLikeSchema,
  updatedAt: TimestampLikeSchema,
  completedBy: z.string().min(1).max(128).nullable().optional(),
  completedAt: TimestampLikeSchema.nullable().optional()
});
export type NextStep = z.infer<typeof NextStepSchema>;

// ===============================================================
// MCP Tool input schemas (DOC-REF-025)
// ===============================================================

export const ListClientsInputSchema = z.object({
  search: z.string().max(80).optional()
});
export type ListClientsInput = z.infer<typeof ListClientsInputSchema>;

export const UpsertClientInputSchema = z.object({
  clientId: SlugSchema,
  name: z.string().min(1).max(80),
  hubClientId: z.string().max(120).nullable().optional(),
  driveUrl: HttpsUrlSchema.nullable().optional(),
  notes: z.string().max(1000).nullable().optional()
});
export type UpsertClientInput = z.infer<typeof UpsertClientInputSchema>;

export const ListInitiativesInputSchema = z.object({
  mine: z.boolean().optional(),
  ownerId: z.string().min(1).max(128).optional(),
  clientId: SlugSchema.optional(),
  vertical: VerticalSchema.optional(),
  status: InitiativeStatusSchema.optional(),
  health: InitiativeHealthSchema.optional(),
  staleDays: z.number().int().min(1).max(365).optional(),
  limit: z.number().int().min(1).max(100).default(50)
});
export type ListInitiativesInput = z.infer<typeof ListInitiativesInputSchema>;

export const GetInitiativeInputSchema = z
  .object({
    initiativeId: z.string().min(3).max(162).optional(),
    clientId: SlugSchema.optional(),
    slug: SlugSchema.optional(),
    changesLimit: z.number().int().min(1).max(50).default(15),
    includeClosedSteps: z.boolean().default(false)
  })
  .superRefine((data, ctx) => {
    const hasId = Boolean(data.initiativeId);
    const hasPair = Boolean(data.clientId && data.slug);
    if (!hasId && !hasPair) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Debes indicar initiativeId o el par clientId + slug.'
      });
    }
  });
export type GetInitiativeInput = z.infer<typeof GetInitiativeInputSchema>;

export const UpsertInitiativeInputSchema = z
  .object({
    clientId: SlugSchema,
    slug: SlugSchema,
    vertical: VerticalSchema,
    title: z.string().min(1).max(120),
    ownerId: z.string().min(1).max(128).optional(),
    collaboratorIds: z.array(z.string().min(1).max(128)).max(30).optional(),
    status: InitiativeStatusSchema.optional(),
    health: InitiativeHealthSchema.optional(),
    currentStateSummary: z.string().max(2000),
    links: z.array(LinkItemSchema).max(30).optional(),
    paid: PaidMetaSchema.nullable().optional(),
    organic: OrganicMetaSchema.nullable().optional()
  })
  .superRefine((data, ctx) => {
    if (data.vertical === 'paid_media' && data.organic !== undefined && data.organic !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['organic'],
        message: 'No se permite el bloque organic en una iniciativa paid_media.'
      });
    }
    if (data.vertical === 'social_organic' && data.paid !== undefined && data.paid !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['paid'],
        message: 'No se permite el bloque paid en una iniciativa social_organic.'
      });
    }
  });
export type UpsertInitiativeInput = z.infer<typeof UpsertInitiativeInputSchema>;

export const LogChangeInputSchema = z
  .object({
    initiativeId: z.string().min(3).max(162),
    category: ChangeCategorySchema,
    summary: z.string().min(1).max(240),
    details: z.string().max(4000).nullable().optional(),
    source: McpChangeSourceSchema.default('mcp_agent'),
    ide: McpClientIdeSchema.default('other'),
    platformActorName: z.string().min(1).max(120).nullable().optional(),
    occurredAt: z.string().datetime({ offset: true }).optional()
  })
  .superRefine((data, ctx) => {
    if (
      data.platformActorName !== undefined &&
      data.platformActorName !== null &&
      data.source !== 'platform_audit'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['platformActorName'],
        message: 'platformActorName solo se permite cuando source es "platform_audit".'
      });
    }
  });
export type LogChangeInput = z.infer<typeof LogChangeInputSchema>;

export const SyncNextStepItemSchema = z.object({
  dedupeKey: SlugSchema.optional(),
  title: z.string().min(1).max(200),
  rationale: z.string().max(1000).nullable().optional(),
  priority: NextStepPrioritySchema,
  origin: NextStepOriginSchema.default('ai_suggested'),
  assigneeId: z.string().min(1).max(128).nullable().optional(),
  dueDate: IsoDateSchema.nullable().optional()
});
export type SyncNextStepItem = z.infer<typeof SyncNextStepItemSchema>;

export const SyncNextStepsInputSchema = z.object({
  initiativeId: z.string().min(3).max(162),
  steps: z.array(SyncNextStepItemSchema).min(1).max(20)
});
export type SyncNextStepsInput = z.infer<typeof SyncNextStepsInputSchema>;

export const UpdateNextStepInputSchema = z.object({
  initiativeId: z.string().min(3).max(162),
  stepId: SlugSchema,
  status: NextStepStatusSchema.optional(),
  priority: NextStepPrioritySchema.optional(),
  assigneeId: z.string().min(1).max(128).nullable().optional(),
  dueDate: IsoDateSchema.nullable().optional()
});
export type UpdateNextStepInput = z.infer<typeof UpdateNextStepInputSchema>;
