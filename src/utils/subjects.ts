import type { Semester, Subject } from '@/types';

export interface SubjectFilterOptions {
  semesterId?: string;
  searchQuery?: string;
}

export interface SubjectGroup {
  semester: Semester | null;
  subjects: Subject[];
}

export function sortSubjectsList(subjects: Subject[]): Subject[] {
  return [...subjects].sort((a, b) => {
    const codeDiff = (a.code ?? '').localeCompare(b.code ?? '');
    if (codeDiff !== 0) {
      return codeDiff;
    }
    return a.name.localeCompare(b.name);
  });
}

export function sortSemestersList(semesters: Semester[]): Semester[] {
  return [...semesters].sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) {
      return a.isCurrent ? -1 : 1;
    }
    if (a.academicYear !== b.academicYear) {
      return b.academicYear - a.academicYear;
    }
    const termDiff = b.term.localeCompare(a.term);
    if (termDiff !== 0) {
      return termDiff;
    }
    return a.name.localeCompare(b.name);
  });
}

export function filterSubjects(
  subjects: Subject[],
  options: SubjectFilterOptions = {},
): Subject[] {
  const { semesterId, searchQuery } = options;
  const normalizedQuery = searchQuery?.trim().toLowerCase() ?? '';
  const shouldFilterSemester =
    Boolean(semesterId) && semesterId !== 'all' && semesterId !== 'archived';

  return subjects.filter((subject) => {
    if (shouldFilterSemester && subject.semesterId !== semesterId) {
      return false;
    }

    if (normalizedQuery.length > 0) {
      const matchesName = subject.name.toLowerCase().includes(normalizedQuery);
      const matchesCode = (subject.code ?? '')
        .toLowerCase()
        .includes(normalizedQuery);
      return matchesName || matchesCode;
    }

    return true;
  });
}

export function groupSubjectsBySemester(
  subjects: Subject[],
  semesters: Semester[],
): SubjectGroup[] {
  const orderedSemesters = sortSemestersList(semesters);
  const semesterIds = new Set(orderedSemesters.map((s) => s.id));
  const subjectsBySemester = new Map<string, Subject[]>();
  const unassigned: Subject[] = [];

  for (const subject of sortSubjectsList(subjects)) {
    if (subject.semesterId && semesterIds.has(subject.semesterId)) {
      const list = subjectsBySemester.get(subject.semesterId) ?? [];
      list.push(subject);
      subjectsBySemester.set(subject.semesterId, list);
    } else {
      unassigned.push(subject);
    }
  }

  const groups: SubjectGroup[] = orderedSemesters.map((semester) => ({
    semester,
    subjects: subjectsBySemester.get(semester.id) ?? [],
  }));

  if (unassigned.length > 0) {
    groups.push({
      semester: null,
      subjects: unassigned,
    });
  }

  return groups;
}
