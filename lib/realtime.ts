// Simple realtime abstraction - in production uses Supabase Realtime or Pusher
// For MVP, we use in-memory event emitter and polling fallback

type RealtimeEvent = {
  orgId: string;
  type: "task:created" | "task:updated" | "task:deleted" | "brief:ready" | "meeting:processed" | "risk:new";
  payload: any;
  timestamp: number;
};

class RealtimeHub {
  private listeners = new Map<string, Set<(e: RealtimeEvent) => void>>();

  publish(event: RealtimeEvent) {
    const orgListeners = this.listeners.get(event.orgId);
    if (orgListeners) {
      for (const cb of orgListeners) {
        try {
          cb(event);
        } catch {}
      }
    }
    // Also broadcast to global if needed
  }

  subscribe(orgId: string, cb: (e: RealtimeEvent) => void): () => void {
    if (!this.listeners.has(orgId)) this.listeners.set(orgId, new Set());
    this.listeners.get(orgId)!.add(cb);
    return () => {
      this.listeners.get(orgId)?.delete(cb);
    };
  }
}

export const realtimeHub = new RealtimeHub();

// Hook for server-side usage
export async function publishRealtimeEvent(event: Omit<RealtimeEvent, "timestamp">) {
  realtimeHub.publish({ ...event, timestamp: Date.now() });
}
