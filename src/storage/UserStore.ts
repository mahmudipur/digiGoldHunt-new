import fs from 'fs';
import path from 'path';
import { UserSession } from '../types/User';

const STORE_PATH = path.resolve(__dirname, 'storage.json');

type UserMap = Record<number, UserSession>;

export class UserStore {
  private data: UserMap = {};

  constructor() {
    this.load();
  }

  private load() {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      this.data = JSON.parse(raw);
    }
  }

  private save() {
    fs.writeFileSync(STORE_PATH, JSON.stringify(this.data, null, 2));
  }

  get(userId: number): UserSession | undefined {
    return this.data[userId];
  }

  set(userId: number, session: UserSession) {
    this.data[userId] = session;
    this.save();
  }

  update(userId: number, update: Partial<UserSession>) {
    const current = this.data[userId] || {
      id: userId,
      credit: 0,
      maxProfit: 100,
      language: 'fa',
      filters: []
    };
    this.data[userId] = { ...current, ...update };
    this.save();
  }

  reset(userId: number) {
    delete this.data[userId];
    this.save();
  }

  all(): UserMap {
    return this.data;
  }
}