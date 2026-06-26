import type { AuthStorage } from './auth';

export type ProjectVisibility = 'private' | 'open';

export interface Project {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  visibility: ProjectVisibility;
  statuses: string[];
  favorite: boolean;
  archivedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProjectInput {
  ownerId: string;
  name: string;
  description?: string;
  visibility: ProjectVisibility;
}

export interface ListProjectsOptions {
  ownerId: string;
  query?: string;
  includeArchived?: boolean;
}

const PROJECTS_KEY = 'pm.mvp.projects';
const DEFAULT_STATUSES = ['未开始', '进行中', '暂停', '延期', '已完成', '归档'];

export function createProject(storage: AuthStorage, input: CreateProjectInput): Project {
  const name = input.name.trim();
  if (!name) {
    throw new Error('项目名称不能为空');
  }

  const now = new Date().toISOString();
  const projects = readProjects(storage);
  const project: Project = {
    id: createId('project'),
    ownerId: input.ownerId,
    name,
    description: input.description?.trim() ?? '',
    visibility: input.visibility,
    statuses: [...DEFAULT_STATUSES],
    favorite: false,
    archivedAt: null,
    deletedAt: null,
    createdAt: now,
    updatedAt: now
  };

  projects.push(project);
  writeProjects(storage, projects);
  return project;
}

export function listProjects(storage: AuthStorage, options: ListProjectsOptions): Project[] {
  const query = options.query?.trim().toLowerCase() ?? '';

  return readProjects(storage)
    .filter((project) => project.ownerId === options.ownerId)
    .filter((project) => project.deletedAt === null)
    .filter((project) => options.includeArchived || project.archivedAt === null)
    .filter((project) => !query || matchesQuery(project, query))
    .sort((left, right) => {
      if (left.favorite !== right.favorite) {
        return left.favorite ? -1 : 1;
      }

      return right.updatedAt.localeCompare(left.updatedAt);
    });
}

export function toggleProjectFavorite(
  storage: AuthStorage,
  projectId: string,
  favorite: boolean
): Project {
  return updateProject(storage, projectId, (project) => ({
    ...project,
    favorite,
    updatedAt: new Date().toISOString()
  }));
}

export function archiveProject(storage: AuthStorage, projectId: string): Project {
  return updateProject(storage, projectId, (project) => {
    const now = new Date().toISOString();
    return {
      ...project,
      archivedAt: now,
      updatedAt: now
    };
  });
}

export function restoreProject(storage: AuthStorage, projectId: string): Project {
  return updateProject(storage, projectId, (project) => ({
    ...project,
    archivedAt: null,
    updatedAt: new Date().toISOString()
  }));
}

export function softDeleteProject(storage: AuthStorage, projectId: string): Project {
  return updateProject(storage, projectId, (project) => {
    const now = new Date().toISOString();
    return {
      ...project,
      deletedAt: now,
      updatedAt: now
    };
  });
}

function readProjects(storage: AuthStorage): Project[] {
  const rawProjects = storage.getItem(PROJECTS_KEY);
  if (!rawProjects) {
    return [];
  }

  try {
    return JSON.parse(rawProjects) as Project[];
  } catch {
    return [];
  }
}

function writeProjects(storage: AuthStorage, projects: Project[]): void {
  storage.setItem(PROJECTS_KEY, JSON.stringify(projects));
}

function updateProject(
  storage: AuthStorage,
  projectId: string,
  updater: (project: Project) => Project
): Project {
  const projects = readProjects(storage);
  const index = projects.findIndex((project) => project.id === projectId);
  if (index === -1) {
    throw new Error('项目不存在');
  }

  const updated = updater(projects[index]);
  projects[index] = updated;
  writeProjects(storage, projects);
  return updated;
}

function matchesQuery(project: Project, query: string): boolean {
  return (
    project.name.toLowerCase().includes(query) ||
    project.description.toLowerCase().includes(query)
  );
}

function createId(prefix: string): string {
  if (typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }

  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}
