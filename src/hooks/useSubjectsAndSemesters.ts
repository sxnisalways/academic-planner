import { useLiveQuery } from 'dexie-react-hooks';
import { getAllSubjects, getSemesters } from '@/database';
import type { Semester, Subject } from '@/types';
import { sortSemestersList } from '@/utils';

export interface SubjectsAndSemestersData {
  semesters: Semester[];
  activeSemesters: Semester[];
  archivedSemesters: Semester[];
  currentSemester: Semester | undefined;
  subjects: Subject[];
  isLoading: boolean;
}

export function useSubjectsAndSemesters(): SubjectsAndSemestersData {
  const result = useLiveQuery(async () => {
    const [allSemesters, subjects] = await Promise.all([
      getSemesters({ includeArchived: true }),
      getAllSubjects(),
    ]);

    const sortedSemesters = sortSemestersList(allSemesters);
    const activeSemesters = sortedSemesters.filter((s) => !s.isArchived);
    const archivedSemesters = sortedSemesters.filter((s) => s.isArchived);
    const currentSemester = activeSemesters.find((s) => s.isCurrent);

    return {
      semesters: sortedSemesters,
      activeSemesters,
      archivedSemesters,
      currentSemester,
      subjects,
    };
  }, []);

  if (!result) {
    return {
      semesters: [],
      activeSemesters: [],
      archivedSemesters: [],
      currentSemester: undefined,
      subjects: [],
      isLoading: true,
    };
  }

  return {
    ...result,
    isLoading: false,
  };
}
