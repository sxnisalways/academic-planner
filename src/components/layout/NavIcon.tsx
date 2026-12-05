import {
  BookOpen,
  CalendarDays,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  Settings,
} from 'lucide-react';
import type { AppRouteId } from '@/types';

export interface NavIconProps {
  routeId: AppRouteId;
  className?: string;
}

export function NavIcon({ routeId, className = 'h-5 w-5' }: NavIconProps) {
  switch (routeId) {
    case 'planner':
      return <LayoutDashboard className={className} aria-hidden="true" />;
    case 'calendar':
      return <CalendarDays className={className} aria-hidden="true" />;
    case 'subjects':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'projects':
      return <FolderKanban className={className} aria-hidden="true" />;
    case 'tasks':
      return <ListTodo className={className} aria-hidden="true" />;
    case 'settings':
      return <Settings className={className} aria-hidden="true" />;
  }
}
