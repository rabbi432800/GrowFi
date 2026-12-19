import { createContext } from 'react';

// Reload the providers together so no screen keeps the previous ledger or profile.
export const RestoreContext = createContext<() => void>(() => {});
