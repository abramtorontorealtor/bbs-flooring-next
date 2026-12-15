// Contractor registration spam filter (Dec 2026 bot wave). Run: node --test tests/contractor-spam.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { detectContractorSpam } from '../lib/spam-filter.js';

const BOTS = [
  { name: 'Onrtf Tqfncct', email: 'a.r.ter.oc.f.1@gmail.com', phone: '6283534903', message: '2544182750', company_name: 'Cntprlylvu LLC' },
  { name: 'Ytbdg Nrppu', email: 'jrpaternina@footandankleps.com', phone: '8019650872', message: '2513526075', company_name: 'Fzylfasjp LLC' },
  { name: 'Cbezw Jmwps', email: 'se.t.h.grah.a.m.t.b.z.w.k@gmail.com', phone: '7934292480', message: '5991881940', company_name: 'Rujeupipj LLC' },
];

const REAL = [
  { name: 'Sam Farhad', email: 'rightpathfloor@gmail.com', phone: '6476084765', message: 'Specializing in condo flooring installs', company_name: 'Right Path Flooring', trade_type: 'Flooring Installer', monthly_volume: '1-5' },
  // Minimal real application: required fields only, nothing else touched.
  { name: 'Sam Farhad', email: 'rightpathfloor@gmail.com', phone: '6476084765' },
  // Soft signals only must never flag: soup-ish surname, LLC, no dropdowns.
  { name: 'Kyle French', email: 'kyle@frenchflooring.com', phone: '4165550101', company_name: 'French Flooring LLC' },
  { name: 'Emily Mcnutt', email: 'emily@mcnuttbuilds.ca', phone: '4165550102', company_name: 'Mcnutt Builds LLC', message: 'Call me after 5' },
  { name: 'Srdjan Krstic', email: 'srdjan@krsticfloors.ca', phone: '6475550103', company_name: 'Krstic Floors Inc.' },
  { name: 'Krzysztof Wojciechowski', email: 'kw@wojbuild.ca', phone: '9055550104', company_name: 'Woj Build Ltd' },
  // A dotted gmail with a normal application is fine.
  { name: 'John Smith', email: 'j.r.smith@gmail.com', phone: '4165550105', company_name: 'Smith Renos', trade_type: 'General Contractor', monthly_volume: '5-15', message: 'Mostly condo vinyl jobs' },
  // A second number in the notes, with the dropdowns filled, is a person.
  { name: 'Maria Costa', email: 'maria@costareno.ca', phone: '4165550106', company_name: 'Costa Reno Inc', trade_type: 'General Contractor', monthly_volume: '1-5', message: 'Cell 647 555 0199' },
];

test('the three Dec 2026 bot registrations are flagged', () => {
  for (const b of BOTS) assert.equal(detectContractorSpam(b).spam, true, b.name);
});

test('real applications pass', () => {
  for (const r of REAL) assert.equal(detectContractorSpam(r).spam, false, `${r.name} / ${r.company_name || '-'}`);
});

test('honeypot is a certain hit', () => {
  const r = detectContractorSpam({ ...REAL[0], honeypot: 'http://x.example' });
  assert.equal(r.spam, true);
  assert.equal(r.certain, true);
});

test('digits-only notes need one more signal', () => {
  const base = { name: 'Maria Costa', email: 'maria@costareno.ca', phone: '4165550106', message: '6475550199' };
  assert.equal(detectContractorSpam({ ...base, trade_type: 'Other', monthly_volume: '1-5' }).spam, false);
  assert.equal(detectContractorSpam(base).spam, true);
});
