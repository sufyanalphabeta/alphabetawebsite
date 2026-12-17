'use strict';

const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const path = require('node:path');

// Register the pinned Strapi build without loading bootstrap, migrations, or
// the HTTP server. This is a maintenance process against an existing schema.
async function openStrapi(appDir = process.cwd()) {
  const appRequire = createRequire(path.join(appDir, 'start.js'));
  const { createStrapi } = appRequire('@strapi/strapi');
  const framework = createRequire(appRequire.resolve('@strapi/strapi'));
  const core = path.dirname(framework.resolve('@strapi/core'));
  const version = require(path.join(core, '../package.json')).version;
  if (version !== '5.65.0') throw new Error(`Maintenance utility requires Strapi 5.65.0 (found ${version})`);
  const { transformContentTypesToModels } = require(path.join(core, 'utils/transform-content-types-to-models.js'));
  const app = createStrapi({ appDir, distDir: path.join(appDir, 'dist') });
  try {
    await app.register();
    const schemas = [...Object.values(app.contentTypes), ...Object.values(app.components)];
    await app.db.init({
      models: [...transformContentTypesToModels(schemas, app.db.metadata.identifiers), ...app.get('models').get()],
    });
    app.log.level = 'error';
    return app;
  } catch (error) {
    await app.destroy();
    throw error;
  }
}

function appendGrouped(groups, key, value) {
  const group = groups.get(key) ?? [];
  group.push(value);
  groups.set(key, group);
}

const rowLocale = (row) => row.locale ?? '-';
const selector = (uid, row) => `${uid}=${row.documentId}@${rowLocale(row)}`;
const phase = (row) => row.publishedAt == null ? 'draft' : 'published';
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

async function inventory(app) {
  const types = [];
  const orphans = new Map();
  const conflicts = [];
  for (const [uid, model] of Object.entries(app.contentTypes).sort()) {
    if (!model.options?.draftAndPublish) continue;
    const rows = await app.db.query(uid).findMany({
      select: ['id', 'documentId', 'locale', 'publishedAt', ...(model.attributes.slug ? ['slug'] : [])],
      orderBy: { id: 'asc' },
    });
    const documents = new Map();
    const slugs = new Map();
    for (const row of rows) {
      if (!row.documentId) {
        conflicts.push({ uid, kind: 'missing-documentId', ids: [row.id] });
        continue;
      }
      appendGrouped(documents, selector(uid, row), row);
      if (typeof row.slug === 'string' && row.slug.trim()) {
        appendGrouped(slugs, `${rowLocale(row)}:${row.slug.trim().toLowerCase()}`, row);
      }
    }
    let missingDrafts = 0;
    for (const [target, versions] of documents) {
      const drafts = versions.filter((row) => phase(row) === 'draft');
      const published = versions.filter((row) => phase(row) === 'published');
      if (drafts.length > 1 || published.length > 1) {
        conflicts.push({ uid, target, kind: 'duplicate-version', ids: versions.map((row) => row.id) });
      } else if (!drafts.length && published.length === 1) {
        orphans.set(target, { uid, row: published[0] });
        missingDrafts++;
      }
    }
    for (const [slug, versions] of slugs) {
      if (new Set(versions.map((row) => row.documentId)).size > 1) {
        conflicts.push({ uid, slug, kind: 'slug-collision', ids: versions.map((row) => row.id) });
      }
    }
    types.push({ uid, rows, missingDrafts });
  }
  return { types, orphans, conflicts };
}

function populateModel(app, uid) {
  const populate = {};
  for (const [field, attribute] of Object.entries(app.getModel(uid).attributes)) {
    switch (attribute.type) {
      case 'relation':
        // System audit-user relations are neither editorial content nor part of a draft copy.
        if (!['createdBy', 'updatedBy', 'localizations'].includes(field)) populate[field] = true;
        break;
      case 'media': populate[field] = true; break;
      case 'component': populate[field] = { populate: populateModel(app, attribute.component) }; break;
      case 'dynamiczone':
        populate[field] = { on: Object.fromEntries(attribute.components.map((name) => [name, { populate: populateModel(app, name) }])) };
        break;
    }
  }
  return populate;
}

function normalizedValue(value) {
  if (Array.isArray(value)) return value.map(normalizedValue);
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, normalizedValue(value[key])]));
}

function newEvidence() {
  return {
    relations: 0, media: 0, components: 0, publishedRelations: 0,
    linkedDocuments: new Set(), mediaIds: new Set(), componentTypes: new Set(),
  };
}

