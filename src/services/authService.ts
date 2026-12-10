import AsyncStorage from '@react-native-async-storage/async-storage';
import { generateId } from '../utils/helpers';

const AUTH_KEY = '@auth_user';
const PROFILES_KEY = '@local_profiles';
const LEGACY_USER_PREFIX = '@user_';

export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

const parseStored = (value: string | null | undefined): unknown => {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const readProfile = (value: unknown): User | null => {
  if (!value || typeof value !== 'object') return null;
  const profile = value as Partial<User>;
  if (typeof profile.id !== 'string' || !profile.id || typeof profile.name !== 'string' || !profile.name.trim()) return null;
  return {
    id: profile.id,
    name: profile.name,
    email: typeof profile.email === 'string' ? profile.email : '',
    createdAt: typeof profile.createdAt === 'string' ? profile.createdAt : new Date().toISOString(),
  };
};

class AuthService {
  private currentUser: User | null = null;
  private profiles: User[] = [];
  private listeners = new Set<() => void>();

  async initialize(): Promise<void> {
    const keys = await AsyncStorage.getAllKeys();
    const legacyKeys = keys.filter(key => key.startsWith(LEGACY_USER_PREFIX));
    const values = new Map(await AsyncStorage.multiGet([AUTH_KEY, PROFILES_KEY, ...legacyKeys]));
    const storedProfiles = parseStored(values.get(PROFILES_KEY));
    const profiles = new Map<string, User>();
    for (const value of Array.isArray(storedProfiles) ? storedProfiles : []) {
      const profile = readProfile(value);
      if (profile) profiles.set(profile.id, profile);
    }

    for (const key of legacyKeys) {
      const profile = readProfile(parseStored(values.get(key)));
      if (profile && !profiles.has(profile.id)) profiles.set(profile.id, profile);
    }
    const savedSession = readProfile(parseStored(values.get(AUTH_KEY)));
    const missingProfile = savedSession && !profiles.has(savedSession.id);
    if (savedSession && missingProfile) profiles.set(savedSession.id, savedSession);
    const session = savedSession ? profiles.get(savedSession.id) ?? null : null;

    if (legacyKeys.length || missingProfile) {
      await AsyncStorage.setItem(PROFILES_KEY, JSON.stringify([...profiles.values()]));
    }
    if (session && JSON.stringify(session) !== values.get(AUTH_KEY)) {
      await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(session));
    } else if (!session && values.get(AUTH_KEY)) {
      await AsyncStorage.removeItem(AUTH_KEY);
    }
    if (legacyKeys.length) await AsyncStorage.multiRemove(legacyKeys);

    this.profiles = [...profiles.values()];
    this.setCurrentUser(session);
  }

  getProfiles(): readonly User[] {
    return this.profiles;
  }

  async createProfile(name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Profile name is required');
    const profile = { id: generateId('user_'), email: '', name: trimmed, createdAt: new Date().toISOString() };
    const profiles = [...this.profiles, profile];
    await AsyncStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
    this.profiles = profiles;
    await this.openProfile(profile.id);
  }

  async openProfile(id: string): Promise<void> {
    const profile = this.profiles.find(user => user.id === id);
    if (!profile) throw new Error('Local profile was not found');
    await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(profile));
    this.setCurrentUser(profile);
  }

  async updateCurrentProfile(name: string, email: string): Promise<void> {
    const user = this.currentUser;
    if (!user) return;
    const profile = { ...user, name: name.trim() || user.name, email: email.trim() };
    const profiles = this.profiles.map(item => item.id === user.id ? profile : item);
    await AsyncStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
    this.profiles = profiles;
    await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(profile));
    this.setCurrentUser(profile);
  }

  async logout(): Promise<void> {
    await AsyncStorage.removeItem(AUTH_KEY);
    this.setCurrentUser(null);
  }

  getCurrentUser = (): User | null => this.currentUser;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private setCurrentUser(user: User | null): void {
    this.currentUser = user;
    for (const listener of this.listeners) listener();
  }
}

export const authService = new AuthService();
