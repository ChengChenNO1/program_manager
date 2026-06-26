import type { AuthStorage } from './auth';

export type TaskStatus = '未开始' | '进行中' | '暂停' | '延期' | '已完成';
export type TaskPriority = '低' | '中' | '高';

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  startAt: string;
  dueAt: string;
  location: string;
  ownerId: string;
  progress: number;
  tags: string[];
  checklist: ChecklistItem[];
  dependencyIds: string[];
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChecklistItem {
  id: string;
  content: string;
  done: boolean;
  createdBy: string;
  completedBy: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface CreateTaskInput {
  projectId: string;
  title: string;
  description?: string;
  startAt: string;
  dueAt: string;
  location?: string;
  ownerId: string;
  priority?: TaskPriority;
  tags?: string[];
}

export interface ListTasksOptions {
  projectId: string;
}

export interface UpdateTaskStatusInput {
  status: TaskStatus;
  progress?: number;
}

export interface UpdateTaskTimelineInput {
  startAt: string;
  dueAt: string;
}

export interface ListUpcomingTasksOptions {
  now: Date;
  hours: number;
}

export interface AddChecklistItemInput {
  content: string;
  userId: string;
}

export interface ToggleChecklistItemInput {
  done: boolean;
  userId: string;
}

export interface DependencyRisk {
  taskId: string;
  taskTitle: string;
  dependencyId: string;
  dependencyTitle: string;
  message: string;
}

export interface ListDependencyRisksOptions {
  projectId: string;
}

const TASKS_KEY = 'pm.mvp.tasks';

export function createTask(storage: AuthStorage, input: CreateTaskInput): Task {
  const title = input.title.trim();
  if (!title) {
    throw new Error('任务标题不能为空');
  }
  validateTimeline(input.startAt, input.dueAt);

  const now = new Date().toISOString();
  const tasks = readTasks(storage);
  const task: Task = {
    id: createId('task'),
    projectId: input.projectId,
    title,
    description: input.description?.trim() ?? '',
    status: '未开始',
    priority: input.priority ?? '中',
    startAt: input.startAt,
    dueAt: input.dueAt,
    location: input.location?.trim() ?? '',
    ownerId: input.ownerId,
    progress: 0,
    tags: input.tags ?? [],
    checklist: [],
    dependencyIds: [],
    deletedAt: null,
    createdAt: now,
    updatedAt: now
  };

  tasks.push(task);
  writeTasks(storage, tasks);
  return task;
}

export function listTasks(storage: AuthStorage, options: ListTasksOptions): Task[] {
  return readTasks(storage)
    .filter((task) => task.projectId === options.projectId)
    .filter((task) => task.deletedAt === null)
    .sort((left, right) => left.startAt.localeCompare(right.startAt));
}

export function updateTaskStatus(
  storage: AuthStorage,
  taskId: string,
  input: UpdateTaskStatusInput
): Task {
  return updateTask(storage, taskId, (task) => ({
    ...task,
    status: input.status,
    progress: clampProgress(input.progress ?? task.progress),
    updatedAt: new Date().toISOString()
  }));
}

export function updateTaskTimeline(
  storage: AuthStorage,
  taskId: string,
  input: UpdateTaskTimelineInput
): Task {
  validateTimeline(input.startAt, input.dueAt);

  return updateTask(storage, taskId, (task) => ({
    ...task,
    startAt: input.startAt,
    dueAt: input.dueAt,
    updatedAt: new Date().toISOString()
  }));
}

export function listUpcomingTasks(
  storage: AuthStorage,
  options: ListUpcomingTasksOptions
): Task[] {
  const start = options.now.getTime();
  const end = start + options.hours * 60 * 60 * 1000;

  return readTasks(storage)
    .filter((task) => task.deletedAt === null)
    .filter((task) => task.status !== '已完成')
    .filter((task) => {
      const taskStart = new Date(task.startAt).getTime();
      return taskStart >= start && taskStart <= end;
    })
    .sort((left, right) => left.startAt.localeCompare(right.startAt));
}

export function addChecklistItem(
  storage: AuthStorage,
  taskId: string,
  input: AddChecklistItemInput
): Task {
  const content = input.content.trim();
  if (!content) {
    throw new Error('检查项内容不能为空');
  }

  return updateTask(storage, taskId, (task) => ({
    ...task,
    checklist: [
      ...task.checklist,
      {
        id: createId('checklist'),
        content,
        done: false,
        createdBy: input.userId,
        completedBy: null,
        completedAt: null,
        createdAt: new Date().toISOString()
      }
    ],
    updatedAt: new Date().toISOString()
  }));
}

export function toggleChecklistItem(
  storage: AuthStorage,
  taskId: string,
  checklistItemId: string,
  input: ToggleChecklistItemInput
): Task {
  return updateTask(storage, taskId, (task) => ({
    ...task,
    checklist: task.checklist.map((item) =>
      item.id === checklistItemId
        ? {
            ...item,
            done: input.done,
            completedBy: input.done ? input.userId : null,
            completedAt: input.done ? new Date().toISOString() : null
          }
        : item
    ),
    updatedAt: new Date().toISOString()
  }));
}

export function addTaskDependency(
  storage: AuthStorage,
  taskId: string,
  dependencyId: string
): Task {
  if (taskId === dependencyId) {
    throw new Error('任务不能依赖自身');
  }

  return updateTask(storage, taskId, (task) => ({
    ...task,
    dependencyIds: task.dependencyIds.includes(dependencyId)
      ? task.dependencyIds
      : [...task.dependencyIds, dependencyId],
    updatedAt: new Date().toISOString()
  }));
}

export function listDependencyRisks(
  storage: AuthStorage,
  options: ListDependencyRisksOptions
): DependencyRisk[] {
  const projectTasks = readTasks(storage).filter(
    (task) => task.projectId === options.projectId && task.deletedAt === null
  );
  const tasksById = new Map(projectTasks.map((task) => [task.id, task]));
  const risks: DependencyRisk[] = [];

  for (const task of projectTasks) {
    for (const dependencyId of task.dependencyIds) {
      const dependency = tasksById.get(dependencyId);
      if (!dependency) {
        continue;
      }

      if (new Date(dependency.dueAt).getTime() > new Date(task.startAt).getTime()) {
        risks.push({
          taskId: task.id,
          taskTitle: task.title,
          dependencyId: dependency.id,
          dependencyTitle: dependency.title,
          message: `${dependency.title} 延期到 ${dependency.dueAt}，影响 ${task.title} 的开始时间`
        });
      }
    }
  }

  return risks;
}

function readTasks(storage: AuthStorage): Task[] {
  const rawTasks = storage.getItem(TASKS_KEY);
  if (!rawTasks) {
    return [];
  }

  try {
    return (JSON.parse(rawTasks) as Task[]).map(normalizeTask);
  } catch {
    return [];
  }
}

function writeTasks(storage: AuthStorage, tasks: Task[]): void {
  storage.setItem(TASKS_KEY, JSON.stringify(tasks));
}

function updateTask(
  storage: AuthStorage,
  taskId: string,
  updater: (task: Task) => Task
): Task {
  const tasks = readTasks(storage);
  const index = tasks.findIndex((task) => task.id === taskId);
  if (index === -1) {
    throw new Error('任务不存在');
  }

  const updated = updater(tasks[index]);
  tasks[index] = updated;
  writeTasks(storage, tasks);
  return updated;
}

function validateTimeline(startAt: string, dueAt: string): void {
  const start = new Date(startAt).getTime();
  const due = new Date(dueAt).getTime();

  if (!Number.isFinite(start) || !Number.isFinite(due)) {
    throw new Error('任务时间无效');
  }

  if (due < start) {
    throw new Error('截止时间不能早于开始时间');
  }
}

function clampProgress(progress: number): number {
  return Math.min(100, Math.max(0, Math.round(progress)));
}

function createId(prefix: string): string {
  if (typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }

  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}

function normalizeTask(task: Task): Task {
  return {
    ...task,
    checklist: task.checklist ?? [],
    dependencyIds: task.dependencyIds ?? []
  };
}