function editorialFields(app, uid, row, physical, evidence) {
  const result = {};
  for (const [field, attribute] of Object.entries(app.getModel(uid).attributes).sort()) {
    if (['id', 'documentId', 'createdAt', 'updatedAt', 'publishedAt', 'locale', 'createdBy', 'updatedBy', 'localizations'].includes(field)) continue;
    const value = row[field];
    const map = (fn) => Array.isArray(value) ? value.map(fn) : value == null ? null : fn(value);
    switch (attribute.type) {
      case 'relation':
      case 'media':
        result[field] = map((entry) => {
          const kind = attribute.type === 'media' ? 'media' : 'relations';
          evidence[kind]++;
          if (kind === 'media') {
            evidence.mediaIds.add(entry.id);
          } else if (attribute.target && app.getModel(attribute.target)?.options?.draftAndPublish) {
            evidence.linkedDocuments.add(selector(attribute.target, entry));
            if (entry.publishedAt != null) evidence.publishedRelations++;
          }
          return physical || kind === 'media' || !entry.documentId
            ? [entry.__type ?? attribute.target ?? '', entry.id]
            : [entry.__type ?? attribute.target ?? '', entry.documentId, rowLocale(entry)];
        });
        // Document Service can rebuild reverse links in insertion order.
        // Compare relation membership on the new draft and exact order on existing rows.
        if (!physical && attribute.type === 'relation' && Array.isArray(result[field])) {
          result[field].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
        }
        break;
      case 'component':
      case 'dynamiczone':
        result[field] = map((entry) => {
          evidence.components++;
          const component = entry.__component ?? attribute.component;
          evidence.componentTypes.add(component);
          return [component, physical ? entry.id : null, editorialFields(app, component, entry, physical, evidence)];
        });
        break;
      default:
        result[field] = normalizedValue(value ?? null);
    }
  }
  return result;
}

async function snapshot(app, uid, id) {
  const row = await app.db.query(uid).findOne({ where: { id }, populate: populateModel(app, uid) });
  if (!row) throw new Error(`A previously observed row disappeared (${uid}, ${id})`);
  const counts = newEvidence();
  const content = editorialFields(app, uid, row, false, counts);
  const structure = editorialFields(app, uid, row, true, newEvidence());
  const evidence = {
    ...counts,
    linkedDocuments: [...counts.linkedDocuments].sort(),
    mediaIds: [...counts.mediaIds].sort((a, b) => a - b),
    componentTypes: [...counts.componentTypes].sort(),
  };
  return { content, evidence, fingerprint: hash([row.documentId, row.locale, row.publishedAt, row.createdAt, row.updatedAt, structure]) };
}

async function inspect(app, state, targets) {
  const selected = [];
  for (const target of targets) {
    const match = state.orphans.get(target);
    if (!match) {
      const existing = state.types.find(({ uid }) => target.startsWith(`${uid}=`));
      const same = existing?.rows.filter((row) => selector(existing.uid, row) === target) ?? [];
      if (same.length !== 2 || new Set(same.map(phase)).size !== 2) throw new Error(`Target is not an eligible document or an existing pair: ${target}`);
      selected.push({ target, status: 'already-paired' });
      continue;
    }
    const { uid, row } = match;
    const before = await snapshot(app, uid, row.id);
    const linkedMissingDraftTargets = before.evidence.linkedDocuments.filter((link) => state.orphans.has(link));
    selected.push({ target, status: 'missing-draft', uid, id: row.id, slug: row.slug, linkedMissingDraftTargets, ...before });
  }
  return selected;
}

const describe = ({ target, status, id, slug, evidence, fingerprint, linkedMissingDraftTargets }) => ({
  target, status, id, slug, evidence, linkedMissingDraftTargets, fingerprint,
});

