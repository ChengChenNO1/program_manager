export interface StoredUser {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface Session {
  id: string;
  userId: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  displayName: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const USERS_KEY = 'pm.mvp.users';
const SESSION_KEY = 'pm.mvp.session';

export async function registerUser(
  storage: AuthStorage,
  input: RegisterInput
): Promise<Session> {
  const email = normalizeEmail(input.email);
  validateEmail(email);
  validatePassword(input.password);

  const users = readUsers(storage);
  if (users.some((user) => user.email === email)) {
    throw new Error('该邮箱已注册');
  }

  const now = new Date().toISOString();
  const user: StoredUser = {
    id: createId('user'),
    email,
    displayName: input.displayName.trim() || email,
    passwordHash: await hashPassword(email, input.password),
    createdAt: now,
    lastLoginAt: now
  };
  users.push(user);
  writeUsers(storage, users);

  const session = createSession(user);
  writeSession(storage, session);
  return session;
}

export async function loginUser(storage: AuthStorage, input: LoginInput): Promise<Session> {
  const email = normalizeEmail(input.email);
  const users = readUsers(storage);
  const user = users.find((candidate) => candidate.email === email);

  if (!user || user.passwordHash !== (await hashPassword(email, input.password))) {
    throw new Error('邮箱或密码不正确');
  }

  user.lastLoginAt = new Date().toISOString();
  writeUsers(storage, users);

  const session = createSession(user);
  writeSession(storage, session);
  return session;
}

export function logoutUser(storage: AuthStorage): void {
  storage.removeItem(SESSION_KEY);
}

export function restoreSession(storage: AuthStorage): Session | null {
  const rawSession = storage.getItem(SESSION_KEY);
  if (!rawSession) {
    return null;
  }

  try {
    const session = JSON.parse(rawSession) as Session;
    const userExists = readUsers(storage).some((user) => user.id === session.userId);
    return userExists ? session : null;
  } catch {
    storage.removeItem(SESSION_KEY);
    return null;
  }
}

function readUsers(storage: AuthStorage): StoredUser[] {
  const rawUsers = storage.getItem(USERS_KEY);
  if (!rawUsers) {
    return [];
  }

  try {
    return JSON.parse(rawUsers) as StoredUser[];
  } catch {
    return [];
  }
}

function writeUsers(storage: AuthStorage, users: StoredUser[]): void {
  storage.setItem(USERS_KEY, JSON.stringify(users));
}

function writeSession(storage: AuthStorage, session: Session): void {
  storage.setItem(SESSION_KEY, JSON.stringify(session));
}

function createSession(user: StoredUser): Session {
  return {
    id: createId('session'),
    userId: user.id,
    email: user.email,
    displayName: user.displayName,
    createdAt: new Date().toISOString()
  };
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function validateEmail(email: string): void {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('请输入有效邮箱');
  }
}

function validatePassword(password: string): void {
  if (password.length < 6) {
    throw new Error('密码至少需要 6 位');
  }
}

async function hashPassword(email: string, password: string): Promise<string> {
  const payload = new TextEncoder().encode(`pm-mvp:${email}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', payload);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function createId(prefix: string): string {
  if (typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }

  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}
