import axios from 'axios';
import { isDemo, session } from '../lib/session';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
  // A separate chunk that only the demo build ever requests
  ...(isDemo && { adapter: async (config) => (await import('../demo/adapter')).demoAdapter(config) }),
});

api.interceptors.request.use((config) => {
  const token = session.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // A 401 from the login call means wrong credentials: let the form show the error
    const isLogin = error.config?.url?.includes('/auth/login');
    if (error.response?.status === 401 && !isLogin) {
      session.removeItem('token');
      session.removeItem('user');
      window.location.href = isDemo ? '#/login' : '/login';
    }
    return Promise.reject(error);
  }
);

export default api;
