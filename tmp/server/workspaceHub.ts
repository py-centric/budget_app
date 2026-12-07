import crypto from 'crypto';
import type {
  Category,
  CollaborativeExpenseEntry,
  SharedWorkspaceSnapshot,
  TransactionType,
  WorkspaceActivityItem,
  WorkspaceMemberPresence,
  WorkspaceRole,
  WorkspaceTokenSummary,
} from '../src/domain/types';
import {
  applyCollaborativeEntryIdempotent,
  canRoleMutateWorkspaceEntries,
  isWorkspaceTokenActive,
  removeCollaborativeEntryIdempotent,
  sanitizeWorkspaceText,
} from '../src/domain/sharedWorkspace';

const MEMBER_COLORS = [
  '#2563eb',
  '#059669',
  '#7c3aed',
  '#d97706',
  '#db2777',
  '#0891b2',
  '#4f46e5',
];

interface StoredTokenRecord extends WorkspaceTokenSummary {
  tokenHash: string; // SHA-256 hex digest
}

interface StoredWorkspaceRoom {
  id: string;
  title: string;
  budgetId: string;
  budgetName: string;
  year: number;
  month: number;
  currency: string;
  plannedIncome: number;
  plannedExpense: number;
  ownerName: string;
  ownerTokenHash: string;
  createdAt: string;
  categories: Category[];
  accounts: { id: string; name: string; currency: string }[];
  entries: CollaborativeExpenseEntry[];
  tokens: StoredTokenRecord[];
  presence: Map<string, WorkspaceMemberPresence & { tokenId: string }>;
  activity: WorkspaceActivityItem[];
}

export interface CreateWorkspaceInput {
  title: string;
  budgetId: string;
  budgetName: string;
  year: number;
  month: number;
  currency: string;
  plannedIncome: number;
  plannedExpense: number;
  ownerName: string;
  defaultInviteLabel?: string;
  defaultInviteRole?: Exclude<WorkspaceRole, 'owner'>;
  defaultInviteExpiresDays?: number | null;
  categories: Category[];
  accounts: { id: string; name: string; currency: string }[];
  seedEntries?: {
    id: string;
    type: TransactionType;
    vendor?: string;
    description: string;
    amount: number;
    date: string;
    categoryId: string;
    accountId: string;
    notes?: string;
  }[];
}

export interface CreateEntryInput {
  id?: string;
  type: TransactionType;
  vendor: string;
  description: string;
  amount: number;
  date: string;
  categoryId: string;
  accountId?: string;
  notes?: string;
}

export interface AuthenticatedWorkspaceContext {
  workspaceId: string;
  role: WorkspaceRole;
  tokenId: string;
}

export function hashRawToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex');
}

