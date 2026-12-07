import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CollaborativeExpenseEntry,
  SharedWorkspaceSnapshot,
  TransactionType,
  WorkspaceActivityItem,
  WorkspaceMemberPresence,
  WorkspaceRole,
  WorkspaceTokenSummary,
} from '../domain/types';
import {
  applyCollaborativeEntryIdempotent,
  removeCollaborativeEntryIdempotent,
} from '../domain/sharedWorkspace';

export type WorkspaceConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'revoked'
  | 'error';

export interface WorkspaceSocketCallbacks {
  onEntryCreated?: (entry: CollaborativeExpenseEntry) => void;
  onEntryDeleted?: (entryId: string) => void;
  onRevoked?: (reason: string) => void;
}

export interface SendWorkspaceEntryPayload {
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

function createClientSessionId(): string {
  return `cli_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function useSharedWorkspaceSocket(params: {
  token: string | null;
  displayName: string;
  initialWorkspace?: SharedWorkspaceSnapshot | null;
  callbacks?: WorkspaceSocketCallbacks;
}) {
  const { token, displayName, initialWorkspace = null, callbacks } = params;

  const [workspace, setWorkspace] = useState<SharedWorkspaceSnapshot | null>(initialWorkspace);
  const [role, setRole] = useState<WorkspaceRole | null>(null);
  const [connectionState, setConnectionState] =
    useState<WorkspaceConnectionState>('disconnected');
  const [socketError, setSocketError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const clientIdRef = useRef<string>(createClientSessionId());
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const callbacksRef = useRef<WorkspaceSocketCallbacks | undefined>(callbacks);
  const typingTimerRef = useRef<number | null>(null);
  const intentionallyClosedRef = useRef<boolean>(false);

  useEffect(() => {
    callbacksRef.current = callbacks;
  }, [callbacks]);

  useEffect(() => {
    if (initialWorkspace) {
      setWorkspace(initialWorkspace);
    }
  }, [initialWorkspace?.id]);

  const clearTimers = () => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!token || !token.trim()) {
      intentionallyClosedRef.current = true;
      clearTimers();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setConnectionState('disconnected');
      return;
    }

    intentionallyClosedRef.current = false;
    reconnectAttemptRef.current = 0;

    const connect = () => {
      if (intentionallyClosedRef.current) return;
      clearTimers();
      setConnectionState(reconnectAttemptRef.current === 0 ? 'connecting' : 'reconnecting');
      setSocketError(null);

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/workspaces`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectAttemptRef.current = 0;
        ws.send(
          JSON.stringify({
            type: 'workspace:join',
            token,
            displayName: displayName.trim() || 'Collaborator',
            clientId: clientIdRef.current,
          })
        );
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const msgType = typeof msg.type === 'string' ? msg.type : '';

        if (msgType === 'workspace:init') {
          const snap = msg.workspace as SharedWorkspaceSnapshot;
          const assignedRole = msg.role as WorkspaceRole;
          setWorkspace(snap);
          setRole(assignedRole);
          setConnectionState('connected');
          setSocketError(null);
          return;
        }

        if (msgType === 'presence:updated') {
          const nextPresence = Array.isArray(msg.presence)
            ? (msg.presence as WorkspaceMemberPresence[])
            : [];
          const activityItem = msg.activityItem as WorkspaceActivityItem | undefined;
          setWorkspace((prev) =>
            prev
              ? {
                  ...prev,
                  presence: nextPresence,
                  activity: activityItem
                    ? [activityItem, ...prev.activity.filter((a) => a.id !== activityItem.id)].slice(
                        0,
                        40
                      )
                    : prev.activity,
                }
              : prev
          );
          return;
        }

        if (msgType === 'entry:created') {
          const entry = msg.entry as CollaborativeExpenseEntry;
          const activityItem = msg.activityItem as WorkspaceActivityItem | undefined;
          setWorkspace((prev) => {
            if (!prev) return prev;
            const res = applyCollaborativeEntryIdempotent(prev.entries, entry);
            return {
              ...prev,
              entries: res.entries,
              activity: activityItem
                ? [activityItem, ...prev.activity.filter((a) => a.id !== activityItem.id)].slice(
                    0,
                    40
                  )
                : prev.activity,
            };
          });
          callbacksRef.current?.onEntryCreated?.(entry);
          return;
        }

        if (msgType === 'entry:deleted') {
          const entryId = typeof msg.entryId === 'string' ? msg.entryId : '';
          const activityItem = msg.activityItem as WorkspaceActivityItem | undefined;
          if (!entryId) return;
          setWorkspace((prev) => {
            if (!prev) return prev;
            const res = removeCollaborativeEntryIdempotent(prev.entries, entryId);
            return {
              ...prev,
              entries: res.entries,
              activity: activityItem
                ? [activityItem, ...prev.activity.filter((a) => a.id !== activityItem.id)].slice(
                    0,
                    40
                  )
                : prev.activity,
            };
          });
          callbacksRef.current?.onEntryDeleted?.(entryId);
          return;
        }

        if (msgType === 'tokens:updated') {
          const tokens = Array.isArray(msg.tokens)
            ? (msg.tokens as WorkspaceTokenSummary[])
            : [];
          const activityItem = msg.activityItem as WorkspaceActivityItem | undefined;
          setWorkspace((prev) =>
            prev
              ? {
                  ...prev,
                  tokens,
                  activity: activityItem
                    ? [activityItem, ...prev.activity.filter((a) => a.id !== activityItem.id)].slice(
                        0,
                        40
                      )
                    : prev.activity,
                }
              : prev
          );
          return;
        }

        if (msgType === 'workspace:revoked') {
          const reason =
            typeof msg.error === 'string'
              ? msg.error
              : 'Your access token was revoked by the workspace owner.';
          intentionallyClosedRef.current = true;
          setConnectionState('revoked');
          setSocketError(reason);
          callbacksRef.current?.onRevoked?.(reason);
          return;
        }

        if (msgType === 'error') {
          const errMsg = typeof msg.error === 'string' ? msg.error : 'Workspace sync error.';
          setSocketError(errMsg);
          if (msg.code === 'UNAUTHORIZED') {
            intentionallyClosedRef.current = true;
            setConnectionState('revoked');
          }
        }
      };

