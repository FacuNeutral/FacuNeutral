// Vite middleware is available only on the development server.
export const staticCanvas = import.meta.env?.PROD || import.meta.env?.VITE_PRODUCTION?.toLowerCase() === "true";
