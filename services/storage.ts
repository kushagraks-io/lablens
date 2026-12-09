import Dexie, { type Table } from 'dexie';
import type { Preferences, Report } from '../types/labs';

class LabDatabase extends Dexie {
  reports!: Table<Report, string>;
  settings!: Table<{ id: string; value: Preferences; epoch?: string }, string>;
  constructor() {
    super('lablens-local');
    this.version(1).stores({
      reports: 'id,&hash,demo,importedAt',
      settings: 'id',
    });
  }
}
export const db = new LabDatabase();
