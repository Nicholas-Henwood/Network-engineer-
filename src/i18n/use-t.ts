import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Translate } from './index';

export function useT(): Translate {
  const { t } = useTranslation();
  return useMemo<Translate>(() => (key, params) => t(key, { ...(params ?? {}) }), [t]);
}
