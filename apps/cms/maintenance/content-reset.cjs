'use strict';

// Manual, controlled removal of legacy business and demo content (P8-CLEAN).
// Never imported by Strapi itself: run it by hand against an explicitly named
// database. Modes: audit, export, dry-run (read-only) and apply.
const { createHash } = require('node:crypto');
const { openStrapi } = require('./content-integrity.cjs');

// Business and demo content removed by default, in deletion order.
const RESET_SCOPE = [
  'api::software-product.software-product',
  'api::product-feature.product-feature',
  'api::product-module.product-module',
  'api::product-faq.product-faq',
  'api::product-category.product-category',
  'api::service.service',
  'api::industry.industry',
  'api::success-metric.success-metric',
  'api::success-story.success-story',
  'api::testimonial.testimonial',
  'api::client.client',
  'api::partner.partner',
  'api::partner-type.partner-type',
  'api::faq-item.faq-item',
  'api::faq-category.faq-category',
  'api::support-article.support-article',
  'api::support-category.support-category',
  'api::download-item.download-item',
  'api::download-category.download-category',
  'api::page.page',
  'api::company-profile.company-profile',
];
// Rows here change whenever an administrator is active; they are counted, not fingerprinted.
const VOLATILE = new Set(['admin::session', 'admin::audit-log']);
// Untyped Strapi tables that must stay byte-identical.
const RAW_PROTECTED_TABLES = ['strapi_core_store_settings', 'strapi_webhooks'];
// Editorial links to routes generated from reset content: relative paths, or
// absolute URLs on the site's own hosts (alphabeta/alfabeta domains, localhost).
const DYNAMIC_LINK = /(?:^|[^\w/.-]|(?:https?:)?\/\/(?:[\w-]+\.)*(?:alphabeta|alfabeta|localhost)[\w.-]*(?::\d+)?)(\/(?:software|support\/category|downloads\/category)\/[A-Za-z0-9][\w-]*)/gi;
// Protected editorial types the owner reviews for obsolete claims (never changed by the tool).
const EDITORIAL_TYPES = [
  'api::site-setting.site-setting',
  'api::seo-default.seo-default',
  'api::navigation-header.navigation-header',
  'api::navigation-footer.navigation-footer',
  'api::office.office',
];
const RELEASE_ACTION = 'plugin::content-releases.release-action';
const LABEL_FIELDS = ['slug', 'name_ar', 'title', 'title_ar', 'question_ar', 'label_ar', 'author_name', 'name_en'];
const SKIP_FIELDS = new Set(['createdBy', 'updatedBy', 'localizations']);
const LOCK = [8065, 20261219];

const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const isLocalized = (model) => Boolean(model.pluginOptions?.i18n?.localized);
const iso = (value) => (value instanceof Date ? value.toISOString() : value ?? null);

function normalized(value) {
  if (Array.isArray(value)) return value.map(normalized);
  if (value instanceof Date) return value.toISOString();
  if (!value || typeof value !== 'object') return value ?? null;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, normalized(value[key])]));
}

// Deep populate of components and dynamic zones; relations and media as ids.
function populateModel(app, uid, scope, full = false) {
  const populate = {};
  for (const [field, attribute] of Object.entries(app.getModel(uid).attributes)) {
    if (SKIP_FIELDS.has(field)) continue;
    if (attribute.type === 'relation') {
      if (attribute.relation?.startsWith('morph') || scope.has(attribute.target)) continue;
      populate[field] = full ? true : { select: ['id'] };
    } else if (attribute.type === 'media') {
      populate[field] = full ? true : { select: ['id'] };
    } else if (attribute.type === 'component') {
      populate[field] = { populate: populateModel(app, attribute.component, scope, full) };
    } else if (attribute.type === 'dynamiczone') {
      populate[field] = { on: Object.fromEntries(attribute.components.map((name) => [name, { populate: populateModel(app, name, scope, full) }])) };
    }
  }
  return populate;
}

