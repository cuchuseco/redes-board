#!/usr/bin/env node
/**
 * Seed local Firebase Emulator Suite (Auth + Firestore) con datos sintéticos
 * sin PII ni clientes reales para desarrollo y pruebas de la Etapa 3.
 *
 * Requisitos: emuladores corriendo en 127.0.0.1:9099 (Auth) y 127.0.0.1:8080 (Firestore).
 * Uso: npm run seed:emulator
 */

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'demo-redes-board';
const AUTH_EMULATOR_URL = process.env.FIREBASE_AUTH_EMULATOR_HOST
  ? `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`
  : 'http://127.0.0.1:9099';
const FIRESTORE_EMULATOR_URL = process.env.FIRESTORE_EMULATOR_HOST
  ? `http://${process.env.FIRESTORE_EMULATOR_HOST}`
  : 'http://127.0.0.1:8080';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const NOW = new Date();
const daysAgo = (days) => new Date(NOW.getTime() - days * MS_PER_DAY);

function toFsValue(val) {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (val instanceof Date) {
    return { timestampValue: val.toISOString() };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (Number.isInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFsValue) } };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      fields[k] = toFsValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

async function writeDoc(docPath, data) {
  const url = `${FIRESTORE_EMULATOR_URL}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${docPath}`;
  const fields = {};
  for (const [k, v] of Object.entries(data)) {
    fields[k] = toFsValue(v);
  }
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer owner'
    },
    body: JSON.stringify({ fields })
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firestore PATCH ${docPath} failed (${res.status}): ${text}`);
  }
}

async function ensureAuthUser({ uid, email, displayName }) {
  const createUrl = `${AUTH_EMULATOR_URL}/identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts`;
  const res = await fetch(createUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer owner'
    },
    body: JSON.stringify({
      localId: uid,
      email,
      displayName,
      emailVerified: true,
      password: 'demo-local-password-123'
    })
  });
  if (res.ok) {
    return;
  }
  const text = await res.text();
  if (text.includes('EMAIL_EXISTS') || text.includes('DUPLICATE_LOCAL_ID')) {
    return;
  }
  throw new Error(`Auth emulator error for ${email} (${res.status}): ${text}`);
}

async function main() {
  console.log(`Seeding Firebase Emulators for project "${PROJECT_ID}"...`);

  const members = [
    {
      uid: 'uid-admin-demo',
      name: 'Camila Coord',
      email: 'camila@demo.local',
      role: 'admin',
      active: true
    },
    {
      uid: 'uid-paid-demo',
      name: 'Lucas Paid',
      email: 'lucas@demo.local',
      role: 'paid',
      active: true
    },
    {
      uid: 'uid-organic-demo',
      name: 'Sofía Orgánico',
      email: 'sofia@demo.local',
      role: 'organic',
      active: true
    }
  ];

  for (const m of members) {
    await ensureAuthUser({ uid: m.uid, email: m.email, displayName: m.name });
    await writeDoc(`members/${m.uid}`, {
      ...m,
      createdAt: daysAgo(30),
      updatedAt: daysAgo(1)
    });
  }

  const clients = [
    {
      clientId: 'marca-norte',
      name: 'Marca Norte',
      hubClientId: 'hub-marca-norte',
      driveUrl: 'https://drive.google.com/drive/folders/DEMO_MARCA_NORTE',
      notes: 'Cuenta demo de e-commerce y cursos.',
      createdBy: 'uid-admin-demo',
      createdAt: daysAgo(30),
      updatedAt: daysAgo(2)
    },
    {
      clientId: 'estudio-sur',
      name: 'Estudio Sur',
      hubClientId: 'hub-estudio-sur',
      driveUrl: 'https://drive.google.com/drive/folders/DEMO_ESTUDIO_SUR',
      notes: 'Cuenta demo B2B y contenido editorial.',
      createdBy: 'uid-admin-demo',
      createdAt: daysAgo(25),
      updatedAt: daysAgo(4)
    }
  ];

  for (const c of clients) {
    await writeDoc(`clients/${c.clientId}`, c);
  }

  const initiatives = [
    {
      initiativeId: 'marca-norte__2026-12-lanzamiento',
      clientId: 'marca-norte',
      slug: '2026-12-lanzamiento',
      vertical: 'paid_media',
      title: 'Lanzamiento Taller Verano',
      ownerId: 'uid-paid-demo',
      collaboratorIds: ['uid-admin-demo'],
      status: 'active',
      health: 'on_track',
      currentStateSummary:
        'Campaña estable en Meta Ads con CPL dentro del objetivo. Creatividad B lidera en CTR.',
      links: [
        {
          label: 'Plan de pauta',
          url: 'https://docs.google.com/spreadsheets/d/DEMO_PLAN_NORTE',
          kind: 'plan_sheet'
        },
        {
          label: 'Reporte Hub',
          url: 'https://hub.example.com/r/DEMO_NORTE',
          kind: 'hub_report'
        }
      ],
      paid: {
        platforms: ['meta_ads', 'google_ads'],
        budget: 320000,
        currency: 'ARS',
        startDate: '2026-12-01',
        endDate: '2027-01-15',
        objective: 'leads',
        kpiTarget: 'CPL <= ARS 950',
        adAccountIds: ['act_0000000001'],
        externalCampaignIds: ['120000000001'],
        auditSummary: {
          lastAuditedAt: daysAgo(1),
          blockers: 0,
          highs: 0,
          mediums: 1
        }
      },
      organic: null,
      lastChangeAt: daysAgo(1),
      lastChangeById: 'uid-paid-demo',
      lastChangeByName: 'Lucas Paid',
      lastChangeSummary: 'Se incrementó presupuesto diario 15% tras sostener CPL objetivo.',
      openNextStepsCount: 2,
      suggestedNextStepsCount: 1,
      highPriorityStepsCount: 0,
      createdAt: daysAgo(20),
      updatedAt: daysAgo(1)
    },
    {
      initiativeId: 'estudio-sur__2026-11-captacion',
      clientId: 'estudio-sur',
      slug: '2026-11-captacion',
      vertical: 'paid_media',
      title: 'Captación Leads B2B Q4',
      ownerId: 'uid-paid-demo',
      collaboratorIds: [],
      status: 'active',
      health: 'attention',
      currentStateSummary:
        'CPL subió 18% frente al período anterior. Pendiente revisar segmentación y renovar placas.',
      links: [
        {
          label: 'Plan B2B',
          url: 'https://docs.google.com/spreadsheets/d/DEMO_PLAN_SUR',
          kind: 'plan_sheet'
        }
      ],
      paid: {
        platforms: ['meta_ads'],
        budget: 180000,
        currency: 'ARS',
        startDate: '2026-11-01',
        endDate: null,
        objective: 'leads',
        kpiTarget: 'CPL <= ARS 2400',
        adAccountIds: ['act_0000000002'],
        externalCampaignIds: ['120000000002'],
        auditSummary: {
          lastAuditedAt: daysAgo(11),
          blockers: 0,
          highs: 1,
          mediums: 2
        }
      },
      organic: null,
      lastChangeAt: daysAgo(11),
      lastChangeById: 'uid-paid-demo',
      lastChangeByName: 'Lucas Paid',
      lastChangeSummary: 'Auditoría detectó solapamiento de públicos en conjunto B.',
      openNextStepsCount: 1,
      suggestedNextStepsCount: 1,
      highPriorityStepsCount: 1,
      createdAt: daysAgo(24),
      updatedAt: daysAgo(11)
    },
    {
      initiativeId: 'marca-norte__org-2026-12',
      clientId: 'marca-norte',
      slug: 'org-2026-12',
      vertical: 'social_organic',
      title: 'Redes Orgánicas Diciembre 2026',
      ownerId: 'uid-organic-demo',
      collaboratorIds: ['uid-admin-demo'],
      status: 'active',
      health: 'on_track',
      currentStateSummary:
        'Grilla aprobada hasta fin de mes. Faltan únicamente los copies de saludo de año nuevo.',
      links: [
        {
          label: 'Grilla Diciembre',
          url: 'https://docs.google.com/spreadsheets/d/DEMO_GRID_NORTE',
          kind: 'grid_sheet'
        }
      ],
      paid: null,
      organic: {
        channels: ['instagram', 'tiktok'],
        period: '2026-12',
        gridSheetUrl: 'https://docs.google.com/spreadsheets/d/DEMO_GRID_NORTE',
        gridSheetId: 'DEMO_GRID_NORTE',
        contentPillars: ['educativo', 'casos', 'comunidad'],
        cadence: '3 posts + 5 stories / semana',
        pendingApprovalsCount: 1
      },
      lastChangeAt: daysAgo(2),
      lastChangeById: 'uid-organic-demo',
      lastChangeByName: 'Sofía Orgánico',
      lastChangeSummary: 'Se cargaron los 4 reels finales en la grilla de diciembre.',
      openNextStepsCount: 1,
      suggestedNextStepsCount: 0,
      highPriorityStepsCount: 0,
      createdAt: daysAgo(18),
      updatedAt: daysAgo(2)
    },
    {
      initiativeId: 'estudio-sur__org-2026-12',
      clientId: 'estudio-sur',
      slug: 'org-2026-12',
      vertical: 'social_organic',
      title: 'LinkedIn e Instagram Diciembre',
      ownerId: 'uid-organic-demo',
      collaboratorIds: [],
      status: 'review',
      health: 'blocked',
      currentStateSummary:
        'Bloqueado esperando aprobación del cliente sobre la línea editorial de cierre de año.',
      links: [
        {
          label: 'Grilla Estudio Sur',
          url: 'https://docs.google.com/spreadsheets/d/DEMO_GRID_SUR',
          kind: 'grid_sheet'
        }
      ],
      paid: null,
      organic: {
        channels: ['linkedin', 'instagram'],
        period: '2026-12',
        gridSheetUrl: 'https://docs.google.com/spreadsheets/d/DEMO_GRID_SUR',
        gridSheetId: 'DEMO_GRID_SUR',
        contentPillars: ['autoridad', 'novedades'],
        cadence: '2 posts / semana',
        pendingApprovalsCount: 4
      },
      lastChangeAt: daysAgo(3),
      lastChangeById: 'uid-admin-demo',
      lastChangeByName: 'Camila Coord',
      lastChangeSummary: 'Se marcó como bloqueada por demora en devolución del cliente.',
      openNextStepsCount: 1,
      suggestedNextStepsCount: 1,
      highPriorityStepsCount: 1,
      createdAt: daysAgo(15),
      updatedAt: daysAgo(3)
    }
  ];

  for (const init of initiatives) {
    await writeDoc(`initiatives/${init.initiativeId}`, init);
  }

  // Sample changes
  await writeDoc('initiatives/marca-norte__2026-12-lanzamiento/changes/chg-seed-1', {
    occurredAt: daysAgo(1),
    createdAt: daysAgo(1),
    actorId: 'uid-paid-demo',
    actorName: 'Lucas Paid',
    platformActorName: null,
    source: 'mcp_agent',
    ide: 'claude-code',
    category: 'budget',
    summary: 'Se incrementó presupuesto diario 15% tras sostener CPL objetivo.',
    details: 'Escala gradual aplicada sobre el conjunto ganador. Monitorear frecuencia en 72 h.'
  });

  await writeDoc('initiatives/estudio-sur__2026-11-captacion/changes/chg-seed-1', {
    occurredAt: daysAgo(11),
    createdAt: daysAgo(11),
    actorId: 'uid-paid-demo',
    actorName: 'Lucas Paid',
    platformActorName: 'Operador Meta',
    source: 'platform_audit',
    ide: 'cursor',
    category: 'config',
    summary: 'Auditoría detectó solapamiento de públicos en conjunto B.',
    details: 'Detectado vía revisar-config. Se sugiere excluir audiencia de retargeting.'
  });

  await writeDoc('initiatives/estudio-sur__org-2026-12/changes/chg-seed-1', {
    occurredAt: daysAgo(3),
    createdAt: daysAgo(3),
    actorId: 'uid-admin-demo',
    actorName: 'Camila Coord',
    platformActorName: null,
    source: 'web_ui',
    ide: 'web',
    category: 'status',
    summary: 'Se marcó como bloqueada por demora en devolución del cliente.',
    details: 'Recordatorio enviado. Reevaluar el próximo lunes.'
  });

  // Sample next_steps
  await writeDoc('initiatives/marca-norte__2026-12-lanzamiento/next_steps/probar-variante-c', {
    dedupeKey: 'probar-variante-c',
    title: 'Probar variante creativa C en Stories',
    rationale: 'Refrescar el inventario antes de superar frecuencia 2.8.',
    priority: 'medium',
    status: 'suggested',
    origin: 'ai_suggested',
    assigneeId: 'uid-paid-demo',
    dueDate: '2026-12-30',
    createdBy: 'uid-paid-demo',
    createdAt: daysAgo(1),
    updatedAt: daysAgo(1),
    completedBy: null,
    completedAt: null
  });

  await writeDoc('initiatives/marca-norte__2026-12-lanzamiento/next_steps/revisar-utm-landing', {
    dedupeKey: 'revisar-utm-landing',
    title: 'Confirmar parámetros UTM de la nueva landing',
    rationale: null,
    priority: 'low',
    status: 'accepted',
    origin: 'human',
    assigneeId: 'uid-admin-demo',
    dueDate: null,
    createdBy: 'uid-admin-demo',
    createdAt: daysAgo(3),
    updatedAt: daysAgo(2),
    completedBy: null,
    completedAt: null
  });

  await writeDoc('initiatives/marca-norte__2026-12-lanzamiento/next_steps/ajustar-fecha-fin', {
    dedupeKey: 'ajustar-fecha-fin',
    title: 'Confirmar extensión de campaña al 15/01',
    rationale: null,
    priority: 'medium',
    status: 'done',
    origin: 'human',
    assigneeId: 'uid-paid-demo',
    dueDate: null,
    createdBy: 'uid-paid-demo',
    createdAt: daysAgo(6),
    updatedAt: daysAgo(4),
    completedBy: 'uid-paid-demo',
    completedAt: daysAgo(4)
  });

  await writeDoc('initiatives/estudio-sur__2026-11-captacion/next_steps/excluir-retargeting-en-frio', {
    dedupeKey: 'excluir-retargeting-en-frio',
    title: 'Excluir audiencia de retargeting en conjunto de prospección',
    rationale: 'Evitar superposición interna y bajar CPL.',
    priority: 'high',
    status: 'suggested',
    origin: 'ai_suggested',
    assigneeId: 'uid-paid-demo',
    dueDate: '2026-12-28',
    createdBy: 'uid-paid-demo',
    createdAt: daysAgo(11),
    updatedAt: daysAgo(11),
    completedBy: null,
    completedAt: null
  });

  await writeDoc('initiatives/marca-norte__org-2026-12/next_steps/cerrar-copies-fin-de-ano', {
    dedupeKey: 'cerrar-copies-fin-de-ano',
    title: 'Redactar copies de cierre de año para IG y TikTok',
    rationale: null,
    priority: 'medium',
    status: 'accepted',
    origin: 'human',
    assigneeId: 'uid-organic-demo',
    dueDate: '2026-12-29',
    createdBy: 'uid-organic-demo',
    createdAt: daysAgo(2),
    updatedAt: daysAgo(2),
    completedBy: null,
    completedAt: null
  });

  await writeDoc('initiatives/estudio-sur__org-2026-12/next_steps/seguimiento-aprobacion-grilla', {
    dedupeKey: 'seguimiento-aprobacion-grilla',
    title: 'Hacer seguimiento de las 4 piezas pendientes de aprobación',
    rationale: 'Lleva 3 días sin respuesta y frena el calendario de fin de mes.',
    priority: 'high',
    status: 'suggested',
    origin: 'ai_suggested',
    assigneeId: 'uid-admin-demo',
    dueDate: '2026-12-27',
    createdBy: 'uid-admin-demo',
    createdAt: daysAgo(3),
    updatedAt: daysAgo(3),
    completedBy: null,
    completedAt: null
  });

  console.log('Seed completado:');
  console.log('  - 3 miembros (camila@demo.local [admin], lucas@demo.local [paid], sofia@demo.local [organic])');
  console.log('  - 2 clientes (marca-norte, estudio-sur)');
  console.log('  - 4 iniciativas (2 Paid Media, 2 Orgánico)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
