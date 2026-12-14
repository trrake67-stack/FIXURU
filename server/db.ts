import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'fixuru.db');
export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK(role IN ('citizen', 'worker', 'admin')),
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    department_id TEXT,
    ward_no TEXT,
    password_hash TEXT,
    password_salt TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS otp_codes (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    account_type TEXT NOT NULL CHECK(account_type IN ('citizen', 'staff')),
    mode TEXT NOT NULL CHECK(mode IN ('signIn', 'signUp')),
    code_hash TEXT NOT NULL,
    code_salt TEXT NOT NULL,
    payload_json TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS teams (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    department_id TEXT NOT NULL,
    ward_no TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS team_members (
    team_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    PRIMARY KEY (team_id, user_id),
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS complaints (
    id TEXT PRIMARY KEY,
    reference TEXT NOT NULL UNIQUE,
    citizen_id TEXT NOT NULL,
    citizen_name TEXT NOT NULL,
    citizen_email TEXT NOT NULL,
    citizen_phone TEXT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    address TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    ward_no TEXT,
    ward_name TEXT,
    status TEXT NOT NULL,
    department_id TEXT,
    department_name TEXT,
    assigned_team_id TEXT,
    assigned_team_name TEXT,
    assigned_worker_id TEXT,
    assigned_worker_name TEXT,
    photo_data_url TEXT,
    completion_photo_url TEXT,
    completion_note TEXT,
    classification_reason TEXT,
    classification_confidence REAL,
    yes_votes INTEGER NOT NULL DEFAULT 0,
    no_votes INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    resolved_at TEXT
  );

  CREATE TABLE IF NOT EXISTS complaint_votes (
    complaint_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    vote TEXT NOT NULL CHECK(vote IN ('yes', 'no')),
    created_at TEXT NOT NULL,
    PRIMARY KEY (complaint_id, user_id),
    FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS complaint_history (
    id TEXT PRIMARY KEY,
    complaint_id TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    status TEXT NOT NULL,
    note TEXT NOT NULL,
    photo_data_url TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    complaint_id TEXT,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    read_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS meta_flags (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// Idempotent column migrations for existing fixuru.db files
const userColumns = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
if (!userColumns.some((col) => col.name === 'phone')) {
  db.exec('ALTER TABLE users ADD COLUMN phone TEXT;');
}
const complaintColumns = db.prepare('PRAGMA table_info(complaints)').all() as Array<{ name: string }>;
if (!complaintColumns.some((col) => col.name === 'citizen_phone')) {
  db.exec('ALTER TABLE complaints ADD COLUMN citizen_phone TEXT;');
}

export const DEPARTMENT_NAMES: Record<string, string> = {
  GBA: 'GBA City Corporation — Roads, Potholes, Streetlights',
  BWSSB: 'BWSSB — Water Leakage, Sewage, Manholes',
  BESCOM: 'BESCOM — Electric Poles, Exposed Wires, Faults',
  BSWML: 'BSWML — Garbage Collection & Waste Management',
};

export const CATEGORY_TO_DEPT: Record<string, string> = {
  Potholes: 'GBA',
  Streetlight: 'BESCOM',
  Drainage: 'BWSSB',
  Garbage: 'BSWML',
  'Water Leak': 'BWSSB',
  'Electric Pole': 'BESCOM',
  Other: 'GBA',
};