function structure(app, uid, row, scope) {
  const result = {};
  for (const [field, attribute] of Object.entries(app.getModel(uid).attributes).sort()) {
    if (SKIP_FIELDS.has(field)) continue;
    const value = row[field];
    const map = (fn) => (Array.isArray(value) ? value.map(fn) : value == null ? null : fn(value));
    if (attribute.type === 'relation') {
      if (attribute.relation?.startsWith('morph') || scope.has(attribute.target)) continue;
      result[field] = map((entry) => entry.id);
    } else if (attribute.type === 'media') {
      result[field] = map((entry) => entry.id);
    } else if (attribute.type === 'component' || attribute.type === 'dynamiczone') {
      result[field] = map((entry) => {
        const component = entry.__component ?? attribute.component;
        return [component, entry.id, structure(app, component, entry, scope)];
      });
    } else {
      result[field] = normalized(value);
    }
  }
  return { id: row.id, documentId: row.documentId ?? null, ...result };
}

function scopeFor(app, keep) {
  for (const uid of keep) if (!RESET_SCOPE.includes(uid)) throw new Error(`--keep accepts only reset-scope types: ${uid}`);
  const uids = RESET_SCOPE.filter((uid) => !keep.includes(uid));
  for (const uid of uids) if (!app.contentTypes[uid]) throw new Error(`Content type missing from this Strapi build: ${uid}`);
  return uids;
}

async function scopeInventory(app, uids) {
  const types = [];
  const blockers = [];
  const planItems = [];
  for (const uid of uids) {
    const model = app.contentTypes[uid];
    const labels = LABEL_FIELDS.filter((field) => model.attributes[field]);
    const rows = await app.db.query(uid).findMany({
      select: ['id', 'documentId', 'locale', 'publishedAt', 'updatedAt', ...labels],
      orderBy: { id: 'asc' },
    });
    const documents = new Map();
    for (const row of rows) {
      if (!row.documentId) {
        blockers.push({ kind: 'missing-documentId', uid, id: row.id });
        continue;
      }
      const group = documents.get(row.documentId) ?? [];
      group.push(row);
      documents.set(row.documentId, group);
    }
    const draftAndPublish = Boolean(model.options?.draftAndPublish);
    const list = [...documents].map(([documentId, versions]) => {
      const label = versions.map((row) => labels.map((field) => row[field]).find((value) => typeof value === 'string' && value.trim())).find(Boolean) ?? null;
      const published = versions.filter((row) => row.publishedAt != null).length;
      return {
        documentId, label, rows: versions.length,
        locales: [...new Set(versions.map((row) => row.locale ?? '-'))].sort(),
        state: !draftAndPublish ? 'no-draft-and-publish' : published === versions.length ? 'published-only' : published ? 'draft-and-published' : 'draft-only',
      };
    });
    types.push({
      uid, draftAndPublish, localized: isLocalized(model), rows: rows.length, documents: list.length,
      publishedOnly: list.filter((entry) => entry.state === 'published-only').length, list,
    });
    planItems.push([uid, rows.map((row) => [row.id, row.documentId ?? null, row.locale ?? null, iso(row.publishedAt), iso(row.updatedAt)])]);
  }
  return { types, blockers, planItems };
}

function allModels(app) {
  return [...Object.entries(app.contentTypes), ...Object.entries(app.components)];
}

