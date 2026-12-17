import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { api } from '@org/core';
import { apiUrl } from './config/apiconfig';

const PUBLIC_PATHS = [
  '/',
  '/login',
  '/signup',
  '/forget-password',
  '/reset-password',
  '/invite-user',
];

function handleUnauthorized() {
  const path = window.location.pathname;
  const isPublic = PUBLIC_PATHS.some(
    (p) => path === p || (p !== '/' && path.startsWith(`${p}/`)),
  );
  if (!isPublic) {
    window.location.assign('/login');
  }
}

api
  .setContext({
    getOrgId: getOrgIdFromUrl,
    onUnauthorized: handleUnauthorized,
  })
  .setApiUrl(apiUrl);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

function getOrgIdFromUrl() {
  const match = window.location.pathname.match(/org\/([^/]+)/);
  const id = match?.[1];
  // "/org/new" is the create-organization page, not a real organization id
  return id && id !== 'new' ? id : undefined;
}
