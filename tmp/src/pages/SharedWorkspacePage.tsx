import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  Copy,
  KeyRound,
  Link2,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  CollaborativeExpenseEntry,
  SharedWorkspaceSnapshot,
  Transaction,
  TransactionType,
  WorkspaceRole,
  WorkspaceTokenSummary,
} from '../domain/types';
import { formatMoney } from '../domain/financeEngine';
import { evaluateMathExpression } from '../domain/mathExpression';
import {
  buildMissingLedgerTransactionsFromWorkspace,
  canRoleMutateWorkspaceEntries,
  computeWorkspaceCycleTotals,
  extractKnownVendors,
} from '../domain/sharedWorkspace';
import { useBudgetStore } from '../store/useBudgetStore';
import { useSharedWorkspaceSocket } from '../hooks/useSharedWorkspaceSocket';
import { AiCategoryAssistant } from '../components/ledger/AiCategoryAssistant';

interface NewlyMintedTokenBanner {
  label: string;
  role: Exclude<WorkspaceRole, 'owner'>;
  rawToken: string;
  inviteUrl: string;
}

function buildShareInviteUrl(rawToken: string): string {
  if (typeof window === 'undefined') return `/workspace?token=${encodeURIComponent(rawToken)}`;
  return `${window.location.origin}/workspace?token=${encodeURIComponent(rawToken)}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function SharedWorkspacePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    db,
    categoryLearningRules,
    syncCollaborativeTransaction,
    deleteTransaction,
  } = useBudgetStore();

  const activeBudget = db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];

  // Active session token kept strictly in React memory (never written to localStorage)
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [activeDisplayName, setActiveDisplayName] = useState<string>('Workspace Owner');
  const [seedSnapshot, setSeedSnapshot] = useState<SharedWorkspaceSnapshot | null>(null);
  const [mintedBanner, setMintedBanner] = useState<NewlyMintedTokenBanner | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [syncToLocalLedger, setSyncToLocalLedger] = useState(true);

  // Create Shared Workspace form state
  const [selectedBudgetId, setSelectedBudgetId] = useState<string>(activeBudget?.id ?? '');
  const [workspaceTitle, setWorkspaceTitle] = useState<string>(
    activeBudget ? `${activeBudget.name} Shared` : 'Shared Budget Cycle'
  );
  const [ownerNameInput, setOwnerNameInput] = useState<string>('Workspace Owner');
  const [defaultInviteRole, setDefaultInviteRole] = useState<'editor' | 'viewer'>('editor');
  const [defaultExpiresDays, setDefaultExpiresDays] = useState<string>('30');
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Join via Access Token form state
  const urlTokenParam = searchParams.get('token') ?? '';
  const [joinTokenInput, setJoinTokenInput] = useState<string>(urlTokenParam);
  const [joinDisplayName, setJoinDisplayName] = useState<string>('');
  const [joinLoading, setJoinLoading] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Owner mint new token form state
  const [newTokenLabel, setNewTokenLabel] = useState('');
  const [newTokenRole, setNewTokenRole] = useState<'editor' | 'viewer'>('editor');
  const [newTokenExpiry, setNewTokenExpiry] = useState<string>('30');
  const [tokenActionLoading, setTokenActionLoading] = useState(false);

  // Collaborative Expense Entry form state
  const [entryType, setEntryType] = useState<TransactionType>('expense');
  const [entryVendor, setEntryVendor] = useState('');
  const [entryDesc, setEntryDesc] = useState('');
  const [entryAmountExpr, setEntryAmountExpr] = useState('');
  const [entryDate, setEntryDate] = useState(
    activeBudget
      ? `${activeBudget.year}-${String(activeBudget.month).padStart(2, '0')}-23`
      : '2026-11-23'
  );
  const [entryCategoryId, setEntryCategoryId] = useState('');
  const [entryCategoryManuallySet, setEntryCategoryManuallySet] = useState(false);
  const [entryNotes, setEntryNotes] = useState('');
  const [entryError, setEntryError] = useState<string | null>(null);
  const [entrySubmitting, setEntrySubmitting] = useState(false);

  useEffect(() => {
    if (urlTokenParam && !joinTokenInput) {
      setJoinTokenInput(urlTokenParam);
    }
  }, [urlTokenParam, joinTokenInput]);

  useEffect(() => {
    const chosen = db.budgets.find((b) => b.id === selectedBudgetId);
    if (chosen) {
      setWorkspaceTitle(`${chosen.name} Shared`);
    }
  }, [selectedBudgetId, db.budgets]);

  const handleRemoteEntryCreated = useCallback(
    (entry: CollaborativeExpenseEntry) => {
      if (!syncToLocalLedger) return;
      const targetBudgetExists = db.budgets.some((b) => b.id === entry.budgetId);
      if (!targetBudgetExists) return;
      syncCollaborativeTransaction({
        id: entry.id,
        budgetId: entry.budgetId,
        accountId: entry.accountId || db.accounts[0]?.id || 'acc_main',
        categoryId: entry.categoryId,
        type: entry.type,
        status: 'actual',
        vendor: entry.vendor || undefined,
        description: entry.description,
        amount: entry.amount,
        date: entry.date,
        notes: [entry.notes || '', `Logged by ${entry.loggedBy} in Shared Workspace`]
          .filter(Boolean)
          .join(' · '),
        tagIds: [],
        reconciled: false,
        loggedBy: entry.loggedBy,
        workspaceId: entry.workspaceId,
      });
    },
    [syncToLocalLedger, db.budgets, db.accounts, syncCollaborativeTransaction]
  );

  const handleRemoteEntryDeleted = useCallback(
    (entryId: string) => {
      if (!syncToLocalLedger) return;
      const localMatch = db.transactions.find((t) => t.id === entryId && t.workspaceId);
      if (localMatch) {
        deleteTransaction(entryId);
      }
    },
    [syncToLocalLedger, db.transactions, deleteTransaction]
  );

  const {
    workspace,
    role,
    connectionState,
    socketError,
    sendEntryCreate,
    sendEntryDelete,
    notifyTyping,
  } = useSharedWorkspaceSocket({
    token: activeToken,
    displayName: activeDisplayName,
    initialWorkspace: seedSnapshot,
    callbacks: {
      onEntryCreated: handleRemoteEntryCreated,
      onEntryDeleted: handleRemoteEntryDeleted,
      onRevoked: (reason) => {
        setStatusNotice(reason);
      },
    },
  });

  // Sync any collaborative entries from initial room snapshot when owner connects
  useEffect(() => {
    if (!workspace || role !== 'owner' || !syncToLocalLedger) return;
    if (!db.budgets.some((b) => b.id === workspace.budgetId)) return;
    const missing = buildMissingLedgerTransactionsFromWorkspace({
      localTransactions: db.transactions,
      workspace,
      fallbackAccountId: db.accounts[0]?.id ?? 'acc_main',
    });
    for (const tx of missing) {
      syncCollaborativeTransaction(tx);
    }
  }, [
    workspace,
    role,
    syncToLocalLedger,
    db.budgets,
    db.transactions,
    db.accounts,
    syncCollaborativeTransaction,
  ]);

  // Keep default entryCategoryId valid whenever workspace or entryType changes
  useEffect(() => {
    if (!workspace) return;
    const matchingCats = workspace.categories.filter((c) => c.type === entryType);
    if (matchingCats.length > 0 && !matchingCats.some((c) => c.id === entryCategoryId)) {
      setEntryCategoryId(matchingCats[0].id);
      setEntryCategoryManuallySet(false);
    }
  }, [workspace, entryType, entryCategoryId]);

  const workspaceAsTransactions = useMemo<Transaction[]>(() => {
    if (!workspace) return db.transactions;
    const mapped: Transaction[] = workspace.entries.map((e) => ({
      id: e.id,
      budgetId: e.budgetId,
      accountId: e.accountId,
      categoryId: e.categoryId,
      type: e.type,
      status: 'actual',
      vendor: e.vendor || undefined,
      description: e.description,
      amount: e.amount,
      date: e.date,
      notes: e.notes,
      tagIds: [],
      loggedBy: e.loggedBy,
      workspaceId: e.workspaceId,
    }));
    // Combine workspace history + local owner history when owner is connected
    if (role === 'owner') {
      const seen = new Set(mapped.map((m) => m.id));
      for (const tx of db.transactions) {
        if (!seen.has(tx.id)) mapped.push(tx);
      }
    }
    return mapped;
  }, [workspace, role, db.transactions]);

  const knownVendors = useMemo(
    () => extractKnownVendors(workspaceAsTransactions, categoryLearningRules),
    [workspaceAsTransactions, categoryLearningRules]
  );

  const cycleMetrics = useMemo(
    () => (workspace ? computeWorkspaceCycleTotals(workspace) : null),
    [workspace]
  );

  const mathEval = useMemo(() => evaluateMathExpression(entryAmountExpr), [entryAmountExpr]);

  const copyToClipboard = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      setStatusNotice('Copy manually from the highlighted field.');
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetBudget = db.budgets.find((b) => b.id === selectedBudgetId) ?? activeBudget;
    if (!targetBudget) {
      setCreateError('Create a budget period in Ledger before sharing.');
      return;
    }

    setCreateLoading(true);
    setCreateError(null);

    try {
      const cycleTransactions = db.transactions
        .filter((tx) => tx.budgetId === targetBudget.id && tx.status === 'actual')
        .map((tx) => ({
          id: tx.id,
          type: tx.type,
          vendor: tx.vendor,
          description: tx.description,
          amount: tx.amount,
          date: tx.date,
          categoryId: tx.categoryId,
          accountId: tx.accountId,
          notes: tx.notes,
        }));

      const expiresNum = defaultExpiresDays === 'never' ? null : Number(defaultExpiresDays);

      const res = await fetch('/api/workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: workspaceTitle.trim() || `${targetBudget.name} Shared Cycle`,
          budgetId: targetBudget.id,
          budgetName: targetBudget.name,
          year: targetBudget.year,
          month: targetBudget.month,
          currency: targetBudget.currency,
          plannedIncome: targetBudget.plannedIncome,
          plannedExpense: targetBudget.plannedExpense,
          ownerName: ownerNameInput.trim() || 'Workspace Owner',
          defaultInviteLabel: 'Team Collaborator Invite',
          defaultInviteRole,
          defaultInviteExpiresDays: Number.isFinite(expiresNum) ? expiresNum : null,
          categories: db.categories,
          accounts: db.accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency })),
          seedEntries: cycleTransactions,
        }),
      });

      const payload = (await res.json()) as {
        workspace?: SharedWorkspaceSnapshot;
        ownerToken?: string;
        initialInviteToken?: string;
        initialInviteSummary?: WorkspaceTokenSummary;
        error?: string;
      };

      if (!res.ok || !payload.workspace || !payload.ownerToken || !payload.initialInviteToken) {
        setCreateError(payload.error ?? 'Unable to create shared workspace.');
        return;
      }

      setSeedSnapshot(payload.workspace);
      setActiveDisplayName(ownerNameInput.trim() || 'Workspace Owner');
      setActiveToken(payload.ownerToken);
      setMintedBanner({
        label: payload.initialInviteSummary?.label ?? 'Team Collaborator Invite',
        role: payload.initialInviteSummary?.role ?? defaultInviteRole,
        rawToken: payload.initialInviteToken,
        inviteUrl: buildShareInviteUrl(payload.initialInviteToken),
      });
      setEntryDate(
        `${targetBudget.year}-${String(targetBudget.month).padStart(2, '0')}-23`
      );
      setStatusNotice(
        `Shared workspace opened for ${targetBudget.name}. Share the unique access token below to invite collaborators.`
      );
    } catch {
      setCreateError('Unable to reach workspace server.');
    } finally {
      setCreateLoading(false);
    }
  };

  const handleJoinWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedToken = joinTokenInput.trim();
    const cleanedName = joinDisplayName.trim();
    if (cleanedToken.length < 10) {
      setJoinError('Paste a valid workspace access token.');
      return;
    }
    if (cleanedName.length < 2) {
      setJoinError('Enter your display name (at least 2 characters) so teammates recognize your entries.');
      return;
    }

    setJoinLoading(true);
    setJoinError(null);

    try {
      const res = await fetch('/api/workspaces/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: cleanedToken,
          displayName: cleanedName,
        }),
      });
      const payload = (await res.json()) as {
        workspace?: SharedWorkspaceSnapshot;
        role?: WorkspaceRole;
        error?: string;
      };

      if (!res.ok || !payload.workspace) {
        setJoinError(payload.error ?? 'Invalid or expired access token.');
        return;
      }

      setSeedSnapshot(payload.workspace);
      setActiveDisplayName(cleanedName);
      setActiveToken(cleanedToken);
      setMintedBanner(null);
      setEntryDate(
        `${payload.workspace.year}-${String(payload.workspace.month).padStart(2, '0')}-23`
      );
      // Clear token from URL address bar after joining for cleaner hygiene
      if (searchParams.has('token')) {
        searchParams.delete('token');
        setSearchParams(searchParams, { replace: true });
      }
      setStatusNotice(`Connected to "${payload.workspace.title}" as ${cleanedName}.`);
    } catch {
      setJoinError('Unable to connect to workspace server.');
    } finally {
      setJoinLoading(false);
    }
  };

  const handleMintAdditionalToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !activeToken || role !== 'owner') return;
    setTokenActionLoading(true);
    try {
      const expiresNum = newTokenExpiry === 'never' ? null : Number(newTokenExpiry);
      const res = await fetch(`/api/workspaces/${encodeURIComponent(workspace.id)}/tokens`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`,
        },
        body: JSON.stringify({
          label: newTokenLabel.trim() || `${newTokenRole === 'editor' ? 'Editor' : 'Viewer'} Invite`,
          role: newTokenRole,
          expiresInDays: Number.isFinite(expiresNum) ? expiresNum : null,
        }),
      });
      const data = (await res.json()) as {
        tokenSummary?: WorkspaceTokenSummary;
        rawToken?: string;
        error?: string;
      };
      if (!res.ok || !data.rawToken || !data.tokenSummary) {
        setStatusNotice(data.error ?? 'Unable to generate access token.');
        return;
      }
      setMintedBanner({
        label: data.tokenSummary.label,
        role: data.tokenSummary.role,
        rawToken: data.rawToken,
        inviteUrl: buildShareInviteUrl(data.rawToken),
      });
      setNewTokenLabel('');
      setStatusNotice(`Minted new ${data.tokenSummary.role} access token "${data.tokenSummary.label}".`);
    } finally {
      setTokenActionLoading(false);
    }
  };

  const handleRevokeToken = async (tokenId: string, label: string) => {
    if (!workspace || !activeToken || role !== 'owner') return;
    const res = await fetch(
      `/api/workspaces/${encodeURIComponent(workspace.id)}/tokens/${encodeURIComponent(tokenId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${activeToken}` },
      }
    );
    if (res.ok) {
      setStatusNotice(`Revoked access token "${label}". Active collaborators using it have been disconnected.`);
    }
  };

  const handleSubmitCollaborativeEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    const vendorClean = entryVendor.trim();
    const descClean = entryDesc.trim() || vendorClean;
    if (descClean.length < 2) {
      setEntryError('Enter a vendor name or description.');
      return;
    }
    if (!mathEval.valid || mathEval.value === null || mathEval.value <= 0) {
      setEntryError(mathEval.error ?? 'Enter a valid positive amount.');
      return;
    }

    setEntrySubmitting(true);
    setEntryError(null);
    notifyTyping(false);

    const res = await sendEntryCreate({
      type: entryType,
      vendor: vendorClean,
      description: descClean,
      amount: mathEval.value,
      date: entryDate,
      categoryId: entryCategoryId,
      accountId: workspace.accounts[0]?.id,
      notes: entryNotes.trim() || undefined,
    });

    setEntrySubmitting(false);

    if (!res.ok) {
      setEntryError(res.error ?? 'Failed to log entry.');
      return;
    }

    setEntryVendor('');
    setEntryDesc('');
    setEntryAmountExpr('');
    setEntryNotes('');
    setEntryCategoryManuallySet(false);
  };

  const handleLeaveSession = () => {
    setActiveToken(null);
    setSeedSnapshot(null);
    setMintedBanner(null);
    setStatusNotice(null);
  };

  const canMutate = role ? canRoleMutateWorkspaceEntries(role) : false;
  const typingMembers = (workspace?.presence ?? []).filter(
    (m) => m.isTyping && m.displayName !== activeDisplayName
  );

  return (
    <div className="space-y-6" data-testid="shared-workspace-page">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--md-outline-variant)] pb-5">
        <div>
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Real-Time Collaboration · Unique Access Tokens · Live WebSocket Sync
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            Shared Workspace
          </h1>
        </div>

        {workspace && activeToken && (
          <div className="flex flex-wrap items-center gap-3">
            <span
              data-testid="ws-connection-status"
              className={`text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                connectionState === 'connected'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : connectionState === 'revoked' || connectionState === 'error'
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {connectionState === 'connected' ? (
                <Wifi className="w-3.5 h-3.5" />
              ) : (
                <WifiOff className="w-3.5 h-3.5" />
              )}
              {connectionState === 'connected'
                ? `Live · ${workspace.presence.length} online`
                : connectionState === 'reconnecting'
                ? 'Reconnecting…'
                : connectionState === 'revoked'
                ? 'Access Revoked'
                : 'Connecting…'}
            </span>
            <button
              type="button"
              onClick={handleLeaveSession}
              className="m3-btn-outlined px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Leave Workspace
            </button>
          </div>
        )}
      </div>

      {statusNotice && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-3"
        >
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-xs underline whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {socketError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-800 dark:text-rose-300"
        >
          {socketError}
        </div>
      )}

      {/* Lobby View: Create or Join */}
      {!workspace || !activeToken ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Card 1: Create Shared Workspace for a Budget Cycle */}
          <section
            aria-label="Share a budget cycle"
            data-testid="create-workspace-card"
            className="m3-card p-6 sm:p-7 space-y-5"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[var(--md-primary)]" />
                <h2 className="font-display text-lg font-extrabold tracking-tight">
                  Share a Budget Cycle
                </h2>
              </div>
              <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                Open a live collaborative room for any budget period and generate a unique access
                token so partners, teammates, or household members can log expenses together in real
                time.
              </p>
            </div>

            <form onSubmit={handleCreateWorkspace} className="space-y-4">
              <div>
                <label htmlFor="ws-budget-select" className="block text-xs font-semibold mb-1">
                  Budget Cycle to Share
                </label>
                <select
                  id="ws-budget-select"
                  value={selectedBudgetId}
                  onChange={(e) => setSelectedBudgetId(e.target.value)}
                  className="m3-input w-full px-3.5 py-2 text-sm"
                >
                  {[...db.budgets]
                    .sort((a, b) => b.year - a.year || b.month - a.month)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.currency} · Plan {formatMoney(b.plannedExpense, b.currency)})
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ws-title-input" className="block text-xs font-semibold mb-1">
                    Workspace Title
                  </label>
                  <input
                    id="ws-title-input"
                    type="text"
                    value={workspaceTitle}
                    onChange={(e) => setWorkspaceTitle(e.target.value)}
                    placeholder="e.g. November 2026 Household"
                    className="m3-input w-full px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="ws-owner-name" className="block text-xs font-semibold mb-1">
                    Your Display Name
                  </label>
                  <input
                    id="ws-owner-name"
                    type="text"
                    value={ownerNameInput}
                    onChange={(e) => setOwnerNameInput(e.target.value)}
                    placeholder="e.g. Jordan Taylor"
                    className="m3-input w-full px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ws-default-role" className="block text-xs font-semibold mb-1">
                    Initial Invite Permission
                  </label>
                  <select
                    id="ws-default-role"
                    value={defaultInviteRole}
                    onChange={(e) => setDefaultInviteRole(e.target.value as 'editor' | 'viewer')}
                    className="m3-input w-full px-3.5 py-2 text-sm"
                  >
                    <option value="editor">Editor (Log & remove)</option>
                    <option value="viewer">Viewer (Read-only)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ws-default-expiry" className="block text-xs font-semibold mb-1">
                    Token Expiration
                  </label>
                  <select
                    id="ws-default-expiry"
                    value={defaultExpiresDays}
                    onChange={(e) => setDefaultExpiresDays(e.target.value)}
                    className="m3-input w-full px-3.5 py-2 text-sm"
                  >
                    <option value="7">7 Days</option>
                    <option value="30">30 Days</option>
                    <option value="never">No Expiry (Revoke Manually)</option>
                  </select>
                </div>
              </div>

              {createError && (
                <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                  {createError}
                </p>
              )}

              <button
                type="submit"
                disabled={createLoading}
                className="m3-btn-filled w-full py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <KeyRound className="w-4 h-4" />
                {createLoading ? 'Creating Workspace…' : 'Create Shared Workspace & Invite Token'}
              </button>
            </form>
          </section>

          {/* Card 2: Join an Existing Shared Workspace */}
          <section
            aria-label="Join workspace via access token"
            data-testid="join-workspace-card"
            className="m3-card p-6 sm:p-7 space-y-5"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[var(--md-primary)]" />
                <h2 className="font-display text-lg font-extrabold tracking-tight">
                  Join with Access Token
                </h2>
              </div>
              <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                Received a unique workspace token or invite link? Enter your name and token to join
                the shared budget cycle with live WebSocket synchronization.
              </p>
            </div>

            <form onSubmit={handleJoinWorkspace} className="space-y-4">
              <div>
                <label htmlFor="ws-join-name" className="block text-xs font-semibold mb-1">
                  Your Display Name
                </label>
                <input
                  id="ws-join-name"
                  type="text"
                  value={joinDisplayName}
                  onChange={(e) => setJoinDisplayName(e.target.value)}
                  placeholder="e.g. Alex Rivera"
                  className="m3-input w-full px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="ws-join-token" className="block text-xs font-semibold mb-1">
                  Unique Access Token
                </label>
                <input
                  id="ws-join-token"
                  type="text"
                  value={joinTokenInput}
                  onChange={(e) => setJoinTokenInput(e.target.value)}
                  placeholder="ws_..."
                  autoComplete="off"
                  className="m3-input w-full px-3.5 py-2 text-sm font-mono"
                />
              </div>

              {joinError && (
                <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                  {joinError}
                </p>
              )}

              <button
                type="submit"
                disabled={joinLoading}
                className="m3-btn-tonal w-full py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Link2 className="w-4 h-4" />
                {joinLoading ? 'Authenticating Token…' : 'Join Shared Budget Cycle'}
              </button>
            </form>
          </section>
        </div>
      ) : (
        /* Active Collaborative Workspace Room */
        <div className="space-y-6" data-testid="active-workspace-room">
          {/* Newly Minted Token Banner (shown once to owner upon creation) */}
          {mintedBanner && role === 'owner' && (
            <section
              aria-label="Generated workspace invite token"
              data-testid="minted-token-banner"
              className="m3-card p-5 sm:p-6 border-[var(--md-primary)] bg-[var(--md-surface-container-low)] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[var(--md-primary)]">
                    Unique Access Token Ready · {mintedBanner.label} ({mintedBanner.role})
                  </p>
                  <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                    Copy this token or invite link now. For security, raw tokens are hashed on the
                    server and cannot be viewed again once dismissed.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMintedBanner(null)}
                  className="text-xs font-semibold text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] whitespace-nowrap"
                >
                  Hide Token
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="flex items-center gap-2 rounded-xl border border-[var(--md-outline-variant)] bg-[var(--md-surface)] px-3 py-2">
                  <code
                    data-testid="raw-invite-token"
                    className="text-xs font-mono truncate flex-1 select-all"
                  >
                    {mintedBanner.rawToken}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(mintedBanner.rawToken, 'token')}
                    className="m3-btn-tonal px-3 py-1 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    {copiedKey === 'token' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedKey === 'token' ? 'Copied' : 'Copy Token'}
                  </button>
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-[var(--md-outline-variant)] bg-[var(--md-surface)] px-3 py-2">
                  <code className="text-xs font-mono truncate flex-1 select-all">
                    {mintedBanner.inviteUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(mintedBanner.inviteUrl, 'link')}
                    className="m3-btn-filled px-3 py-1 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    {copiedKey === 'link' ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
                    {copiedKey === 'link' ? 'Copied Link' : 'Copy Invite Link'}
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Room Identity & Live Presence Strip */}
          <section className="m3-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                  {workspace.budgetName} · {workspace.currency} · Signed in as{' '}
                  <strong className="text-[var(--md-on-surface)]">{activeDisplayName}</strong> (
                  {role})
                </p>
                <h2 className="font-display text-xl font-extrabold tracking-tight mt-0.5">
                  {workspace.title}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {role === 'owner' && (
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--md-on-surface-variant)] cursor-pointer select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={syncToLocalLedger}
                      onChange={(e) => setSyncToLocalLedger(e.target.checked)}
                      className="w-3.5 h-3.5 accent-[var(--md-primary)]"
                    />
                    Auto-sync to Local Ledger
                  </label>
                )}

                <div
                  data-testid="workspace-presence-list"
                  className="flex flex-wrap items-center gap-2"
                >
                  {workspace.presence.map((member) => (
                    <div
                      key={member.clientId}
                      className="inline-flex items-center gap-2 pr-2.5 pl-1 py-1 rounded-full border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] text-xs"
                    >
                      <span
                        className="w-6 h-6 rounded-full text-[10px] font-bold text-white inline-flex items-center justify-center shrink-0"
                        style={{ backgroundColor: member.color }}
                        aria-hidden="true"
                      >
                        {getInitials(member.displayName)}
                      </span>
                      <span className="font-semibold whitespace-nowrap">{member.displayName}</span>
                      <span className="text-[11px] text-[var(--md-on-surface-variant)] capitalize">
                        {member.role}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {typingMembers.length > 0 && (
              <p className="text-xs font-medium text-[var(--md-primary)]">
                {typingMembers.map((m) => m.displayName).join(', ')} logging a transaction…
              </p>
            )}

            {/* Live Cycle KPI Strip */}
            {cycleMetrics && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[var(--md-outline-variant)]">
                <div className="rounded-2xl bg-[var(--md-surface-container-low)] p-3.5">
                  <p className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                    Cycle Expense Plan
                  </p>
                  <p className="font-mono tabular-nums text-lg font-extrabold mt-0.5">
                    {formatMoney(workspace.plannedExpense, workspace.currency)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--md-surface-container-low)] p-3.5">
                  <p className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                    Total Cycle Spend
                  </p>
                  <p className="font-mono tabular-nums text-lg font-extrabold text-rose-700 dark:text-rose-400 mt-0.5">
                    {formatMoney(cycleMetrics.actualExpense, workspace.currency)}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                    {cycleMetrics.expenseUtilizationPct.toFixed(1)}% of plan
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--md-surface-container-low)] p-3.5">
                  <p className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                    Remaining Budget
                  </p>
                  <p
                    className={`font-mono tabular-nums text-lg font-extrabold mt-0.5 ${
                      cycleMetrics.remainingExpenseBudget >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {formatMoney(cycleMetrics.remainingExpenseBudget, workspace.currency)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--md-surface-container-low)] p-3.5">
                  <p className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                    Live Logged Entries
                  </p>
                  <p
                    data-testid="workspace-entry-count"
                    className="font-mono tabular-nums text-lg font-extrabold text-[var(--md-primary)] mt-0.5"
                  >
                    {workspace.entries.length}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                    {cycleMetrics.collaborativeCount} collaborative
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Main 12-Column Collaborative Workspace Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 7 Cols: Collaborative Expense Logger + Live Shared Ledger */}
            <div className="lg:col-span-7 space-y-6">
              {/* Log Collaborative Expense Card */}
              <section
                aria-label="Collaborative expense logger"
                data-testid="collaborative-expense-form-card"
                className="m3-card p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold">
                      Log Collaborative Entry
                    </h3>
                    <p className="text-xs text-[var(--md-on-surface-variant)]">
                      Broadcasts instantly to every member connected to {workspace.budgetName}.
                    </p>
                  </div>
                  {!canMutate && (
                    <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
                      Read-Only Viewer
                    </span>
                  )}
                </div>

                {canMutate ? (
                  <form onSubmit={handleSubmitCollaborativeEntry} className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="collab-type" className="block text-xs font-semibold mb-1">
                          Type
                        </label>
                        <select
                          id="collab-type"
                          value={entryType}
                          onChange={(e) => {
                            setEntryType(e.target.value as TransactionType);
                            setEntryCategoryManuallySet(false);
                          }}
                          className="m3-input w-full px-3 py-2 text-sm"
                        >
                          <option value="expense">Expense</option>
                          <option value="income">Income</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="collab-amount" className="block text-xs font-semibold mb-1">
                          Amount ({workspace.currency})
                        </label>
                        <input
                          id="collab-amount"
                          type="text"
                          value={entryAmountExpr}
                          onChange={(e) => {
                            setEntryAmountExpr(e.target.value);
                            notifyTyping(true);
                          }}
                          placeholder="e.g. 45.00"
                          className="m3-input w-full px-3 py-2 text-sm font-mono tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor="collab-date" className="block text-xs font-semibold mb-1">
                          Date
                        </label>
                        <input
                          id="collab-date"
                          type="date"
                          value={entryDate}
                          onChange={(e) => setEntryDate(e.target.value)}
                          className="m3-input w-full px-3 py-2 text-sm font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="collab-vendor" className="block text-xs font-semibold mb-1">
                          Vendor / Merchant
                        </label>
                        <input
                          id="collab-vendor"
                          type="text"
                          list="workspace-known-vendors"
                          value={entryVendor}
                          onChange={(e) => {
                            setEntryVendor(e.target.value);
                            notifyTyping(true);
                          }}
                          placeholder="e.g. Figma, Whole Foods Market"
                          className="m3-input w-full px-3 py-2 text-sm"
                        />
                        <datalist id="workspace-known-vendors">
                          {knownVendors.map((v) => (
                            <option key={v} value={v} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label htmlFor="collab-desc" className="block text-xs font-semibold mb-1">
                          Description
                        </label>
                        <input
                          id="collab-desc"
                          type="text"
                          value={entryDesc}
                          onChange={(e) => {
                            setEntryDesc(e.target.value);
                            notifyTyping(true);
                          }}
                          placeholder="e.g. Monthly design seat"
                          className="m3-input w-full px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <AiCategoryAssistant
                      vendor={entryVendor}
                      description={entryDesc}
                      amount={mathEval.valid ? mathEval.value : null}
                      currency={workspace.currency}
                      type={entryType}
                      selectedCategoryId={entryCategoryId}
                      hasManualOverride={entryCategoryManuallySet}
                      categories={workspace.categories}
                      transactions={workspaceAsTransactions}
                      learningRules={categoryLearningRules}
                      onApplyCategory={(catId, source) => {
                        setEntryCategoryId(catId);
                        if (source === 'manual') {
                          setEntryCategoryManuallySet(true);
                        }
                      }}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="collab-cat" className="block text-xs font-semibold mb-1">
                          Category
                        </label>
                        <select
                          id="collab-cat"
                          value={entryCategoryId}
                          onChange={(e) => {
                            setEntryCategoryId(e.target.value);
                            setEntryCategoryManuallySet(true);
                          }}
                          className="m3-input w-full px-3 py-2 text-sm"
                        >
                          {workspace.categories
                            .filter((c) => c.type === entryType)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="collab-notes" className="block text-xs font-semibold mb-1">
                          Notes (Optional)
                        </label>
                        <input
                          id="collab-notes"
                          type="text"
                          value={entryNotes}
                          onChange={(e) => setEntryNotes(e.target.value)}
                          placeholder="Shared context or split note"
                          className="m3-input w-full px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    {entryError && (
                      <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                        {entryError}
                      </p>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={entrySubmitting || connectionState === 'revoked'}
                        className="m3-btn-filled px-5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {entrySubmitting ? 'Broadcasting…' : 'Log & Broadcast Entry'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <p className="text-xs text-[var(--md-on-surface-variant)]">
                    You joined with a <strong>Viewer</strong> access token. You can monitor live
                    expenses and budget utilization in real time, while logging new entries requires
                    an <strong>Editor</strong> token from the workspace owner.
                  </p>
                )}
              </section>

              {/* Shared Cycle Entries Table */}
              <section
                aria-label="Shared budget cycle entries"
                data-testid="workspace-entries-table"
                className="m3-card p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold">
                    Live Shared Cycle Entries ({workspace.entries.length})
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                    {workspace.budgetName}
                  </span>
                </div>

                {workspace.entries.length === 0 ? (
                  <p className="text-xs text-[var(--md-on-surface-variant)] py-6 text-center">
                    No entries logged in this shared budget cycle yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)]">
                          <th className="py-2 pr-3 font-semibold">Date</th>
                          <th className="py-2 pr-3 font-semibold">Vendor & Description</th>
                          <th className="py-2 pr-3 font-semibold">Category</th>
                          <th className="py-2 pr-3 font-semibold">Logged By</th>
                          <th className="py-2 text-right font-semibold">Amount</th>
                          {canMutate && <th className="py-2 pl-2 text-right font-semibold">Action</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--md-outline-variant)]">
                        {workspace.entries.map((item) => (
                          <tr key={item.id} className="hover:bg-[var(--md-surface-container-low)]/60">
                            <td className="py-2.5 pr-3 font-mono tabular-nums whitespace-nowrap text-[var(--md-on-surface-variant)]">
                              {item.date}
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="font-semibold text-[var(--md-on-surface)]">
                                {item.vendor ? item.vendor : item.description}
                              </div>
                              {item.vendor && item.description !== item.vendor && (
                                <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                                  {item.description}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap text-[var(--md-on-surface-variant)]">
                              {item.categoryName}
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              <span className="font-medium">{item.loggedBy}</span>
                              {item.source === 'collaborative' && (
                                <span className="text-[11px] text-[var(--md-primary)] ml-1">
                                  · live
                                </span>
                              )}
                            </td>
                            <td
                              className={`py-2.5 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                                item.type === 'income'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-[var(--md-on-surface)]'
                              }`}
                            >
                              {item.type === 'income' ? '+' : '-'}
                              {formatMoney(item.amount, workspace.currency)}
                            </td>
                            {canMutate && (
                              <td className="py-2.5 pl-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => void sendEntryDelete(item.id)}
                                  aria-label={`Remove ${item.vendor || item.description}`}
                                  className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-600 hover:bg-rose-500/10"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>

            {/* Right 5 Cols: Access Tokens (Owner) + Collaborator Breakdown + Live Activity */}
            <div className="lg:col-span-5 space-y-6">
              {role === 'owner' && (
                <section
                  aria-label="Manage workspace access tokens"
                  data-testid="workspace-tokens-card"
                  className="m3-card p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[var(--md-primary)]" />
                    <h3 className="font-display text-base font-bold">
                      Invite Access Tokens
                    </h3>
                  </div>

                  <form onSubmit={handleMintAdditionalToken} className="space-y-3">
                    <div>
                      <label htmlFor="mint-token-label" className="block text-xs font-semibold mb-1">
                        Invite Label
                      </label>
                      <input
                        id="mint-token-label"
                        type="text"
                        value={newTokenLabel}
                        onChange={(e) => setNewTokenLabel(e.target.value)}
                        placeholder="e.g. Co-Founder / Bookkeeper"
                        className="m3-input w-full px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="mint-token-role" className="block text-xs font-semibold mb-1">
                          Role
                        </label>
                        <select
                          id="mint-token-role"
                          value={newTokenRole}
                          onChange={(e) => setNewTokenRole(e.target.value as 'editor' | 'viewer')}
                          className="m3-input w-full px-3 py-2 text-xs"
                        >
                          <option value="editor">Editor</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="mint-token-expiry" className="block text-xs font-semibold mb-1">
                          Expiry
                        </label>
                        <select
                          id="mint-token-expiry"
                          value={newTokenExpiry}
                          onChange={(e) => setNewTokenExpiry(e.target.value)}
                          className="m3-input w-full px-3 py-2 text-xs"
                        >
                          <option value="7">7 Days</option>
                          <option value="30">30 Days</option>
                          <option value="never">No Expiry</option>
                        </select>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={tokenActionLoading}
                      className="m3-btn-tonal w-full py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      {tokenActionLoading ? 'Generating…' : 'Generate New Access Token'}
                    </button>
                  </form>

                  <div className="divide-y divide-[var(--md-outline-variant)] pt-2 border-t border-[var(--md-outline-variant)]">
                    {workspace.tokens.map((tok) => (
                      <div
                        key={tok.id}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold truncate">
                            {tok.label}{' '}
                            <span className="font-normal text-[var(--md-on-surface-variant)] capitalize">
                              · {tok.role}
                            </span>
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                            {tok.tokenPreview} · {tok.usageCount} joins
                            {tok.revoked ? ' · Revoked' : ''}
                          </p>
                        </div>
                        {tok.revoked ? (
                          <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 whitespace-nowrap">
                            Revoked
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleRevokeToken(tok.id, tok.label)}
                            className="m3-btn-outlined px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-400 whitespace-nowrap"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Collaborator Contributions */}
              {cycleMetrics && cycleMetrics.byCollaborator.length > 0 && (
                <section className="m3-card p-5 sm:p-6 space-y-3">
                  <h3 className="font-display text-base font-bold">
                    Cycle Contributions by Member
                  </h3>
                  <ul className="divide-y divide-[var(--md-outline-variant)] text-xs">
                    {cycleMetrics.byCollaborator.map((col) => (
                      <li
                        key={`${col.name}-${col.role}`}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-semibold">{col.name}</p>
                          <p className="text-[11px] text-[var(--md-on-surface-variant)] capitalize">
                            {col.role} · {col.entryCount} {col.entryCount === 1 ? 'entry' : 'entries'}
                          </p>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <p className="font-bold">
                            {formatMoney(col.expenseTotal, workspace.currency)}
                          </p>
                          {col.incomeTotal > 0 && (
                            <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                              +{formatMoney(col.incomeTotal, workspace.currency)}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Real-Time Activity Stream */}
              <section
                aria-label="Live workspace activity stream"
                data-testid="workspace-activity-feed"
                className="m3-card p-5 sm:p-6 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold">Live Activity Feed</h3>
                  <RefreshCw className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)]" />
                </div>
                <ul className="space-y-2.5 text-xs">
                  {workspace.activity.slice(0, 12).map((act) => (
                    <li
                      key={act.id}
                      className="pb-2.5 border-b border-[var(--md-outline-variant)] last:border-b-0 last:pb-0"
                    >
                      <p className="text-[var(--md-on-surface)]">{act.message}</p>
                      <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)] mt-0.5">
                        {act.actor} · {act.timestamp.slice(11, 19)} UTC
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
