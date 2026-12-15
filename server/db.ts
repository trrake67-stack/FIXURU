import { getDatabase } from '@netlify/database';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/netlify-db';
import * as schema from '../db/schema.ts';

function connect() {
  const client = getDatabase();
  if (client.driver === 'server') client.pool.options.idleTimeoutMillis = 30_000;
  client.pool.on('error', () => console.warn('An idle database connection was closed.'));
  return drizzle({ client, schema });
}

let connection: ReturnType<typeof connect> | undefined;

export const db = {
  prepare(statement: string) {
    const parts = statement.split('?');
    const execute = (...parameters: unknown[]) => {
      if (parameters.length !== parts.length - 1) throw new Error('Incorrect SQL parameter count');
      const query = sql.raw(parts[0]);
      for (const [index, value] of parameters.entries()) {
        query.append(sql`${value}`);
        query.append(sql.raw(parts[index + 1]));
      }
      return (connection ??= connect()).execute(query);
    };
    return {
      async get(...parameters: unknown[]) {
        const result = await execute(...parameters);
        return result.rows[0];
      },
      async all(...parameters: unknown[]) {
        const result = await execute(...parameters);
        return result.rows;
      },
      run: execute,
    };
  },
};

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