// Which links point into the reset scope, and what happens to them.
function dependencyAnalysis(app, uids) {
  const scope = new Set(uids);
  const usedBy = new Map();
  const relations = [];
  const walkComponents = (owner, componentUid, seen = new Set()) => {
    if (seen.has(componentUid)) return;
    seen.add(componentUid);
    const owners = usedBy.get(componentUid) ?? new Set();
    owners.add(owner);
    usedBy.set(componentUid, owners);
    for (const attribute of Object.values(app.components[componentUid].attributes)) {
      if (attribute.type === 'component') walkComponents(owner, attribute.component, seen);
      if (attribute.type === 'dynamiczone') attribute.components.forEach((name) => walkComponents(owner, name, seen));
    }
  };
  for (const [uid, model] of allModels(app)) {
    for (const [field, attribute] of Object.entries(model.attributes)) {
      if (SKIP_FIELDS.has(field)) continue;
      if (app.contentTypes[uid] && attribute.type === 'component') walkComponents(uid, attribute.component);
      if (app.contentTypes[uid] && attribute.type === 'dynamiczone') attribute.components.forEach((name) => walkComponents(uid, name));
      if (attribute.type !== 'relation' && attribute.type !== 'media') continue;
      const target = attribute.type === 'media' ? 'plugin::upload.file' : attribute.target ?? '(polymorphic)';
      const fromScope = scope.has(uid);
      const toScope = scope.has(target) || attribute.relation?.startsWith('morph');
      if (!fromScope && !toScope) continue;
      relations.push({
        from: uid, field, type: attribute.type === 'media' ? 'media' : attribute.relation, to: target,
        effect: fromScope && scope.has(target) ? 'removed with both documents'
          : fromScope ? 'link removed; target kept'
          : 'links to reset documents removed; owner kept',
      });
    }
  }
  const sharedComponents = [...usedBy].map(([component, owners]) => {
    const list = [...owners];
    return { component, owners: list.sort(), shared: list.some((o) => scope.has(o)) && list.some((o) => !scope.has(o)) };
  }).filter((entry) => entry.owners.some((owner) => scope.has(owner)));
  return { relations, sharedComponents };
}

function joinTables(app) {
  const tables = [];
  for (const meta of app.db.metadata.values()) {
    for (const attribute of Object.values(meta.attributes)) {
      const join = attribute.joinTable;
      if (!join?.name || !join.joinColumn?.name) continue;
      tables.push({ owner: meta.uid, ownerTable: meta.tableName, name: join.name, column: join.joinColumn.name,
        inverse: join.morphColumn ? null : join.inverseJoinColumn?.name,
        target: join.morphColumn || !attribute.target ? null : app.db.metadata.get(attribute.target)?.tableName });
    }
  }
  const unique = new Map(tables.map((table) => [`${table.name}:${table.column}:${table.inverse}`, table]));
  return [...unique.values()];
}

// Dangling link rows, media links to reset types, and components no entity owns.
async function referenceChecks(app, trx, uids) {
  const scopeTables = new Set(uids.map((uid) => app.db.metadata.get(uid).tableName));
  const dangling = {};
  for (const table of joinTables(app)) {
    if (!scopeTables.has(table.ownerTable) && !scopeTables.has(table.target)) continue;
    let query = trx(table.name).whereNotIn(table.column, trx(table.ownerTable).select('id'));
    if (table.inverse && table.target) query = query.orWhereNotIn(table.inverse, trx(table.target).select('id'));
    const [{ count }] = await query.count({ count: '*' });
    if (Number(count)) dangling[table.name] = (dangling[table.name] ?? 0) + Number(count);
  }
  const [{ count: mediaLinks }] = await trx('files_related_mph').whereIn('related_type', uids).count({ count: '*' });
  const [{ count: mediaFiles }] = await trx('files_related_mph').whereIn('related_type', uids).countDistinct({ count: 'file_id' });
  const cmpsTables = [...new Set(joinTables(app).filter((t) => t.name.endsWith('_cmps')).map((t) => t.name))];
  const orphanComponents = {};
  for (const [uid] of Object.entries(app.components)) {
    const table = app.db.metadata.get(uid).tableName;
    let query = trx(`${table} as c`);
    for (const cmps of cmpsTables) {
      query = query.whereNotExists(trx(cmps).select(trx.raw('1')).whereRaw('??.cmp_id = c.id', [cmps]).andWhere('component_type', uid));
    }
    const [{ count }] = await query.count({ count: '*' });
    if (Number(count)) orphanComponents[uid] = Number(count);
  }
  return { dangling, mediaLinks: Number(mediaLinks), mediaFiles: Number(mediaFiles), orphanComponents };
}

