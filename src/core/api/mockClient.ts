import { BASE_RANKS, canCreateStaffRank } from '../../config/ranks';
import { CooperationType, RankDefinition, RankId, UserProfile } from '../types/user';
import { DispatchMessage, DispatchMessageInput } from '../types/message';
import { AppDataClient } from './client';

const STORAGE_KEYS = {
  user: 'buddy_mock_user_v1',
  ranks: 'buddy_mock_ranks_v1',
  messages: 'buddy_mock_messages_v1'
};

const DEFAULT_USER: UserProfile = {
  id: 'usr-1',
  fullName: 'Jan Novák',
  rankId: 'vedeni',
  department: 'Vedení',
  cooperation: 'HPP'
};

const SEED_MESSAGES: DispatchMessage[] = [
  {
    id: 'msg-seed-1',
    fromDepartment: 'Marketing',
    toTarget: 'vedeni',
    title: 'Q1 Kampaň – návrh rozpočtu',
    fileName: 'kampan-q1-rozpocet.pdf',
    createdAt: new Date(Date.now() - 1000 * 60 * 48).toISOString(),
    senderName: 'Klára Dvořáková'
  },
  {
    id: 'msg-seed-2',
    fromDepartment: 'Finance',
    toTarget: 'vedeni',
    title: 'Měsíční uzávěrka podkladů',
    fileName: 'uzaverka-podklady.xlsx',
    createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
    senderName: 'Petr Svoboda'
  }
];

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export const mockClient: AppDataClient = {
  async getCurrentUser() {
    return readJson(STORAGE_KEYS.user, DEFAULT_USER);
  },
  async listRanks() {
    return readJson(STORAGE_KEYS.ranks, BASE_RANKS);
  },
  async createStaffRank(label: string, accentColor = '#10B981') {
    const currentUser = await this.getCurrentUser();
    if (!canCreateStaffRank(currentUser.rankId)) {
      throw new Error('Pouze Vedení nebo Manažer může vytvořit řadový rank.');
    }
    const ranks = await this.listRanks();
    const id = label.toLowerCase().trim().replace(/[^a-z0-9áčďéěíňóřšťúůýž]+/gi, '_') as RankId;
    const next: RankDefinition = { id, label: label.trim(), tier: 5, isCustom: true, accentColor };
    writeJson(STORAGE_KEYS.ranks, [...ranks.filter((r) => r.id !== id), next]);
    return next;
  },
  async assignUserRank(_userId: string, rankId: RankId, cooperation?: CooperationType) {
    const currentUser = await this.getCurrentUser();
    if (currentUser.rankId !== 'vedeni' && currentUser.rankId !== 'manazer') {
      throw new Error('Nedostatečné oprávnění pro změnu ranku.');
    }
    const updated: UserProfile = {
      ...currentUser,
      rankId,
      cooperation: cooperation ?? currentUser.cooperation
    };
    writeJson(STORAGE_KEYS.user, updated);
    return updated;
  },
  async listMessages() {
    const existing = localStorage.getItem(STORAGE_KEYS.messages);
    if (!existing) {
      writeJson(STORAGE_KEYS.messages, SEED_MESSAGES);
      return SEED_MESSAGES;
    }
    return readJson<DispatchMessage[]>(STORAGE_KEYS.messages, SEED_MESSAGES);
  },
  async sendMessage(input: DispatchMessageInput) {
    const currentUser = await this.getCurrentUser();
    const messages = await this.listMessages();
    const entry: DispatchMessage = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      senderName: currentUser.fullName
    };
    writeJson(STORAGE_KEYS.messages, [entry, ...messages]);
    return entry;
  }
};
