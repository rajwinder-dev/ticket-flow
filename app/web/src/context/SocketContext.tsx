import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from 'react';
import { Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';

import { authClient } from '@/lib/auth-client';
import { disconnectSocket, getSocket } from '@/lib/socketIo';

type SocketContextValue = {
  socket: Socket | null;
  connected: boolean;
};

const SocketContext = createContext<SocketContextValue | null>(null);

export function SocketProvider({ children }: { children: ReactNode }) {
  const { data } = authClient.useSession();
  const queryClient = useQueryClient();

  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  const userId = data?.user.id;
  const sessionToken = data?.session.token;

  useEffect(() => {
    if (!userId || !sessionToken) {
      disconnectSocket();
      setSocket(null);
      setConnected(false);
      return;
    }

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    const setup = async () => {
      const instance = await getSocket({
        userId,
        token: sessionToken,
        apiUrl: import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL,
      });

      if (cancelled) return;

      setSocket(instance);
      setConnected(instance.connected);

      const onConnect = () => setConnected(true);
      const onDisconnect = () => setConnected(false);

      const onEvent = (payload: any) => {
        switch (payload?.type) {
          case 'invalidate':
            if (Array.isArray(payload.keys)) {
              payload.keys.forEach((key: string[] | string) => {
                if (typeof key === 'string') {
                  queryClient.invalidateQueries({ queryKey: [key] });
                } else if (Array.isArray(key)) {
                  queryClient.invalidateQueries({ queryKey: key });
                }
              });
            }
            break;
        }
      };

      instance.on('connect', onConnect);
      instance.on('disconnect', onDisconnect);
      instance.on('event', onEvent);

      cleanup = () => {
        instance.off('connect', onConnect);
        instance.off('disconnect', onDisconnect);
        instance.off('event', onEvent);
      };
    };

    setup();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [userId, sessionToken, queryClient]);

  return (
    <SocketContext.Provider
      value={{
        socket,
        connected,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const context = useContext(SocketContext);

  if (!context) {
    throw new Error('useSocket must be used inside SocketProvider');
  }

  return context;
}
