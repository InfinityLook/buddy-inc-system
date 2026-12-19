import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { CooperationType, RankDefinition, RankId, UserProfile } from '../types/user';
import { BASE_RANKS } from '../../config/ranks';

interface AuthContextValue {
  isAuthenticated: boolean;
  isBooting: boolean;
  user: UserProfile;
  ranks: RankDefinition[];
  loginMock: () => Promise<void>;
  logoutMock: () => void;
  assignRank: (rankId: RankId, cooperation?: CooperationType) => Promise<void>;
  createStaffRank: (label: string, accentColor?: string) => Promise<void>;
  refreshData: () => Promise<void>;
}

const FALLBACK_USER: UserProfile = {
  id: 'usr-1',
  fullName: 'Jan Novák',
  rankId: 'vedeni',
  department: 'Vedení',
  cooperation: 'HPP'
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isBooting, setIsBooting] = useState(false);
  const [user, setUser] = useState<UserProfile>(FALLBACK_USER);
  const [ranks, setRanks] = useState<RankDefinition[]>(BASE_RANKS);

  const refreshData = useCallback(async () => {
    const [u, r] = await Promise.all([apiClient.getCurrentUser(), apiClient.listRanks()]);
    setUser(u);
    setRanks(r);
  }, []);

  useEffect(() => {
    refreshData().catch(() => {});
  }, [refreshData]);

  const loginMock = useCallback(async () => {
    setIsBooting(true);
    await new Promise((res) => setTimeout(res, 550));
    await refreshData();
    setIsAuthenticated(true);
    setIsBooting(false);
  }, [refreshData]);

  const logoutMock = useCallback(() => {
    setIsAuthenticated(false);
  }, []);

  const assignRank = useCallback(async (rankId: RankId, cooperation?: CooperationType) => {
    const updated = await apiClient.assignUserRank(user.id, rankId, cooperation);
    setUser(updated);
  }, [user.id]);

  const createStaffRank = useCallback(async (label: string, accentColor?: string) => {
    await apiClient.createStaffRank(label, accentColor);
    const r = await apiClient.listRanks();
    setRanks(r);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        isBooting,
        user,
        ranks,
        loginMock,
        logoutMock,
        assignRank,
        createStaffRank,
        refreshData
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth musí být použito uvnitř AuthProvider');
  return ctx;
}
