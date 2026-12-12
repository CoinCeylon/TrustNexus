"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

const DEV_DETAILS_KEY = "truecircuit.ui.devDetails.v1";
const PRESENTER_MODE_KEY = "truecircuit.ui.presenterMode.v1";
const DEMO_BAR_HIDDEN_KEY = "truecircuit.ui.demoBarHidden.v1";

interface UiPreferencesContextValue {
  developerDetails: boolean;
  setDeveloperDetails: (next: boolean) => void;
  presenterMode: boolean;
  setPresenterMode: (next: boolean) => void;
  demoBarHidden: boolean;
  setDemoBarHidden: (next: boolean) => void;
}

const UiPreferencesContext = createContext<UiPreferencesContextValue | null>(
  null
);

function readStoredFlag(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

function writeStoredFlag(key: string, value: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value ? "true" : "false");
  } catch {
    // Ignore storage failures
  }
}

export function UiPreferencesProvider({ children }: { children: ReactNode }) {
  const [rawDeveloperDetails, setRawDeveloperDetails] = useState(false);
  const [presenterMode, setPresenterModeState] = useState(false);
  const [demoBarHidden, setDemoBarHiddenState] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setRawDeveloperDetails(readStoredFlag(DEV_DETAILS_KEY));
      setPresenterModeState(readStoredFlag(PRESENTER_MODE_KEY));
      setDemoBarHiddenState(readStoredFlag(DEMO_BAR_HIDDEN_KEY));
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.style.fontSize = presenterMode ? "112%" : "";
    return () => {
      document.documentElement.style.fontSize = "";
    };
  }, [presenterMode]);

  const setDeveloperDetails = useCallback((next: boolean) => {
    setRawDeveloperDetails(next);
    writeStoredFlag(DEV_DETAILS_KEY, next);
  }, []);

  const setPresenterMode = useCallback((next: boolean) => {
    setPresenterModeState(next);
    writeStoredFlag(PRESENTER_MODE_KEY, next);
  }, []);

  const setDemoBarHidden = useCallback((next: boolean) => {
    setDemoBarHiddenState(next);
    writeStoredFlag(DEMO_BAR_HIDDEN_KEY, next);
  }, []);

  // Presenter mode always hides developer details cleanly
  const developerDetails = presenterMode ? false : rawDeveloperDetails;

  return (
    <UiPreferencesContext.Provider
      value={{
        developerDetails,
        setDeveloperDetails,
        presenterMode,
        setPresenterMode,
        demoBarHidden,
        setDemoBarHidden,
      }}
    >
      {children}
    </UiPreferencesContext.Provider>
  );
}

export function useUiPreferences(): UiPreferencesContextValue {
  const ctx = useContext(UiPreferencesContext);
  if (!ctx) {
    throw new Error(
      "useUiPreferences must be used inside UiPreferencesProvider."
    );
  }
  return ctx;
}