async function protectedSnapshot(app, trx, uids) {
  const scope = new Set(uids);
  const fingerprints = new Map();
  const counts = {};
  for (const [uid] of Object.entries(app.contentTypes).sort()) {
    if (scope.has(uid)) continue;
    if (VOLATILE.has(uid)) {
      counts[uid] = await app.db.query(uid).count();
      continue;
    }
    const rows = await app.db.query(uid).findMany({ populate: populateModel(app, uid, scope), orderBy: { id: 'asc' } });
    counts[uid] = rows.length;
    for (const row of rows) fingerprints.set(`${uid}#${row.id}`, hash(structure(app, uid, row, scope)));
  }
  for (const table of RAW_PROTECTED_TABLES) {
    if (!(await trx.schema.hasTable(table))) continue;
    const rows = await trx(table).select('*').orderBy('id');
    counts[table] = rows.length;
    fingerprints.set(`table:${table}`, hash(normalized(rows)));
  }
  return { fingerprints, counts };
}

// Where an editor finds a record in the admin panel.
function contentManager(app, uid, row) {
  const model = app.contentTypes[uid];
  const single = model.kind === 'singleType';
  const query = row.locale ? `?plugins[i18n][locale]=${row.locale}` : '';
  return {
    location: `Content Manager > ${single ? 'Single Types' : 'Collection Types'} > ${model.info?.displayName ?? uid}`,
    adminPath: `/admin/content-manager/${single ? 'single-types' : 'collection-types'}/${uid}${single ? '' : `/${row.documentId}`}${query}`,
  };
}

const recordOf = (app, uid, row) => ({
  uid, documentId: row.documentId ?? null, id: row.id, locale: row.locale ?? null,
  status: row.publishedAt ? 'published' : 'draft', ...contentManager(app, uid, row),
});

// Walk every string of a populated row; call visit(path, value) for each.
function strings(value, visit, path = '') {
  if (typeof value === 'string') visit(path, value);
  else if (Array.isArray(value)) value.forEach((entry, index) => strings(entry, visit, `${path}[${index}]`));
  else if (value && typeof value === 'object' && !(value instanceof Date)) {
    for (const [key, entry] of Object.entries(value)) {
      if (['id', 'documentId', 'locale', 'createdAt', 'updatedAt', 'publishedAt', '__component'].includes(key)) continue;
      strings(entry, visit, path ? `${path}.${key}` : key);
    }
  }
}

// Text links in kept content that would point at removed pages after the reset.
async function textReferences(app, uids) {
  const scope = new Set(uids);
  const found = [];
  for (const [uid] of Object.entries(app.contentTypes).sort()) {
    // Visitor messages and subscriptions are records, not site navigation.
    if (!uid.startsWith('api::') || scope.has(uid)) continue;
    if (uid === 'api::contact-submission.contact-submission' || uid === 'api::newsletter-subscriber.newsletter-subscriber') continue;
    const rows = await app.db.query(uid).findMany({ populate: populateModel(app, uid, scope), orderBy: { id: 'asc' } });
    for (const row of rows) {
      strings(row, (path, value) => {
        for (const match of value.matchAll(DYNAMIC_LINK)) {
          found.push({
            kind: 'link-to-reset-content', ...recordOf(app, uid, row), field: path, url: value.trim().slice(0, 500), link: match[1],
            reason: `After the reset ${match[1]} no longer exists and returns 404; protected records are never edited by this tool.`,
            correction: 'Open the record at adminPath, point the field at a page that remains (for example /software) or remove the item, save and publish, then run audit again.',
          });
        }
      });
    }
  }
  return found;
}

