'use strict';

// Synthetic integration fixtures. Run only in the disposable p8accept database.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { openStrapi, execute } = require('./content-integrity.cjs');

const uid = 'api::software-product.software-product';
const industryUid = 'api::industry.industry';
const legacySlugs = Array.from({ length: 7 }, (_, index) => `p8-legacy-${index + 1}`);
const modernSlugs = ['ALrakiza', ...Array.from({ length: 4 }, (_, index) => `p8-modern-${index + 1}`)];
const options = (mode, targets = [], expect) => ({ mode, database: 'p8accept', targets: [...targets].sort(), expect });

async function seed(app) {
  const products = app.documents(uid);
  assert.equal(await app.db.query(uid).count(), 0);
  const photo = await app.db.query('plugin::upload.file').create({ data: {
    name: 'p8-fixture.png', hash: 'p8-fixture', ext: '.png', mime: 'image/png',
    size: 0.07, width: 1, height: 1, url: '/uploads/p8-fixture.png', provider: 'local',
  } });
  const file = await app.db.query('plugin::upload.file').create({ data: {
    name: 'p8-resource.txt', hash: 'p8-resource', ext: '.txt', mime: 'text/plain',
    size: 0.022, url: '/uploads/p8-resource.txt', provider: 'local',
  } });
  await fs.writeFile('public/uploads/p8-fixture.png', Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRzcAAAAASUVORK5CYII=', 'base64'));
  await fs.writeFile('public/uploads/p8-resource.txt', 'isolated P8 fixture\n');
  for (const slug of modernSlugs) {
    const modern = await products.create({ status: 'published', data: { slug, name_ar: `Published ${slug}`, main_image: photo.id } });
    await products.update({ documentId: modern.documentId, data: { name_ar: `Unpublished editor change ${slug}` } });
  }
  const industry = await app.documents(industryUid).create({ data: { slug: 'p8-sector', name_ar: 'Isolated sector' } });
  await app.db.query(industryUid).update({ where: { id: industry.id }, data: { publishedAt: new Date() } });
  const legacy = [];
  for (const slug of legacySlugs) {
    const draft = await products.create({ data: {
      slug, name_ar: `Published ${slug}`, main_image: photo.id, screenshots: [photo.id],
      long_description_ar: [{ type: 'paragraph', children: [{ type: 'text', text: 'Synthetic rich text' }] }],
      downloads: [{ title_ar: 'Synthetic file', file: file.id }],
      seo: { meta_title_ar: `SEO ${slug}`, og_image: photo.id },
    } });
    legacy.push(await app.db.query(uid).update({ where: { id: draft.id }, data: { publishedAt: new Date() } }));
  }
  for (let i = 0; i < legacy.length; i++) {
    await app.db.query(uid).update({ where: { id: legacy[i].id }, data: {
      related_products: [legacy[(i + 1) % legacy.length].id], industries: [industry.id],
    } });
    await app.db.query('api::product-feature.product-feature').create({ data: { title_ar: 'Synthetic feature', product: legacy[i].id } });
  }
}

async function verify(app) {
  const products = app.documents(uid);
  const visible = () => products.findMany({ status: 'published' });
  assert.equal((await visible()).length, 12);
  assert.equal((await products.findMany({ status: 'draft' })).length, 5);
  assert.equal(await app.db.query(uid).count(), 17);
  const audit = await execute(app, options('audit'));
  assert.equal(audit.types.length, 12);
  assert.equal(audit.conflicts.length, 0);
  assert.equal(audit.selected.length, 8);
  const target = audit.selected.find((entry) => entry.slug === legacySlugs[0]).target;
  const partial = await execute(app, options('dry-run', [target]));
  await assert.rejects(execute(app, options('apply', [target], partial.plan)), /rolling back/);
  assert.equal(await app.db.query(uid).count(), 17);

  const targets = audit.selected.map(({ target }) => target);
  // A change to a target between dry-run and apply invalidates the approved plan.
  const stale = await execute(app, options('dry-run', targets));
  const drifted = audit.selected.find((entry) => entry.slug === legacySlugs[1]);
  await app.db.query(uid).update({ where: { id: drifted.id }, data: { updatedAt: new Date(Date.now() + 1000) } });
  await assert.rejects(execute(app, options('apply', targets, stale.plan)), /plan changed/);
  assert.equal(await app.db.query(uid).count(), 17);
  const plan = await execute(app, options('dry-run', targets));
  assert.notEqual(plan.plan, stale.plan);
  assert.equal(await app.db.query(uid).count(), 17);
  await assert.rejects(execute(app, options('apply', targets, '0'.repeat(64))), /plan changed/);
  const repaired = await execute(app, options('apply', targets, plan.plan));
  assert.equal(repaired.repaired.length, 8);
  assert.equal(repaired.after.missingDrafts, 0);
  assert.equal(await app.db.query(uid).count(), 24);
  assert.equal((await visible()).length, 12);
  assert.equal((await products.findMany({ status: 'draft' })).length, 12);
  for (const slug of modernSlugs) {
    const draft = await products.findFirst({ filters: { slug }, status: 'draft' });
    const published = await products.findFirst({ filters: { slug }, status: 'published' });
    assert.equal(draft.name_ar, `Unpublished editor change ${slug}`);
    assert.equal(published.name_ar, `Published ${slug}`);
  }
  const repeat = await execute(app, options('apply', targets, plan.plan));
  assert.equal(repeat.repaired.length, 0);
  assert.equal(await app.db.query(uid).count(), 24);
  const first = await products.findFirst({
    status: 'draft',
    filters: { slug: legacySlugs[0] },
    populate: { main_image: true, screenshots: true, downloads: { populate: 'file' }, related_products: true, features: true },
  });
  assert.equal(first.main_image.url, '/uploads/p8-fixture.png');
  assert.equal(first.downloads[0].file.url, '/uploads/p8-resource.txt');
  assert.equal(first.related_products[0].slug, legacySlugs[1]);
  assert.equal(first.features[0].title_ar, 'Synthetic feature');
}

async function lifecycle(app) {
  const products = app.documents(uid);
  const row = await products.findFirst({ status: 'draft', filters: { slug: legacySlugs[0] } });
  await products.update({ documentId: row.documentId, data: { name_ar: 'Edited P8 synthetic product' } });
  assert.equal((await products.findOne({ documentId: row.documentId, status: 'published' })).name_ar, `Published ${legacySlugs[0]}`);
  await products.publish({ documentId: row.documentId });
  assert.equal((await products.findOne({ documentId: row.documentId, status: 'published' })).name_ar, 'Edited P8 synthetic product');
  await products.unpublish({ documentId: row.documentId });
  assert.equal(await products.findOne({ documentId: row.documentId, status: 'published' }), null);
  assert.equal((await products.findOne({ documentId: row.documentId, status: 'draft' })).name_ar, 'Edited P8 synthetic product');
}

async function conflicts(app) {
  const q = app.db.query(uid);
  const data = { name_ar: 'Synthetic conflict', publishedAt: new Date() };
  await q.create({ data: { ...data, documentId: 'p8duplicateversion001', slug: 'p8-clash' } });
  await q.create({ data: { ...data, documentId: 'p8duplicateversion001', slug: 'p8-clash-other' } });
  await q.create({ data: { ...data, documentId: 'p8differentdocument01', slug: 'P8-Clash' } });
  const audit = await execute(app, options('audit'));
  assert.ok(audit.conflicts.some((entry) => entry.kind === 'duplicate-version'));
  assert.ok(audit.conflicts.some((entry) => entry.kind === 'slug-collision'));
  const targets = audit.selected.map(({ target }) => target);
  const count = await q.count();
  await assert.rejects(execute(app, options('apply', targets, audit.plan)), /Integrity conflicts detected/);
  assert.equal(await q.count(), count);
}

(async () => {
  const app = await openStrapi();
  try {
    const actual = await app.db.connection.raw('SELECT current_database() AS name');
    assert.equal(actual.rows[0].name, 'p8accept');
    const action = { seed, verify, lifecycle, conflicts }[process.argv[2]];
    assert.ok(action);
    await action(app);
    console.log(`PASS ${process.argv[2]}`);
  } finally {
    await app.destroy();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
