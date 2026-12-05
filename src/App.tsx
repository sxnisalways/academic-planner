import { useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components';
import { AuthProvider, SyncProvider } from '@/contexts';
import {
  useAcademicData,
  useBangkokClock,
  useDatabaseReady,
} from '@/hooks';
import {
  AllTasksPage,
  CalendarPage,
  PlannerPage,
  ProjectsPage,
  SettingsPage,
  SubjectsPage,
} from '@/pages';
import { notifyUpcomingDeadlinesIfAllowed, toBuddhistYear } from '@/utils';

function AppRoutes() {
  const dbStatus = useDatabaseReady();
  const data = useAcademicData();
  const { now } = useBangkokClock();
  const hasNotifiedRef = useRef(false);

  const era = data.settings?.calendarEra ?? 'BE';
  const themePreference = data.settings?.themePreference ?? 'warm-light';
  const defaultAcademicYear =
    era === 'BE' ? toBuddhistYear(now.year) : now.year;

  useEffect(() => {
    document.documentElement.dataset.theme = themePreference;
  }, [themePreference]);

  useEffect(() => {
    if (
      hasNotifiedRef.current ||
      dbStatus.state !== 'ready' ||
      data.isLoading ||
      !data.settings?.notificationsEnabled
    ) {
      return;
    }

    hasNotifiedRef.current = true;
    notifyUpcomingDeadlinesIfAllowed({
      tasks: data.tasks,
      todayIso: now.isoDate,
      leadDays: data.settings.notificationLeadDays ?? 1,
    });
  }, [
    dbStatus.state,
    data.isLoading,
    data.settings?.notificationsEnabled,
    data.settings?.notificationLeadDays,
    data.tasks,
    now.isoDate,
  ]);

  return (
    <AppShell todayIso={now.isoDate} era={era} dbStatus={dbStatus}>
      <Routes>
        <Route
          path="/"
          element={<PlannerPage now={now} era={era} data={data} />}
        />
        <Route
          path="/calendar"
          element={<CalendarPage now={now} era={era} data={data} />}
        />
        <Route
          path="/subjects"
          element={
            <SubjectsPage
              era={era}
              defaultAcademicYear={defaultAcademicYear}
            />
          }
        />
        <Route
          path="/projects"
          element={<ProjectsPage now={now} era={era} data={data} />}
        />
        <Route
          path="/tasks"
          element={<AllTasksPage now={now} era={era} data={data} />}
        />
        <Route
          path="/settings"
          element={<SettingsPage dbStatus={dbStatus} data={data} />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <SyncProvider>
          <AppRoutes />
        </SyncProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