// Pending releases that would publish or unpublish documents the reset removes.
async function releaseReferences(app, uids) {
  if (!app.contentTypes[RELEASE_ACTION]) return [];
  const actions = await app.db.query(RELEASE_ACTION).findMany({
    where: { contentType: { $in: uids } }, populate: { release: { select: ['id', 'documentId', 'name', 'releasedAt'] } }, orderBy: { id: 'asc' },
  });
  return actions.filter((action) => !action.release?.releasedAt).map((action) => ({
    kind: 'release-action-to-reset-content', uid: RELEASE_ACTION, id: action.id,
    release: action.release ? { documentId: action.release.documentId, name: action.release.name } : null,
    target: { uid: action.contentType, documentId: action.entryDocumentId, locale: action.locale ?? null, action: action.type },
    location: 'Releases > (release name) > entry list',
    adminPath: action.release ? `/admin/plugins/content-releases/${action.release.documentId ?? action.release.id}` : '/admin/plugins/content-releases',
    reason: 'A pending release still schedules this entry; the reset runs without Strapi lifecycles, so the action would be left pointing at a deleted document.',
    correction: 'Remove the entry from the release (or delete the release) in the admin panel, then run audit again.',
  }));
}

// Protected editorial text for the owner's review, plus settings the site ignores.
async function editorialReview(app) {
  const values = [];
  const notices = [];
  for (const uid of EDITORIAL_TYPES) {
    if (!app.contentTypes[uid]) continue;
    const rows = await app.db.query(uid).findMany({ populate: populateModel(app, uid, new Set()), orderBy: { id: 'asc' } });
    for (const row of rows) {
      const record = recordOf(app, uid, row);
      strings(row, (path, value) => {
        if (value.trim()) values.push({ uid, documentId: record.documentId, status: record.status, locale: record.locale, field: path, value: value.slice(0, 500) });
      });
      if (uid === 'api::site-setting.site-setting' && row.maintenance_mode != null) {
        notices.push({ kind: 'maintenance-mode-not-enforced', ...record, field: 'maintenance_mode', value: row.maintenance_mode,
          note: 'The public website does not read maintenance_mode; changing it has no visible effect.' });
      }
    }
  }
  return { values, notices };
}

async function webhookState(trx) {
  if (!(await trx.schema.hasTable('strapi_webhooks'))) return { total: 0, enabled: 0 };
  const rows = await trx('strapi_webhooks').select('enabled');
  return { total: rows.length, enabled: rows.filter((row) => row.enabled).length };
}

async function exportDocuments(app, uids) {
  const scope = new Set();
  const documents = {};
  for (const uid of uids) {
    documents[uid] = await app.db.query(uid).findMany({ populate: populateModel(app, uid, scope, true), orderBy: { id: 'asc' } });
  }
  return documents;
}

