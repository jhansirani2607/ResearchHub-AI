import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  AUTH_TOKEN_STORAGE_KEY,
  getApiErrorMessage,
  setUnauthorizedHandler,
} from '../services/api.js';
import {
  fetchCurrentUser,
  loginUser,
  registerUser,
} from '../services/authService.js';

const AuthContext = createContext(null);

function readStoredToken() {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => readStoredToken());
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(readStoredToken()));
  const [authError, setAuthError] = useState(null);

  const clearSession = useCallback(() => {
    writeStoredToken(null);
    setToken(null);
    setUser(null);
    setAuthError(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    let active = true;

    async function verifySession() {
      const storedToken = readStoredToken();
      if (!storedToken) {
        if (active) {
          setUser(null);
          setLoading(false);
        }
        return;
      }

      setLoading(true);
      setAuthError(null);
      try {
        const profile = await fetchCurrentUser();
        if (active) {
          setToken(storedToken);
          setUser(profile);
          setLoading(false);
        }
      } catch (error) {
        if (!active) return;
        if (error?.response?.status === 401) {
          clearSession();
        } else {
          setAuthError(getApiErrorMessage(error));
        }
        setLoading(false);
      }
    }

    verifySession();
    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = useCallback(async ({ email, password }) => {
    const data = await loginUser({ email, password });
    writeStoredToken(data.access_token);
    setToken(data.access_token);
    setUser(data.user);
    setAuthError(null);
    return data.user;
  }, []);

  const register = useCallback(async ({ fullName, email, password }) => {
    const data = await registerUser({ fullName, email, password });
    // Keep user on the Sign In flow after registration so they explicitly log in
    // with their newly created account details.
    return data.user;
  }, []);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const profile = await fetchCurrentUser();
    setUser(profile);
    return profile;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated: Boolean(user && token),
        loading,
        authError,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return context;
}
