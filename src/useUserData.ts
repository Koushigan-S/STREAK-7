import { useContext } from 'react';
import { UserDataContext, UserDataContextValue } from './userDataStore';

export const useUserData = (): UserDataContextValue => {
  const ctx = useContext(UserDataContext);
  if (!ctx) {
    throw new Error('useUserData must be used within a UserDataProvider');
  }
  return ctx;
};

