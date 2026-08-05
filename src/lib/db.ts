import Database from 'better-sqlite3';
import path from 'path';
import { v4 as uuid } from 'uuid';
import type { BatchScan, Scan } from './types';

const DB_PATH = path.join(process.cwd(), 'data', 'scanner.db');

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    const fs = require('fs');
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    initSchema(db);
  }
  return db;
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS scans (
      id TEXT PRIMARY KEY,
      target TEXT NOT NULL,
      port_range TEXT DEFAULT '1-1000',
      scan_type TEXT DEFAULT 'single',
      batch_id TEXT,
      status TEXT DEFAULT 'running',
      ports_json TEXT,
      os_detection TEXT,
      duration_ms INTEGER,
      raw_output TEXT,
      risks_json TEXT,
      cred_results_json TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      finished_at TEXT
    );

    CREATE TABLE IF NOT EXISTS batch_scans (
      id TEXT PRIMARY KEY,
      name TEXT,
      targets TEXT NOT NULL,
      status TEXT DEFAULT 'running',
      total INTEGER DEFAULT 0,
      completed INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS discoveries (
      id TEXT PRIMARY KEY,
      ip TEXT NOT NULL,
      port INTEGER NOT NULL,
      service TEXT,
      version TEXT,
      title TEXT,
      screenshot TEXT,
      ai_api_json TEXT,
      risks_json TEXT,
      cred_status TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);
}

export function createScan(params: {
  target: string;
  port_range?: string;
  scan_type?: string;
  batch_id?: string | null;
}): Scan {
  const id = uuid();
  const d = getDb();
  const stmt = d.prepare(
    `INSERT INTO scans (id, target, port_range, scan_type, batch_id) VALUES (?, ?, ?, ?, ?)`
  );
  stmt.run(id, params.target, params.port_range ?? '1-1000', params.scan_type ?? 'single', params.batch_id ?? null);
  return getScan(id)!;
}

export function updateScan(id: string, data: Partial<Scan>) {
  const d = getDb();
  const fields = Object.keys(data).filter(k => k !== 'id');
  if (fields.length === 0) return;
  const sets = fields.map(f => `${f} = ?`).join(', ');
  const values = fields.map(f => (data as any)[f]);
  d.prepare(`UPDATE scans SET ${sets} WHERE id = ?`).run(...values, id);
}

export function getScan(id: string): Scan | undefined {
  return getDb().prepare('SELECT * FROM scans WHERE id = ?').get(id) as Scan | undefined;
}

export function listScans(opts?: {
  limit?: number;
  offset?: number;
  status?: string;
  scan_type?: string;
  batch_id?: string;
}): Scan[] {
  let sql = 'SELECT * FROM scans WHERE 1=1';
  const params: any[] = [];
  if (opts?.status) { sql += ' AND status = ?'; params.push(opts.status); }
  if (opts?.scan_type) { sql += ' AND scan_type = ?'; params.push(opts.scan_type); }
  if (opts?.batch_id) { sql += ' AND batch_id = ?'; params.push(opts.batch_id); }
  sql += ' ORDER BY created_at DESC';
  if (opts?.limit) { sql += ' LIMIT ?'; params.push(opts.limit); }
  if (opts?.offset) { sql += ' OFFSET ?'; params.push(opts.offset); }
  return getDb().prepare(sql).all(...params) as Scan[];
}

export function deleteScan(id: string) {
  getDb().prepare('DELETE FROM scans WHERE id = ?').run(id);
}

export function createDiscovery(data: {
  ip: string;
  port: number;
  service?: string;
  version?: string;
  title?: string;
  risks_json?: string;
}): string {
  const d = getDb();
  const id = uuid();
  d.prepare(
    `INSERT INTO discoveries (id, ip, port, service, version, title, risks_json) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, data.ip, data.port, data.service ?? null, data.version ?? null, data.title ?? null, data.risks_json ?? null);
  return id;
}

export function listDiscoveries(opts?: { limit?: number; offset?: number }) {
  return getDb().prepare(
    'SELECT * FROM discoveries ORDER BY created_at DESC LIMIT ? OFFSET ?'
  ).all(opts?.limit ?? 50, opts?.offset ?? 0);
}

export function createBatchScan(data: { name?: string; targets: string[]; total: number }): string {
  const d = getDb();
  const id = uuid();
  d.prepare(
    `INSERT INTO batch_scans (id, name, targets, total) VALUES (?, ?, ?, ?)`
  ).run(id, data.name ?? null, JSON.stringify(data.targets), data.total);
  return id;
}

export function updateBatchScan(id: string, data: { status?: string; completed?: number }) {
  const d = getDb();
  if (data.status) d.prepare('UPDATE batch_scans SET status = ? WHERE id = ?').run(data.status, id);
  if (data.completed !== undefined) d.prepare('UPDATE batch_scans SET completed = ? WHERE id = ?').run(data.completed, id);
}

export function getBatchScan(id: string): BatchScan | undefined {
  return getDb().prepare('SELECT * FROM batch_scans WHERE id = ?').get(id) as BatchScan | undefined;
}

export function getSetting(key: string): string | undefined {
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value;
}

export function setSetting(key: string, value: string) {
  getDb().prepare(
    'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)'
  ).run(key, value);
}

export function getStats(): { totalScans: number; totalDiscoveries: number; criticalRisks: number } {
  const d = getDb();
  const totalScans = (d.prepare('SELECT COUNT(*) as c FROM scans').get() as any).c;
  const totalDiscoveries = (d.prepare('SELECT COUNT(*) as c FROM discoveries').get() as any).c;
  const criticalScans = d.prepare(
    `SELECT COUNT(*) as c FROM scans WHERE risks_json LIKE '%"critical"%'`
  ).get() as any;
  return { totalScans, totalDiscoveries, criticalRisks: criticalScans.c };
}