      ws.onclose = (ev) => {
        wsRef.current = null;
        if (intentionallyClosedRef.current || ev.code === 4001 || ev.code === 4003) {
          if (ev.code === 4001 || ev.code === 4003) {
            setConnectionState('revoked');
          }
          return;
        }
        const delayMs = Math.min(8000, 1000 * Math.pow(2, reconnectAttemptRef.current));
        reconnectAttemptRef.current += 1;
        setConnectionState('reconnecting');
        reconnectTimerRef.current = window.setTimeout(connect, delayMs);
      };

      ws.onerror = () => {
        setSocketError('Real-time connection interrupted. Reconnecting…');
      };
    };

    connect();

    return () => {
      intentionallyClosedRef.current = true;
      clearTimers();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [token, displayName]);

  const sendEntryCreate = useCallback(
    async (entry: SendWorkspaceEntryPayload): Promise<{ ok: boolean; error?: string }> => {
      if (!workspace || !token) {
        return { ok: false, error: 'Not connected to a shared workspace.' };
      }

      // Send over live WebSocket when open; fall back cleanly to REST endpoint which also broadcasts to all WS clients
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        const clientGeneratedId =
          entry.id ??
          `collab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        ws.send(
          JSON.stringify({
            type: 'entry:create',
            entry: {
              ...entry,
              id: clientGeneratedId,
            },
          })
        );
        return { ok: true };
      }

      try {
        const res = await fetch(`/api/workspaces/${encodeURIComponent(workspace.id)}/entries`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            ...entry,
            loggedBy: displayName.trim() || 'Collaborator',
          }),
        });
        const data = (await res.json()) as {
          entry?: CollaborativeExpenseEntry;
          activityItem?: WorkspaceActivityItem;
          error?: string;
        };
        if (!res.ok || !data.entry) {
          return { ok: false, error: data.error ?? 'Failed to log collaborative entry.' };
        }
        setWorkspace((prev) => {
          if (!prev) return prev;
          const merged = applyCollaborativeEntryIdempotent(prev.entries, data.entry!);
          return {
            ...prev,
            entries: merged.entries,
            activity: data.activityItem
              ? [
                  data.activityItem,
                  ...prev.activity.filter((a) => a.id !== data.activityItem!.id),
                ].slice(0, 40)
              : prev.activity,
          };
        });
        callbacksRef.current?.onEntryCreated?.(data.entry);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to reach workspace server.' };
      }
    },
    [workspace, token, displayName]
  );

  const sendEntryDelete = useCallback(
    async (entryId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!workspace || !token) return { ok: false, error: 'Not connected.' };
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'entry:delete', entryId }));
        return { ok: true };
      }

      try {
        const res = await fetch(
          `/api/workspaces/${encodeURIComponent(workspace.id)}/entries/${encodeURIComponent(entryId)}`,
          {
            method: 'DELETE',
            headers: {
              Authorization: `Bearer ${token}`,
              'X-Workspace-Actor': displayName.trim() || 'Member',
            },
          }
        );
        if (!res.ok) {
          const data = (await res.json()) as { error?: string };
          return { ok: false, error: data.error ?? 'Unable to remove entry.' };
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to reach workspace server.' };
      }
    },
    [workspace, token, displayName]
  );

  const notifyTyping = useCallback((isTyping: boolean) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'presence:typing', isTyping }));
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
    }
    if (isTyping) {
      typingTimerRef.current = window.setTimeout(() => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'presence:typing', isTyping: false }));
        }
      }, 2500);
    }
  }, []);

  return {
    workspace,
    setWorkspace,
    role,
    connectionState,
    socketError,
    sendEntryCreate,
    sendEntryDelete,
    notifyTyping,
  };
}
