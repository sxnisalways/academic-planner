import { useMemo, useState } from 'react';
import {
  Archive,
  BookOpen,
  CalendarPlus,
  Loader2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  archiveSemester,
  deleteSubject,
  restoreSemester,
  setCurrentSemester,
} from '@/database';
import { useSubjectsAndSemesters } from '@/hooks';
import type { CalendarEra, Semester, Subject } from '@/types';
import {
  filterSubjects,
  formatSemesterDateRange,
  groupSubjectsBySemester,
} from '@/utils';
import { PageHeader } from '@/components/layout';
import {
  SemesterFormModal,
  SemesterGroupSection,
  SemesterSelectorBar,
  SubjectFormModal,
  type SemesterFilterValue,
} from '@/components/subjects';
import { Badge, ConfirmDialog, EmptyState, SurfaceCard } from '@/components/ui';

export interface SubjectsPageProps {
  era: CalendarEra;
  defaultAcademicYear: number;
}

type SubjectModalState =
  | { open: false }
  | { open: true; mode: 'create'; defaultSemesterId?: string }
  | { open: true; mode: 'edit'; subject: Subject };

type SemesterModalState =
  | { open: false }
  | { open: true; mode: 'create' }
  | { open: true; mode: 'edit'; semester: Semester };

export function SubjectsPage({ era, defaultAcademicYear }: SubjectsPageProps) {
  const {
    semesters,
    activeSemesters,
    archivedSemesters,
    currentSemester,
    subjects,
    isLoading,
  } = useSubjectsAndSemesters();

  const [selectedFilter, setSelectedFilter] =
    useState<SemesterFilterValue>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const [subjectModal, setSubjectModal] = useState<SubjectModalState>({
    open: false,
  });
  const [semesterModal, setSemesterModal] = useState<SemesterModalState>({
    open: false,
  });
  const [subjectToDelete, setSubjectToDelete] = useState<Subject | null>(null);

  const subjectCountsBySemester = useMemo(() => {
    const map = new Map<string, number>();
    for (const subject of subjects) {
      if (!subject.semesterId) {
        continue;
      }
      map.set(subject.semesterId, (map.get(subject.semesterId) ?? 0) + 1);
    }
    return map;
  }, [subjects]);

  const effectiveFilter = useMemo<SemesterFilterValue>(() => {
    if (selectedFilter === 'all' || selectedFilter === 'archived') {
      return selectedFilter;
    }
    return semesters.some((s) => s.id === selectedFilter)
      ? selectedFilter
      : 'all';
  }, [selectedFilter, semesters]);

  const isSearchActive = searchQuery.trim().length > 0;

  const filteredSubjects = useMemo(() => {
    if (effectiveFilter === 'archived') {
      const archivedIds = new Set(archivedSemesters.map((s) => s.id));
      return filterSubjects(
        subjects.filter((s) => s.semesterId && archivedIds.has(s.semesterId)),
        { searchQuery },
      );
    }

    if (effectiveFilter === 'all') {
      const activeIds = new Set(activeSemesters.map((s) => s.id));
      return filterSubjects(
        subjects.filter((s) => !s.semesterId || activeIds.has(s.semesterId)),
        { searchQuery },
      );
    }

    return filterSubjects(subjects, {
      semesterId: effectiveFilter,
      searchQuery,
    });
  }, [
    effectiveFilter,
    subjects,
    archivedSemesters,
    activeSemesters,
    searchQuery,
  ]);

  const targetSemesters = useMemo(() => {
    if (effectiveFilter === 'archived') {
      return archivedSemesters;
    }
    if (effectiveFilter === 'all') {
      return activeSemesters;
    }
    const found = semesters.find((s) => s.id === effectiveFilter);
    return found ? [found] : activeSemesters;
  }, [effectiveFilter, archivedSemesters, activeSemesters, semesters]);

  const groups = useMemo(() => {
    const grouped = groupSubjectsBySemester(filteredSubjects, targetSemesters);
    if (!isSearchActive) {
      return grouped;
    }
    return grouped.filter((group) => group.subjects.length > 0);
  }, [filteredSubjects, targetSemesters, isSearchActive]);

  const currentSemesterDateRange = currentSemester
    ? formatSemesterDateRange(
        currentSemester.startDate,
        currentSemester.endDate,
        era,
      )
    : null;

  const defaultSubjectSemesterId = useMemo(() => {
    if (
      effectiveFilter !== 'all' &&
      effectiveFilter !== 'archived' &&
      activeSemesters.some((s) => s.id === effectiveFilter)
    ) {
      return effectiveFilter;
    }
    return currentSemester?.id ?? activeSemesters[0]?.id;
  }, [effectiveFilter, activeSemesters, currentSemester]);

  const handleOpenAddSubject = (presetSemesterId?: string) => {
    setActionError(null);
    if (activeSemesters.length === 0) {
      setSemesterModal({ open: true, mode: 'create' });
      return;
    }
    setSubjectModal({
      open: true,
      mode: 'create',
      defaultSemesterId: presetSemesterId ?? defaultSubjectSemesterId,
    });
  };

  const handleSetCurrentSemester = async (semester: Semester) => {
    setActionError(null);
    try {
      await setCurrentSemester(semester.id);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถตั้งเป็นภาคเรียนปัจจุบันได้',
      );
    }
  };

  const handleArchiveSemester = async (semester: Semester) => {
    setActionError(null);
    try {
      await archiveSemester(semester.id);
      if (effectiveFilter === semester.id) {
        setSelectedFilter('all');
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'ไม่สามารถเก็บภาคเรียนเข้าคลังได้',
      );
    }
  };

  const handleRestoreSemester = async (semester: Semester) => {
    setActionError(null);
    try {
      await restoreSemester(semester.id);
      setSelectedFilter(semester.id);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'ไม่สามารถกู้คืนภาคเรียนได้',
      );
    }
  };

  const pageSubtitle = currentSemester
    ? `ภาคเรียนปัจจุบัน: ${currentSemester.name}${
        currentSemesterDateRange ? ` · ${currentSemesterDateRange}` : ''
      }`
    : 'จัดระเบียบวิชาเรียนและภาคการศึกษาแบบ Local-First';

  return (
    <div>
      <PageHeader
        title="รายวิชา"
        subtitle={pageSubtitle}
        trailing={
          <div className="flex flex-wrap items-center gap-2">
            {semesters.length > 0 ? (
              <Badge tone="neutral">{subjects.length} รายวิชา</Badge>
            ) : null}
            <button
              type="button"
              onClick={() => handleOpenAddSubject()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-accent-hover"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>
                {activeSemesters.length > 0
                  ? 'เพิ่มรายวิชา'
                  : 'สร้างภาคการศึกษา'}
              </span>
            </button>
          </div>
        }
      />

      {actionError ? (
        <div
          role="alert"
          className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="ปิดการแจ้งเตือน"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-rose-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {isLoading ? (
        <SurfaceCard padding="lg">
          <div className="flex items-center gap-3 text-sm text-ink-secondary">
            <Loader2
              className="h-5 w-5 animate-spin text-accent"
              aria-hidden="true"
            />
            <span>กำลังโหลดข้อมูลรายวิชาและภาคการศึกษา...</span>
          </div>
        </SurfaceCard>
      ) : semesters.length === 0 ? (
        <SurfaceCard padding="lg">
          <EmptyState
            icon={<CalendarPlus className="h-5 w-5" aria-hidden="true" />}
            title="เริ่มต้นด้วยภาคการศึกษาแรกของคุณ"
            description="สร้างภาคการศึกษา (เช่น 1/2569) เพื่อจัดกลุ่มรายวิชา แยกเทอมปัจจุบัน และเก็บเทอมเก่าเข้าคลังอย่างเป็นระเบียบ"
            footer={
              <button
                type="button"
                onClick={() => setSemesterModal({ open: true, mode: 'create' })}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>สร้างภาคการศึกษาแรก</span>
              </button>
            }
          />
        </SurfaceCard>
      ) : (
        <div className="space-y-6">
          <SemesterSelectorBar
            activeSemesters={activeSemesters}
            archivedSemesters={archivedSemesters}
            selectedFilter={effectiveFilter}
            onSelectFilter={setSelectedFilter}
            subjectCountsBySemester={subjectCountsBySemester}
            era={era}
            onCreateSemester={() =>
              setSemesterModal({ open: true, mode: 'create' })
            }
            onEditSemester={(semester) =>
              setSemesterModal({ open: true, mode: 'edit', semester })
            }
            onSetCurrentSemester={(semester) =>
              void handleSetCurrentSemester(semester)
            }
            onArchiveSemester={(semester) =>
              void handleArchiveSemester(semester)
            }
            onRestoreSemester={(semester) =>
              void handleRestoreSemester(semester)
            }
          />

          {/* Search & Semester Dropdown Filter */}
          <SurfaceCard padding="sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="ค้นหารายวิชาจากชื่อหรือรหัสวิชา"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหาชื่อวิชาหรือรหัสวิชา..."
                  className="min-h-[44px] w-full rounded-xl border border-border-subtle bg-surface-subtle/50 pr-10 pl-10 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:bg-surface"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="ล้างคำค้นหา"
                    className="absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink-primary"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className="sm:w-56">
                <select
                  aria-label="กรองตามภาคการศึกษา"
                  value={effectiveFilter}
                  onChange={(e) => setSelectedFilter(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-border-subtle bg-surface-subtle/50 px-3.5 text-sm text-ink-primary focus:border-accent focus:bg-surface"
                >
                  <option value="all">ทุกภาคเรียนที่ใช้งาน</option>
                  {activeSemesters.map((semester) => (
                    <option key={semester.id} value={semester.id}>
                      {semester.name}
                      {semester.isCurrent ? ' (ปัจจุบัน)' : ''}
                    </option>
                  ))}
                  {archivedSemesters.length > 0 ||
                  effectiveFilter === 'archived' ? (
                    <option value="archived">
                      คลังเก็บ ({archivedSemesters.length})
                    </option>
                  ) : null}
                </select>
              </div>
            </div>
          </SurfaceCard>

          {/* Grouped Subjects / Empty States */}
          {effectiveFilter === 'archived' && archivedSemesters.length === 0 ? (
            <SurfaceCard padding="lg">
              <EmptyState
                icon={<Archive className="h-5 w-5" aria-hidden="true" />}
                title="ยังไม่มีภาคการศึกษาในคลังเก็บ"
                description="เมื่อจบภาคเรียน คุณสามารถเก็บภาคเรียนเข้าคลังเพื่อซ่อนจากหน้าหลักโดยที่รายวิชาทั้งหมดจะยังคงอยู่ครบถ้วน"
              />
            </SurfaceCard>
          ) : effectiveFilter === 'all' &&
            activeSemesters.length === 0 &&
            filteredSubjects.length === 0 ? (
            <SurfaceCard padding="lg">
              <EmptyState
                icon={<CalendarPlus className="h-5 w-5" aria-hidden="true" />}
                title="ยังไม่มีภาคการศึกษาที่ใช้งานอยู่"
                description="ภาคเรียนทั้งหมดของคุณอยู่ในคลังเก็บ สามารถสร้างภาคเรียนใหม่หรือกู้คืนภาคเรียนจากคลังเก็บได้ทันที"
                footer={
                  <div className="flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setSemesterModal({ open: true, mode: 'create' })
                      }
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>สร้างภาคเรียนใหม่</span>
                    </button>
                    {archivedSemesters.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setSelectedFilter('archived')}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary"
                      >
                        <Archive className="h-4 w-4" aria-hidden="true" />
                        <span>ดูคลังเก็บ ({archivedSemesters.length})</span>
                      </button>
                    ) : null}
                  </div>
                }
              />
            </SurfaceCard>
          ) : isSearchActive && groups.length === 0 ? (
            <SurfaceCard padding="lg">
              <EmptyState
                icon={<Search className="h-5 w-5" aria-hidden="true" />}
                title="ไม่พบรายวิชาที่ตรงกับคำค้นหา"
                description={`ไม่พบรายวิชาที่ตรงกับ "${searchQuery.trim()}" ในตัวกรองภาคเรียนที่เลือก`}
                footer={
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium text-ink-primary transition-colors hover:bg-surface-subtle"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    <span>ล้างคำค้นหา</span>
                  </button>
                }
              />
            </SurfaceCard>
          ) : subjects.length === 0 && !isSearchActive && groups.length === 0 ? (
            <SurfaceCard padding="lg">
              <EmptyState
                icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
                title="ยังไม่มีรายวิชา"
                description="เพิ่มรายวิชาเรียนพร้อมเลือกสีพาสเทลและอาจารย์ผู้สอน เพื่อใช้เชื่อมต่อกับการบ้านและโปรเจกต์ในเฟสถัดไป"
                footer={
                  <button
                    type="button"
                    onClick={() => handleOpenAddSubject()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>เพิ่มรายวิชาแรก</span>
                  </button>
                }
              />
            </SurfaceCard>
          ) : (
            <div className="space-y-8">
              {groups.map((group) => (
                <SemesterGroupSection
                  key={group.semester?.id ?? 'unassigned'}
                  semester={group.semester}
                  subjects={group.subjects}
                  era={era}
                  isSearchActive={isSearchActive}
                  showSemesterActions={effectiveFilter === 'all' || effectiveFilter === 'archived'}
                  onAddSubject={(semId) => handleOpenAddSubject(semId)}
                  onEditSubject={(subject) =>
                    setSubjectModal({ open: true, mode: 'edit', subject })
                  }
                  onDeleteSubject={(subject) => setSubjectToDelete(subject)}
                  onSetCurrentSemester={(sem) =>
                    void handleSetCurrentSemester(sem)
                  }
                  onEditSemester={(sem) =>
                    setSemesterModal({ open: true, mode: 'edit', semester: sem })
                  }
                  onArchiveSemester={(sem) => void handleArchiveSemester(sem)}
                  onRestoreSemester={(sem) => void handleRestoreSemester(sem)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <SubjectFormModal
        isOpen={subjectModal.open}
        onClose={() => setSubjectModal({ open: false })}
        mode={subjectModal.open ? subjectModal.mode : 'create'}
        initialSubject={
          subjectModal.open && subjectModal.mode === 'edit'
            ? subjectModal.subject
            : undefined
        }
        defaultSemesterId={
          subjectModal.open && subjectModal.mode === 'create'
            ? subjectModal.defaultSemesterId
            : undefined
        }
        activeSemesters={activeSemesters}
        archivedSemesters={archivedSemesters}
      />

      <SemesterFormModal
        isOpen={semesterModal.open}
        onClose={() => setSemesterModal({ open: false })}
        mode={semesterModal.open ? semesterModal.mode : 'create'}
        initialSemester={
          semesterModal.open && semesterModal.mode === 'edit'
            ? semesterModal.semester
            : undefined
        }
        defaultAcademicYear={defaultAcademicYear}
        era={era}
        shouldDefaultCurrent={activeSemesters.length === 0}
        onSaved={(saved) => {
          if (semesterModal.open && semesterModal.mode === 'create') {
            setSelectedFilter(saved.id);
          }
        }}
      />

      <ConfirmDialog
        isOpen={subjectToDelete !== null}
        onClose={() => setSubjectToDelete(null)}
        title="ยืนยันการลบรายวิชา"
        description={
          subjectToDelete
            ? `ต้องการลบรายวิชา "${subjectToDelete.name}"${
                subjectToDelete.code ? ` (${subjectToDelete.code})` : ''
              } ใช่หรือไม่? การลบรายวิชานี้จะไม่ลบภาคการศึกษาหรืองานอื่นที่ไม่เกี่ยวข้อง`
            : ''
        }
        confirmLabel="ลบรายวิชา"
        tone="danger"
        onConfirm={async () => {
          if (subjectToDelete) {
            await deleteSubject(subjectToDelete.id);
          }
        }}
      />
    </div>
  );
}
