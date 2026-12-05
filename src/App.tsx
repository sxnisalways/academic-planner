import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components';
import {
  useAppSettings,
  useBangkokClock,
  useDatabaseOverview,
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
import { toBuddhistYear } from '@/utils';

function AppRoutes() {
  const dbStatus = useDatabaseReady();
  const { settings } = useAppSettings();
  const { now, week } = useBangkokClock();
  const overview = useDatabaseOverview({
    todayIso: now.isoDate,
    weekStart: week.start,
    weekEnd: week.end,
  });

  const era = settings?.calendarEra ?? 'BE';
  const defaultAcademicYear =
    era === 'BE' ? toBuddhistYear(now.year) : now.year;

  return (
    <AppShell todayIso={now.isoDate} era={era} dbStatus={dbStatus}>
      <Routes>
        <Route
          path="/"
          element={
            <PlannerPage
              now={now}
              week={week}
              era={era}
              overview={overview}
            />
          }
        />
        <Route
          path="/calendar"
          element={
            <CalendarPage now={now} era={era} counts={overview.counts} />
          }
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
          element={<ProjectsPage counts={overview.counts} />}
        />
        <Route
          path="/tasks"
          element={<AllTasksPage counts={overview.counts} />}
        />
        <Route
          path="/settings"
          element={
            <SettingsPage
              dbStatus={dbStatus}
              settings={settings}
              counts={overview.counts}
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
