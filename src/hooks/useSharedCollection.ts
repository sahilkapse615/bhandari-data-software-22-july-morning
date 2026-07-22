import { useState, useEffect } from 'react';
import { collection, onSnapshot, query, limit, orderBy, QueryConstraint } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

// Global cache to prevent multiple listeners for the same collection
const globalCache: Record<string, {
  data: any[];
  subscribers: Set<Function>;
  unsubscribe: Function | null;
  loaded: boolean;
}> = {};

// Manage visibility globally to pause/resume Firestore listeners
let isVisible = typeof document !== 'undefined' ? document.visibilityState === 'visible' : true;

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    isVisible = document.visibilityState === 'visible';
    Object.keys(globalCache).forEach(collectionName => {
      const cacheRef = globalCache[collectionName];
      if (isVisible) {
        // Resume listening if it was paused
        if (!cacheRef.unsubscribe) {
          startListening(collectionName, cacheRef);
        }
      } else {
        // Pause listening when tab is hidden to save Firebase reads
        if (cacheRef.unsubscribe) {
          cacheRef.unsubscribe();
          cacheRef.unsubscribe = null;
        }
      }
    });
  });
}

function startListening(collectionName: string, cacheRef: any) {
  if (cacheRef.unsubscribe) return;
  cacheRef.unsubscribe = onSnapshot(
    query(collection(db, collectionName), limit(500)),
    (snapshot) => {
      const newData = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      cacheRef.data = newData;
      cacheRef.loaded = true;
      // Notify all subscribers
      cacheRef.subscribers.forEach((cb: Function) => cb(newData));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, collectionName);
    }
  );
}

export function useSharedCollection<T>(collectionName: string) {
  const [data, setData] = useState<T[]>(() => {
    return (globalCache[collectionName]?.data as T[]) || [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    return !globalCache[collectionName]?.loaded;
  });

  useEffect(() => {
    if (!globalCache[collectionName]) {
      globalCache[collectionName] = {
        data: [],
        subscribers: new Set(),
        unsubscribe: null,
        loaded: false,
      };
    }

    const cacheRef = globalCache[collectionName];
    
    const updateData = (newData: T[]) => {
      setData(newData);
      setLoading(false);
    };
    
    cacheRef.subscribers.add(updateData);

    // Start listening if visible and not already listening
    if (!cacheRef.unsubscribe && isVisible) {
      startListening(collectionName, cacheRef);
    } else if (cacheRef.loaded) {
      // If already loaded, instantly push data to prevent loading blink
      setData(cacheRef.data as T[]);
      setLoading(false);
    }

    return () => {
      cacheRef.subscribers.delete(updateData);
      // Intentionally keep subscription active when switching pages within the app,
      // it will only pause when the entire tab goes to the background (visibilitychange)
      // to reduce read/write operations while keeping the app smooth.
    };
  }, [collectionName]);

  return { data, loading };
}
