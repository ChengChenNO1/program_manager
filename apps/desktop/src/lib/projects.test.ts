import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthStorage } from './auth';
import {
  archiveProject,
  createProject,
  listProjects,
  restoreProject,
  softDeleteProject,
  toggleProjectFavorite
} from './projects';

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

describe('project management flow', () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
  });

  it('creates a project with default statuses and owner scope', () => {
    const project = createProject(storage, {
      ownerId: 'user_1',
      name: '桌面端 MVP',
      description: '基础工程与项目管理入口',
      visibility: 'private'
    });

    expect(project.name).toBe('桌面端 MVP');
    expect(project.ownerId).toBe('user_1');
    expect(project.visibility).toBe('private');
    expect(project.statuses).toEqual(['未开始', '进行中', '暂停', '延期', '已完成', '归档']);
    expect(listProjects(storage, { ownerId: 'user_1' })).toHaveLength(1);
    expect(listProjects(storage, { ownerId: 'user_2' })).toHaveLength(0);
  });

  it('rejects blank project names', () => {
    expect(() =>
      createProject(storage, {
        ownerId: 'user_1',
        name: ' ',
        visibility: 'open'
      })
    ).toThrow('项目名称不能为空');
  });

  it('filters active projects by case-insensitive query', () => {
    createProject(storage, {
      ownerId: 'user_1',
      name: 'Timeline Engine',
      visibility: 'private'
    });
    createProject(storage, {
      ownerId: 'user_1',
      name: '邮件邀请',
      visibility: 'open'
    });

    const results = listProjects(storage, { ownerId: 'user_1', query: 'time' });

    expect(results.map((project) => project.name)).toEqual(['Timeline Engine']);
  });

  it('toggles favorite status', () => {
    const project = createProject(storage, {
      ownerId: 'user_1',
      name: '收藏测试',
      visibility: 'private'
    });

    expect(toggleProjectFavorite(storage, project.id, true).favorite).toBe(true);
    expect(listProjects(storage, { ownerId: 'user_1' })[0].favorite).toBe(true);
  });

  it('archives and restores a project', () => {
    const project = createProject(storage, {
      ownerId: 'user_1',
      name: '归档测试',
      visibility: 'private'
    });

    archiveProject(storage, project.id);

    expect(listProjects(storage, { ownerId: 'user_1' })).toHaveLength(0);
    expect(listProjects(storage, { ownerId: 'user_1', includeArchived: true })).toHaveLength(1);

    restoreProject(storage, project.id);

    expect(listProjects(storage, { ownerId: 'user_1' })).toHaveLength(1);
  });

  it('soft deletes a project from all normal lists', () => {
    const project = createProject(storage, {
      ownerId: 'user_1',
      name: '删除测试',
      visibility: 'private'
    });

    softDeleteProject(storage, project.id);

    expect(listProjects(storage, { ownerId: 'user_1' })).toHaveLength(0);
    expect(listProjects(storage, { ownerId: 'user_1', includeArchived: true })).toHaveLength(0);
  });
});