function timingSafeHexEqual(hexA: string, hexB: string): boolean {
  const bufA = Buffer.from(hexA, 'utf8');
  const bufB = Buffer.from(hexB, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function mintSecureToken(prefix: 'ws' | 'wso'): string {
  return `${prefix}_${crypto.randomBytes(20).toString('base64url')}`;
}

function formatTokenPreview(rawToken: string): string {
  if (rawToken.length <= 12) return `${rawToken.slice(0, 6)}…`;
  return `${rawToken.slice(0, 8)}…${rawToken.slice(-4)}`;
}

function makeServerId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export class SharedWorkspaceHub {
  private rooms = new Map<string, StoredWorkspaceRoom>();

  private toSnapshot(room: StoredWorkspaceRoom, includeTokens: boolean): SharedWorkspaceSnapshot {
    const tokens: WorkspaceTokenSummary[] = includeTokens
      ? room.tokens.map(({ tokenHash: _hash, ...summary }) => summary)
      : [];
    const presence: WorkspaceMemberPresence[] = [...room.presence.values()].map(
      ({ tokenId: _tid, ...member }) => member
    );
    return {
      id: room.id,
      title: room.title,
      budgetId: room.budgetId,
      budgetName: room.budgetName,
      year: room.year,
      month: room.month,
      currency: room.currency,
      plannedIncome: room.plannedIncome,
      plannedExpense: room.plannedExpense,
      ownerName: room.ownerName,
      createdAt: room.createdAt,
      categories: room.categories,
      accounts: room.accounts,
      entries: room.entries,
      tokens,
      presence,
      activity: room.activity.slice(0, 40),
    };
  }

  private pushActivity(
    room: StoredWorkspaceRoom,
    actor: string,
    action: WorkspaceActivityItem['action'],
    message: string
  ): WorkspaceActivityItem {
    const item: WorkspaceActivityItem = {
      id: makeServerId('act'),
      timestamp: new Date().toISOString(),
      actor: sanitizeWorkspaceText(actor, 60) || 'Member',
      action,
      message: sanitizeWorkspaceText(message, 220),
    };
    room.activity = [item, ...room.activity].slice(0, 60);
    return item;
  }

  createWorkspace(input: CreateWorkspaceInput): {
    workspace: SharedWorkspaceSnapshot;
    ownerToken: string;
    initialInviteToken: string;
    initialInviteSummary: WorkspaceTokenSummary;
  } {
    const id = makeServerId('wsroom');
    const nowIso = new Date().toISOString();
    const ownerName = sanitizeWorkspaceText(input.ownerName, 60) || 'Workspace Owner';
    const title =
      sanitizeWorkspaceText(input.title, 100) ||
      `${sanitizeWorkspaceText(input.budgetName, 60)} Shared Workspace`;
    const budgetId = sanitizeWorkspaceText(input.budgetId, 80);
    const budgetName = sanitizeWorkspaceText(input.budgetName, 80) || 'Active Budget Cycle';
    const currencyRaw = sanitizeWorkspaceText(input.currency, 6).toUpperCase();
    const currency = /^[A-Z]{3}$/.test(currencyRaw) ? currencyRaw : 'USD';

    const categories: Category[] = (Array.isArray(input.categories) ? input.categories : [])
      .slice(0, 40)
      .map((c) => ({
        id: sanitizeWorkspaceText(c.id, 80),
        name: sanitizeWorkspaceText(c.name, 80),
        type: c.type === 'income' ? ('income' as const) : ('expense' as const),
        color: sanitizeWorkspaceText(c.color, 30) || '#3b82f6',
      }))
      .filter((c) => c.id && c.name);

    const accounts = (Array.isArray(input.accounts) ? input.accounts : [])
      .slice(0, 20)
      .map((a) => ({
        id: sanitizeWorkspaceText(a.id, 80),
        name: sanitizeWorkspaceText(a.name, 80),
        currency: sanitizeWorkspaceText(a.currency, 6).toUpperCase() || currency,
      }))
      .filter((a) => a.id && a.name);

    const catMap = new Map(categories.map((c) => [c.id, c.name]));

    const seedEntries: CollaborativeExpenseEntry[] = (
      Array.isArray(input.seedEntries) ? input.seedEntries : []
    )
      .slice(0, 200)
      .map((item) => {
        const cleanAmount =
          typeof item.amount === 'number' && Number.isFinite(item.amount)
            ? Math.max(0, Math.round(item.amount * 100) / 100)
            : 0;
        const catId = sanitizeWorkspaceText(item.categoryId, 80);
        return {
          id: sanitizeWorkspaceText(item.id, 80) || makeServerId('tx'),
          workspaceId: id,
          budgetId,
          type: item.type === 'income' ? ('income' as const) : ('expense' as const),
          vendor: sanitizeWorkspaceText(item.vendor ?? '', 100),
          description: sanitizeWorkspaceText(item.description, 160),
          amount: cleanAmount,
          date: /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : nowIso.slice(0, 10),
          categoryId: catId,
          categoryName: catMap.get(catId) ?? 'Uncategorized',
          accountId: sanitizeWorkspaceText(item.accountId, 80) || accounts[0]?.id || 'acc_main',
          notes: sanitizeWorkspaceText(item.notes ?? '', 240) || undefined,
          loggedBy: ownerName,
          loggedByRole: 'owner' as const,
          createdAt: nowIso,
          source: 'owner_seed' as const,
        };
      })
      .filter((e) => e.description && e.amount > 0);

    const ownerToken = mintSecureToken('wso');
    const initialInviteToken = mintSecureToken('ws');
    const inviteRole: Exclude<WorkspaceRole, 'owner'> =
      input.defaultInviteRole === 'viewer' ? 'viewer' : 'editor';
    const expiresDays =
      typeof input.defaultInviteExpiresDays === 'number' && input.defaultInviteExpiresDays > 0
        ? Math.min(365, Math.round(input.defaultInviteExpiresDays))
        : null;
    const expiresAt = expiresDays
      ? new Date(Date.now() + expiresDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

    const initialTokenRecord: StoredTokenRecord = {
      id: makeServerId('tok'),
      label: sanitizeWorkspaceText(input.defaultInviteLabel, 60) || 'Team Collaborator Invite',
      role: inviteRole,
      tokenPreview: formatTokenPreview(initialInviteToken),
      tokenHash: hashRawToken(initialInviteToken),
      createdAt: nowIso,
      expiresAt,
      revoked: false,
      usageCount: 0,
      lastUsedAt: null,
    };

    const room: StoredWorkspaceRoom = {
      id,
      title,
      budgetId,
      budgetName,
      year: Math.max(2000, Math.min(2100, Math.round(Number(input.year) || 2026))),
      month: Math.max(1, Math.min(12, Math.round(Number(input.month) || 1))),
      currency,
      plannedIncome: Math.max(0, Math.round((Number(input.plannedIncome) || 0) * 100) / 100),
      plannedExpense: Math.max(0, Math.round((Number(input.plannedExpense) || 0) * 100) / 100),
      ownerName,
      ownerTokenHash: hashRawToken(ownerToken),
      createdAt: nowIso,
      categories,
      accounts,
      entries: seedEntries.sort((a, b) => b.date.localeCompare(a.date)),
      tokens: [initialTokenRecord],
      presence: new Map(),
      activity: [],
    };

    this.pushActivity(
      room,
      ownerName,
      'workspace_created',
      `Opened shared workspace "${title}" for ${budgetName}`
    );

    this.rooms.set(id, room);

    const { tokenHash: _hash, ...initialInviteSummary } = initialTokenRecord;
    return {
      workspace: this.toSnapshot(room, true),
      ownerToken,
      initialInviteToken,
      initialInviteSummary,
    };
  }

  authenticateToken(rawToken: string, nowMs: number = Date.now()): AuthenticatedWorkspaceContext | null {
    const cleaned = typeof rawToken === 'string' ? rawToken.trim() : '';
    if (cleaned.length < 10) return null;
    const candidateHash = hashRawToken(cleaned);

    for (const room of this.rooms.values()) {
      if (timingSafeHexEqual(candidateHash, room.ownerTokenHash)) {
        return {
          workspaceId: room.id,
          role: 'owner',
          tokenId: 'owner',
        };
      }
      for (const tok of room.tokens) {
        if (timingSafeHexEqual(candidateHash, tok.tokenHash)) {
          if (!isWorkspaceTokenActive(tok, nowMs)) {
            return null;
          }
          return {
            workspaceId: room.id,
            role: tok.role,
            tokenId: tok.id,
          };
        }
      }
    }
    return null;
  }

  recordTokenUse(workspaceId: string, tokenId: string): void {
    const room = this.rooms.get(workspaceId);
    if (!room || tokenId === 'owner') return;
    const tok = room.tokens.find((t) => t.id === tokenId);
    if (tok) {
      tok.usageCount += 1;
      tok.lastUsedAt = new Date().toISOString();
    }
  }

  getSnapshot(workspaceId: string, role: WorkspaceRole): SharedWorkspaceSnapshot | null {
    const room = this.rooms.get(workspaceId);
    if (!room) return null;
    return this.toSnapshot(room, role === 'owner');
  }

  createInviteToken(
    workspaceId: string,
    auth: AuthenticatedWorkspaceContext,
    params: {
      label: string;
      role: Exclude<WorkspaceRole, 'owner'>;
      expiresInDays?: number | null;
    }
  ): {
    tokenSummary: WorkspaceTokenSummary;
    rawToken: string;
    activityItem: WorkspaceActivityItem;
  } | null {
    const room = this.rooms.get(workspaceId);
    if (!room || auth.workspaceId !== workspaceId || auth.role !== 'owner') {
      return null;
    }
    const rawToken = mintSecureToken('ws');
    const nowIso = new Date().toISOString();
    const role: Exclude<WorkspaceRole, 'owner'> = params.role === 'viewer' ? 'viewer' : 'editor';
    const expiresDays =
      typeof params.expiresInDays === 'number' && params.expiresInDays > 0
        ? Math.min(365, Math.round(params.expiresInDays))
        : null;
    const expiresAt = expiresDays
      ? new Date(Date.now() + expiresDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

    const record: StoredTokenRecord = {
      id: makeServerId('tok'),
      label: sanitizeWorkspaceText(params.label, 60) || `Invite (${role})`,
      role,
      tokenPreview: formatTokenPreview(rawToken),
      tokenHash: hashRawToken(rawToken),
      createdAt: nowIso,
      expiresAt,
      revoked: false,
      usageCount: 0,
      lastUsedAt: null,
    };

    room.tokens = [record, ...room.tokens].slice(0, 30);
    const activityItem = this.pushActivity(
      room,
      room.ownerName,
      'token_created',
      `Created ${role} access token "${record.label}"`
    );
    const { tokenHash: _hash, ...tokenSummary } = record;
    return { tokenSummary, rawToken, activityItem };
  }

  revokeInviteToken(
    workspaceId: string,
    auth: AuthenticatedWorkspaceContext,
    tokenId: string
  ): {
    revoked: boolean;
    affectedClientIds: string[];
    activityItem?: WorkspaceActivityItem;
  } {
    const room = this.rooms.get(workspaceId);
    if (!room || auth.workspaceId !== workspaceId || auth.role !== 'owner') {
      return { revoked: false, affectedClientIds: [] };
    }
    const tok = room.tokens.find((t) => t.id === tokenId);
    if (!tok) return { revoked: false, affectedClientIds: [] };

    tok.revoked = true;
    const affectedClientIds: string[] = [];
    for (const [clientId, member] of room.presence.entries()) {
      if (member.tokenId === tokenId) {
        affectedClientIds.push(clientId);
        room.presence.delete(clientId);
      }
    }
    const activityItem = this.pushActivity(
      room,
      room.ownerName,
      'token_revoked',
      `Revoked access token "${tok.label}"`
    );
    return { revoked: true, affectedClientIds, activityItem };
  }

  private isAuthStillValid(room: StoredWorkspaceRoom, auth: AuthenticatedWorkspaceContext): boolean {
    if (auth.role === 'owner') return true;
    const tok = room.tokens.find((t) => t.id === auth.tokenId);
    return Boolean(tok && isWorkspaceTokenActive(tok));
  }

  addEntry(
    workspaceId: string,
    auth: AuthenticatedWorkspaceContext,
    actorName: string,
    input: CreateEntryInput
  ):
    | {
        ok: true;
        entry: CollaborativeExpenseEntry;
        inserted: boolean;
        activityItem?: WorkspaceActivityItem;
      }
    | { ok: false; status: number; error: string } {
    const room = this.rooms.get(workspaceId);
    if (!room || auth.workspaceId !== workspaceId) {
      return { ok: false, status: 404, error: 'Shared workspace not found.' };
    }
    if (!this.isAuthStillValid(room, auth)) {
      return { ok: false, status: 401, error: 'Access token has expired or been revoked.' };
    }
    if (!canRoleMutateWorkspaceEntries(auth.role)) {
      return {
        ok: false,
        status: 403,
        error: 'Viewer access tokens are read-only and cannot log expenses.',
      };
    }

    const vendor = sanitizeWorkspaceText(input.vendor, 100);
    const description = sanitizeWorkspaceText(input.description, 160) || vendor;
    const amount =
      typeof input.amount === 'number' && Number.isFinite(input.amount)
        ? Math.round(input.amount * 100) / 100
        : NaN;

    if (!description || description.length < 2) {
      return { ok: false, status: 400, error: 'Provide a vendor or description (min 2 chars).' };
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000) {
      return { ok: false, status: 400, error: 'Amount must be a positive number.' };
    }

    const type: TransactionType = input.type === 'income' ? 'income' : 'expense';
    const matchingCat =
      room.categories.find((c) => c.id === input.categoryId && c.type === type) ??
      room.categories.find((c) => c.type === type) ??
      room.categories[0];

    const categoryId = matchingCat?.id ?? 'cat_other';
    const categoryName = matchingCat?.name ?? 'Uncategorized';
    const accountId =
      room.accounts.find((a) => a.id === input.accountId)?.id ??
      room.accounts[0]?.id ??
      'acc_main';

    const rawDate = sanitizeWorkspaceText(input.date, 12);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);

    const entryId =
      input.id && /^[a-zA-Z0-9_-]{4,64}$/.test(input.id) ? input.id : makeServerId('collab_tx');
    const cleanActor = sanitizeWorkspaceText(actorName, 60) || (auth.role === 'owner' ? room.ownerName : 'Collaborator');

    const entry: CollaborativeExpenseEntry = {
      id: entryId,
      workspaceId: room.id,
      budgetId: room.budgetId,
      type,
      vendor,
      description,
      amount,
      date,
      categoryId,
      categoryName,
      accountId,
      notes: sanitizeWorkspaceText(input.notes ?? '', 240) || undefined,
      loggedBy: cleanActor,
      loggedByRole: auth.role,
      createdAt: new Date().toISOString(),
      source: 'collaborative',
    };

    const res = applyCollaborativeEntryIdempotent(room.entries, entry);
    room.entries = res.entries;

    let activityItem: WorkspaceActivityItem | undefined;
    if (res.inserted) {
      const label = vendor ? `${vendor} (${description})` : description;
      activityItem = this.pushActivity(
        room,
        cleanActor,
        'entry_logged',
        `Logged ${type === 'income' ? '+' : '-'}${room.currency} ${amount.toFixed(2)} -- ${label} [${categoryName}]`
      );
    }

    return { ok: true, entry, inserted: res.inserted, activityItem };
  }

  deleteEntry(
    workspaceId: string,
    auth: AuthenticatedWorkspaceContext,
    actorName: string,
    entryId: string
  ):
    | { ok: true; removed: boolean; activityItem?: WorkspaceActivityItem }
    | { ok: false; status: number; error: string } {
    const room = this.rooms.get(workspaceId);
    if (!room || auth.workspaceId !== workspaceId) {
      return { ok: false, status: 404, error: 'Shared workspace not found.' };
    }
    if (!this.isAuthStillValid(room, auth)) {
      return { ok: false, status: 401, error: 'Access token has expired or been revoked.' };
    }
    if (!canRoleMutateWorkspaceEntries(auth.role)) {
      return { ok: false, status: 403, error: 'Viewer access tokens cannot delete entries.' };
    }
    const existing = room.entries.find((e) => e.id === entryId);
    const res = removeCollaborativeEntryIdempotent(room.entries, entryId);
    room.entries = res.entries;

    let activityItem: WorkspaceActivityItem | undefined;
    if (res.removed && existing) {
      activityItem = this.pushActivity(
        room,
        actorName || 'Member',
        'entry_deleted',
        `Removed "${existing.vendor || existing.description}" (${room.currency} ${existing.amount.toFixed(2)})`
      );
    }
    return { ok: true, removed: res.removed, activityItem };
  }

  joinPresence(
    workspaceId: string,
    clientId: string,
    displayName: string,
    role: WorkspaceRole,
    tokenId: string
  ): { presence: WorkspaceMemberPresence[]; activityItem?: WorkspaceActivityItem } {
    const room = this.rooms.get(workspaceId);
    if (!room) return { presence: [] };

    const cleanName = sanitizeWorkspaceText(displayName, 60) || (role === 'owner' ? room.ownerName : 'Collaborator');
    const alreadyPresent = room.presence.has(clientId);
    const colorIdx =
      [...clientId].reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % MEMBER_COLORS.length;

    room.presence.set(clientId, {
      clientId,
      displayName: cleanName,
      role,
      color: MEMBER_COLORS[colorIdx],
      joinedAt: new Date().toISOString(),
      isTyping: false,
      tokenId,
    });

    let activityItem: WorkspaceActivityItem | undefined;
    if (!alreadyPresent) {
      activityItem = this.pushActivity(
        room,
        cleanName,
        'member_joined',
        `${cleanName} (${role}) joined the shared budget cycle`
      );
    }

    return {
      presence: [...room.presence.values()].map(({ tokenId: _t, ...m }) => m),
      activityItem,
    };
  }

  setTyping(workspaceId: string, clientId: string, isTyping: boolean): WorkspaceMemberPresence[] {
    const room = this.rooms.get(workspaceId);
    if (!room) return [];
    const member = room.presence.get(clientId);
    if (member) {
      member.isTyping = Boolean(isTyping);
      room.presence.set(clientId, member);
    }
    return [...room.presence.values()].map(({ tokenId: _t, ...m }) => m);
  }

  leavePresence(
    workspaceId: string,
    clientId: string
  ): { presence: WorkspaceMemberPresence[]; activityItem?: WorkspaceActivityItem } {
    const room = this.rooms.get(workspaceId);
    if (!room) return { presence: [] };
    const existing = room.presence.get(clientId);
    room.presence.delete(clientId);

    let activityItem: WorkspaceActivityItem | undefined;
    if (existing) {
      activityItem = this.pushActivity(
        room,
        existing.displayName,
        'member_left',
        `${existing.displayName} left the live session`
      );
    }
    return {
      presence: [...room.presence.values()].map(({ tokenId: _t, ...m }) => m),
      activityItem,
    };
  }
}
