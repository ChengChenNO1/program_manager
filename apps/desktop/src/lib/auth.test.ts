import { beforeEach, describe, expect, it } from 'vitest';
import {
  type AuthStorage,
  loginUser,
  logoutUser,
  registerUser,
  restoreSession
} from './auth';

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

describe('auth account and session flow', () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
  });

  it('rejects invalid email and short password during registration', async () => {
    await expect(
      registerUser(storage, {
        email: 'not-an-email',
        password: '12345',
        displayName: '测试用户'
      })
    ).rejects.toThrow('请输入有效邮箱');
  });

  it('registers a user and stores the current session', async () => {
    const session = await registerUser(storage, {
      email: 'owner@example.com',
      password: 'secret12',
      displayName: '项目负责人'
    });

    expect(session.email).toBe('owner@example.com');
    expect(session.displayName).toBe('项目负责人');
    expect(restoreSession(storage)?.userId).toBe(session.userId);
  });

  it('rejects duplicate registration by email', async () => {
    await registerUser(storage, {
      email: 'owner@example.com',
      password: 'secret12',
      displayName: '项目负责人'
    });

    await expect(
      registerUser(storage, {
        email: 'OWNER@example.com',
        password: 'secret12',
        displayName: '重复用户'
      })
    ).rejects.toThrow('该邮箱已注册');
  });

  it('logs in an existing user and refreshes the session', async () => {
    await registerUser(storage, {
      email: 'owner@example.com',
      password: 'secret12',
      displayName: '项目负责人'
    });
    logoutUser(storage);

    const session = await loginUser(storage, {
      email: 'owner@example.com',
      password: 'secret12'
    });

    expect(session.email).toBe('owner@example.com');
    expect(restoreSession(storage)?.id).toBe(session.id);
  });

  it('clears the current session on logout', async () => {
    await registerUser(storage, {
      email: 'owner@example.com',
      password: 'secret12',
      displayName: '项目负责人'
    });

    logoutUser(storage);

    expect(restoreSession(storage)).toBeNull();
  });

  it('returns null when restoring without a stored session', () => {
    expect(restoreSession(storage)).toBeNull();
  });
});
