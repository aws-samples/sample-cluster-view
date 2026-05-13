import { useClusterDataStore } from "../data_store/clusterDataStore.ts";

const CONFIG = {
    pingIntervalMs: 5 * 60 * 1000,   // 5 min — safely under API Gateway's 10-min idle limit
    initialBackoffMs: 1_000,
    maxBackoffMs: 30_000,
    maxReconnectAttempts: 10,
};

let ws: WebSocket | null = null;
let started = false;
let reconnectTimer: number | null = null;
let pingTimer: number | null = null;
let reconnectAttempts = 0;
let isClosingIntentionally = false;

// ─── Backoff ──────────────────────────────────────────────────────────────────

function getBackoffMs(): number {
    const jitter = Math.random() * 500;

    return Math.min(
        CONFIG.initialBackoffMs * 2 ** reconnectAttempts + jitter,
        CONFIG.maxBackoffMs
    );
}

// ─── Heartbeat ────────────────────────────────────────────────────────────────

function startPing() {
    stopPing();

    pingTimer = window.setInterval(() => {
        if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ action: "ping" }));
        }
    }, CONFIG.pingIntervalMs);
}

function stopPing() {
    if (pingTimer !== null) {
        clearInterval(pingTimer);
        pingTimer = null;
    }
}

// ─── Reconnect ────────────────────────────────────────────────────────────────

function scheduleReconnect(connect: () => void) {
    if (reconnectTimer !== null || isClosingIntentionally) return;

    if (reconnectAttempts >= CONFIG.maxReconnectAttempts) {
        console.error(`[wsClient] Max reconnect attempts (${CONFIG.maxReconnectAttempts}) reached. Giving up.`);
        started = false;
        return;
    }

    const delay = getBackoffMs();
    console.warn(`[wsClient] Reconnecting in ${Math.round(delay)}ms (attempt ${reconnectAttempts + 1})`);

    reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        reconnectAttempts++;
        connect();
    }, delay);
}

// ─── Core ─────────────────────────────────────────────────────────────────────

export function startWebSocket(url: string, token: string) {
    if (started) return;

    started = true;
    isClosingIntentionally = false;
    reconnectAttempts = 0;

    const actionHandlers: Record<string, (payload: any) => void> = {
        UPSERT_CONTAINER_INSTANCE: (p) =>
            useClusterDataStore.getState().upsertContainerInstance(p.containerInstance),

        REMOVE_CONTAINER_INSTANCE: (p) =>
            useClusterDataStore.getState().removeContainerInstance(p.containerInstanceArn),

        UPSERT_TASK: (p) =>
            useClusterDataStore.getState().upsertTask(p.task),

        REMOVE_TASK: (p) =>
            useClusterDataStore.getState().removeTask(p.taskArn),
    };

    const connect = () => {
        const finalUrl = `${url}?token=${encodeURIComponent(token)}`;
        ws = new WebSocket(finalUrl);

        ws.onopen = () => {
            reconnectAttempts = 0; // reset backoff on successful connection
            startPing();
        };

        ws.onmessage = (evt) => {
            const payload = JSON.parse(evt.data);
            const handler = actionHandlers[payload.action];

            if (!handler) {
                console.warn(`Unhandled WS action: ${payload.action}`);
                return;
            }

            handler(payload);
        };

        ws.onclose = (evt) => {
            stopPing();
            ws = null;

            if (isClosingIntentionally) return;

            // 4001/4003: auth errors — do not reconnect
            if (evt.code === 4001 || evt.code === 4003) {
                console.error("[wsClient] Auth error — stopping reconnect.", evt.code);
                started = false;
                return;
            }

            scheduleReconnect(connect);
        };

        ws.onerror = (err) => {
            // Let onclose handle reconnect — just log here to avoid double scheduling
            console.error("[wsClient] WebSocket error:", err);
            // onerror is always followed by onclose, so no explicit close() needed
        };
    };

    connect();
}

export function stopWebSocket() {
    isClosingIntentionally = true;
    started = false;

    stopPing();

    if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }

    ws?.close(1000, "Client stopped");
    ws = null;
}