async function execute(app, options) {
  return app.db.transaction(async ({ trx }) => {
    const applying = options.mode === 'apply';
    await trx.raw(applying ? 'SET TRANSACTION ISOLATION LEVEL SERIALIZABLE'
      : 'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    if (applying) {
      const result = await trx.raw('SELECT pg_try_advisory_xact_lock(8065, 20261217) AS acquired');
      if (!result.rows[0]?.acquired) throw new Error('Another repair process holds the maintenance lock');
    }
    const db = (await trx.raw('SELECT current_database() AS name')).rows[0].name;
    if (db !== options.database) throw new Error('Connected database differs from --database');
    const before = await inventory(app);
    const targets = options.targets.length ? options.targets : [...before.orphans.keys()].sort();
    const selections = await inspect(app, before, targets);
    const report = {
      mode: options.mode,
      database: db,
      types: before.types.map(({ uid, rows, missingDrafts }) => ({
        uid, rows: rows.length, published: rows.filter((row) => phase(row) === 'published').length, missingDrafts,
      })),
      conflicts: before.conflicts,
      selected: selections.map(describe),
      plan: hash([db, selections.map(describe), before.conflicts]),
    };
    if (!applying) return report;
    if (before.conflicts.length) throw new Error('Integrity conflicts detected. Resolve the audit findings before applying.');
    const toRepair = selections.filter(({ status }) => status === 'missing-draft');
    if (toRepair.length && report.plan !== options.expect) throw new Error('The plan changed. Generate a new dry run and obtain approval.');
    const protectedRows = [];
    if (toRepair.length) {
      for (const { uid, rows } of before.types) {
        for (const row of rows) {
          protectedRows.push({ uid, id: row.id, fingerprint: (await snapshot(app, uid, row.id)).fingerprint });
        }
      }
    }
    const drafts = [];
    for (const item of toRepair) {
      const { row } = before.orphans.get(item.target);
      const result = await app.documents(item.uid).discardDraft({
        documentId: row.documentId, ...(row.locale ? { locale: row.locale } : {}),
      });
      if (result.entries.length !== 1 || result.entries[0].id === row.id) throw new Error(`Unexpected repair result for ${item.target}`);
      drafts.push({ item, draftId: result.entries[0].id });
    }
    for (const { uid, id, fingerprint } of protectedRows) {
      if ((await snapshot(app, uid, id)).fingerprint !== fingerprint) {
        throw new Error(`An existing row or its editorial links changed (${uid}, ${id}); rolling back`);
      }
    }
    const after = await inventory(app);
    if (after.conflicts.length) throw new Error('Repair created an integrity conflict; rolling back');
    report.repaired = [];
    for (const { item, draftId } of drafts) {
      const rows = after.types.find(({ uid }) => uid === item.uid).rows.filter((row) => selector(item.uid, row) === item.target);
      if (rows.length !== 2 || !rows.some((row) => row.id === draftId && phase(row) === 'draft')) {
        throw new Error(`Invalid version pair: ${item.target}`);
      }
      const draft = await snapshot(app, item.uid, draftId);
      if (hash(draft.content) !== hash(item.content) || draft.evidence.publishedRelations) {
        throw new Error(`Draft content or links differ: ${item.target}; rolling back`);
      }
      report.repaired.push({ target: item.target, publishedId: item.id, draftId, evidence: draft.evidence });
    }
    report.after = { missingDrafts: after.orphans.size, conflicts: after.conflicts };
    return report;
  });
}

function parse(args) {
  const [mode, ...flags] = args;
  const options = { mode, targets: [] };
  if (!['audit', 'dry-run', 'apply'].includes(mode)) throw new Error('Use audit, dry-run, or apply');
  for (let index = 0; index < flags.length; index += 2) {
    const [flag, value] = flags.slice(index, index + 2);
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}`);
    if (flag === '--target' && /^[\w:.-]+=[a-z\d]+@[\w-]+$/i.test(value)) options.targets.push(value);
    else if (flag === '--database' && !options.database) options.database = value;
    else if (flag === '--expect' && !options.expect && /^[a-f0-9]{64}$/.test(value)) options.expect = value;
    else throw new Error(`Invalid or repeated argument: ${flag}`);
  }
  if (!options.database || new Set(options.targets).size !== options.targets.length ||
    (mode === 'apply' && (!options.targets.length || !options.expect))) {
    throw new Error('Specify --database; apply also requires unique --target values and --expect from dry-run');
  }
  options.targets.sort();
  return options;
}

async function main() {
  const options = parse(process.argv.slice(2));
  // Strapi logs to stdout. Route everything to stderr so stdout carries only
  // the JSON report, which operators save to a file and parse.
  const writeReport = process.stdout.write.bind(process.stdout);
  process.stdout.write = process.stderr.write.bind(process.stderr);
  const app = await openStrapi();
  try {
    const report = await execute(app, options);
    writeReport(`${JSON.stringify(report, null, 2)}\n`);
  } finally {
    await app.destroy();
  }
}

module.exports = { openStrapi, execute };
if (require.main === module) {
  main().catch((error) => {
    console.error(`Maintenance aborted: ${error.message}`);
    process.exitCode = 1;
  });
}
