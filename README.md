# @aether/client-mesh

**Enterprise-grade browser SDK** for streaming workspace context to the Aether distributed agent orchestration mesh. Captures keystrokes, text selections, and DOM mutations, batches them into `ContextFrame` objects, and transmits them over a resilient WebSocket transport with exponential-backoff reconnection.

---

## Table of Contents

- [Quick Start](#quick-start)
- [Configuration Reference](#configuration-reference)
- [Listener Documentation](#listener-documentation)
- [Architecture Overview](#architecture-overview)
- [Integration Guide](#integration-guide)
- [Development](#development)

---

## Quick Start

```ts
import { createMeshClient } from '@aether/client-mesh';

const client = createMeshClient({
  gatewayUrl: 'wss://gateway.aether.example.com/ws',
  sessionId: crypto.randomUUID(),
  logLevel: 'info',
});

// Start WebSocket connection and batch-flush interval.
client.start();

// Attach DOM listeners to capture user context.
client.attachListeners(document.body);

// Optional: handle server acknowledgements.
client.onAck = (ack) => {
  console.log(`Gateway ACK: ${ack.status}, frames processed: ${ack.processedFrames}`);
};

// On teardown (e.g. page unload):
window.addEventListener('beforeunload', () => client.stop());
```

---

## Configuration Reference

All options are passed as a `Partial<MeshConfig>` and merged with the defaults shown below.

| Option                  | Type                                   | Default                              | Description                                                         |
|-------------------------|----------------------------------------|--------------------------------------|---------------------------------------------------------------------|
| `gatewayUrl`            | `string`                               | `wss://gateway.aether.local/ws`      | Fully qualified WebSocket URL of the Aether gateway.                |
| `sessionId`             | `string`                               | `''`                                 | Unique identifier for this client session. Set to `crypto.randomUUID()`. |
| `reconnectIntervalMs`   | `number`                               | `2000`                               | Base reconnection delay in ms. Used as base for exponential backoff. |
| `maxReconnectAttempts`  | `number`                               | `10`                                 | Maximum reconnection attempts before the transport gives up.        |
| `batchIntervalMs`       | `number`                               | `500`                                | Interval in ms at which the BatchQueue is flushed to the gateway.   |
| `maxBatchSize`          | `number`                               | `50`                                 | Maximum payloads per ContextFrame before an early flush.             |
| `logLevel`              | `'debug' \| 'info' \| 'warn' \| 'error'` | `'info'`                          | Minimum severity for log output.                                    |

### Example: Tuned for high-frequency capture

```ts
const client = createMeshClient({
  gatewayUrl: 'wss://gateway.aether.example.com/ws',
  sessionId: crypto.randomUUID(),
  batchIntervalMs: 200,    // flush every 200ms
  maxBatchSize: 100,       // or when 100 payloads accumulate
  reconnectIntervalMs: 1000,
  maxReconnectAttempts: 20,
  logLevel: 'warn',
});
```

---

## Listener Documentation

### KeystrokeListener

Captures `keydown` events on the attached target. Debounced to reduce noise.

**Payload shape:**
```json
{
  "type": "keystroke",
  "content": "a",
  "metadata": {
    "code": "KeyA",
    "ctrlKey": "false",
    "shiftKey": "false",
    "altKey": "false",
    "metaKey": "false"
  }
}
```

| Config field  | Default | Description                              |
|---------------|---------|------------------------------------------|
| `enabled`     | `true`  | Toggle listener on/off.                  |
| `debounceMs`  | `150`   | Debounce window — only the last key in the window is emitted. |

---

### SelectionListener

Watches the `document.selectionchange` event and emits a payload when the selected text exceeds 3 characters.

**Payload shape:**
```json
{
  "type": "selection",
  "content": "selected text here",
  "metadata": {
    "length": "18",
    "rangeCount": "1",
    "sourceTag": "P"
  }
}
```

---

### DOMObserver

Uses `MutationObserver` + `input` events to track changes within `<input>`, `<textarea>`, and `<select>` elements.

**Payload shape:**
```json
{
  "type": "dom_change",
  "content": "INPUT:first 120 chars of value...",
  "metadata": {
    "trigger": "input",
    "tagName": "INPUT",
    "id": "email-field",
    "name": "email",
    "valueLength": "22"
  }
}
```

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                        MeshClient                           │
│                                                             │
│  ┌────────────────┐  ┌────────────────┐  ┌───────────────┐ │
│  │KeystrokeListener│  │SelectionListener│  │  DOMObserver  │ │
│  └───────┬────────┘  └───────┬────────┘  └───────┬───────┘ │
│          │  Payload          │  Payload           │ Payload  │
│          └───────────────────┴────────────────────┘         │
│                              │                              │
│                    ┌─────────▼─────────┐                    │
│                    │   BatchQueue<T>    │                    │
│                    │  (size + interval) │                    │
│                    └─────────┬─────────┘                    │
│                              │ ContextFrame[]               │
│                    ┌─────────▼─────────┐                    │
│                    │ ConnectionManager  │                    │
│                    │  state machine     │                    │
│                    └─────────┬─────────┘                    │
│                              │                              │
│                    ┌─────────▼─────────┐                    │
│                    │WebSocketTransport  │                    │
│                    │ (exp. backoff)     │                    │
│                    └─────────┬─────────┘                    │
└──────────────────────────────┼─────────────────────────────┘
                               │ wss://
                    ┌──────────▼──────────┐
                    │   Aether Gateway    │
                    └─────────────────────┘
```

**State machine (ConnectionManager):**
```
DISCONNECTED → CONNECTING → CONNECTED ←─────────┐
                                │                │
                           (error/close)         │
                                │                │
                          RECONNECTING ──────────┘
                                │
                     (max attempts exceeded)
                                │
                          DISCONNECTED
```

---

## Integration Guide

### Browser Extension (Content Script)

```ts
// content-script.ts
import { createMeshClient } from '@aether/client-mesh';

const client = createMeshClient({
  gatewayUrl: 'wss://gateway.aether.example.com/ws',
  sessionId: chrome.runtime.id + '-' + Date.now(),
  logLevel: 'warn',
});

client.start();
client.attachListeners(document.documentElement);

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'STOP_MESH') client.stop();
});
```

### Vanilla JS Snippet

```html
<script type="module">
  import { createMeshClient } from 'https://cdn.aether.example.com/client-mesh@0.1.0/index.js';

  const client = createMeshClient({
    gatewayUrl: 'wss://gateway.aether.example.com/ws',
    sessionId: crypto.randomUUID(),
  });

  client.start();
  client.attachListeners();
</script>
```

### Accessing the Raw APIs

```ts
import { BatchQueue, WebSocketTransport, getLogger } from '@aether/client-mesh';

// Custom transport usage
const transport = new WebSocketTransport({
  gatewayUrl: 'wss://custom.endpoint/ws',
  sessionId: 'my-session',
  reconnectIntervalMs: 3000,
  maxReconnectAttempts: 5,
});

transport.on('connected', () => console.log('Connected!'));
transport.connect();

// Custom logger
const log = getLogger('MyModule', 'debug');
log.info('Hello from custom logger');
```

---

## Development

### Prerequisites

- Node.js >= 20
- npm >= 10

### Commands

```bash
make install      # Install dependencies
make build        # Compile TypeScript → dist/
make test         # Run Jest tests
make test-ci      # Run tests with coverage (CI mode)
make lint         # ESLint check
make lint-fix     # ESLint auto-fix
make typecheck    # tsc type check without emit
make clean        # Remove dist/ and coverage/
make clean-all    # Remove dist/, coverage/, and node_modules/
```

### Running Tests

```bash
# Run all tests
npm test

# Run with coverage
npm run test:ci

# Run a single file
npx jest tests/transport/BatchQueue.test.ts
```

### Project Structure

```
src/
├── core/           # MeshClient + ConnectionManager
├── transport/      # WebSocketTransport + BatchQueue
├── listeners/      # KeystrokeListener, SelectionListener, DOMObserver
├── types/          # Shared TypeScript interfaces
└── utils/          # Logger + config factory

tests/
├── core/           # MeshClient unit tests
└── transport/      # BatchQueue unit tests
```

---

## License

MIT — Copyright (c) 2026 Aether Engineering
