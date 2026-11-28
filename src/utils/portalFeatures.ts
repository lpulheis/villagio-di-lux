export const portalFeatureOptions = [
  { key: 'home', label: 'Início', route: '/inicio' },
  { key: 'schedules', label: 'Horários', route: '/horarios' },
  { key: 'calendar', label: 'Cronograma', route: '/cronograma' },
  { key: 'contacts', label: 'Contatos', route: '/contatos' },
  { key: 'suggestions', label: 'Sugestões', route: '/sugestoes' },
  { key: 'apps', label: 'Apps', route: '/apps' },
] as const;

export type PortalFeatureKey = (typeof portalFeatureOptions)[number]['key'];
export type PortalFeatureFlags = Record<PortalFeatureKey, boolean>;

export const defaultPortalFeatures: PortalFeatureFlags = {
  home: true,
  schedules: true,
  calendar: true,
  contacts: true,
  suggestions: true,
  apps: true,
};

export const normalizePortalFeatures = (features?: Partial<PortalFeatureFlags>): PortalFeatureFlags => ({
  ...defaultPortalFeatures,
  ...Object.fromEntries(
    portalFeatureOptions.map(({ key }) => [key, typeof features?.[key] === 'boolean' ? features[key] : defaultPortalFeatures[key]]),
  ),
});

export const getEnabledResidentRoutes = (features: PortalFeatureFlags): string[] =>
  portalFeatureOptions.filter(({ key }) => features[key]).map(({ route }) => route);

export const isResidentFeatureEnabled = (route: string, features: PortalFeatureFlags): boolean => {
  const feature = portalFeatureOptions.find((option) => option.route === route);
  return !feature || features[feature.key];
};
