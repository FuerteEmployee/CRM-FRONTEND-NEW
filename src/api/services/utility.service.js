
import { apiClient } from '../client';

export const utilityService = {
  // Announcements
  getAnnouncements: () => apiClient.get('/announcements'),
  
  createAnnouncement: (data) => apiClient.post('/announcements', data),

  // Internal Tasks (Todo)
  getTodos: () => apiClient.get('/todos'),
  
  createTodo: (data) => apiClient.post('/todos', data),
  
  updateTodo: (id, data) => apiClient.put(`/todos/${id}`, data),
  
  deleteTodo: (id) => apiClient.delete(`/todos/${id}`),

  // Settings
  getSettings: () => apiClient.get(`/settings?cb=${new Date().getTime()}`),
  
  updateSettings: (data) => apiClient.post('/settings', data),
  
  getActivityLogs: (params) => apiClient.get('/activity-logs', { params }),
  
  deleteActivityLog: (id) => apiClient.delete(`/activity-logs/${id}`),
  
  getTicketPipeLogs: () => apiClient.get('/ticket-pipe-logs'),
  
  getFinancialReport: (fromDate, toDate) => 
    apiClient.get(`/reports/financial?fromDate=${fromDate}&toDate=${toDate}`),

  getSalesReport: (currency, period, fromDate, toDate) =>
    apiClient.get(`/reports/sales?currency=${encodeURIComponent(currency || '')}&period=${period || 'all_time'}&fromDate=${fromDate || ''}&toDate=${toDate || ''}`),

  getExpensesReport: (year, excludeBillable) =>
    apiClient.get(`/reports/expenses?year=${year || new Date().getFullYear()}&excludeBillable=${excludeBillable || false}`),

  // period "year" (default) = month by month for `year`; any other period
  // (today, date, this_week, custom …) = by day / month for that range.
  getExpensesVsIncome: (year, period, fromDate, toDate) =>
    apiClient.get(`/reports/expenses-vs-income?year=${year || new Date().getFullYear()}&period=${period || 'year'}&fromDate=${fromDate || ''}&toDate=${toDate || ''}`),

  getPurchaseReport: (period, fromDate, toDate) =>
    apiClient.get(`/reports/purchase?period=${period || 'all_time'}&fromDate=${fromDate || ''}&toDate=${toDate || ''}`),

  getProjectWorkReport: (period, fromDate, toDate, status) =>
    apiClient.get(`/reports/project-work?period=${period || 'this_month'}&fromDate=${fromDate || ''}&toDate=${toDate || ''}&status=${status || 'all'}`),

  getStaffWorkReport: (period, fromDate, toDate, staff) =>
    apiClient.get(`/reports/staff-work?period=${period || 'today'}&fromDate=${fromDate || ''}&toDate=${toDate || ''}&staff=${staff || ''}`),

  getTimesheetsReport: () => apiClient.get('/reports/timesheets'),

  // Reports > Team Performance: work-day timer + task timer seconds per staff.
  getTeamHours: (period, fromDate, toDate) =>
    apiClient.get(`/reports/team-hours?period=${period || 'all_time'}&fromDate=${fromDate || ''}&toDate=${toDate || ''}`),

  getCustomerWorkReport: (period, fromDate, toDate) =>
    apiClient.get(`/reports/customer-work?period=${period || 'this_month'}&fromDate=${fromDate || ''}&toDate=${toDate || ''}`),

  getWorkOverview: (period, fromDate, toDate) =>
    apiClient.get(`/reports/work-overview?period=${period || 'this_month'}&fromDate=${fromDate || ''}&toDate=${toDate || ''}`),

  // One staff member's report: their tasks project-wise with descriptions and hours.
  getStaffReport: (staffId, period, fromDate, toDate) =>
    apiClient.get(`/reports/staff-report/${staffId}?period=${period || 'this_month'}&fromDate=${fromDate || ''}&toDate=${toDate || ''}`),

  // Reports > Staff Performance: query string built by the page (period, filters, weights).
  getStaffPerformance: (params) => apiClient.get(`/reports/staff-performance?${params || ''}`),
  // One staff member: period score, month by month, good points / to improve, overdue tasks.
  getStaffPerformanceDetail: (staffId, params) => apiClient.get(`/reports/staff-performance/${staffId}?${params || ''}`),
  // Saved increment reviews (history); save takes the same period/weights query as the page.
  getStaffPerformanceReviews: (staffId) => apiClient.get(`/reports/staff-performance/${staffId}/reviews`),
  saveStaffPerformanceReview: (staffId, params, data) => apiClient.post(`/reports/staff-performance/${staffId}/reviews?${params || ''}`, data),
  deleteStaffPerformanceReview: (reviewId) => apiClient.delete(`/reports/staff-performance/reviews/${reviewId}`),

  // Work Overview box → the list behind the number.
  // kind: pending | overdue | dueToday | done | projects | customers | staff | work
  getWorkDetail: (kind, period, fromDate, toDate) =>
    apiClient.get(`/reports/work-detail?kind=${kind}&period=${period || 'this_month'}&fromDate=${fromDate || ''}&toDate=${toDate || ''}`),

  // Logout check: tasks due today / overdue that block logging out.
  // attempt=true when the person pressed Logout (admins are told if blocked).
  logoutCheck: (attempt) => apiClient.get(`/work/logout-check${attempt ? '?attempt=1' : ''}`),
  completeMyTask: (id) => apiClient.post(`/work/tasks/${id}/complete`),
  moveMyTaskTomorrow: (id) => apiClient.post(`/work/tasks/${id}/move-tomorrow`),
  // Dashboard "Team Activity" card (admins + "Dashboard Team Activity" permission)
  teamActivity: () => apiClient.get('/work/team-activity'),
  teamMemberActivity: (staffId, { period = 'today', fromDate = '', toDate = '' } = {}) =>
    apiClient.get(`/work/team-activity/${staffId}?period=${period}&fromDate=${fromDate}&toDate=${toDate}`),
  teamMemberMore: (staffId, { period = 'today', fromDate = '', toDate = '' } = {}) =>
    apiClient.get(`/work/team-activity/${staffId}/more?period=${period}&fromDate=${fromDate}&toDate=${toDate}`),

  // Work-day timer (top bar) + server-side task timer
  workStatus: () => apiClient.get('/work/status'),
  workStart: () => apiClient.post('/work/start'),
  workPause: () => apiClient.post('/work/pause'),
  workResume: () => apiClient.post('/work/resume'),
  workStop: (reason) => apiClient.post('/work/stop', reason ? { reason } : {}),
  workHeartbeat: () => apiClient.post('/work/heartbeat'),
  taskTimerStart: (taskId) => apiClient.post('/work/task-timer/start', { taskId }),
  taskTimerStop: () => apiClient.post('/work/task-timer/stop'),
};
