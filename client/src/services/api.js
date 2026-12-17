import axios from 'axios';

// The access token lives in memory only. The refresh token is an httpOnly cookie that scripts cannot read.
let accessToken = null;
let onSignedOut = () => {};
export const getToken = () => accessToken;
export const setToken = (token) => { accessToken = token; };
export const whenSignedOut = (fn) => { onSignedOut = fn; };

const http = axios.create({ baseURL: '/api' });
http.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

let refreshing = null;
export function refreshSession() {
  refreshing ??= axios.post('/api/auth/refresh').then((res) => {
    accessToken = res.data.data.accessToken;
    return res.data.data.user;
  }).finally(() => { refreshing = null; });
  return refreshing;
}

http.interceptors.response.use((res) => (res.config.responseType === 'blob' ? res.data : res.data.data), async (err) => {
  const { config, response } = err;
  if (response?.status === 401 && response.data?.error?.code === 'UNAUTHENTICATED' && !config.retried) {
    const user = await refreshSession().catch(() => undefined);
    if (user) return http({ ...config, retried: true });
    if (user === null) onSignedOut();
  }
  const info = response?.data?.error;
  throw Object.assign(new Error(info?.message ?? (response ? 'Something went wrong. Try again.' : 'No connection. Check your internet and try again.')),
    { status: response?.status ?? 0, field: info?.field, code: info?.code });
});

// Admin screens use many similar addresses, so they share one small set of calls.
export const admin = {
  get: (path, params) => http.get(`/admin/${path}`, { params }),
  post: (path, data) => http.post(`/admin/${path}`, data),
  put: (path, data) => http.put(`/admin/${path}`, data),
  patch: (path, data) => http.patch(`/admin/${path}`, data),
  remove: (path) => http.delete(`/admin/${path}`),
  photo: (path) => http.get(`/admin/${path}`, { responseType: 'blob' }),
};

