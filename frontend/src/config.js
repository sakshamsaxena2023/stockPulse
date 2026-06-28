// Determine the correct backend API URL dynamically
// In Vite, environment variables are loaded via import.meta.env
const getApiUrl = () => {
  const envUrl = import.meta.env.VITE_API_URL;
  if (envUrl) {
    return envUrl;
  }

  // Fallback: If we are running frontend on localhost (dev server),
  // default backend endpoint to localhost:5000
  if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
    return 'http://localhost:5000';
  }

  // Otherwise, use the current host's root (or standard default)
  return window.location.origin;
};

export const API_URL = getApiUrl();
console.log('StockPulse Active Backend URL:', API_URL);
