import axios from 'axios';
import toast from 'react-hot-toast';

const api = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message = error.response?.data?.error || 'An error occurred';

    if (error.response?.status === 401) {
      // Handle unauthorized
      localStorage.removeItem('auth-storage');
      window.location.href = '/login';
    } else if (error.response?.status === 403) {
      toast.error('You do not have permission to perform this action');
    } else if (error.response?.status === 429) {
      toast.error('Too many requests. Please try again later.');
    } else if (error.response?.status >= 500) {
      toast.error('Server error. Please try again later.');
    }

    return Promise.reject(error);
  }
);

export default api;

// API functions
export const videoApi = {
  getAll: (params?: any) => api.get('/videos', { params }),
  getById: (id: string) => api.get(`/videos/${id}`),
  create: (data: any) => api.post('/videos', data),
  update: (id: string, data: any) => api.patch(`/videos/${id}`, data),
  delete: (id: string) => api.delete(`/videos/${id}`),
  generate: (id: string) => api.post(`/videos/${id}/generate`),
  preview: (id: string) => api.post(`/videos/${id}/preview`),
  getStatus: (id: string) => api.get(`/videos/${id}/status`),
  publish: (id: string) => api.post(`/videos/${id}/publish`),
};

export const templateApi = {
  getPublic: (params?: any) => api.get('/templates/public', { params }),
  getMy: () => api.get('/templates/my'),
  getById: (id: string) => api.get(`/templates/${id}`),
  create: (data: any) => api.post('/templates', data),
  update: (id: string, data: any) => api.patch(`/templates/${id}`, data),
  delete: (id: string) => api.delete(`/templates/${id}`),
  use: (id: string) => api.post(`/templates/${id}/use`),
  quickStart: (topic: string, gradeLevel?: string) =>
    api.get(`/templates/quick-start/${topic}`, { params: { gradeLevel } }),
};

export const assessmentApi = {
  getAll: (params?: any) => api.get('/assessments', { params }),
  getById: (id: string) => api.get(`/assessments/${id}`),
  create: (data: any) => api.post('/assessments', data),
  generate: (data: any) => api.post('/assessments/generate', data),
  update: (id: string, data: any) => api.patch(`/assessments/${id}`, data),
  delete: (id: string) => api.delete(`/assessments/${id}`),
  export: (id: string, format: string) =>
    api.post(`/assessments/${id}/export`, { format }),
};

export const standardsApi = {
  search: (params: any) => api.get('/standards/search', { params }),
  getByFramework: (framework: string, params?: any) =>
    api.get(`/standards/framework/${framework}`, { params }),
  getById: (id: string) => api.get(`/standards/${id}`),
  getSubjects: (framework: string) =>
    api.get(`/standards/framework/${framework}/subjects`),
  getGrades: (framework: string, subject?: string) =>
    api.get(`/standards/framework/${framework}/grades`, { params: { subject } }),
};

export const lmsApi = {
  getConnections: () => api.get('/lms/connections'),
  connect: (data: any) => api.post('/lms/connect', data),
  disconnect: (id: string) => api.delete(`/lms/connections/${id}`),
  getCourses: (connectionId: string) =>
    api.get(`/lms/connections/${connectionId}/courses`),
  publish: (data: any) => api.post('/lms/publish', data),
  getPublications: (videoId: string) => api.get(`/lms/publications/${videoId}`),
  getOAuthUrl: (platform: string) => api.get(`/lms/oauth/initiate/${platform}`),
};

export const userApi = {
  getProfile: () => api.get('/users/profile'),
  updateProfile: (data: any) => api.patch('/users/profile', data),
  getUsage: (params?: any) => api.get('/users/usage', { params }),
  getSubscription: () => api.get('/users/subscription'),
};
