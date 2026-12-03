import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { backend } from './backend';
import { config } from './config';
import { createProblemOutbox, type DeliveredProblemChange, type PendingProblemChange } from './problem-outbox';
import { AppError, type NewProblem, type ProcessedImage } from './types';
import { uid } from './uid';

type SyncState = {
  owner: string | null;
  online: boolean | null;
  entries: PendingProblemChange[];
  photoWarning: boolean;
};

export const useProblemSync = create<SyncState>(() => ({
  owner: null, online: null, entries: [], photoWarning: false,
}));

const storageKey = (owner: string) => `@hoodwell/problem-outbox/1/${config.supabaseUrl ?? 'demo'}/${owner}`;
const photoDirectory = (owner: string) => new Directory(Paths.document, 'hoodwell-pending-photos', owner);
const photoFile = (owner: string, id: string) => new File(photoDirectory(owner), `${id}.jpg`);

function removePhotos(owner: string, ids: string[]) {
  for (const id of ids) {
    try {
      const file = photoFile(owner, id);
      if (file.exists) file.delete();
    } catch (error) {
      if (__DEV__) console.warn('[problem-sync] Could not remove a queued photo', error);
    }
  }
}

let onDelivered: ((delivery: DeliveredProblemChange) => void) | undefined;

const outbox = createProblemOutbox({
  async read(owner) {
    const value = await AsyncStorage.getItem(storageKey(owner));
    return value ? JSON.parse(value) as PendingProblemChange[] : [];
  },
  write: (owner, entries) => AsyncStorage.setItem(storageKey(owner), JSON.stringify(entries)),
  canSend(owner) {
    const state = useProblemSync.getState();
    return state.owner === owner && state.online === true;
  },
  async send(owner, { id, change }) {
    const operation = { id, userId: owner };
    if (change.kind === 'status') {
      const problem = await backend.updateProblemStatus(change.problemId, change.status, change.note, operation);
      return { problem, photoFailed: false };
    }

    const problem = await backend.createProblem(change.input, operation);
    let photoFailed = false;
    for (const photoId of change.photoIds) {
      const state = useProblemSync.getState();
      if (state.owner !== owner || !state.online) throw new AppError('network', 'network');
      const file = photoFile(owner, photoId);
      if (!file.exists) {
        photoFailed = true;
        continue;
      }
      try {
        await backend.addProblemPhoto(problem.id, { uri: file.uri }, { id: photoId, userId: owner });
      } catch (error) {
        if (!(error instanceof AppError) || !['validation', 'forbidden', 'not_found'].includes(error.code)) throw error;
        photoFailed = true;
      }
    }
    return { problem, photoFailed };
  },
  changed(owner, entries) {
    if (useProblemSync.getState().owner === owner) useProblemSync.setState({ entries });
  },
  delivered(owner, delivery, foreground) {
    if (useProblemSync.getState().owner !== owner) return;
    if (delivery.photoFailed && !foreground) useProblemSync.setState({ photoWarning: true });
    onDelivered?.(delivery);
  },
  dispose(owner, entry) {
    if (entry.change.kind === 'create') removePhotos(owner, entry.change.photoIds);
  },
});

function ownerOrThrow() {
  const owner = useProblemSync.getState().owner;
  if (!owner) throw new AppError('sessionExpired', 'auth');
  return owner;
}

export async function submitProblem(input: NewProblem, photos: readonly ProcessedImage[]) {
  if (!Number.isFinite(input.lat) || !Number.isFinite(input.lng) || Math.abs(input.lat) > 90 || Math.abs(input.lng) > 180) {
    throw new AppError('invalidInput', 'validation');
  }
  const owner = ownerOrThrow();
  const photoIds: string[] = [];
  try {
    if (photos.length) {
      const directory = photoDirectory(owner);
      directory.create({ intermediates: true, idempotent: true });
      for (const photo of photos) {
        const id = uid();
        photoIds.push(id);
        new File(photo.uri).copySync(photoFile(owner, id));
      }
    }
    return await outbox.submit(owner, { id: uid(), change: { kind: 'create', input, photoIds } });
  } catch (error) {
    removePhotos(owner, photoIds);
    throw error;
  }
}

export function submitProblemStatus(problemId: string, status: 'open' | 'in_review', note: string | null) {
  return outbox.submit(ownerOrThrow(), { id: uid(), change: { kind: 'status', problemId, status, note } });
}

export function discardRejectedProblems() {
  return outbox.discardRejected(ownerOrThrow());
}

export function startProblemSync(
  owner: string,
  events: { delivered: (delivery: DeliveredProblemChange) => void; reconnected: () => void },
) {
  useProblemSync.setState({ owner, online: null, entries: [], photoWarning: false });
  onDelivered = events.delivered;

  const flush = () => {
    void outbox.flush(owner).catch((error) => {
      if (__DEV__) console.warn('[problem-sync] Could not read or save queued changes', error);
    });
  };
  function updateConnectivity(state: NetInfoState) {
    if (useProblemSync.getState().owner !== owner) return;
    const previous = useProblemSync.getState().online;
    const online = state.isConnected === null && state.isInternetReachable === null
      ? null
      : state.isConnected !== false && state.isInternetReachable !== false;
    useProblemSync.setState({ online });
    if (online !== null) onlineManager.setOnline(online);
    if (online && previous !== true) {
      if (previous === false) events.reconnected();
      flush();
    }
  }
  const stopConnectivity = NetInfo.addEventListener(updateConnectivity);
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      void NetInfo.refresh().then((connection) => {
        updateConnectivity(connection);
        if (useProblemSync.getState().online) flush();
      }).catch(() => undefined);
    }
  });
  const retry = setInterval(() => {
    const state = useProblemSync.getState();
    if (AppState.currentState === 'active' && state.online && state.entries.some((entry) => !entry.error)) flush();
  }, 15_000);
  flush();

  return () => {
    stopConnectivity();
    appState.remove();
    clearInterval(retry);
    useProblemSync.setState({ owner: null, online: null, entries: [], photoWarning: false });
    onlineManager.setOnline(true);
    onDelivered = undefined;
  };
}
