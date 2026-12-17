export function getOrgIdFromUrl() {
  if(typeof window === "undefined") return;
  const match = window.location.pathname.match(/org\/([^/]+)/);
  const id = match?.[1];
  return id && id !== "new" ? id : undefined;
}
