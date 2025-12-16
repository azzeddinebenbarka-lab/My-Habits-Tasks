import AsyncStorage from '@react-native-async-storage/async-storage';

const AUTH_KEY = '@auth_user';
const ONBOARDING_KEY = '@onboarding_completed';

export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

class AuthService {
  private currentUser: User | null = null;

  async initialize() {
    try {
      const userData = await AsyncStorage.getItem(AUTH_KEY);
      if (userData) {
        this.currentUser = JSON.parse(userData);
      }
    } catch (error) {
      console.error('Error loading user:', error);
    }
  }

  async register(email: string, password: string, name: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Vérifier si l'email existe déjà
      const existingUsers = await this.getAllUsers();
      if (existingUsers.find(u => u.email === email)) {
        return { success: false, error: 'auth.emailExists' };
      }

      // Créer un nouvel utilisateur
      const user: User = {
        id: `user_${Date.now()}`,
        email,
        name,
        createdAt: new Date().toISOString(),
      };

      // Sauvegarder l'utilisateur
      await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(user));
      await AsyncStorage.setItem(`@user_${email}`, JSON.stringify({ password, ...user }));
      
      this.currentUser = user;
      return { success: true };
    } catch (error) {
      console.error('Error registering:', error);
      return { success: false, error: 'auth.registerError' };
    }
  }

  async login(email: string, password: string): Promise<{ success: boolean; error?: string }> {
    try {
      // Récupérer l'utilisateur
      const userData = await AsyncStorage.getItem(`@user_${email}`);
      if (!userData) {
        return { success: false, error: 'auth.invalidCredentials' };
      }

      const user = JSON.parse(userData);
      if (user.password !== password) {
        return { success: false, error: 'auth.invalidCredentials' };
      }

      // Connecter l'utilisateur
      const { password: _, ...userWithoutPassword } = user;
      await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(userWithoutPassword));
      this.currentUser = userWithoutPassword;

      return { success: true };
    } catch (error) {
      console.error('Error logging in:', error);
      return { success: false, error: 'auth.loginError' };
    }
  }

  async logout(): Promise<void> {
    try {
      await AsyncStorage.removeItem(AUTH_KEY);
      this.currentUser = null;
    } catch (error) {
      console.error('Error logging out:', error);
    }
  }

  getCurrentUser(): User | null {
    return this.currentUser;
  }

  isAuthenticated(): boolean {
    return this.currentUser !== null;
  }

  private async getAllUsers(): Promise<User[]> {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const userKeys = keys.filter(key => key.startsWith('@user_'));
      const users = await AsyncStorage.multiGet(userKeys);
      return users.map(([, value]) => {
        if (value) {
          const { password, ...user } = JSON.parse(value);
          return user;
        }
        return null;
      }).filter(Boolean) as User[];
    } catch (error) {
      console.error('Error getting users:', error);
      return [];
    }
  }

  async hasCompletedOnboarding(): Promise<boolean> {
    try {
      const completed = await AsyncStorage.getItem(ONBOARDING_KEY);
      return completed === 'true';
    } catch (error) {
      return false;
    }
  }

  async setOnboardingCompleted(): Promise<void> {
    try {
      await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
    } catch (error) {
      console.error('Error setting onboarding:', error);
    }
  }
}

export const authService = new AuthService();
