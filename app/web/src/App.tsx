import { Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { ApiError } from '@org/core';
import { RouterProvider } from 'react-router';
import { Toaster } from './components/ui/sonner';
import { TooltipProvider } from './components/ui/tooltip';
import { GlobalProvider } from './context/GlobalContext';
import router from './router';
import { ErrorBoundary, type FallbackProps } from 'react-error-boundary';
import { devMode } from './config/apiconfig';
import { SocketProvider } from './context/SocketContext';
import { Button } from './components/ui/button';
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from './components/ui/card';
import { Spinner } from './components/ui/spinner';
import { AlertTriangle, RotateCcw } from 'lucide-react';

const queryclient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        const status =
          error instanceof ApiError
            ? error.status
            : (error as { status?: number })?.status;
        if (status === 401 || status === 403 || status === 404) return false;
        return failureCount < 2;
      },
    },
  },
});

function AppErrorFallback({ error, resetErrorBoundary }: FallbackProps) {
  const message =
    error instanceof Error
      ? error.message
      : 'An unexpected application error occurred.';
  return (
    <div className="flex min-h-dvh w-full items-center justify-center p-4">
      <Card className="border-destructive/20 w-full max-w-md">
        <CardHeader className="items-center text-center">
          <div className="bg-destructive/10 mb-2 flex h-12 w-12 items-center justify-center rounded-full">
            <AlertTriangle className="text-destructive h-6 w-6" />
          </div>
          <CardTitle>Something went wrong</CardTitle>
          <CardDescription>{message}</CardDescription>
        </CardHeader>
        <CardFooter className="flex justify-center gap-2">
          <Button variant="outline" onClick={resetErrorBoundary}>
            <RotateCcw className="mr-2 h-4 w-4" />
            Try again
          </Button>
          <Button onClick={() => (window.location.href = '/')}>Go home</Button>
        </CardFooter>
      </Card>
    </div>
  );
}

function PageLoader() {
  return (
    <div className="flex min-h-dvh w-full items-center justify-center">
      <Spinner className="h-6 w-6" />
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary FallbackComponent={AppErrorFallback}>
      <QueryClientProvider client={queryclient}>
        <SocketProvider>
          <TooltipProvider>
            <GlobalProvider>
              <Suspense fallback={<PageLoader />}>
                <RouterProvider router={router} />
              </Suspense>
              <Toaster />
            </GlobalProvider>
            {devMode && <ReactQueryDevtools />}
          </TooltipProvider>
        </SocketProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
