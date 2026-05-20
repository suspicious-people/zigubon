import { useCallback, useEffect, useState } from "react";
import {
  createPersona,
  deletePersona,
  getPersonas,
  getProfileSummary,
  getOnboardingSettings,
  setDefaultPersona,
  unlinkSocialAccount,
  updatePersona,
  updateOnboardingSettings,
} from "@/features/profile/service";
import type {
  OnboardingSettings,
  PersonaCreateRequest,
  PersonaProfile,
  ProfileSummary,
  SocialProviderKey,
} from "@/features/profile/types";

function resolveErrorMessage(err: unknown, fallback: string) {
  if (!(err instanceof Error)) return fallback;

  const normalizeMessage = (message?: string) => {
    if (!message) return fallback;
    if (message.toLowerCase().includes("missing access token")) {
      return "로그인이 필요합니다.";
    }
    return message;
  };

  try {
    const payload = JSON.parse(err.message) as {
      error?: {
        message?: string;
      };
      message?: string;
    };
    return normalizeMessage(payload.error?.message ?? payload.message);
  } catch {
    return normalizeMessage(err.message);
  }
}

export function useProfileSummary(enabled = true) {
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);

    await getProfileSummary()
      .then((data) => {
        setProfile(data);
        setError(null);
      })
      .catch((err) => {
        setError(resolveErrorMessage(err, "계정 정보를 불러오지 못했습니다."));
      })
      .finally(() => {
        setLoading(false);
      });
  }, [enabled]);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (!enabled) return;
      setLoading(true);

      try {
        const data = await getProfileSummary();
        if (!mounted) return;
        setProfile(data);
        setError(null);
      } catch (err) {
        if (!mounted) return;
        setError(resolveErrorMessage(err, "계정 정보를 불러오지 못했습니다."));
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => {
      mounted = false;
    };
  }, [enabled]);

  const unlinkProvider = async (provider: SocialProviderKey) => {
    await unlinkSocialAccount(provider);
    await refetch();
  };

  return { profile, loading, error, refetch, unlinkProvider };
}

export function useOnboardingSettings(enabled = true) {
  const [settings, setSettings] = useState<OnboardingSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);

    try {
      const data = await getOnboardingSettings();
      setSettings(data);
      setError(null);
    } catch (err) {
      setError(resolveErrorMessage(err, "온보딩 정보를 불러오지 못했습니다."));
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (!enabled) return;
      setLoading(true);

      try {
        const data = await getOnboardingSettings();
        if (!mounted) return;
        setSettings(data);
        setError(null);
      } catch (err) {
        if (!mounted) return;
        setError(
          resolveErrorMessage(err, "온보딩 정보를 불러오지 못했습니다."),
        );
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => {
      mounted = false;
    };
  }, [enabled]);

  const saveSettings = async (payload: OnboardingSettings) => {
    setSaving(true);
    try {
      const data = await updateOnboardingSettings(payload);
      setSettings(data);
      setError(null);
      return data;
    } finally {
      setSaving(false);
    }
  };

  return { settings, loading, saving, error, refetch, saveSettings };
}

export function usePersonas(enabled = true) {
  const [personas, setPersonas] = useState<PersonaProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const data = await getPersonas();
      setPersonas(data);
      setError(null);
    } catch (err) {
      setError(
        resolveErrorMessage(err, "프로필 목록을 불러오지 못했습니다."),
      );
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const addPersona = async (payload: PersonaCreateRequest) => {
    setSaving(true);
    try {
      const persona = await createPersona(payload);
      setPersonas((items) => [...items, persona]);
      return persona;
    } finally {
      setSaving(false);
    }
  };

  const editPersona = async (
    personaId: string,
    payload: PersonaCreateRequest,
  ) => {
    setSaving(true);
    try {
      const persona = await updatePersona(personaId, payload);
      setPersonas((items) =>
        items.map((item) => (item.id === personaId ? persona : item)),
      );
      return persona;
    } finally {
      setSaving(false);
    }
  };

  const removePersona = async (personaId: string) => {
    setSaving(true);
    try {
      await deletePersona(personaId);
      setPersonas((items) => items.filter((item) => item.id !== personaId));
    } finally {
      setSaving(false);
    }
  };

  const chooseDefaultPersona = async (personaId: string) => {
    setSaving(true);
    try {
      const persona = await setDefaultPersona(personaId);
      setPersonas((items) =>
        items.map((item) =>
          item.id === personaId
            ? persona
            : {
                ...item,
                isDefault: false,
              },
        ),
      );
      return persona;
    } finally {
      setSaving(false);
    }
  };

  return {
    personas,
    loading,
    saving,
    error,
    refetch,
    addPersona,
    editPersona,
    removePersona,
    chooseDefaultPersona,
  };
}
