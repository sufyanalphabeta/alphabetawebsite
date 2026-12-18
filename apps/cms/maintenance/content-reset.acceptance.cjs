'use strict';

// Integration fixtures for the content reset. Run only in the disposable p8reset database.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { openStrapi } = require('./content-integrity.cjs');
const { RESET_SCOPE, execute } = require('./content-reset.cjs');

const DATABASE = 'p8reset';
const options = (mode, expect, extra = {}) => ({ mode, database: DATABASE, keep: [], expect, ...extra });
const product = 'api::software-product.software-product';
const nav = 'api::navigation-header.navigation-header';
const footer = 'api::navigation-footer.navigation-footer';
const release = 'plugin::content-releases.release';
const releaseAction = 'plugin::content-releases.release-action';
const uploads = path.join('public', 'uploads');

async function file(app, name, mime, source) {
  if (source) await fs.copyFile(source, path.join(uploads, name));
  else await fs.writeFile(path.join(uploads, name), `P8-CLEAN fixture ${name}\n`);
  return app.db.query('plugin::upload.file').create({ data: {
    name, hash: name.replace(/\W/g, '_'), ext: path.extname(name), mime, size: 0.03,
    url: `/uploads/${name}`, provider: 'local',
  } });
}

async function uploadsDigest() {
  const names = (await fs.readdir(uploads)).sort();
  const digest = createHash('sha256');
  for (const name of names) digest.update(name).update(await fs.readFile(path.join(uploads, name)));
  return { files: names.length, sha256: digest.digest('hex') };
}

