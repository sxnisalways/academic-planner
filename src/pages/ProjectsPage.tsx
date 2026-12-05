import { useEffect, useState } from 'react';
import { Archive, FolderKanban, Plus } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import {
  archiveProject,
  deleteProject,
  deleteTask,
  restoreProject,
} from '@/database';
import type { AcademicDataState } from '@/hooks';
import type { CalendarEra, Milestone, Project, Task } from '@/types';
import { cn, type BangkokNowParts } from '@/utils';
import { PageHeader } from '@/components/layout';
import {
  MilestoneFormModal,
  ProjectCard,
  ProjectDetailPanel,
  ProjectFormModal,
} from '@/components/projects';
import {
  TaskDetailModal,
  TaskFormModal,
  type TaskFormPreset,
} from '@/components/tasks';
import { ConfirmDialog, EmptyState, SurfaceCard } from '@/components/ui';

export interface ProjectsPageProps {
  now: BangkokNowParts;
  era: CalendarEra;
  data: AcademicDataState;
}

type ProjectModalState =
  | { open: false }
  | { open: true; mode: 'create' }
  | { open: true; mode: 'edit'; project: Project };

type MilestoneModalState =
  | { open: false }
  | { open: true; mode: 'create'; projectId: string }
  | { open: true; mode: 'edit'; projectId: string; milestone: Milestone };

type TaskModalState =
  | { open: false }
  | { open: true; mode: 'create'; preset?: TaskFormPreset }
  | { open: true; mode: 'edit'; task: Task };