async function execute(app, options) {
  return app.db.transaction(async ({ trx }) => {
    const applying = options.mode === 'apply';
    await trx.raw(applying ? 'SET TRANSACTION ISOLATION LEVEL SERIALIZABLE'
      : 'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    if (applying) {
      const result = await trx.raw('SELECT pg_try_advisory_xact_lock(?, ?) AS acquired', LOCK);
      if (!result.rows[0]?.acquired) throw new Error('Another maintenance process holds the lock');
    }
    const database = (await trx.raw('SELECT current_database() AS name')).rows[0].name;
    if (database !== options.database) throw new Error('Connected database differs from --database');
    const uids = scopeFor(app, options.keep ?? []);
    const inventory = await scopeInventory(app, uids);
    const references = await textReferences(app, uids);
    const releases = await releaseReferences(app, uids);
    const blockers = [...inventory.blockers, ...references, ...releases];
    const editorial = await editorialReview(app);
    const before = await referenceChecks(app, trx, uids);
    const guarded = await protectedSnapshot(app, trx, uids);
    const report = {
      mode: options.mode,
      database,
      scope: uids,
      kept: options.keep ?? [],
      totals: {
        types: inventory.types.length,
        documents: inventory.types.reduce((sum, type) => sum + type.documents, 0),
        rows: inventory.types.reduce((sum, type) => sum + type.rows, 0),
        publishedOnly: inventory.types.reduce((sum, type) => sum + type.publishedOnly, 0),
        mediaLinksRemoved: before.mediaLinks,
        mediaFilesKept: before.mediaFiles,
      },
      types: inventory.types,
      dependencies: dependencyAnalysis(app, uids),
      protected: guarded.counts,
      webhooks: await webhookState(trx),
      referencesBefore: before,
      blockers,
      notices: editorial.notices,
      editorialReview: editorial.values,
      plan: hash([database, uids, inventory.planItems, blockers]),
    };
    if (options.mode === 'export') {
      report.exportFormat = 'Reference copy for manual re-entry (fields, components, relation and media metadata). It is not an import file; full recovery uses the PostgreSQL backup.';
      report.documents = await exportDocuments(app, uids);
    }
    if (!applying) return report;
    if (blockers.length) throw new Error('Reset blockers found. Resolve the audit blockers before applying.');
    if (report.totals.rows === 0) return { ...report, result: 'nothing-to-reset' };
    if (report.plan !== options.expect) throw new Error('The plan changed. Generate a new dry run and obtain approval.');

    const deleted = {};
    for (const type of inventory.types) {
      const service = app.documents(type.uid);
      let rows = 0;
      for (const { documentId } of type.list) {
        const result = await service.delete({ documentId, ...(type.localized ? { locale: '*' } : {}) });
        rows += result.entries.length;
      }
      if (rows !== type.rows) throw new Error(`Deleted ${rows} of ${type.rows} rows in ${type.uid}; rolling back`);
      deleted[type.uid] = rows;
    }
    if (options.afterDelete) await options.afterDelete();

    for (const uid of uids) {
      if (await app.db.query(uid).count()) throw new Error(`Rows remain in ${uid}; rolling back`);
    }
    const after = await referenceChecks(app, trx, uids);
    if (Object.keys(after.dangling).length || after.mediaLinks) {
      throw new Error(`Stale references remain (${JSON.stringify({ dangling: after.dangling, mediaLinks: after.mediaLinks })}); rolling back`);
    }
    for (const [uid, count] of Object.entries(after.orphanComponents)) {
      if (count > (before.orphanComponents[uid] ?? 0)) throw new Error(`Unowned ${uid} components appeared; rolling back`);
    }
    const kept = await protectedSnapshot(app, trx, uids);
    for (const [key, fingerprint] of guarded.fingerprints) {
      if (kept.fingerprints.get(key) !== fingerprint) throw new Error(`Protected data changed (${key}); rolling back`);
    }
    if (kept.fingerprints.size !== guarded.fingerprints.size) throw new Error('Protected rows were added during the reset; rolling back');
    return { ...report, result: 'reset', deleted, referencesAfter: after, protectedAfter: kept.counts };
  });
}

function parse(args) {
  const [mode, ...flags] = args;
  const options = { mode, keep: [] };
  if (!['audit', 'export', 'dry-run', 'apply'].includes(mode)) throw new Error('Use audit, export, dry-run, or apply');
  for (let index = 0; index < flags.length; index += 2) {
    const [flag, value] = flags.slice(index, index + 2);
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}`);
    if (flag === '--database' && !options.database) options.database = value;
    else if (flag === '--expect' && !options.expect && /^[a-f0-9]{64}$/.test(value)) options.expect = value;
    else if (flag === '--keep' && RESET_SCOPE.includes(value) && !options.keep.includes(value)) options.keep.push(value);
    else throw new Error(`Invalid or repeated argument: ${flag}`);
  }
  if (!options.database || (mode === 'apply' && !options.expect)) {
    throw new Error('Specify --database; apply also requires --expect from dry-run');
  }
  options.keep.sort();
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

module.exports = { RESET_SCOPE, execute };
if (require.main === module) {
  main().catch((error) => {
    console.error(`Maintenance aborted: ${error.message}`);
    process.exitCode = 1;
  });
}