async function fixture(app) {
  assert.equal(await app.db.query('plugin::upload.file').count(), 0);
  const logo = await file(app, 'p8-brand-logo.png', 'image/png', path.join('..', 'web', 'public', 'brand', 'alfabeta-logo.png'));
  const productLogo = await file(app, 'p8-product-logo.png', 'image/png');
  const mainImage = await file(app, 'p8-product-main.png', 'image/png');
  const brochure = await file(app, 'p8-brochure.pdf', 'application/pdf');
  const partnerLogo = await file(app, 'p8-partner-logo.png', 'image/png');

  // Protected data.
  const role = await app.db.query('admin::role').findOne({ where: { code: 'strapi-super-admin' } });
  await app.db.query('admin::user').create({ data: {
    firstname: 'P8', lastname: 'Admin', email: 'p8-admin@example.test', isActive: true,
    password: '$2a$10$abcdefghijklmnopqrstuuR2O5V8F7Z9u1x8q7m1r2s3t4u5v6w7x', roles: [role.id],
  } });
  const setting = await app.db.query('api::site-setting.site-setting').findOne({});
  await app.documents('api::site-setting.site-setting').update({ documentId: setting.documentId, data: {
    logo: logo.id, phone_primary: '+218 21 000 0000', maintenance_mode: true, social_links: [{ platform: 'linkedin', url: 'https://www.linkedin.com/company/example' }],
  } });
  await app.documents('api::seo-default.seo-default').create({ data: { default_title_ar: 'ألفا بيتا', og_image: logo.id } });
  await app.documents('api::office.office').create({ data: { name_ar: 'المقر الرئيسي', city_ar: 'طرابلس', is_headquarters: true } });
  await app.documents('api::contact-submission.contact-submission').create({ data: {
    full_name: 'Real Visitor', email: 'visitor@example.test', message: 'أريد عرضًا عن /software/posflow', status: 'new',
  } });
  await app.documents('api::newsletter-subscriber.newsletter-subscriber').create({ data: { email: 'reader@example.test', confirmed: true } });
  await app.documents(nav).create({ data: {
    cta_label_ar: 'تواصل', cta_url: '/contact',
    nav_items: [
      { label_ar: 'من نحن', url: '/about', children: [{ label_ar: 'POSFlow', url: '/software/posflow' }] },
      { label_ar: 'تواصل معنا', url: '/contact' },
    ],
  } });
  await app.documents(footer).create({ data: {
    copyright_ar: 'جميع الحقوق محفوظة', columns: [{ title_ar: 'روابط', links: [{ label_ar: 'الدعم', url: '/support' }] }],
    bottom_links: [{ label_ar: 'مساعدة قديمة', url: 'https://www.alphabeta.com.ly/support/category/old-help' },
      { label_ar: 'شريك خارجي', url: 'https://vendor.example/software/tool' }],
  } });
  await app.db.connection('strapi_webhooks').insert({ name: 'rebuild', url: 'http://127.0.0.1:9/hook', headers: {}, events: '[]', enabled: false });

  // Business and demo content, including recently edited documents.
  const category = await app.documents('api::product-category.product-category').create({ data: { name_ar: 'أنظمة التجارة', slug: 'commerce-systems' } });
  const industry = await app.documents('api::industry.industry').create({ status: 'published', data: { name_ar: 'التجزئة', slug: 'p8-retail' } });
  for (const [slug, name] of [['ALrakiza', 'الركيزة'], ['posflow', 'POSFlow']]) {
    const created = await app.documents(product).create({ status: 'published', data: {
      name_ar: name, slug, logo: productLogo.id, main_image: mainImage.id, screenshots: [mainImage.id],
      category: category.documentId, industries: [industry.documentId],
      downloads: [{ title_ar: 'كتيب', kind: 'brochure', file: brochure.id }],
      videos: [{ title_ar: 'عرض', provider: 'youtube', url: 'https://www.youtube.com/watch?v=example' }],
      seo: { meta_title_ar: name, og_image: mainImage.id },
    } });
    await app.documents(product).update({ documentId: created.documentId, data: { short_description_ar: `تعديل حديث على ${name}` } });
    await app.documents('api::product-feature.product-feature').create({ data: { title_ar: `ميزة ${name}`, product: created.documentId } });
    await app.documents('api::product-module.product-module').create({ data: { name_ar: `وحدة ${name}`, product: created.documentId } });
  }
  await app.documents(product).create({ data: { name_ar: 'مسودة لم تنشر', slug: 'never-published' } });
  const posflow = await app.db.query(product).findOne({ where: { slug: 'posflow' } });
  const pending = await app.db.query(release).create({ data: { name: 'p8 pending release', status: 'ready' } });
  const done = await app.db.query(release).create({ data: { name: 'p8 released', status: 'done', releasedAt: new Date() } });
  for (const target of [pending, done]) {
    await app.db.query(releaseAction).create({ data: { type: 'publish', contentType: product, entryDocumentId: posflow.documentId, release: target.id } });
  }
  await app.db.query('api::service.service').create({ data: { name_ar: 'خدمة قديمة', slug: 'legacy-only-service', publishedAt: new Date() } });
  const partnerType = await app.documents('api::partner-type.partner-type').create({ data: { name_ar: 'تقني', slug: 'tech' } });
  await app.documents('api::partner.partner').create({ status: 'published', data: { name_ar: 'شريك تجريبي', slug: 'demo-partner', logo: partnerLogo.id, partner_type: partnerType.documentId } });
  const client = await app.documents('api::client.client').create({ status: 'published', data: { name_ar: 'عميل تجريبي', slug: 'demo-client', logo: partnerLogo.id } });
  const story = await app.documents('api::success-story.success-story').create({ status: 'published', data: {
    title_ar: 'قصة تجريبية', slug: 'demo-story', client: client.documentId, gallery: [mainImage.id],
  } });
  await app.documents('api::success-metric.success-metric').create({ data: { label_ar: 'نمو', value: '300%', story: story.documentId } });
  await app.documents('api::testimonial.testimonial').create({ status: 'published', data: { customer_name_ar: 'زبون', text_ar: 'رأي تجريبي', image: partnerLogo.id } });
  const downloads = await app.documents('api::download-category.download-category').create({ data: { name_ar: 'كتيبات', slug: 'p8-brochures' } });
  await app.documents('api::download-item.download-item').create({ status: 'published', data: {
    title_ar: 'ملف تجريبي', slug: 'demo-file', file: brochure.id, category: downloads.documentId,
  } });
  await app.documents('api::page.page').create({ status: 'published', data: {
    title: 'home', slug: 'home', page_type: 'home',
    hero: { heading_ar: 'عنوان قديم', image: mainImage.id },
    content_zones: [
      { __component: 'sections.text-block', heading_ar: 'نص قديم', body_ar: 'محتوى تجريبي' },
      { __component: 'sections.stats-block', heading_ar: 'أرقام', stats: [{ value: '500+', label_ar: 'عميل' }] },
    ],
    seo_meta: { meta_title_ar: 'الرئيسية', og_image: mainImage.id },
  } });
}