export function ProjectsPage({ now, era, data }: ProjectsPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null,
  );
  const [projectModal, setProjectModal] = useState<ProjectModalState>({
    open: false,
  });
  const [milestoneModal, setMilestoneModal] = useState<MilestoneModalState>({
    open: false,
  });
  const [taskModal, setTaskModal] = useState<TaskModalState>({ open: false });
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);

  const requestedProjectId = searchParams.get('project');

  useEffect(() => {
    if (!requestedProjectId) {
      return;
    }
    const found = data.projectById.get(requestedProjectId);
    if (found) {
      setTab(found.isArchived ? 'archived' : 'active');
      setSelectedProjectId(found.id);
    }
  }, [requestedProjectId, data.projectById]);

  const displayedProjects =
    tab === 'active' ? data.activeProjects : data.archivedProjects;

  const selectedProject =
    displayedProjects.find((p) => p.id === selectedProjectId) ??
    displayedProjects[0] ??
    null;

  const handleSelectProject = (projectId: string) => {
    setSelectedProjectId(projectId);
    if (requestedProjectId) {
      setSearchParams({}, { replace: true });
    }
  };

  const detailTask = detailTaskId
    ? data.tasks.find((t) => t.id === detailTaskId) ?? null
    : null;

  return (
    <div>
      <PageHeader
        title="โปรเจกต์"
        subtitle="วางแผนโปรเจกต์ระยะยาว ติดตามไมล์สโตน ไทม์ไลน์ และงานย่อย"
        trailing={
          <button
            type="button"
            onClick={() => setProjectModal({ open: true, mode: 'create' })}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-accent-hover"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>สร้างโปรเจกต์</span>
          </button>
        }
      />

      <div className="space-y-6">
        {/* Active / Archived Tabs */}
        <div
          role="tablist"
          aria-label="สถานะโปรเจกต์"
          className="inline-flex rounded-xl border border-border-subtle bg-surface p-1 shadow-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'active'}
            onClick={() => setTab('active')}
            className={cn(
              'min-h-[40px] rounded-lg px-4 text-xs font-medium transition-colors sm:text-sm',
              tab === 'active'
                ? 'bg-accent-soft text-accent'
                : 'text-ink-secondary hover:text-ink-primary',
            )}
          >
            กำลังดำเนินการ ({data.activeProjects.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'archived'}
            onClick={() => setTab('archived')}
            className={cn(
              'inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-4 text-xs font-medium transition-colors sm:text-sm',
              tab === 'archived'
                ? 'bg-accent-soft text-accent'
                : 'text-ink-secondary hover:text-ink-primary',
            )}
          >
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            <span>คลังเก็บ ({data.archivedProjects.length})</span>
          </button>
        </div>

        {displayedProjects.length === 0 ? (
          <SurfaceCard padding="lg">
            <EmptyState
              icon={<FolderKanban className="h-5 w-5" aria-hidden="true" />}
              title={
                tab === 'active'
                  ? 'ยังไม่มีโปรเจกต์ที่กำลังดำเนินการ'
                  : 'ยังไม่มีโปรเจกต์ในคลังเก็บ'
              }
              description={
                tab === 'active'
                  ? 'สร้างโปรเจกต์ระยะยาวเพื่อจัดการไมล์สโตน ไทม์ไลน์ และงานที่เกี่ยวข้องในที่เดียว'
                  : 'โปรเจกต์ที่คุณเก็บเข้าคลังจะถูกเก็บรักษาไว้ที่นี่และสามารถกู้คืนได้ทุกเมื่อ'
              }
              footer={
                tab === 'active' ? (
                  <button
                    type="button"
                    onClick={() =>
                      setProjectModal({ open: true, mode: 'create' })
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-medium text-white hover:bg-accent-hover"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>สร้างโปรเจกต์แรก</span>
                  </button>
                ) : undefined
              }
            />
          </SurfaceCard>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {displayedProjects.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  subject={
                    project.subjectId
                      ? data.subjectById.get(project.subjectId)
                      : undefined
                  }
                  semester={
                    project.semesterId
                      ? data.semesterById.get(project.semesterId)
                      : undefined
                  }
                  tasks={data.tasksByProjectId.get(project.id) ?? []}
                  milestones={data.milestonesByProjectId.get(project.id) ?? []}
                  era={era}
                  isSelected={selectedProject?.id === project.id}
                  onSelect={(p) => handleSelectProject(p.id)}
                  onEdit={(p) =>
                    setProjectModal({ open: true, mode: 'edit', project: p })
                  }
                  onArchiveToggle={(p) =>
                    void (p.isArchived
                      ? restoreProject(p.id)
                      : archiveProject(p.id))
                  }
                  onDelete={(p) => setProjectToDelete(p)}
                />
              ))}
            </div>

            {selectedProject ? (
              <ProjectDetailPanel
                project={selectedProject}
                allProjects={displayedProjects}
                subject={
                  selectedProject.subjectId
                    ? data.subjectById.get(selectedProject.subjectId)
                    : undefined
                }
                semester={
                  selectedProject.semesterId
                    ? data.semesterById.get(selectedProject.semesterId)
                    : undefined
                }
                milestones={
                  data.milestonesByProjectId.get(selectedProject.id) ?? []
                }
                tasks={data.tasksByProjectId.get(selectedProject.id) ?? []}
                subtasksByTaskId={data.subtasksByTaskId}
                subjectById={data.subjectById}
                projectById={data.projectById}
                todayIso={now.isoDate}
                era={era}
                onSelectProject={handleSelectProject}
                onEditProject={(p) =>
                  setProjectModal({ open: true, mode: 'edit', project: p })
                }
                onDeleteProject={(p) => setProjectToDelete(p)}
                onAddMilestone={() =>
                  setMilestoneModal({
                    open: true,
                    mode: 'create',
                    projectId: selectedProject.id,
                  })
                }
                onEditMilestone={(ms) =>
                  setMilestoneModal({
                    open: true,
                    mode: 'edit',
                    projectId: selectedProject.id,
                    milestone: ms,
                  })
                }
                onAddTask={() =>
                  setTaskModal({
                    open: true,
                    mode: 'create',
                    preset: {
                      projectId: selectedProject.id,
                      subjectId: selectedProject.subjectId,
                      category: 'project',
                    },
                  })
                }
                onOpenTaskDetail={(t) => setDetailTaskId(t.id)}
                onEditTask={(t) =>
                  setTaskModal({ open: true, mode: 'edit', task: t })
                }
                onDeleteTask={(t) => setTaskToDelete(t)}
              />
            ) : null}
          </>
        )}
      </div>

      {/* Modals */}
      <ProjectFormModal
        isOpen={projectModal.open}
        onClose={() => setProjectModal({ open: false })}
        mode={projectModal.open ? projectModal.mode : 'create'}
        initialProject={
          projectModal.open && projectModal.mode === 'edit'
            ? projectModal.project
            : undefined
        }
        subjects={data.subjects}
        semesters={data.semesters}
        era={era}
        onSaved={(saved) => setSelectedProjectId(saved.id)}
      />

      {milestoneModal.open ? (
        <MilestoneFormModal
          isOpen={milestoneModal.open}
          onClose={() => setMilestoneModal({ open: false })}
          mode={milestoneModal.mode}
          projectId={milestoneModal.projectId}
          initialMilestone={
            milestoneModal.mode === 'edit'
              ? milestoneModal.milestone
              : undefined
          }
          era={era}
        />
      ) : null}

      <TaskFormModal
        isOpen={taskModal.open}
        onClose={() => setTaskModal({ open: false })}
        mode={taskModal.open ? taskModal.mode : 'create'}
        initialTask={
          taskModal.open && taskModal.mode === 'edit'
            ? taskModal.task
            : undefined
        }
        preset={
          taskModal.open && taskModal.mode === 'create'
            ? taskModal.preset
            : undefined
        }
        subjects={data.subjects}
        projects={data.projects}
        milestones={data.milestones}
        era={era}
      />

      <TaskDetailModal
        task={detailTask}
        onClose={() => setDetailTaskId(null)}
        onEdit={(t) => setTaskModal({ open: true, mode: 'edit', task: t })}
        subject={
          detailTask?.subjectId
            ? data.subjectById.get(detailTask.subjectId)
            : undefined
        }
        project={
          detailTask?.projectId
            ? data.projectById.get(detailTask.projectId)
            : undefined
        }
        milestone={
          detailTask?.milestoneId
            ? data.milestoneById.get(detailTask.milestoneId)
            : undefined
        }
        subtasks={
          detailTask ? data.subtasksByTaskId.get(detailTask.id) ?? [] : []
        }
        todayIso={now.isoDate}
        era={era}
      />

      <ConfirmDialog
        isOpen={projectToDelete !== null}
        onClose={() => setProjectToDelete(null)}
        title="ยืนยันการลบโปรเจกต์"
        description={
          projectToDelete
            ? `ต้องการลบโปรเจกต์ "${projectToDelete.title}" และไมล์สโตนในโปรเจกต์นี้ใช่หรือไม่? งานทั้งหมดที่เคยผูกกับโปรเจกต์จะยังคงถูกเก็บรักษาไว้ (ยกเลิกการผูกโปรเจกต์โดยไม่ถูกลบ)`
            : ''
        }
        confirmLabel="ลบโปรเจกต์"
        tone="danger"
        onConfirm={async () => {
          if (projectToDelete) {
            await deleteProject(projectToDelete.id);
            if (selectedProjectId === projectToDelete.id) {
              setSelectedProjectId(null);
            }
          }
        }}
      />

      <ConfirmDialog
        isOpen={taskToDelete !== null}
        onClose={() => setTaskToDelete(null)}
        title="ยืนยันการลบงาน"
        description={
          taskToDelete
            ? `ต้องการลบงาน "${taskToDelete.title}" รวมถึงงานย่อยทั้งหมดในงานนี้ใช่หรือไม่? การลบนี้จะไม่ลบโปรเจกต์หรือรายวิชา`
            : ''
        }
        confirmLabel="ลบงาน"
        tone="danger"
        onConfirm={async () => {
          if (taskToDelete) {
            await deleteTask(taskToDelete.id);
            if (detailTaskId === taskToDelete.id) {
              setDetailTaskId(null);
            }
          }
        }}
      />
    </div>
  );
}
