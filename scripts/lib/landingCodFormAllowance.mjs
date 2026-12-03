/**
 * scripts/lib/landingCodFormAllowance.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * The EXACT, documented allowance for "Landing Page Builder — image quality, COD form language, sticky
 * order button" (base 8677d70) in the "unchanged versus <earlier commit>" scope guards.
 *
 *   • Schema: ONE field — LandingPage.codFormLanguage String @default("ar") (+ its 2 doc lines);
 *     the +/- lines of `git diff LCFL_BASE -- prisma/schema.prisma` are SHA-256 pinned.
 *   • Migration: ONE additive migration 20261203_landing_cod_form_language (one column on landing_pages,
 *     DEFAULT 'ar', CHECK ar / fr) — SHA-256 pinned.
 *   • Source: the landing renderer / shared COD form / sticky bar / Builder, the Builder upload profile
 *     (image route, ingest service, optimizer), the landing-page controller (language validation), the
 *     landing texts and the new src/lib/landingCodForm.js — each pinned (edited: +/- lines versus the base;
 *     new: whole content).
 * No order, payment, commission, balance, reward, affiliate, recruiter or auth code is part of it.
 * Earlier allowances strip these schema lines through scripts/lib/uploadAuthUgcSupportAllowance.mjs.
 * Re-pin ONLY after reviewing a deliberate change:  node scripts/lib/landingCodFormAllowance.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const LCFL_BASE = '8677d707c0585fba2be883bfdbdacc75cd2a9631';

export const LCFL_MIGRATION_DIR = '20261203_landing_cod_form_language';
export const LCFL_MIGRATION = `prisma/migrations/${LCFL_MIGRATION_DIR}/migration.sql`;
export const LCFL_MIGRATION_SHA = '690068fbb4ee93b172fa55629891e14fa0e74e0d798e01e1df658ac5c60f240c';
/** sha256 of the +/- lines of `git diff LCFL_BASE -- prisma/schema.prisma` (3 added lines). */
export const LCFL_SCHEMA_SHA = '28603681fdd793bebc6a7d62ee470fcc06d6136a23f1ed2633be502d59f4fb52';

/** Edited src files: sha256 of the +/- lines of `git diff LCFL_BASE -- <file>`. */
export const LCFL_LINE_PINS = Object.freeze({
  'src/app/offer/[slug]/OfferClient.jsx': '5be6f7b01897ce46f34e3705a0400ce60c5378836d343c6b14151e2092abeeb8',
  'src/components/Product/InlineCodForm.jsx': 'be299748bef6eab2ad414277b3298bbef2d3f8cd788592d23b1c872856844dd8',
  'src/components/Product/StickyCTA.jsx': '7a61553288757f7887d85fa94da896de6f4630066a201bd55122ee0e81938d82',
  'src/app/admin/landing-pages/[id]/builder/page.jsx': '646d04181f447bd9abd65f78f01ae33d7e1f62e4e214ac4b94ae2c26b0318276',
  'src/app/api/image/route.js': '434a7b15978c1866e7a80fdf26a8c5b58046cbc6d9740b660d23cfb5bab39939',
  'src/lib/controllers/landingPageController.js': '31a0f6b9c41f602332e040e3983cb7a6bb697c06f2e562ca25c54bcbaaabff6a',
  'src/lib/imageOptimize.js': 'c740dab3bc7765291dd0da1c7ea9382e415e12768c559865c3b64b58eebf9a81',
  'src/lib/services/imageIngestService.js': '77057a108501b0a776b5f27d5a58193ec7c2983ca344a983db0fcb741ee16d5c',
  'src/lib/landingI18n.js': '07607ccd8a13a7e0fe8ea698da8511bd9aa843bceeb996c97fe3492c75771137',
});
/** New src files: sha256 of the whole file. */
export const LCFL_NEW_PINS = Object.freeze({
  'src/lib/landingCodForm.js': 'aac201f81b61ee22088f74398e35b4782648dc90676e277893e176e410b83721',
});
export const LCFL_SRC_FILES = Object.freeze([...Object.keys(LCFL_LINE_PINS), ...Object.keys(LCFL_NEW_PINS)]);

const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const git = (args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const existsAt = (rev, file) => { try { git(['cat-file', '-e', `${rev}:${file}`]); return true; } catch { return false; } };
const changedLines = (file) => git(['diff', LCFL_BASE, '--', file]).split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
const fileSha = (file) => { try { return sha(readFileSync(`${ROOT}${file}`, 'utf8')); } catch { return null; } };

export const lcflSchemaSha = () => sha(changedLines('prisma/schema.prisma').join('\n'));
export const lcflSchemaPinHolds = () => lcflSchemaSha() === LCFL_SCHEMA_SHA;
export const lcflMigrationSha = () => fileSha(LCFL_MIGRATION);
export const lcflMigrationPinHolds = () => lcflMigrationSha() === LCFL_MIGRATION_SHA;
export const isLcflPrisma = (f) => f === LCFL_MIGRATION || f === LCFL_MIGRATION_DIR || f === `${LCFL_MIGRATION_DIR}/` || f === `prisma/migrations/${LCFL_MIGRATION_DIR}`;

export const lcflLinesSha = (file) => sha(changedLines(file).join('\n'));
export const lcflNewSha = (file) => fileSha(file);
export const isLcflSrc = (f) => (!!LCFL_LINE_PINS[f] && lcflLinesSha(f) === LCFL_LINE_PINS[f])
  || (!!LCFL_NEW_PINS[f] && !existsAt(LCFL_BASE, f) && lcflNewSha(f) === LCFL_NEW_PINS[f]);
/** Drop this task's src files from a "changed since <base>" list; files the expected list already names stay. */
export const dropLcflSrc = (files, expected = []) => files.filter((f) => !isLcflSrc(f) || expected.includes(f));

/** The schema lines this task ADDS (file order) — only while the pin holds (otherwise nothing is set aside). */
function addedSchemaLines() {
  if (!lcflSchemaPinHolds()) return [];
  return changedLines('prisma/schema.prisma').filter((l) => l[0] === '+').map((l) => l.slice(1));
}
/** schema.prisma text WITHOUT this task's added lines. */
export function stripLcflSchema(schema) {
  const added = addedSchemaLines();
  if (!added.length) return schema;
  const out = [];
  let i = 0;
  for (const l of schema.split('\n')) { if (i < added.length && l === added[i]) { i++; continue; } out.push(l); }
  return i === added.length ? out.join('\n') : schema;
}
const norm = (l) => l[0] + l.slice(1).replace(/\s+/g, ' ').trim();
/** Remove this task's lines from `git diff` +/- lines of schema.prisma, raw or whitespace-normalized (each at most once). */
export function withoutLcflDiffLines(lines) {
  const drop = addedSchemaLines().map((l) => norm(`+${l}`));
  return lines.filter((l) => { const i = drop.indexOf(norm(l)); if (i === -1) return true; drop.splice(i, 1); return false; });
}

// `node scripts/lib/landingCodFormAllowance.mjs` prints the current pins (for a reviewed refresh).
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log(`  LCFL_MIGRATION_SHA = '${lcflMigrationSha()}'`);
  console.log(`  LCFL_SCHEMA_SHA = '${lcflSchemaSha()}'`);
  for (const f of Object.keys(LCFL_LINE_PINS)) console.log(`  '${f}': '${lcflLinesSha(f)}',`);
  for (const f of Object.keys(LCFL_NEW_PINS)) console.log(`  '${f}': '${lcflNewSha(f)}',`);
}
