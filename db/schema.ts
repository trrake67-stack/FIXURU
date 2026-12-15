import { sql } from 'drizzle-orm';
import { check, doublePrecision, index, integer, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  role: text('role').notNull(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull().unique(),
  phone: text('phone'),
  departmentId: text('department_id'),
  wardNo: text('ward_no'),
  passwordHash: text('password_hash'),
  passwordSalt: text('password_salt'),
  createdAt: text('created_at').notNull(),
}, (table) => [check('users_role_check', sql`${table.role} in ('citizen', 'worker', 'admin')`)]);

export const otpCodes = pgTable('otp_codes', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  accountType: text('account_type').notNull(),
  mode: text('mode').notNull(),
  codeHash: text('code_hash').notNull(),
  codeSalt: text('code_salt').notNull(),
  payloadJson: text('payload_json'),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: text('expires_at').notNull(),
  usedAt: text('used_at'),
  createdAt: text('created_at').notNull(),
}, (table) => [
  check('otp_account_type_check', sql`${table.accountType} in ('citizen', 'staff')`),
  check('otp_mode_check', sql`${table.mode} in ('signIn', 'signUp')`),
  index('otp_email_account_created_idx').on(table.email, table.accountType, table.createdAt),
]);

export const teams = pgTable('teams', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  departmentId: text('department_id').notNull(),
  wardNo: text('ward_no').notNull(),
  createdAt: text('created_at').notNull(),
});

export const teamMembers = pgTable('team_members', {
  teamId: text('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
}, (table) => [primaryKey({ columns: [table.teamId, table.userId] })]);

export const complaints = pgTable('complaints', {
  id: text('id').primaryKey(),
  reference: text('reference').notNull().unique(),
  citizenId: text('citizen_id').notNull(),
  citizenName: text('citizen_name').notNull(),
  citizenEmail: text('citizen_email').notNull(),
  citizenPhone: text('citizen_phone'),
  category: text('category').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  address: text('address').notNull(),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  wardNo: text('ward_no'),
  wardName: text('ward_name'),
  status: text('status').notNull(),
  departmentId: text('department_id'),
  departmentName: text('department_name'),
  assignedTeamId: text('assigned_team_id'),
  assignedTeamName: text('assigned_team_name'),
  assignedWorkerId: text('assigned_worker_id'),
  assignedWorkerName: text('assigned_worker_name'),
  photoDataUrl: text('photo_data_url'),
  completionPhotoUrl: text('completion_photo_url'),
  completionNote: text('completion_note'),
  classificationReason: text('classification_reason'),
  classificationConfidence: doublePrecision('classification_confidence'),
  yesVotes: integer('yes_votes').notNull().default(0),
  noVotes: integer('no_votes').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  resolvedAt: text('resolved_at'),
});

export const complaintVotes = pgTable('complaint_votes', {
  complaintId: text('complaint_id').notNull().references(() => complaints.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull(),
  vote: text('vote').notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.complaintId, table.userId] }),
  check('complaint_votes_vote_check', sql`${table.vote} in ('yes', 'no')`),
]);

export const complaintHistory = pgTable('complaint_history', {
  id: text('id').primaryKey(),
  complaintId: text('complaint_id').notNull().references(() => complaints.id, { onDelete: 'cascade' }),
  actorName: text('actor_name').notNull(),
  actorRole: text('actor_role').notNull(),
  status: text('status').notNull(),
  note: text('note').notNull(),
  photoDataUrl: text('photo_data_url'),
  createdAt: text('created_at').notNull(),
}, (table) => [index('complaint_history_complaint_idx').on(table.complaintId)]);

export const notifications = pgTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  complaintId: text('complaint_id'),
  title: text('title').notNull(),
  body: text('body').notNull(),
  readAt: text('read_at'),
  createdAt: text('created_at').notNull(),
}, (table) => [index('notifications_user_idx').on(table.userId)]);

export const metaFlags = pgTable('meta_flags', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const sessions = pgTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: text('expires_at').notNull(),
});
