'use client';

import type { StudyCheckpoint, StudyCourse, TaskItem } from '@/lib/types';
import { GHOST_BUTTON } from './studyUi';

export function CheckpointTaskButton({
  checkpoint,
  course,
  tasks,
  onCreateTask,
  onOpenTasks,
}: {
  checkpoint: StudyCheckpoint;
  course: StudyCourse;
  tasks: TaskItem[];
  onCreateTask: (checkpoint: StudyCheckpoint, course: StudyCourse) => void;
  onOpenTasks: () => void;
}) {
  const linked = checkpoint.linkedTaskId
    ? tasks.find((task) => task.id === checkpoint.linkedTaskId)
    : undefined;

  if (linked) {
    return (
      <button type="button" onClick={onOpenTasks} className={GHOST_BUTTON}>
        Ver tarea
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onCreateTask(checkpoint, course)}
      className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[0.65rem] font-bold text-ink transition-colors hover:border-accent hover:text-accent-ink"
    >
      → Tarea
    </button>
  );
}
