import Peer, { type DataConnection } from 'peerjs';
import type { ListenTogetherMessage } from '../types/music';
import { verifyListenRoomPin } from '../utils/musicLogic';

export interface ListenTogetherController {
  roomCode: string;
  role: 'host' | 'guest';
  peerId: string;
  broadcast: (msg: ListenTogetherMessage) => void;
  close: () => void;
}

export interface ListenTogetherCallbacks {
  onMessage: (msg: ListenTogetherMessage) => void;
  onPeersChange: (peerNames: string[]) => void;
  onStatusChange: (status: 'connecting' | 'connected' | 'local-only') => void;
  onPinRejected?: (reason: string) => void;
}

function getPeerIdForHost(roomCode: string): string {
  return `sa_play_room_${roomCode.toUpperCase()}`;
}

export function createListenTogetherSession(
  roomCode: string,
  role: 'host' | 'guest',
  localUserId: string,
  localUserName: string,
  callbacks: ListenTogetherCallbacks,
  roomPin = '',
): ListenTogetherController {
  const normalizedCode = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const channelName = `sa_play_listen_${normalizedCode}`;
  let bc: BroadcastChannel | null = null;
  let peer: Peer | null = null;
  const connections = new Map<string, DataConnection>();
  const peerNamesMap = new Map<string, string>();
  const verifiedPeers = new Set<string>();
  let closed = false;

  peerNamesMap.set(localUserId, `${localUserName} (${role === 'host' ? 'Host' : 'You'})`);
  const emitPeers = () => {
    callbacks.onPeersChange(Array.from(peerNamesMap.values()));
  };
  emitPeers();

  const sendDirect = (msg: ListenTogetherMessage, targetConn?: DataConnection) => {
    if (targetConn && targetConn.open) {
      try {
        targetConn.send(msg);
      } catch {
        // Ignore
      }
    }
    if (bc) {
      try {
        bc.postMessage(msg);
      } catch {
        // Ignore
      }
    }
  };

  const handleIncoming = (msg: ListenTogetherMessage, sourceConn?: DataConnection) => {
    if (closed || !msg || msg.senderId === localUserId) return;

    if (role === 'guest' && msg.type === 'pin-rejected') {
      callbacks.onPinRejected?.('Wrong Friend PIN for this room.');
      return;
    }

    if (role === 'host' && (msg.type === 'request-sync' || msg.type === 'peer-joined')) {
      if (!verifyListenRoomPin(roomPin, msg.pin)) {
        sendDirect(
          {
            type: 'pin-rejected',
            senderId: localUserId,
            senderName: localUserName,
            sentAt: Date.now(),
          },
          sourceConn,
        );
        return;
      }
      verifiedPeers.add(msg.senderId);
    } else if (role === 'host' && roomPin && !verifiedPeers.has(msg.senderId)) {
      return;
    }

    if (msg.senderName) {
      peerNamesMap.set(msg.senderId, msg.senderName);
      emitPeers();
    }
    callbacks.onMessage(msg);
  };

  // 1. Instant zero-server cross-tab / same-device sync via BroadcastChannel
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel(channelName);
      bc.onmessage = (ev: MessageEvent<ListenTogetherMessage>) => {
        handleIncoming(ev.data);
      };
    } catch {
      bc = null;
    }
  }

  // 2. Cross-device WebRTC P2P data channel via PeerJS (gracefully degrades to local-only if signaling unreachable)
  callbacks.onStatusChange('connecting');
  try {
    const peerId =
      role === 'host'
        ? getPeerIdForHost(normalizedCode)
        : `sa_play_guest_${normalizedCode}_${Math.random().toString(36).slice(2, 7)}`;

    peer = new Peer(peerId, { debug: 0 });

    const bindConnection = (conn: DataConnection) => {
      connections.set(conn.peer, conn);
      conn.on('open', () => {
        if (closed) return;
        callbacks.onStatusChange('connected');
        const hello: ListenTogetherMessage = {
          type: role === 'guest' ? 'request-sync' : 'peer-joined',
          senderId: localUserId,
          senderName: localUserName,
          pin: roomPin || undefined,
          sentAt: Date.now(),
        };
        conn.send(hello);
      });
      conn.on('data', (raw) => {
        handleIncoming(raw as ListenTogetherMessage, conn);
      });
      conn.on('close', () => {
        connections.delete(conn.peer);
      });
      conn.on('error', () => {
        connections.delete(conn.peer);
      });
    };

    peer.on('open', () => {
      if (closed) return;
      if (role === 'host') {
        callbacks.onStatusChange('connected');
      } else {
        const conn = peer!.connect(getPeerIdForHost(normalizedCode), { reliable: true });
        bindConnection(conn);
      }
    });

    peer.on('connection', (conn) => {
      bindConnection(conn);
    });

    peer.on('error', () => {
      if (!closed) {
        callbacks.onStatusChange('local-only');
      }
    });
  } catch {
    callbacks.onStatusChange('local-only');
  }

  // Announce join over BroadcastChannel immediately
  if (bc) {
    bc.postMessage({
      type: role === 'guest' ? 'request-sync' : 'peer-joined',
      senderId: localUserId,
      senderName: localUserName,
      pin: roomPin || undefined,
      sentAt: Date.now(),
    } satisfies ListenTogetherMessage);
    window.setTimeout(() => {
      if (!closed && connections.size === 0) {
        callbacks.onStatusChange('local-only');
      }
    }, 1800);
  }

  return {
    roomCode: normalizedCode,
    role,
    peerId: localUserId,
    broadcast: (msg: ListenTogetherMessage) => {
      if (closed) return;
      if (bc) {
        try {
          bc.postMessage(msg);
        } catch {
          // Ignore
        }
      }
      for (const conn of connections.values()) {
        if (conn.open) {
          try {
            conn.send(msg);
          } catch {
            // Ignore
          }
        }
      }
    },
    close: () => {
      closed = true;
      if (bc) {
        try {
          bc.close();
        } catch {
          // Ignore
        }
        bc = null;
      }
      for (const conn of connections.values()) {
        try {
          conn.close();
        } catch {
          // Ignore
        }
      }
      connections.clear();
      if (peer) {
        try {
          peer.destroy();
        } catch {
          // Ignore
        }
        peer = null;
      }
    },
  };
}