async function verify(app) {
  const before = await uploadsDigest();
  const fileIds = (await app.db.query('plugin::upload.file').findMany({ select: ['id'], orderBy: { id: 'asc' } })).map(({ id }) => id);

  // A navigation link into reset content blocks apply until an editor removes it.
  const audit = await execute(app, options('audit'));
  assert.equal(audit.types.length, RESET_SCOPE.length);
  assert.ok(audit.totals.publishedOnly >= 1);
  assert.ok(audit.totals.mediaLinksRemoved > 0);
  // Every blocker says where it is and how to correct it.
  assert.deepEqual(audit.blockers.map(({ kind, uid, field, link }) => [kind, uid, field ?? null, link ?? null]), [
    ['link-to-reset-content', footer, 'bottom_links[0].url', '/support/category/old-help'],
    ['link-to-reset-content', nav, 'nav_items[0].children[0].url', '/software/posflow'],
    ['release-action-to-reset-content', releaseAction, null, null],
  ]);
  const navBlocker = audit.blockers[1];
  assert.equal(navBlocker.url, '/software/posflow');
  assert.ok(navBlocker.documentId && navBlocker.status && navBlocker.reason && navBlocker.correction);
  assert.equal(navBlocker.adminPath, `/admin/content-manager/single-types/${nav}`);
  assert.match(navBlocker.location, /^Content Manager > Single Types > /);
  assert.equal(audit.blockers[0].url, 'https://www.alphabeta.com.ly/support/category/old-help');
  const releaseBlocker = audit.blockers[2];
  assert.equal(releaseBlocker.release.name, 'p8 pending release');
  assert.equal(releaseBlocker.target.documentId, (await app.db.query(product).findOne({ where: { slug: 'posflow' } })).documentId);
  // Protected editorial text is listed for review, and the unused maintenance flag is reported.
  assert.ok(audit.editorialReview.some(({ uid, field, value }) => uid === 'api::site-setting.site-setting' && field === 'phone_primary' && value === '+218 21 000 0000'));
  assert.ok(audit.editorialReview.some(({ uid, value }) => uid === 'api::office.office' && value === 'المقر الرئيسي'));
  assert.deepEqual(audit.notices.map(({ kind, value }) => [kind, value]), [['maintenance-mode-not-enforced', true]]);
  assert.deepEqual(audit.webhooks, { total: 1, enabled: 0 });
  const productType = audit.types.find(({ uid }) => uid === product);
  assert.ok(productType.list.some(({ label, state }) => label === 'ALrakiza' && state === 'draft-and-published'));
  assert.ok(audit.types.find(({ uid }) => uid === 'api::service.service').list.some(({ state }) => state === 'published-only'));
  assert.ok(audit.dependencies.relations.some(({ from, to }) => from === 'plugin::upload.file' && to === '(polymorphic)'));
  await assert.rejects(execute(app, options('apply', audit.plan)), /blockers/);

  const header = await app.db.query(nav).findOne({ populate: { nav_items: { populate: { children: true } } } });
  await app.documents(nav).update({ documentId: header.documentId, data: {
    nav_items: header.nav_items.map(({ id, label_ar, url }) => ({ id, label_ar, url, children: [] })),
  } });
  const bottom = await app.db.query(footer).findOne({ populate: { columns: { populate: { links: true } }, bottom_links: true } });
  await app.documents(footer).update({ documentId: bottom.documentId, data: {
    columns: bottom.columns.map(({ id, title_ar, links }) => ({ id, title_ar, links: links.map(({ id: linkId, label_ar, url }) => ({ id: linkId, label_ar, url })) })),
    bottom_links: bottom.bottom_links.filter(({ url }) => !url.includes('alphabeta')).map(({ id, label_ar, url }) => ({ id, label_ar, url })),
  } });
  await app.db.query(releaseAction).delete({ where: { id: releaseBlocker.id } });

  // Export keeps an independent copy of the content, including recent edits.
  const exported = await execute(app, options('export'));
  assert.match(exported.exportFormat, /not an import file/);
  const kept = exported.documents[product].filter(({ slug }) => slug === 'ALrakiza');
  assert.equal(kept.length, 2);
  assert.ok(kept.some(({ short_description_ar }) => short_description_ar === 'تعديل حديث على الركيزة'));
  assert.ok(kept.every(({ main_image }) => main_image?.url === '/uploads/p8-product-main.png'));

  // Any change after the dry run invalidates the approved plan.
  const stale = await execute(app, options('dry-run'));
  assert.deepEqual(stale.blockers, []);
  const service = await app.db.query('api::service.service').findOne({ where: { slug: 'legacy-only-service' } });
  await app.db.query('api::service.service').update({ where: { id: service.id }, data: { updatedAt: new Date(Date.now() + 1000) } });
  await assert.rejects(execute(app, options('apply', stale.plan)), /plan changed/);
  await assert.rejects(execute(app, options('apply', '0'.repeat(64))), /plan changed/);
  const plan = await execute(app, options('dry-run'));
  assert.notEqual(plan.plan, stale.plan);

  // An integrity failure after the deletions rolls everything back.
  const counts = async () => Promise.all(RESET_SCOPE.map((uid) => app.db.query(uid).count()));
  const office = await app.db.query('api::office.office').findOne({});
  const beforeCounts = await counts();
  await assert.rejects(execute(app, options('apply', plan.plan, {
    afterDelete: () => app.db.query('api::office.office').update({ where: { id: office.id }, data: { name_ar: 'changed' } }),
  })), /Protected data changed/);
  assert.deepEqual(await counts(), beforeCounts);
  assert.equal((await app.db.query('api::office.office').findOne({})).name_ar, 'المقر الرئيسي');

  const reset = await execute(app, options('apply', plan.plan));
  assert.equal(reset.result, 'reset');
  assert.deepEqual(await counts(), RESET_SCOPE.map(() => 0));
  assert.deepEqual(reset.referencesAfter.dangling, {});
  assert.equal(reset.referencesAfter.mediaLinks, 0);
  assert.deepEqual(reset.protectedAfter, plan.protected);
  assert.deepEqual((await app.db.query('plugin::upload.file').findMany({ select: ['id'], orderBy: { id: 'asc' } })).map(({ id }) => id), fileIds);
  const setting = await app.db.query('api::site-setting.site-setting').findOne({ populate: { logo: true, social_links: true } });
  assert.equal(setting.logo.name, 'p8-brand-logo.png');
  assert.equal(setting.social_links.length, 1);
  assert.equal(await app.db.query('api::contact-submission.contact-submission').count(), 1);
  assert.equal(await app.db.query('api::newsletter-subscriber.newsletter-subscriber').count(), 1);
  assert.equal(await app.db.query('admin::user').count(), 1);
  assert.equal(await app.db.query(releaseAction).count(), 1);
  assert.equal((await app.db.query('api::site-setting.site-setting').findOne({})).maintenance_mode, true);
  assert.deepEqual(await uploadsDigest(), before);

  const again = await execute(app, options('apply'));
  assert.equal(again.result, 'nothing-to-reset');
}

async function uploadsStage() {
  const digest = await uploadsDigest();
  console.log(JSON.stringify(digest));
}

(async () => {
  if (process.argv[2] === 'uploads') return uploadsStage();
  const app = await openStrapi();
  try {
    const actual = await app.db.connection.raw('SELECT current_database() AS name');
    assert.equal(actual.rows[0].name, DATABASE);
    const action = { fixture, verify }[process.argv[2]];
    assert.ok(action, 'Use fixture, verify or uploads');
    await action(app);
    console.log(`PASS ${process.argv[2]}`);
  } finally {
    await app.destroy();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
