import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthStorage } from './auth';
import {
  addChecklistItem,
  addTaskDependency,
  createTask,
  listDependencyRisks,
  listTasks,
  listUpcomingTasks,
  toggleChecklistItem,
  updateTaskStatus,
  updateTaskTimeline
} from './tasks';

class MemoryStorage implements AuthStorage {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

describe('task and timeline flow', () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
  });

  it('creates a task with timeline fields and default status', () => {
    const task = createTask(storage, {
      projectId: 'project_1',
      title: '实现任务浮岛',
      description: '先完成本地任务模型',
      startAt: '2026-06-26T09:00',
      dueAt: '2026-06-26T11:30',
      location: '远程',
      ownerId: 'user_1',
      priority: '高',
      tags: ['timeline']
    });

    expect(task.title).toBe('实现任务浮岛');
    expect(task.status).toBe('未开始');
    expect(task.progress).toBe(0);
    expect(task.priority).toBe('高');
    expect(task.tags).toEqual(['timeline']);
    expect(listTasks(storage, { projectId: 'project_1' })).toHaveLength(1);
  });

  it('rejects blank titles and due times before start times', () => {
    expect(() =>
      createTask(storage, {
        projectId: 'project_1',
        title: ' ',
        startAt: '2026-06-26T09:00',
        dueAt: '2026-06-26T10:00',
        ownerId: 'user_1'
      })
    ).toThrow('任务标题不能为空');

    expect(() =>
      createTask(storage, {
        projectId: 'project_1',
        title: '错误时间',
        startAt: '2026-06-26T11:00',
        dueAt: '2026-06-26T10:00',
        ownerId: 'user_1'
      })
    ).toThrow('截止时间不能早于开始时间');
  });

  it('lists tasks only for the selected project ordered by start time', () => {
    createTask(storage, {
      projectId: 'project_1',
      title: '下午任务',
      startAt: '2026-06-26T15:00',
      dueAt: '2026-06-26T16:00',
      ownerId: 'user_1'
    });
    createTask(storage, {
      projectId: 'project_2',
      title: '其他项目任务',
      startAt: '2026-06-26T08:00',
      dueAt: '2026-06-26T09:00',
      ownerId: 'user_1'
    });
    createTask(storage, {
      projectId: 'project_1',
      title: '上午任务',
      startAt: '2026-06-26T09:00',
      dueAt: '2026-06-26T10:00',
      ownerId: 'user_1'
    });

    expect(listTasks(storage, { projectId: 'project_1' }).map((task) => task.title)).toEqual([
      '上午任务',
      '下午任务'
    ]);
  });

  it('updates task status and progress', () => {
    const task = createTask(storage, {
      projectId: 'project_1',
      title: '更新状态',
      startAt: '2026-06-26T09:00',
      dueAt: '2026-06-26T10:00',
      ownerId: 'user_1'
    });

    const updated = updateTaskStatus(storage, task.id, {
      status: '进行中',
      progress: 45
    });

    expect(updated.status).toBe('进行中');
    expect(updated.progress).toBe(45);
  });

  it('updates task timeline and keeps validation', () => {
    const task = createTask(storage, {
      projectId: 'project_1',
      title: '拖拽任务',
      startAt: '2026-06-26T09:00',
      dueAt: '2026-06-26T10:00',
      ownerId: 'user_1'
    });

    const updated = updateTaskTimeline(storage, task.id, {
      startAt: '2026-06-26T10:00',
      dueAt: '2026-06-26T12:00'
    });

    expect(updated.startAt).toBe('2026-06-26T10:00');
    expect(updated.dueAt).toBe('2026-06-26T12:00');
    expect(() =>
      updateTaskTimeline(storage, task.id, {
        startAt: '2026-06-26T13:00',
        dueAt: '2026-06-26T12:00'
      })
    ).toThrow('截止时间不能早于开始时间');
  });

  it('lists upcoming tasks inside the next 24 hours', () => {
    createTask(storage, {
      projectId: 'project_1',
      title: '即将开始',
      startAt: '2026-06-26T10:00',
      dueAt: '2026-06-26T12:00',
      ownerId: 'user_1'
    });
    createTask(storage, {
      projectId: 'project_1',
      title: '太远了',
      startAt: '2026-06-28T10:00',
      dueAt: '2026-06-28T12:00',
      ownerId: 'user_1'
    });

    const upcoming = listUpcomingTasks(storage, {
      now: new Date('2026-06-26T09:00:00'),
      hours: 24
    });

    expect(upcoming.map((task) => task.title)).toEqual(['即将开始']);
  });

  it('adds and toggles checklist items', () => {
    const task = createTask(storage, {
      projectId: 'project_1',
      title: '检查清单任务',
      startAt: '2026-06-26T09:00',
      dueAt: '2026-06-26T10:00',
      ownerId: 'user_1'
    });

    const withItem = addChecklistItem(storage, task.id, {
      content: '确认时间轴数据',
      userId: 'user_1'
    });

    expect(withItem.checklist).toHaveLength(1);
    expect(withItem.checklist[0].done).toBe(false);

    const toggled = toggleChecklistItem(storage, task.id, withItem.checklist[0].id, {
      done: true,
      userId: 'user_1'
    });

    expect(toggled.checklist[0].done).toBe(true);
    expect(toggled.checklist[0].completedBy).toBe('user_1');
    expect(toggled.checklist[0].completedAt).not.toBeNull();
  });

  it('detects dependent tasks at risk when a prerequisite is delayed', () => {
    const prerequisite = createTask(storage, {
      projectId: 'project_1',
      title: '前置任务',
      startAt: '2026-06-26T09:00',
      dueAt: '2026-06-26T10:00',
      ownerId: 'user_1'
    });
    const dependent = createTask(storage, {
      projectId: 'project_1',
      title: '后续任务',
      startAt: '2026-06-26T10:30',
      dueAt: '2026-06-26T12:00',
      ownerId: 'user_1'
    });

    addTaskDependency(storage, dependent.id, prerequisite.id);
    updateTaskTimeline(storage, prerequisite.id, {
      startAt: '2026-06-26T09:00',
      dueAt: '2026-06-26T11:00'
    });

    const risks = listDependencyRisks(storage, { projectId: 'project_1' });

    expect(risks).toEqual([
      {
        taskId: dependent.id,
        taskTitle: '后续任务',
        dependencyId: prerequisite.id,
        dependencyTitle: '前置任务',
        message: '前置任务 延期到 2026-06-26T11:00，影响 后续任务 的开始时间'
      }
    ]);
  });
});