export const api = {
  home: () => http.get('/site/home'),
  options: () => http.get('/site/options'),
  contact: (data) => http.post('/site/contact', data),

  register: (data) => http.post('/auth/register', data),
  login: (data) => http.post('/auth/login', data),
  logout: () => http.post('/auth/logout'),
  sendOtp: () => http.post('/auth/send-otp'),
  verifyEmail: (code) => http.post('/auth/verify-email', { code }),
  forgotPassword: (email) => http.post('/auth/forgot-password', { email }),
  resetPassword: (data) => http.post('/auth/reset-password', data),

  updateProfile: (data) => http.put('/students/profile', data),
  updatePhoto: (blob) => { const form = new FormData(); form.append('photo', blob, 'photo.jpg'); return http.put('/students/profile/photo', form); },
  changePassword: (data) => http.put('/students/password', data),
  deactivate: (password) => http.post('/students/deactivate', { password }),
  deleteAccount: (password) => http.delete('/students/account', { data: { password } }),
  student: (id) => http.get(`/students/${encodeURIComponent(id)}`),

  searchRooms: (params) => http.get('/listings', { params }),
  myRooms: () => http.get('/listings/mine'),
  room: (id) => http.get(`/listings/${encodeURIComponent(id)}`),
  saveRoom: (id, form) => (id ? http.put(`/listings/${id}`, form) : http.post('/listings', form)),
  setRoomStatus: (id, status) => http.patch(`/listings/${id}/status`, { status }),
  deleteRoom: (id) => http.delete(`/listings/${id}`),

  blocks: () => http.get('/students/blocks'),
  block: (userId) => http.post('/students/blocks', { userId }),
  unblock: (id) => http.delete(`/students/blocks/${id}`),

  preferences: () => http.get('/roommates/preferences'),
  savePreferences: (data) => http.put('/roommates/preferences', data),
  recommendations: (page) => http.get('/roommates/recommendations', { params: { page } }),
  roommateRequests: () => http.get('/roommates/requests'),
  sendRoommateRequest: (data) => http.post('/roommates/requests', data),
  answerRoommateRequest: (id, status) => http.patch(`/roommates/requests/${id}`, { status }),

  visits: () => http.get('/visits'),
  sendVisit: (data) => http.post('/visits', data),
  changeVisit: (id, action, visitAt) => http.patch(`/visits/${id}`, { action, visitAt }),

  conversations: () => http.get('/chat/conversations'),
  openChat: (data) => http.post('/chat/conversations', data),
  messages: (id, before) => http.get(`/chat/${encodeURIComponent(id)}/messages`, { params: { before } }),
  sendMessage: (conversationId, body, image) => {
    const form = new FormData();
    form.append('conversationId', conversationId);
    form.append('body', body);
    if (image) form.append('image', image, 'photo.jpg');
    return http.post('/chat/messages', form);
  },
  markChatRead: (id) => http.patch(`/chat/${encodeURIComponent(id)}/read`),
  chatImage: (messageId) => http.get(`/chat/images/${messageId}`, { responseType: 'blob' }),

  report: (data) => http.post('/reports', data),
  verification: () => http.get('/verification'),
  sendCollegeCode: (email) => http.post('/verification/college-email', { email }),
  verifyCollegeEmail: (code) => http.post('/verification/college-email/confirm', { code }),
  verifyMobile: (idToken) => http.post('/verification/mobile', { idToken }),
  requestCheck: (kind, blob, listingId) => { const form = new FormData(); form.append('kind', kind); if (listingId) form.append('listingId', listingId); form.append('document', blob, 'photo.jpg'); return http.post('/verification', form); },
  reviews: (type, id) => http.get('/reviews', { params: { type, id } }),
  sendReview: (data) => http.post('/reviews', data),
  myReviews: () => http.get('/reviews/mine'),
  deleteReview: (id) => http.delete(`/reviews/${id}`),

  notifications: (page) => http.get('/notifications', { params: { page } }),
  notificationSummary: () => http.get('/notifications/summary'),
  readNotification: (id) => http.patch(`/notifications/${id}/read`),
  readAllNotifications: () => http.patch('/notifications/read-all'),
  deleteNotification: (id) => http.delete(`/notifications/${id}`),
  notificationSettings: (email) => http.put('/notifications/settings', { email }),

  lists: () => http.get('/favorites/lists'),
  addList: (name) => http.post('/favorites/lists', { name }),
  renameList: (id, name) => http.put(`/favorites/lists/${id}`, { name }),
  deleteList: (id) => http.delete(`/favorites/lists/${id}`),
  moveToList: (roomId, listId) => http.patch(`/favorites/${roomId}`, { listId }),
  recentRooms: () => http.get('/listings/recent'),
  clearRecent: () => http.delete('/listings/recent'),
  compare: (ids) => http.get('/listings/compare', { params: { ids } }),

  expenses: (month) => http.get('/expenses', { params: { month } }),
  saveExpense: (id, data) => (id ? http.put(`/expenses/${id}`, data) : http.post('/expenses', data)),
  deleteExpense: (id) => http.delete(`/expenses/${id}`),
  setSharePaid: (id, userId, paid) => http.patch(`/expenses/${id}/paid`, { userId, paid }),
  settle: (userId) => http.post('/expenses/settle', { userId }),
  budget: () => http.get('/tools/budget'),
  saveBudget: (data) => http.put('/tools/budget', data),
  checklist: () => http.get('/tools/checklist'),
  startChecklist: () => http.post('/tools/checklist/start'),
  addItem: (body) => http.post('/tools/checklist', { body }),
  tickItem: (id, done) => http.patch(`/tools/checklist/${id}`, { done }),
  deleteItem: (id) => http.delete(`/tools/checklist/${id}`),
  posts: (city, page) => http.get('/tools/community', { params: { city, page } }),
  post: (id) => http.get(`/tools/community/${encodeURIComponent(id)}`),
  addPost: (data) => http.post('/tools/community', data),
  reply: (id, data) => http.post(`/tools/community/${id}`, data),
  deletePost: (id) => http.delete(`/tools/community/${id}`),

  favorites: () => http.get('/favorites'),
  addFavorite: (listingId) => http.post('/favorites', { listingId }),
  removeFavorite: (id) => http.delete(`/favorites/${id}`),
};
