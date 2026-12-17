import { Socket, io } from 'socket.io-client';
export function getSocket({
  userId,
  token,
  apiUrl,
}: {
  userId: string;
  token: string;
  apiUrl?: string;
}): Promise<Socket> {
  if (typeof window === 'undefined')
    throw new Error('Socket must run on client');
  if (window.__socket) {
    if (!window.__socket.connected) {
      window.__socket.connect();
    }
    return Promise.resolve(window.__socket);
  }
  if (window.__socketPromise) return window.__socketPromise;
  window.__socketPromise = (async () => {
    const socket = io(apiUrl || window.location.origin, {
      transports: ['websocket'],
      withCredentials: true,
      auth: {
        userId,
        token,
      },
      autoConnect: true,
    });
    window.__socket = socket;
    window.__socketPromise = undefined;
    return socket;
  })();
  return window.__socketPromise;
}
export function disconnectSocket() {
  window.__socket?.disconnect();
  window.__socket = undefined;
  window.__socketPromise = undefined;
}
