import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Bell, BellRing, CalendarDays, CheckCircle2, Clock, Eye, EyeOff, FileText, Home, KeyRound, LogOut, Menu, PhoneCall, RefreshCcw, Settings, ShieldCheck, Smartphone, UserRound, Users, Wrench, X } from 'lucide-react';
import { Button } from './components/ui/Button';
import { Input } from './components/ui/Input';
import { hasSupabaseConfig, supabase } from './lib/supabase';
import { changeInitialPassword, getPortalSession, signInWithSupabase, updateResidentProfileName } from './services/supabaseAuth';
import { createResidentFamilyAccount, type ResidentFamilyAccount } from './services/residentFamily';
import { createResidentUnitAccount, listResidentUnitAccounts, resetResidentUnitPassword, type ResidentUnitAccount } from './services/adminUsers';
import { canAccessRoute, getNavigationItems, normalizeRoute, type PortalRole } from './utils/portalAccess';
import type { AppItem, ContactItem, DocumentItem, EventItem, NoticeItem, PortalConfig, PortalData, ProfessionalItem, ScheduleItem, SuggestionItem, SuggestionStatus } from './types/portal';
import { defaultPortalFeatures, getEnabledResidentRoutes, isResidentFeatureEnabled, normalizePortalFeatures, portalFeatureOptions, type PortalFeatureFlags } from './utils/portalFeatures';
import { formatScheduleHours, getActiveScheduleGroups, renameScheduleCategory } from './utils/schedules';
import { disableDevicePushNotifications, enableDevicePushNotifications, getDevicePushSubscription, getVisiblePushNotifications, isPushAvailable, notifyResidentsAboutPortalChange } from './services/pushNotifications';

type Session = {
  username: string;
  role: PortalRole;
  name: string;
  mustChangePassword: boolean;
  unit?: number;
};

type RouteState = {
  path: string;
  openMenu: boolean;
};

type PortalResourceItem = ContactItem | ScheduleItem | EventItem | ProfessionalItem | NoticeItem | DocumentItem | AppItem | SuggestionItem;

const managementRoles: PortalRole[] = ['admin', 'sindico', 'zelador'];

const defaultConfig: PortalConfig = {
  condominiumName: 'VILLAGIO DI LUX',
  cnpj: '59.271.694/0001-44',
  portariaAddress: 'Rua Chimangos, 70',
  portariaCep: '06740-572',
  internalAddress: 'Rua Uruguaiana, 69',
  internalCep: '06740-560',
  externalAddress: 'Estrada Ribeirão das Lages, 1270',
  externalCep: '06740-000',
  presentation: 'Portal oficial do condomínio com informações, horários, contatos e avisos.',
  phone: '(11) 3333-0000',
  whatsapp: '+55 (11) 99999-0000',
  email: 'contato@villagiodilux.com.br',
  welcomeMessage: 'Bem-vindo ao Portal do Morador.',
  highlightNotice: 'Manutenção da piscina será realizada esta semana.',
  usefulLinks: ['https://www.google.com', 'https://www.example.com'],
  generalInfo: 'Acompanhe informações e serviços do condomínio em um só lugar.',
  features: defaultPortalFeatures,
};

const normalizeConfig = (config?: Partial<PortalConfig>): PortalConfig => ({
  ...defaultConfig,
  ...config,
  usefulLinks: Array.isArray(config?.usefulLinks) ? config.usefulLinks : defaultConfig.usefulLinks,
  features: normalizePortalFeatures(config?.features),
});

const basePortalData: PortalData = {
  config: defaultConfig,
  contacts: [
    {
      id: 'gcont',
      name: 'Administradora GCONT',
      function: 'Administradora — Villagio Di Lux',
      phone: '(11) 3333-0000',
    },
    {
      id: 'group-com',
      name: 'Administradora Group COM',
      function: 'Administradora — Granja Cristiana',
      phone: '(11) 3333-1111',
    },
    {
      id: 'rui-oliveira',
      name: 'Rui Oliveira',
      function: 'Síndico',
      phone: '(11) 3333-2222',
    },
    {
      id: 'nivea',
      name: 'Nivea',
      function: 'Zeladora',
      phone: '(11) 3333-3333',
    },
    {
      id: 'msiao',
      name: 'MSiao',
      function: 'Manutenção Portões, Câmeras e Cerca Elétrica',
      phone: '(11) 3333-4444',
    },
    {
      id: 'jardineiro',
      name: 'Jardineiro',
      function: 'Jardineiro',
      phone: '(11) 3333-5555',
    },
    {
      id: 'piscineiro',
      name: 'Piscineiro',
      function: 'Piscineiro',
      phone: '(11) 3333-5555',
    },
    {
      id: 'portoes-cameras',
      name: 'Portões e Câmeras',
      function: 'Suporte — Portões e Câmeras',
      phone: '(11) 3333-6666',
    },
    {
      id: 'portaria',
      name: 'Portaria Granja Cristiana',
      function: 'Portaria',
      phone: '(11) 3333-7777',
    },
    {
      id: 'encomendas',
      name: 'Encomendas Granja Cristiana',
      function: 'Encomendas',
      phone: '(11) 3333-8888',
    },
    {
      id: 'ronda',
      name: 'Ronda Granja Cristiana',
      function: 'Ronda',
      phone: '(11) 3333-9999',
    },
  ],
  schedules: [
    {
      id: 's1',
      category: 'Obras, reformas e mudanças',
      title: 'Obras, reformas e mudanças',
      dayType: 'dias-da-semana',
      day: 'Segunda a sexta',
      startTime: '08:00',
      endTime: '19:00',
      status: 'ATIVO',
    },
    {
      id: 's2',
      category: 'Obras, reformas e mudanças',
      title: 'Obras, reformas e mudanças',
      dayType: 'sabado',
      day: 'Sábado',
      startTime: '09:00',
      endTime: '14:00',
      status: 'ATIVO',
    },
    {
      id: 's3',
      category: 'Obras, reformas e mudanças',
      title: 'Obras, reformas e mudanças',
      dayType: 'domingo-e-feriados',
      day: 'Domingo e feriados',
      startTime: '-',
      endTime: '-',
      status: 'ATIVO',
    },
  ],
  events: [
    {
      id: 'e1',
      date: '2026-10-06',
      event: 'Jardinagem',
      description: 'Manutenção dos jardins',
      startTime: '08:00',
      endTime: '16:00',
      status: 'ATIVO',
    },
  ],
  professionals: [
    {
      id: 'p1',
      name: 'Jardineiro',
      service: 'Jardinagem',
      company: 'Villagio Di Lux',
      phone: '(11) 3333-2222',
      whatsapp: '(11) 99999-0003',
      observation: 'Cuidado com área verde',
      status: 'ATIVO',
    },
  ],
  notices: [
    {
      id: 'n1',
      title: 'Aviso importante',
      description: 'A piscina será revisada no próximo fim de semana.',
      category: 'Geral',
      date: '2026-10-06',
      priority: 'ALTA',
      image: '',
      link: '',
      status: 'ATIVO',
    },
  ],
  documents: [
    {
      id: 'd1',
      name: 'Regimento interno',
      category: 'Documentos',
      description: 'Normas e procedimentos do condomínio',
      date: '2026-10-06',
      link: '#',
      status: 'ATIVO',
    },
  ],
  apps: [
    {
      id: 'tuya',
      name: 'Tuya',
      description: 'Automação dos portões do condomínio.',
      androidLink: 'https://play.google.com/store/apps/details?id=com.tuya.smart&pcampaignid=web_share',
      iosLink: 'https://apps.apple.com/br/app/tuya-smart-life-smart-living/id1034649547',
      icon: '/apps/tuya.png',
    },
    {
      id: 'group-com',
      name: 'Group COM',
      description: 'Aplicativo da Administradora Granja Cristiana.',
      androidLink: 'https://play.google.com/store/apps/details?id=br.com.comunidadesmobile_1&pcampaignid=web_share',
      iosLink: 'https://apps.apple.com/br/app/group-com/id999528459',
      icon: '/apps/group-com.png',
    },
    {
      id: 'condominio',
      name: 'Condomínio',
      description: 'Aplicativo da Administradora Villagio Di Lux.',
      androidLink: 'https://play.google.com/store/apps/details?id=com.condor.superlogica&pcampaignid=web_share',
      iosLink: 'https://apps.apple.com/br/app/condom%C3%ADnio-%C3%A1rea-do-cond%C3%B4mino/id1160849001',
      icon: '/apps/condominio.png',
    },
    {
      id: 'condfy',
      name: 'Condfy',
      description: 'Gestão de encomendas e visitantes da Granja Cristiana.',
      androidLink: 'https://play.google.com/store/apps/details?id=br.com.condfy&pcampaignid=web_share',
      iosLink: 'https://apps.apple.com/br/app/condfy/id1459875612',
      icon: '/apps/condfy.png',
    },
  ],
  suggestions: [],
};

const formatLocalDateKey = (value: Date) => {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const buildCalendarDays = (monthDate: Date) => {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const start = new Date(firstDay);
  start.setDate(start.getDate() - firstDay.getDay());

  const days: Date[] = [];
  for (let i = 0; i < 42; i += 1) {
    const value = new Date(start);
    value.setDate(start.getDate() + i);
    days.push(value);
  }

  return days;
};

const parseLocalIsoDate = (value: string) => {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
};

const formatDate = (value: string) => {
  if (!value) return 'Sem data';
  const date = parseLocalIsoDate(value) ?? new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
};

const formatDayMonth = (value: string) => {
  if (!value) return 'Sem data';
  const date = parseLocalIsoDate(value) ?? new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  }).format(date);
};

const getTodayIso = () => {
  const today = new Date();
  return formatLocalDateKey(today);
};

const sortPriority = (a: NoticeItem, b: NoticeItem) => {
  const priorityOrder = { ALTA: 3, MEDIA: 2, BAIXA: 1 };
  return (priorityOrder[b.priority] ?? 0) - (priorityOrder[a.priority] ?? 0);
};

const getSafeJson = <T,>(value: T | null | undefined, fallback: T): T => value ?? fallback;

const normalizeContact = (contact: Partial<ContactItem> & Record<string, unknown>): ContactItem => ({
  id: String(contact.id ?? crypto.randomUUID()),
  name: String(contact.name ?? ''),
  function: String(contact.function ?? contact.funcao ?? contact.role ?? contact.category ?? 'Contato'),
  phone: String(contact.phone ?? ''),
});

const normalizeSchedule = (schedule: Partial<ScheduleItem> & Record<string, unknown>): ScheduleItem => {
  const dayLabel = String(schedule.day ?? 'Segunda a sexta');
  const dayType = String(schedule.dayType ?? (
    /sabado|sábado/i.test(dayLabel)
      ? 'sabado'
      : /domingo|feriado/i.test(dayLabel)
        ? 'domingo-e-feriados'
        : 'dias-da-semana'
  ));

  return {
    id: String(schedule.id ?? crypto.randomUUID()),
    category: String(schedule.category ?? 'Obras, reformas e mudanças'),
    title: String(schedule.title ?? schedule.category ?? 'Obras, reformas e mudanças'),
    dayType,
    day: dayLabel,
    startTime: String(schedule.startTime ?? '08:00'),
    endTime: String(schedule.endTime ?? '19:00'),
    description: String(schedule.description ?? ''),
    observation: String(schedule.observation ?? ''),
    status: (String(schedule.status ?? 'ATIVO') as ScheduleItem['status']),
  };
};

const normalizeEvent = (event: Partial<EventItem> & Record<string, unknown>): EventItem => {
  const eventName = String(event.event ?? event.service ?? 'Evento');
  const description = String(event.description ?? event.observation ?? event.service ?? 'Descrição');

  return {
    id: String(event.id ?? crypto.randomUUID()),
    date: String(event.date ?? ''),
    event: eventName,
    description,
    startTime: String(event.startTime ?? ''),
    endTime: String(event.endTime ?? ''),
    status: (String(event.status ?? 'ATIVO') as EventItem['status']),
    service: String(event.service ?? eventName),
    observation: String(event.observation ?? description),
    professional: typeof event.professional === 'string' ? event.professional : undefined,
  };
};

const getDefaultAppIcon = (idOrName?: string): string | undefined => {
  const key = String(idOrName ?? '').toLowerCase();
  const iconMap: Record<string, string> = {
    tuya: 'https://play-lh.googleusercontent.com/BcBhwHxvbgwIpJAtJ-4JQGqUNY815xu6fyDUorqrL_bEPojOeRWuR2g-e_lZMMkRI2Pjdc1qsgSlLeEUctvH',
    'group-com': 'https://play-lh.googleusercontent.com/78xBVctm6ygoD8cRmG-XGmY9msN3Fl7wjKEZazBQAxRwcBzGLyLNSiXFWCZBBXL-yn8kiI-5z4dTAvCGFtxpzw',
    condominio: 'https://play-lh.googleusercontent.com/58ukJHcPlGrD7ESmaJUn3nlQUCHPnfVTppUIKK-DKhXqmc1bfwaWh-a7-Zwb5yUzPP4236EjYMz9CqnzwmHgaw',
    condfy: 'https://play-lh.googleusercontent.com/RPpGW-XmRbqLveLtZsmIysqqBDIFrZ7OoXPI5sRn8kBXg_HB1LEM0wXPuxBKa-d8tBEBI5IXDLrA9maD7wWG',
  };

  return iconMap[key];
};

const normalizeApp = (app: Partial<AppItem> & Record<string, unknown>): AppItem => ({
  id: String(app.id ?? crypto.randomUUID()),
  name: String(app.name ?? ''),
  description: String(app.description ?? ''),
  androidLink: String(app.androidLink ?? ''),
  iosLink: String(app.iosLink ?? ''),
  icon: typeof app.icon === 'string' && app.icon ? app.icon : getDefaultAppIcon(String(app.id ?? app.name ?? '')),
});

const normalizeSuggestion = (suggestion: Partial<SuggestionItem> & Record<string, unknown>): SuggestionItem => ({
  id: String(suggestion.id ?? crypto.randomUUID()),
  title: String(suggestion.title ?? 'Sugestão'),
  description: String(suggestion.description ?? ''),
  category: String(suggestion.category ?? 'Outros'),
  authorName: String(suggestion.authorName ?? 'Morador'),
  authorEmail: String(suggestion.authorEmail ?? ''),
  unit: String(suggestion.unit ?? 'Unidade não informada'),
  createdAt: String(suggestion.createdAt ?? new Date().toISOString()),
  status: (String(suggestion.status ?? 'nova') as SuggestionStatus),
});

const normalizePortalData = (payload: Partial<PortalData> | null | undefined): PortalData => {
  const supplies = getSafeJson(payload, {} as Partial<PortalData>);
  return {
    config: normalizeConfig(getSafeJson(supplies.config, defaultConfig) as Partial<PortalConfig>),
    contacts: Array.isArray(supplies.contacts) ? supplies.contacts.map((contact) => normalizeContact(contact as Partial<ContactItem> & Record<string, unknown>)) : basePortalData.contacts,
    schedules: Array.isArray(supplies.schedules) ? supplies.schedules.map((schedule) => normalizeSchedule(schedule as Partial<ScheduleItem> & Record<string, unknown>)) : basePortalData.schedules,
    events: Array.isArray(supplies.events) ? supplies.events.map((event) => normalizeEvent(event as Partial<EventItem> & Record<string, unknown>)) : basePortalData.events,
    professionals: getSafeJson(supplies.professionals, basePortalData.professionals),
    notices: getSafeJson(supplies.notices, basePortalData.notices),
    documents: getSafeJson(supplies.documents, basePortalData.documents),
    apps: Array.isArray(supplies.apps) ? supplies.apps.map((app) => normalizeApp(app as Partial<AppItem> & Record<string, unknown>)) : basePortalData.apps,
    suggestions: Array.isArray(supplies.suggestions)
      ? supplies.suggestions.map((suggestion) => normalizeSuggestion(suggestion as Partial<SuggestionItem> & Record<string, unknown>))
      : [],
  };
};

const getSuggestionNotificationCount = (suggestions: SuggestionItem[] = []) => suggestions.filter((item) => item.status === 'nova' || item.status === 'em_analise').length;

const persistPortalData = async (next: PortalData): Promise<void> => {
  if (!hasSupabaseConfig || !supabase) {
    return;
  }

  const { error } = await supabase
    .from('portal_data')
    .upsert({ slug: 'portal', payload: next }, { onConflict: 'slug' });

  if (error) {
    console.warn('Supabase portal persistence failed:', error.message);
  }
};

const fetchPortalData = async (): Promise<PortalData> => {
  if (hasSupabaseConfig && supabase) {
    const { data, error } = await supabase
      .from('portal_data')
      .select('payload')
      .eq('slug', 'portal')
      .maybeSingle();

    if (!error && data?.payload) {
      return normalizePortalData(data.payload as Partial<PortalData>);
    }

    if (error) {
      console.warn('Supabase portal query failed:', error.message);
    }
  }

  try {
    const response = await fetch('/api/portal');
    if (!response.ok) {
      return basePortalData;
    }

    const payload = await response.json();
    return normalizePortalData(payload);
  } catch {
    return basePortalData;
  }
};

const renderStatusBadge = (status: string) => (
  <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-700">
    {status}
  </span>
);

const suggestionStatusLabels: Record<SuggestionStatus, string> = {
  nova: 'Nova',
  em_analise: 'Em análise',
  aprovada: 'Aprovada',
  em_execucao: 'Em execução',
  concluida: 'Concluída',
  rejeitada: 'Rejeitada',
};

const suggestionStatusClasses: Record<SuggestionStatus, string> = {
  nova: 'border-amber-200 bg-amber-50 text-amber-700',
  em_analise: 'border-blue-200 bg-blue-50 text-blue-700',
  aprovada: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  em_execucao: 'border-violet-200 bg-violet-50 text-violet-700',
  concluida: 'border-slate-200 bg-slate-100 text-slate-700',
  rejeitada: 'border-rose-200 bg-rose-50 text-rose-700',
};

const SuggestionStatusBadge = ({ status }: { status: SuggestionStatus }) => (
  <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${suggestionStatusClasses[status]}`}>
    {suggestionStatusLabels[status]}
  </span>
);

const formatLastSync = (value: Date | null) => {
  if (!value) {
    return 'Sem sincronização ainda';
  }

  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(value);
};

function App() {
  const [session, setSession] = useState<Session | null>(null);

  const [routeState, setRouteState] = useState<RouteState>({
    path: normalizeRoute(window.location.hash || '#/login'),
    openMenu: false,
  });

  const [portalData, setPortalData] = useState<PortalData>(basePortalData);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sessionUsername = session?.username;
  const sessionRole = session?.role;
  const mustChangePassword = session?.mustChangePassword;

  useEffect(() => {
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    const syncTheme = () => document.documentElement.classList.toggle('dark', systemTheme.matches);
    syncTheme();
    systemTheme.addEventListener('change', syncTheme);

    return () => systemTheme.removeEventListener('change', syncTheme);
  }, []);

  const syncPortalData = useCallback((data: PortalData) => {
    setPortalData(data);
    setLastSyncedAt(new Date());
  }, []);

  const refreshPortalData = useCallback(async () => {
    const data = await fetchPortalData();
    syncPortalData(data);
    return data;
  }, [syncPortalData]);

  useEffect(() => {
    const client = supabase;

    if (!hasSupabaseConfig || !client) {
      return;
    }

    let isMounted = true;

    const hydrateSupabaseSession = async () => {
      const { data } = await client.auth.getSession();
      if (!isMounted || !data.session?.user) {
        return;
      }

      const { data: userData, error: userError } = await client.auth.getUser(data.session.access_token);
      if (!isMounted || userError || !userData.user) {
        return;
      }

      setSession(getPortalSession(userData.user));
    };

    hydrateSupabaseSession();

    const { data: authListener } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!nextSession?.user || !isMounted) {
        return;
      }

      setSession(getPortalSession(nextSession.user));
    });

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const nextPath = normalizeRoute(window.location.hash || '#/login');
      setRouteState((current) => ({ ...current, path: nextPath }));
    };

    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!sessionUsername || !sessionRole) {
      if (routeState.path !== '/login') {
        window.location.hash = '#/login';
      }
      return;
    }

    if (mustChangePassword) {
      if (routeState.path !== '/alterar-senha') {
        window.location.hash = '#/alterar-senha';
        setRouteState((current) => ({ ...current, path: '/alterar-senha' }));
      }
      return;
    }

    if (!canAccessRoute(sessionRole, routeState.path)) {
      const redirect = managementRoles.includes(sessionRole) ? '/admin' : '/inicio';
      window.location.hash = `#${redirect}`;
      setRouteState((current) => ({ ...current, path: redirect }));
      return;
    }

    if (sessionRole === 'morador' && !isResidentFeatureEnabled(routeState.path, portalData.config.features)) {
      const [redirect] = getEnabledResidentRoutes(portalData.config.features);
      const nextRoute = redirect ?? '/perfil';
      window.location.hash = `#${nextRoute}`;
      setRouteState((current) => ({ ...current, path: nextRoute }));
      return;
    }

    const loadData = async () => {
      try {
        setIsLoading(true);
        await refreshPortalData();
        setError(null);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Erro ao carregar informações.');
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [
    sessionUsername,
    sessionRole,
    mustChangePassword,
    routeState.path,
    portalData.config.features.home,
    portalData.config.features.schedules,
    portalData.config.features.calendar,
    portalData.config.features.contacts,
    portalData.config.features.suggestions,
    portalData.config.features.apps,
    refreshPortalData,
  ]);

  const navigate = (path: string) => {
    const nextPath = normalizeRoute(path);
    window.location.hash = `#${nextPath}`;
    setRouteState((current) => ({ ...current, path: nextPath, openMenu: false }));
  };

  const logout = async () => {
    setSession(null);
    setRouteState({ path: '/login', openMenu: false });
    window.location.hash = '#/login';

    if (hasSupabaseConfig && supabase) {
      try {
        const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
        if (signOutError) {
          console.error('Failed to clear the local Supabase session:', signOutError.message);
        }
      } catch (signOutError) {
        console.error('Failed to clear the local Supabase session:', signOutError);
      }
    }
  };

  const authUser = async (credentials: { username: string; password: string }) => {
    if (!hasSupabaseConfig || !supabase) {
      throw new Error('Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY antes de entrar.');
    }

    const nextSession = await signInWithSupabase(credentials);
    setSession(nextSession);
    navigate(nextSession.mustChangePassword
      ? '/alterar-senha'
      : managementRoles.includes(nextSession.role) ? '/admin' : '/inicio');
  };

  if (!session) {
    return <LoginPage onSubmit={authUser} />;
  }

  if (session.mustChangePassword) {
    return (
      <ChangePasswordPage
        initialName={session.name}
        loginEmail={session.username}
        onSubmit={async (password, fullName) => {
          const nextSession = await changeInitialPassword(password, fullName);
          setSession(nextSession);
          navigate(managementRoles.includes(nextSession.role) ? '/admin' : '/inicio');
        }}
        onLogout={logout}
      />
    );
  }

  if (routeState.path === '/login') {
    navigate(managementRoles.includes(session.role) ? '/admin' : '/inicio');
    return null;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader
        session={session}
        currentRoute={routeState.path}
        enabledFeatures={portalData.config.features}
        onNavigate={navigate}
        onLogout={logout}
        onProfileClick={session.role === 'morador' ? () => navigate('/perfil') : undefined}
        canManageAccounts={session.role === 'admin' || session.role === 'sindico'}
        openMenu={false}
        onToggleMenu={() => undefined}
        suggestionCount={getSuggestionNotificationCount(portalData.suggestions)}
      />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-5 md:px-6 md:pb-10 lg:px-8">
        {(isLoading || error) && (
          <div className="rounded-3xl border border-slate-100 bg-white/95 p-4 shadow-sm">
            {isLoading ? <p className="text-sm text-slate-600">Carregando informações...</p> : <p className="text-sm text-rose-600">{error}</p>}
          </div>
        )}

        {session.role === 'morador' ? (
          <ResidentPages
            route={routeState.path}
            data={portalData}
            onNavigate={navigate}
            session={session}
            onDataChange={syncPortalData}
            onRefresh={refreshPortalData}
            onProfileNameChange={async (name) => setSession(await updateResidentProfileName(name))}
          />
        ) : (
          <AdminPages route={routeState.path} data={portalData} session={session} onNavigate={navigate} onRefresh={refreshPortalData} lastSyncedAt={lastSyncedAt} onDataChange={syncPortalData} />
        )}
      </div>

      {session.role === 'morador' && (
        <ResidentNotificationsControl showSettings={routeState.path === '/perfil'} />
      )}

      {session.role === 'morador' ? (
        <BottomNavigation currentRoute={routeState.path} onNavigate={navigate} features={portalData.config.features} />
      ) : (
        <AdminBottomNavigation currentRoute={routeState.path} onNavigate={navigate} notificationCount={getSuggestionNotificationCount(portalData.suggestions)} canManageAccounts={session.role === 'admin' || session.role === 'sindico'} />
      )}
    </div>
  );
}

function LoginPage({ onSubmit }: { onSubmit: (credentials: { username: string; password: string }) => Promise<void> }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      await onSubmit({ username, password });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Erro ao entrar.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,_#f4fdf8_0%,_#edf7f2_25%,_#f8fafc_60%,_#f1f5f9_100%)] px-4 py-8">
      <div className="w-full max-w-md rounded-[30px] border border-slate-200 bg-white/90 p-6 shadow-[0_22px_70px_rgba(15,23,42,0.08)] backdrop-blur-sm md:p-8">
        <div className="mb-7 text-center">
          <div className="mx-auto mb-5 flex h-24 w-24 items-center justify-center overflow-hidden rounded-[28px] border border-emerald-200 bg-white shadow-[0_10px_30px_rgba(36,94,112,0.14)]">
            <img
              src="/villagio-icon.jpg"
              alt="Villagio Di Lux"
              className="h-full w-full object-cover"
            />
          </div>
          <p className="text-[10px] font-medium uppercase tracking-[0.38em] text-emerald-700">Portal</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">VILLAGIO DI LUX</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <Input label="Usuário" autoComplete="username" placeholder="Digite seu usuário ou e-mail" value={username} onChange={(event) => setUsername(event.target.value)} />
          <label className="grid gap-2 text-sm text-slate-700">
            <span className="font-medium">Senha</span>
            <span className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-3xl border border-slate-200 bg-slate-50 px-4 py-3 pr-12 text-sm text-slate-900 transition duration-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-3 flex items-center text-slate-500 transition hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                {showPassword ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
              </button>
            </span>
          </label>
          {error && <p className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Entrando...' : 'ENTRAR'}
          </Button>
          <p className="text-center text-xs text-slate-500">Sua sessão fica salva neste dispositivo até você sair.</p>
        </form>
      </div>
    </div>
  );
}

function ChangePasswordPage({
  initialName,
  loginEmail,
  onSubmit,
  onLogout,
}: {
  initialName: string;
  loginEmail: string;
  onSubmit: (password: string, fullName: string) => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const [fullName, setFullName] = useState(initialName);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('A senha deve ter pelo menos 8 caracteres.');
      return;
    }
    if (password === 'villagiodilux') {
      setError('Escolha uma senha diferente da senha temporária.');
      return;
    }
    if (password !== confirmation) {
      setError('As senhas não coincidem.');
      return;
    }
    if (fullName.trim().length < 2 || fullName.trim().length > 80) {
      setError('Informe seu nome com entre 2 e 80 caracteres.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit(password, fullName.trim());
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Não foi possível atualizar a senha.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,_#f4fdf8_0%,_#edf7f2_25%,_#f8fafc_60%,_#f1f5f9_100%)] px-4 py-8">
      <div className="w-full max-w-md rounded-[30px] border border-slate-200 bg-white/90 p-6 shadow-[0_22px_70px_rgba(15,23,42,0.08)] backdrop-blur-sm md:p-8">
        <div className="mb-7 text-center">
          <img src="/villagio-icon.jpg" alt="Villagio Di Lux" className="mx-auto mb-5 h-20 w-20 rounded-3xl object-cover shadow-sm ring-1 ring-slate-200" />
          <p className="text-[10px] font-medium uppercase tracking-[0.38em] text-emerald-700">Primeiro acesso</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Complete seu perfil</h1>
          <p className="mt-3 text-sm text-slate-600">Confirme seu nome e crie uma senha pessoal para continuar.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <Input label="E-mail de acesso (fixo)" value={loginEmail} readOnly />
          <Input label="Seu nome" autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} />
          <label className="grid gap-2 text-sm text-slate-700">
            <span className="font-medium">Nova senha</span>
            <span className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-3xl border border-slate-200 bg-slate-50 px-4 py-3 pr-12 text-sm text-slate-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 focus:outline-none"
              />
              <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={showPassword} className="absolute inset-y-0 right-3 flex items-center text-slate-500 hover:text-slate-800">
                {showPassword ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
              </button>
            </span>
          </label>
          <label className="grid gap-2 text-sm text-slate-700">
            <span className="font-medium">Confirme a nova senha</span>
            <span className="relative">
              <input
                type={showConfirmation ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                className="w-full rounded-3xl border border-slate-200 bg-slate-50 px-4 py-3 pr-12 text-sm text-slate-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 focus:outline-none"
              />
              <button type="button" onClick={() => setShowConfirmation((visible) => !visible)} aria-label={showConfirmation ? 'Ocultar confirmação da senha' : 'Mostrar confirmação da senha'} aria-pressed={showConfirmation} className="absolute inset-y-0 right-3 flex items-center text-slate-500 hover:text-slate-800">
                {showConfirmation ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
              </button>
            </span>
          </label>
          {error && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando...' : 'SALVAR SENHA'}
          </Button>
          <Button type="button" variant="secondary" className="w-full" onClick={() => void onLogout()}>Sair</Button>
        </form>
      </div>
    </div>
  );
}

function AppHeader({
  session,
  currentRoute,
  enabledFeatures,
  onNavigate,
  onLogout,
  onProfileClick,
  canManageAccounts,
  openMenu,
  onToggleMenu,
  suggestionCount = 0,
}: {
  session: Session;
  currentRoute: string;
  enabledFeatures: PortalFeatureFlags;
  onNavigate: (path: string) => void;
  onLogout: () => void;
  onProfileClick?: () => void;
  canManageAccounts: boolean;
  openMenu: boolean;
  onToggleMenu: () => void;
  suggestionCount?: number;
}) {
  const isManagementRole = managementRoles.includes(session.role);
  const pageTitle = isManagementRole ? 'Painel Administrativo' : 'Condomínio';
  const suggestionNotifications = isManagementRole ? suggestionCount : 0;
  const firstName = session.name.trim().split(/\s+/)[0] || 'Perfil';

  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-4 md:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <img
            src="/villagio-icon.jpg"
            alt="Villagio Di Lux"
            className="h-10 w-10 shrink-0 rounded-2xl object-cover shadow-sm ring-1 ring-slate-200 sm:h-11 sm:w-11"
          />
          <div className="min-w-0">
            <p className="whitespace-nowrap text-[13px] font-bold tracking-tight text-slate-900 sm:text-base">VILLAGIO DI LUX</p>
            <p className="hidden text-[10px] uppercase tracking-[0.14em] text-slate-500 sm:block">Portal do morador</p>
          </div>
        </div>

        <div className="hidden items-center gap-6 md:flex">
          {isManagementRole ? (
            <AdminNav currentRoute={currentRoute} onNavigate={onNavigate} compact notificationCount={suggestionNotifications} canManageAccounts={canManageAccounts} />
          ) : (
            <ResidentNav currentRoute={currentRoute} onNavigate={onNavigate} features={enabledFeatures} compact />
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {onProfileClick ? (
            <button type="button" onClick={onProfileClick} aria-label={`Abrir perfil de ${session.name}`} title="Meu perfil" className="inline-flex max-w-28 items-center gap-1.5 truncate rounded-full border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:border-emerald-200 hover:bg-emerald-50 sm:max-w-36 sm:px-3">
              <UserRound className="hidden h-4 w-4 shrink-0 text-emerald-700 sm:block" />
              <span className="truncate">{firstName}</span>
            </button>
          ) : (
            <div title={session.name} className="inline-flex max-w-28 items-center gap-1.5 truncate rounded-full border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-sm sm:max-w-36 sm:px-3">
              <UserRound className="hidden h-4 w-4 shrink-0 text-emerald-700 sm:block" />
              <span className="truncate">{firstName}</span>
            </div>
          )}
          <button type="button" aria-label="Sair" title="Sair" onClick={onLogout} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white p-0 text-slate-900 shadow-sm transition hover:bg-slate-50 sm:w-auto sm:gap-2 sm:px-4">
            <LogOut className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Sair</span>
          </button>
        </div>
      </div>
    </header>
  );
}

function ResidentNotificationsControl({ showSettings = false }: { showSettings?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState<Notification[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const supported = isPushAvailable();

  useEffect(() => {
    if (!supported) return;
    getDevicePushSubscription()
      .then(setSubscription)
      .catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : 'Não foi possível verificar as notificações deste dispositivo.'));
  }, [supported]);

  useEffect(() => {
    if (!supported || !subscription) return;

    let isMounted = true;
    const refreshNotifications = () => {
      void getVisiblePushNotifications()
        .then((notifications) => {
          if (isMounted) setUnreadNotifications(notifications);
        })
        .catch((loadError: unknown) => {
          if (isMounted) setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar as notificações.');
        });
    };
    const onServiceWorkerMessage = (event: MessageEvent<{ type?: string }>) => {
      if (event.data?.type === 'PUSH_RECEIVED' || event.data?.type === 'PUSH_OPENED') {
        refreshNotifications();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshNotifications();
    };

    refreshNotifications();
    navigator.serviceWorker.addEventListener('message', onServiceWorkerMessage);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', refreshNotifications);

    return () => {
      isMounted = false;
      navigator.serviceWorker.removeEventListener('message', onServiceWorkerMessage);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', refreshNotifications);
    };
  }, [supported, subscription]);

  const toggleNotifications = async () => {
    setIsBusy(true);
    setError(null);
    setFeedback(null);
    try {
      if (subscription) {
        await disableDevicePushNotifications(subscription);
        setSubscription(null);
        setUnreadNotifications([]);
        setFeedback('Notificações desativadas neste dispositivo.');
      } else {
        const nextSubscription = await enableDevicePushNotifications();
        setSubscription(nextSubscription);
        setFeedback('Este dispositivo receberá avisos publicados pela administração.');
      }
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : 'Não foi possível atualizar as notificações.');
    } finally {
      setIsBusy(false);
    }
  };

  const openUnreadNotification = (notification: Notification) => {
    const targetUrl = notification.data?.url;
    notification.close();
    if (typeof targetUrl === 'string' && targetUrl.startsWith('/#')) {
      window.location.hash = targetUrl.slice(2);
    }
    void getVisiblePushNotifications().then(setUnreadNotifications);
  };

  const markAllRead = () => {
    unreadNotifications.forEach((notification) => notification.close());
    setUnreadNotifications([]);
    setIsOpen(false);
  };

  if (!unreadNotifications.length && !showSettings) {
    return null;
  }

  return (
    <div className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-30 md:bottom-6">
      <button
        type="button"
        aria-label={unreadNotifications.length ? `${unreadNotifications.length} notificações não lidas` : 'Configurar notificações'}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className={`relative flex h-12 items-center justify-center gap-2 rounded-full border border-emerald-200 bg-white px-3 text-emerald-700 shadow-lg hover:bg-emerald-50 ${unreadNotifications.length ? 'w-12' : 'px-4'}`}
      >
        {unreadNotifications.length ? (
          <>
            <BellRing className="h-5 w-5" />
            <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">{unreadNotifications.length}</span>
          </>
        ) : (
          <span className="text-xs font-semibold">Configurar push</span>
        )}
      </button>
      {isOpen && (
        <div className="absolute bottom-14 right-0 w-[min(21rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-emerald-50 p-2 text-emerald-700"><BellRing className="h-4 w-4" /></div>
            <div>
              <h2 className="font-semibold text-slate-900">Notificações</h2>
              <p className="mt-1 text-xs leading-5 text-slate-600">
                {subscription ? 'Este dispositivo está inscrito para receber avisos.' : 'Ative o push para receber informações importantes do condomínio.'}
              </p>
            </div>
          </div>
          {unreadNotifications.length > 0 && (
            <div className="mt-3 space-y-2">
              {unreadNotifications.map((notification, index) => (
                <button key={`${notification.title}-${index}`} type="button" onClick={() => openUnreadNotification(notification)} className="block w-full rounded-xl border border-slate-200 p-3 text-left hover:bg-slate-50">
                  <span className="block text-sm font-semibold text-slate-900">{notification.title}</span>
                  {notification.body && <span className="mt-1 block text-xs leading-5 text-slate-600">{notification.body}</span>}
                </button>
              ))}
              <button type="button" onClick={markAllRead} className="w-full rounded-xl px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50">Marcar todas como lidas</button>
            </div>
          )}
          {error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
          {feedback && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-700">{feedback}</p>}
          {!supported && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Use um navegador atualizado em uma conexão segura (HTTPS). No iPhone, instale o portal na Tela de Início para habilitar push.</p>}
          {supported && Notification.permission === 'denied' && !subscription && (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">As notificações estão bloqueadas pelo navegador. Altere a permissão nas configurações do dispositivo.</p>
          )}
          {supported && (
            <Button type="button" variant={subscription ? 'secondary' : 'primary'} className="mt-4 w-full" disabled={isBusy} onClick={() => void toggleNotifications()}>
              {isBusy ? 'Aguarde...' : subscription ? 'Desativar neste dispositivo' : 'Ativar notificações'}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function ResidentNav({ currentRoute, onNavigate, features, compact = false }: { currentRoute: string; onNavigate: (path: string) => void; features: PortalFeatureFlags; compact?: boolean }) {
  const items = [
    ...portalFeatureOptions.filter(({ key }) => features[key]).map(({ label, route }) => ({ label, path: route })),
    { label: 'Perfil', path: '/perfil' },
  ];

  return (
    <nav className={compact ? 'flex items-center gap-2' : 'grid gap-2 p-3'}>
      {items.map((item) => (
        <button
          key={item.path}
          onClick={() => onNavigate(item.path)}
          className={`rounded-full px-3 py-2 text-sm font-medium transition ${
            currentRoute === item.path ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );
}

function AdminNav({ currentRoute, onNavigate, compact = false, notificationCount = 0, canManageAccounts = false }: { currentRoute: string; onNavigate: (path: string) => void; compact?: boolean; notificationCount?: number; canManageAccounts?: boolean }) {
  const items = [
    { label: 'Início', path: '/admin' },
    { label: 'Horários', path: '/admin/horarios' },
    { label: 'Cronograma', path: '/admin/cronograma' },
    { label: 'Contatos', path: '/admin/contatos' },
    { label: 'Sugestões', path: '/admin/sugestoes' },
    { label: 'Apps', path: '/admin/apps' },
    ...(canManageAccounts ? [{ label: 'Usuários', path: '/admin/usuarios' }] : []),
  ];

  return (
    <nav className={compact ? 'flex flex-wrap items-center gap-2' : 'grid gap-2 p-3'}>
      {items.map((item) => (
        <div key={item.path} className="relative">
          <button
            onClick={() => onNavigate(item.path)}
            className={`rounded-full px-3 py-2 text-sm font-medium transition ${
              currentRoute === item.path ? 'bg-emerald-700 text-white' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            {item.label}
          </button>
          {item.path === '/admin/sugestoes' && notificationCount > 0 && (
            <span className="absolute -right-2 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
              {notificationCount}
            </span>
          )}
        </div>
      ))}
    </nav>
  );
}

function BottomNavigation({ currentRoute, onNavigate, features }: { currentRoute: string; onNavigate: (path: string) => void; features: PortalFeatureFlags }) {
  const featureIcons = {
    home: Home,
    schedules: Clock,
    calendar: CalendarDays,
    contacts: PhoneCall,
    suggestions: Wrench,
    apps: Smartphone,
  } satisfies Record<keyof PortalFeatureFlags, typeof Home>;
  const items = portalFeatureOptions
    .filter(({ key }) => features[key])
    .map(({ key, label, route }) => ({ label, icon: featureIcons[key], path: route }));

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 shadow-[0_-10px_30px_rgba(15,23,42,0.06)] backdrop-blur md:hidden">
      <div className="mx-auto grid max-w-lg gap-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map(({ label, icon: Icon, path }) => (
          <button key={path} onClick={() => onNavigate(path)} className={`flex flex-col items-center justify-center rounded-2xl gap-1 px-2 py-2 text-[10px] font-medium ${currentRoute === path ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600'}`}>
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

function AdminBottomNavigation({ currentRoute, onNavigate, notificationCount = 0, canManageAccounts = false }: { currentRoute: string; onNavigate: (path: string) => void; notificationCount?: number; canManageAccounts?: boolean }) {
  const items = [
    { label: 'Início', icon: Home, path: '/admin' },
    { label: 'Horários', icon: Clock, path: '/admin/horarios' },
    { label: 'Cronograma', icon: CalendarDays, path: '/admin/cronograma' },
    { label: 'Contatos', icon: PhoneCall, path: '/admin/contatos' },
    { label: 'Sugestões', icon: Wrench, path: '/admin/sugestoes' },
    { label: 'Apps', icon: Smartphone, path: '/admin/apps' },
    ...(canManageAccounts ? [{ label: 'Usuários', icon: Users, path: '/admin/usuarios' }] : []),
  ];

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 shadow-[0_-10px_30px_rgba(15,23,42,0.06)] backdrop-blur md:hidden">
      <div className={`mx-auto grid max-w-lg gap-2 ${canManageAccounts ? 'grid-cols-7' : 'grid-cols-6'}`}>
        {items.map(({ label, icon: Icon, path }) => (
          <button key={path} onClick={() => onNavigate(path)} className={`relative flex flex-col items-center justify-center rounded-2xl gap-1 px-2 py-2 text-[10px] font-medium ${currentRoute === path ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>
            <Icon className="h-4 w-4" />
            {path === '/admin/sugestoes' && notificationCount > 0 && (
              <span className="absolute -right-1 -top-1 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[8px] font-bold text-white">
                {notificationCount}
              </span>
            )}
            <span>{label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

function AppIcon({ app }: { app: AppItem }) {
  if (app.icon && (app.icon.startsWith('http') || app.icon.startsWith('/'))) {
    return (
      <img
        src={app.icon}
        alt={app.name}
        className="h-12 w-12 rounded-2xl object-cover shadow-sm ring-1 ring-slate-200"
      />
    );
  }

  const initials = app.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'AP';

  const themeMap: Record<string, { bg: string; text: string; accent: string }> = {
    tuya: { bg: 'from-orange-500 to-amber-400', text: 'text-white', accent: 'bg-orange-200/40' },
    'group-com': { bg: 'from-emerald-600 to-teal-500', text: 'text-white', accent: 'bg-emerald-200/40' },
    condominio: { bg: 'from-sky-600 to-indigo-500', text: 'text-white', accent: 'bg-sky-200/40' },
    condfy: { bg: 'from-violet-600 to-purple-500', text: 'text-white', accent: 'bg-violet-200/40' },
  };

  const theme = themeMap[app.icon ?? app.id] ?? { bg: 'from-emerald-500 to-emerald-600', text: 'text-white', accent: 'bg-emerald-200/40' };

  return (
    <div className={`relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br ${theme.bg} shadow-sm`}>
      <span className={`relative z-10 text-sm font-black tracking-tight ${theme.text}`}>{initials}</span>
      <span className={`absolute inset-2 rounded-xl ${theme.accent}`} />
    </div>
  );
}

function ResidentSchedulesPage({ schedules }: { schedules: ScheduleItem[] }) {
  const groups = getActiveScheduleGroups(schedules);

  return (
    <div className="space-y-6">
      {groups.length ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {groups.map(({ category, items }) => (
            <section key={category} className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
              <div className="px-5 py-4">
                <h2 className="text-lg font-semibold text-slate-900">{category}</h2>
              </div>
              <div className="space-y-2 px-3 pb-3">
                {items.map((item) => {
                  return (
                    <article key={item.id} className="flex flex-col gap-3 rounded-2xl bg-slate-50/80 p-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-slate-800">{item.day || 'Dias e horários'}</h3>
                        {(item.description || item.observation) && (
                          <p className="mt-1 text-sm leading-6 text-slate-600">{item.description || item.observation}</p>
                        )}
                        {item.observation && item.description && item.observation !== item.description && (
                          <p className="mt-2 text-xs leading-5 text-slate-500">{item.observation}</p>
                        )}
                      </div>
                      {formatScheduleHours(item) && (
                        <span className="shrink-0 text-sm font-semibold text-slate-900">{formatScheduleHours(item)}</span>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState label="Nenhum horário ativo no momento." />
      )}
    </div>
  );
}

function ResidentPages({ route, data, onNavigate, session, onDataChange, onRefresh, onProfileNameChange }: { route: string; data: PortalData; onNavigate: (path: string) => void; session: Session; onDataChange: (next: PortalData) => void; onRefresh: () => Promise<PortalData>; onProfileNameChange: (name: string) => Promise<void> }) {
  const todayIso = getTodayIso();
  const todayEvents = data.events.filter((event) => event.status === 'ATIVO' && event.date === todayIso);
  const nextEvents = [...data.events.filter((event) => event.status === 'ATIVO' && event.date >= todayIso)].sort((a, b) => a.date.localeCompare(b.date));

  const persistSuggestions = async (items: SuggestionItem[]) => {
    const next = { ...data, suggestions: items };
    onDataChange(next);
    await persistPortalData(next);
    await fetch('/api/portal/suggestions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(items),
    });
    const refreshed = await onRefresh();
    onDataChange(refreshed);
  };

  switch (route) {
    case '/perfil':
      return <ResidentProfilePage session={session} onNameChange={onProfileNameChange} />;

    case '/inicio':
      return (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs uppercase tracking-[0.2em] text-emerald-700">Condomínio</p>
              <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">{data.config.condominiumName}</p>
              <p className="mt-4 text-sm text-slate-600">CNPJ: {data.config.cnpj}</p>
              <p className="mt-3 text-base text-slate-700">{data.config.internalAddress} - CEP {data.config.internalCep}</p>
              <p className="mt-2 text-base text-slate-700">{data.config.externalAddress} - CEP {data.config.externalCep}</p>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs uppercase tracking-[0.2em] text-emerald-700">RESIDENCIAL</p>
              <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">GRANJA CRISTIANA</p>
              <p className="mt-4 text-sm text-slate-600">CNPJ: 65.705.733/0001-77</p>
              <p className="mt-3 text-base text-slate-700">Rua Chimangos, 70 - CEP 06740-572</p>
            </div>
          </div>

        </div>
      );

    case '/horarios':
      return <ResidentSchedulesPage schedules={data.schedules} />;

    case '/cronograma':
      return <CalendarPage data={data} />;

    case '/contatos':
      return (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.contacts.map((contact) => (
              <div key={contact.id} className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
                <h3 className="text-lg font-semibold text-slate-900">{contact.name}</h3>
                <p className="mt-2 text-sm text-slate-600">{contact.function}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {contact.phone && (
                    <>
                      <a href={`tel:${contact.phone}`} className="rounded-full bg-slate-900 px-3 py-2 text-xs font-medium text-white">
                        Ligar
                      </a>
                      <a href={`https://wa.me/${contact.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="rounded-full bg-emerald-600 px-3 py-2 text-xs font-medium text-white">
                        WhatsApp
                      </a>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      );

    case '/avisos':
      return (
        <div className="space-y-6">
          <SectionHeader title="AVISOS" subtitle="Comunicados e alertas do condomínio" />
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.notices.length ? data.notices.map((notice) => (
              <div key={notice.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-700">{notice.priority}</span>
                  <span className="text-xs text-slate-500">{notice.date}</span>
                </div>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">{notice.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{notice.description}</p>
                {notice.link && (
                  <a href={notice.link} target="_blank" rel="noreferrer" className="mt-4 inline-flex rounded-full bg-emerald-600 px-3 py-2 text-xs font-medium text-white">
                    Ver detalhes
                  </a>
                )}
              </div>
            )) : <EmptyState label="Nenhum aviso cadastrado." />}
          </div>
        </div>
      );

    case '/sugestoes':
      return <ResidentSuggestionPage data={data.suggestions} session={session} onSave={persistSuggestions} />;

    case '/apps':
      return (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            {data.apps.map((app) => (
              <div key={app.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start gap-3">
                  <AppIcon app={app} />
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">{app.name}</h3>
                    <p className="mt-1 text-sm text-slate-600">{app.description}</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {app.androidLink && (
                    <a href={app.androidLink} target="_blank" rel="noreferrer" className="rounded-full bg-emerald-600 px-3 py-2 text-xs font-medium text-white">Android</a>
                  )}
                  {app.iosLink && (
                    <a href={app.iosLink} target="_blank" rel="noreferrer" className="rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">iOS</a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      );

    default:
      return <div />;
  }
}

function ResidentProfilePage({ session, onNameChange }: { session: Session; onNameChange: (name: string) => Promise<void> }) {
  const [name, setName] = useState(session.name);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setName(session.name);
  }, [session.name]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    setIsSaving(true);
    try {
      await onNameChange(name);
      setFeedback('Seu nome foi atualizado.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível atualizar seu nome.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <SectionHeader title="Meu perfil" subtitle="Seus dados de acesso e identificação" />
      <form onSubmit={handleSubmit} className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="grid gap-2 text-sm text-slate-700">
          <span className="font-medium">Nome</span>
          <input
            autoComplete="name"
            maxLength={80}
            minLength={2}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
        </label>
        <label className="grid gap-2 text-sm text-slate-700">
          <span className="font-medium">E-mail de acesso (não pode ser alterado)</span>
          <input readOnly value={session.username} className="w-full rounded-2xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm text-slate-600" />
        </label>
        <label className="grid gap-2 text-sm text-slate-700">
          <span className="font-medium">Unidade</span>
          <input readOnly value={session.unit ? `Casa ${session.unit}` : 'Não identificada'} className="w-full rounded-2xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm text-slate-600" />
        </label>
        {error && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
        {feedback && <p role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{feedback}</p>}
        <Button type="submit" disabled={isSaving || name.trim() === session.name}>
          {isSaving ? 'Salvando...' : 'Salvar nome'}
        </Button>
      </form>
      <ResidentFamilyAccountCard unit={session.unit} />
    </div>
  );
}

function ResidentFamilyAccountCard({ unit }: { unit?: number }) {
  const [fullName, setFullName] = useState('');
  const [createdAccount, setCreatedAccount] = useState<ResidentFamilyAccount | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setCreatedAccount(null);

    try {
      const account = await createResidentFamilyAccount(fullName);
      setCreatedAccount(account);
      setFullName('');
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Não foi possível cadastrar este familiar.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!unit) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Acesso para familiares</h2>
        <p className="mt-2 text-sm text-slate-600">Não foi possível identificar sua unidade. Entre em contato com a administração para cadastrar um familiar.</p>
      </div>
    );
  }

  const siteUrl = window.location.origin;
  const whatsappMessage = createdAccount
    ? [
        'Acesso ao Portal do Morador Villagio Di Lux',
        `Portal: ${siteUrl}`,
        `Usuário: ${createdAccount.username}`,
        `Senha temporária: ${createdAccount.temporaryPassword}`,
        'No primeiro acesso, será necessário criar uma nova senha.',
      ].join('\n')
    : '';
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-slate-900">Acesso para familiares</h2>
        <p className="mt-1 text-sm text-slate-600">Cadastre outro morador da Casa {unit}. Um usuário individual será criado para ele.</p>
      </div>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="grid flex-1 gap-2 text-sm text-slate-700">
          <span className="font-medium">Nome do usuário ou familiar</span>
          <input
            autoComplete="name"
            minLength={2}
            maxLength={80}
            required
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            placeholder="Ex.: Maria da Silva"
            className="min-h-11 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
        </label>
        <Button type="submit" disabled={isSubmitting || !fullName.trim()}>
          {isSubmitting ? 'Cadastrando...' : 'Cadastrar familiar'}
        </Button>
      </form>
      <p className="mt-2 text-xs text-slate-500">O usuário de acesso será gerado a partir do nome informado.</p>
      {error && <p role="alert" className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {createdAccount && (
        <div role="status" className="mt-5 rounded-2xl bg-slate-50 p-4">
          <h3 className="font-semibold text-slate-900">Acesso criado para a Casa {createdAccount.unit}</h3>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Usuário</dt>
              <dd className="break-all font-medium text-slate-900">{createdAccount.username}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Senha temporária</dt>
              <dd className="font-medium text-slate-900">{createdAccount.temporaryPassword}</dd>
            </div>
          </dl>
          <p className="mt-3 text-sm text-slate-700">
            Portal: <a href={siteUrl} className="font-medium text-emerald-700 underline">{siteUrl}</a>
          </p>
          <p className="mt-2 text-sm text-slate-600">No primeiro acesso, será solicitado criar uma nova senha.</p>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Preparar mensagem no WhatsApp
          </a>
          <p className="mt-2 text-xs text-slate-500">O WhatsApp abrirá com a mensagem preenchida. Revise e envie para o familiar.</p>
        </div>
      )}
    </section>
  );
}

function ResidentSuggestionPage({ data, session, onSave }: { data: SuggestionItem[]; session: Session; onSave: (items: SuggestionItem[]) => Promise<void> }) {
  const [form, setForm] = useState({ title: '', category: 'Infraestrutura', description: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const residentEmail = session.username.includes('@') ? session.username : `${session.username}@villagiodilux.com.br`;
  const residentSuggestions = data.filter((item) => {
    const normalizedEmail = item.authorEmail.toLowerCase();
    const sessionKey = session.username.toLowerCase();
    return normalizedEmail === residentEmail.toLowerCase() || normalizedEmail === `${sessionKey}@villagiodilux.com.br` || item.authorName === session.name;
  });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.title.trim() || !form.description.trim()) {
      setError('Preencha o título e a descrição da sugestão.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const nextSuggestion: SuggestionItem = {
      id: crypto.randomUUID(),
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category,
      authorName: session.name,
      authorEmail: residentEmail,
      unit: session.unit ? `Casa ${session.unit}` : 'Unidade do morador',
      createdAt: new Date().toISOString(),
      status: 'nova',
    };

    try {
      await onSave([nextSuggestion, ...data]);
      setForm({ title: '', category: 'Infraestrutura', description: '' });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Não foi possível registrar a sugestão.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-xl font-semibold text-slate-900">Nova sugestão</h2>
        <form onSubmit={handleSubmit} className="mt-4 grid gap-4 md:grid-cols-2">
          <Input label="Título" value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} className="md:col-span-2" />
          <div className="md:col-span-2">
            <label className="mb-2 block text-sm font-medium text-slate-700">Categoria</label>
            <select
              value={form.category}
              onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-700 outline-none transition focus:border-emerald-300 focus:bg-white"
            >
              <option value="Infraestrutura">Infraestrutura</option>
              <option value="Segurança">Segurança</option>
              <option value="Lazer">Lazer</option>
              <option value="Comunidade">Comunidade</option>
              <option value="Sustentabilidade">Sustentabilidade</option>
              <option value="Outros">Outros</option>
            </select>
          </div>
          <textarea
            value={form.description}
            onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
            rows={5}
            placeholder="Descreva sua ideia, por exemplo: vagas de visitantes, iluminação do parquinho, acessos aos portões, festa, natal, melhoria de áreas comuns..."
            className="md:col-span-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-700 outline-none transition focus:border-emerald-300 focus:bg-white"
          />
          {error && <p className="md:col-span-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
          <div className="md:col-span-2 flex justify-end">
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Enviando...' : 'Enviar sugestão'}</Button>
          </div>
        </form>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-slate-900">Minhas sugestões</h2>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">{residentSuggestions.length} registro(s)</span>
        </div>

        {residentSuggestions.length ? (
          <div className="space-y-4">
            {residentSuggestions.map((item) => (
              <div key={item.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-500">{item.category}</p>
                    <h3 className="mt-1 text-lg font-semibold text-slate-900">{item.title}</h3>
                  </div>
                  <SuggestionStatusBadge status={item.status} />
                </div>
                <p className="mt-3 text-sm text-slate-600">{item.description}</p>
                <p className="mt-3 text-xs text-slate-500">Enviada em {new Date(item.createdAt).toLocaleDateString('pt-BR')} · {item.unit}</p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState label="Você ainda não enviou nenhuma sugestão." />
        )}
      </div>
    </div>
  );
}

function AdminSuggestionPage({ suggestions, onSave }: { suggestions: SuggestionItem[]; onSave: (items: SuggestionItem[]) => Promise<void> }) {
  const [items, setItems] = useState<SuggestionItem[]>(suggestions);

  useEffect(() => {
    setItems(suggestions);
  }, [suggestions]);

  const updateStatus = async (id: string, status: SuggestionStatus) => {
    const nextItems = items.map((item) => (item.id === id ? { ...item, status } : item));
    setItems(nextItems);
    await onSave(nextItems);
  };

  const stats = {
    nova: items.filter((item) => item.status === 'nova').length,
    em_analise: items.filter((item) => item.status === 'em_analise').length,
    aprovada: items.filter((item) => item.status === 'aprovada').length,
    concluida: items.filter((item) => item.status === 'concluida').length,
  };

  return (
    <div className="space-y-6">
      <SectionHeader title="SUGESTÕES" subtitle="Ideias e melhorias enviadas pelos moradores" />

      <div className="grid gap-4 md:grid-cols-4">
        <InfoCard icon={<Bell className="h-4 w-4" />} title="Novas" value={String(stats.nova)} description="Sugestões ainda não avaliadas" />
        <InfoCard icon={<CheckCircle2 className="h-4 w-4" />} title="Em análise" value={String(stats.em_analise)} description="Aguardando revisão da gestão" />
        <InfoCard icon={<ShieldCheck className="h-4 w-4" />} title="Aprovadas" value={String(stats.aprovada)} description="Priorizadas para execução" />
        <InfoCard icon={<Users className="h-4 w-4" />} title="Concluídas" value={String(stats.concluida)} description="Projetos finalizados" />
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-slate-900">Lista de sugestões</h2>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{items.length} total</span>
        </div>

        <div className="space-y-4">
          {items.length ? items.map((item) => (
            <div key={item.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-slate-500">{item.category}</p>
                  <h3 className="mt-1 text-lg font-semibold text-slate-900">{item.title}</h3>
                </div>
                <SuggestionStatusBadge status={item.status} />
              </div>

              <p className="mt-3 text-sm text-slate-600">{item.description}</p>

              <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="text-xs text-slate-500">
                  <p><span className="font-semibold">Autor:</span> {item.authorName}</p>
                  <p><span className="font-semibold">Unidade:</span> {item.unit}</p>
                  <p><span className="font-semibold">Enviada:</span> {new Date(item.createdAt).toLocaleDateString('pt-BR')}</p>
                </div>

                <select
                  value={item.status}
                  onChange={(event) => updateStatus(item.id, event.target.value as SuggestionStatus)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-emerald-300"
                >
                  <option value="nova">Nova</option>
                  <option value="em_analise">Em análise</option>
                  <option value="aprovada">Aprovada</option>
                  <option value="em_execucao">Em execução</option>
                  <option value="concluida">Concluída</option>
                  <option value="rejeitada">Rejeitada</option>
                </select>
              </div>
            </div>
          )) : <EmptyState label="Ainda não há sugestões registradas." />}
        </div>
      </div>
    </div>
  );
}

function AdminPages({ route, data, session, onNavigate, onRefresh, lastSyncedAt, onDataChange }: { route: string; data: PortalData; session: Session; onNavigate: (path: string) => void; onRefresh: () => Promise<PortalData>; lastSyncedAt: Date | null; onDataChange: (next: PortalData) => void; }) {
  const [resourceData, setResourceData] = useState(data);

  useEffect(() => {
    setResourceData(data);
  }, [data]);

  const updateResource = async (resource: keyof PortalData, entities: PortalResourceItem[], notifyResidents = false) => {
    const next = { ...resourceData, [resource]: entities } as PortalData;
    setResourceData(next);
    onDataChange(next);

    await persistPortalData(next);

    const response = await fetch(`/api/portal/${resource}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entities),
    });
    if (!response.ok) {
      throw new Error(`Não foi possível salvar ${String(resource)} (HTTP ${response.status}).`);
    }

    const fresh = await onRefresh();
    setResourceData(fresh);
    onDataChange(fresh);
    if (notifyResidents) {
      await notifyResidentsAboutPortalChange(String(resource));
    }
  };

  switch (route) {
    case '/admin':
    case '/admin/configuracoes':
      return <ConfigPage config={resourceData.config} allowNotifications={session.role === 'admin' || session.role === 'sindico'} onSave={async (config, notifyResidents) => {
        const next = { ...resourceData, config };
        setResourceData(next);
        await persistPortalData(next);
        const response = await fetch('/api/portal/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(config),
        });
        if (!response.ok) {
          throw new Error(`Não foi possível salvar configurações (HTTP ${response.status}).`);
        }
        await onRefresh();
        if (notifyResidents) {
          await notifyResidentsAboutPortalChange('config');
        }
      }} />;

    case '/admin/contatos':
      return <AdminCrudPage resource="contacts" title="Contatos" data={resourceData.contacts as ContactItem[]} allowNotifications={session.role === 'admin' || session.role === 'sindico'} onSave={async (items, notifyResidents) => updateResource('contacts', items, notifyResidents)} />;
    case '/admin/horarios':
      return <AdminSchedulesPage data={resourceData.schedules} allowNotifications={session.role === 'admin' || session.role === 'sindico'} onSave={async (items, notifyResidents) => updateResource('schedules', items, notifyResidents)} />;
    case '/admin/cronograma':
      return <AdminCrudPage resource="events" title="Cronograma" data={resourceData.events as EventItem[]} allowNotifications={session.role === 'admin' || session.role === 'sindico'} onSave={async (items, notifyResidents) => updateResource('events', items, notifyResidents)} />;
    case '/admin/apps':
      return <AdminCrudPage resource="apps" title="Apps" data={resourceData.apps as AppItem[]} allowNotifications={session.role === 'admin' || session.role === 'sindico'} onSave={async (items, notifyResidents) => updateResource('apps', items, notifyResidents)} />;
    case '/admin/sugestoes':
      return <AdminSuggestionPage suggestions={resourceData.suggestions as SuggestionItem[]} onSave={async (items) => updateResource('suggestions', items)} />;
    case '/admin/usuarios':
      return session.role === 'admin' || session.role === 'sindico'
        ? <AdminUsersPage />
        : <div />;
    case '/admin/documentos':
      return <AdminCrudPage resource="documents" title="Documentos" data={resourceData.documents as DocumentItem[]} allowNotifications={session.role === 'admin' || session.role === 'sindico'} onSave={async (items, notifyResidents) => updateResource('documents', items, notifyResidents)} />;
    default:
      return <div />;
  }
}

function AdminUsersPage() {
  const [accounts, setAccounts] = useState<ResidentUnitAccount[]>([]);
  const [selectedUnit, setSelectedUnit] = useState('1');
  const [fullName, setFullName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [busyAccount, setBusyAccount] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const refreshAccounts = useCallback(async () => {
    setError(null);
    try {
      const nextAccounts = await listResidentUnitAccounts();
      setAccounts(nextAccounts);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar as contas.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAccounts();
  }, [refreshAccounts]);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const unit = Number(selectedUnit);
    if (!Number.isInteger(unit) || unit < 1 || unit > 48 || fullName.trim().length < 2) return;

    setBusyAccount('create');
    setError(null);
    setFeedback(null);
    try {
      const account = await createResidentUnitAccount(unit, fullName.trim());
      setFeedback(`Conta ${account.username} criada para a Casa ${account.unit}. Senha temporária: ${account.temporaryPassword}. Informe-a ao morador para o primeiro acesso.`);
      setFullName('');
      await refreshAccounts();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Não foi possível criar a conta.');
    } finally {
      setBusyAccount(null);
    }
  };

  const handleReset = async (unit: number, resident: ResidentUnitAccount['residents'][number]) => {
    if (!window.confirm(`Redefinir a senha de ${resident.email} para a senha temporária? A próxima entrada exigirá a criação de uma nova senha.`)) {
      return;
    }

    setBusyAccount(resident.id);
    setError(null);
    setFeedback(null);
    try {
      const result = await resetResidentUnitPassword(resident.id);
      setFeedback(`Senha de ${result.username} redefinida para ${result.temporaryPassword}. O morador da Casa ${unit} deverá criar uma nova senha no próximo acesso.`);
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Não foi possível redefinir a senha.');
    } finally {
      setBusyAccount(null);
    }
  };

  const existingCount = accounts.filter((account) => account.residents.length > 0).length;
  const residentCount = accounts.reduce((count, account) => count + account.residents.length, 0);

  return (
    <div className="space-y-6">
      <SectionHeader title="Usuários" subtitle="Contas dos moradores por unidade" />
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-slate-900">Criar acesso de morador</h2>
          <p className="mt-1 text-sm text-slate-600">Crie um acesso individual associado à unidade. Uma unidade pode ter várias contas.</p>
        </div>
        <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
          <label className="block flex-1 text-sm font-medium text-slate-700">
            Unidade
            <select
              aria-label="Unidade"
              className="mt-1.5 block min-h-11 w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
              value={selectedUnit}
              onChange={(event) => setSelectedUnit(event.target.value)}
              disabled={isLoading || busyAccount !== null}
            >
              {Array.from({ length: 48 }, (_, index) => index + 1).map((unit) => (
                <option key={unit} value={unit}>Casa {unit}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Nome do morador
            <input
              autoComplete="name"
              maxLength={80}
              minLength={2}
              required
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="Ex.: Maria da Silva"
              className="mt-1.5 block min-h-11 w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
            />
          </label>
          <Button type="submit" disabled={isLoading || busyAccount !== null}>
            {busyAccount === 'create' ? 'Criando...' : 'Criar usuário'}
          </Button>
        </form>
        <p className="mt-3 text-xs text-slate-500">O e-mail de acesso é gerado pelo nome e não poderá ser alterado. A senha inicial é <strong>villagiodilux</strong> e deverá ser trocada no primeiro acesso.</p>
        {error && <p role="alert" className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
        {feedback && <p role="status" className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{feedback}</p>}
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Unidades 1 a 48</h2>
            <p className="mt-1 text-sm text-slate-600">{existingCount} unidades com contas · {residentCount} usuários</p>
          </div>
          <Button type="button" variant="secondary" onClick={() => void refreshAccounts()} disabled={isLoading || busyAccount !== null}>
            {isLoading ? 'Carregando...' : 'Atualizar'}
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((account) => (
            <div key={account.unit} className="rounded-2xl border border-slate-200 p-3">
              <p className="mb-2 font-medium text-slate-900">Casa {account.unit}</p>
              {account.residents.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhum morador cadastrado.</p>
              ) : (
                <ul className="space-y-2">
                  {account.residents.map((resident) => (
                    <li key={resident.id} className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">{resident.name}</p>
                        <p className="truncate text-xs text-slate-500">{resident.email}</p>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        className="shrink-0 px-3 py-2 text-xs"
                        onClick={() => void handleReset(account.unit, resident)}
                        disabled={busyAccount !== null}
                      >
                        {busyAccount === resident.id ? 'Aguarde...' : 'Resetar senha'}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
          {!isLoading && accounts.length === 0 && !error && (
            <p className="text-sm text-slate-500">Nenhuma unidade disponível.</p>
          )}
        </div>
      </div>
    </div>
  );
}

type ScheduleDraft = {
  category: string;
  title: string;
  dayType: string;
  day: string;
  startTime: string;
  endTime: string;
  description: string;
  observation: string;
  status: ScheduleItem['status'];
};

const emptyScheduleDraft = (): ScheduleDraft => ({
  category: '',
  title: '',
  dayType: 'dias-da-semana',
  day: '',
  startTime: '',
  endTime: '',
  description: '',
  observation: '',
  status: 'ATIVO',
});

function AdminSchedulesPage({ data, onSave, allowNotifications }: { data: ScheduleItem[]; onSave: (items: ScheduleItem[], notifyResidents: boolean) => Promise<void>; allowNotifications: boolean }) {
  const [items, setItems] = useState(data);
  const [draft, setDraft] = useState<ScheduleDraft>(emptyScheduleDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [categoryNameDraft, setCategoryNameDraft] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [notifyResidents, setNotifyResidents] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => setItems(data), [data]);

  const saveItems = async (nextItems: ScheduleItem[], shouldNotify = notifyResidents) => {
    setItems(nextItems);
    setIsSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await onSave(nextItems, shouldNotify);
      setFeedback(shouldNotify ? 'Horários salvos e aviso enviado aos dispositivos inscritos.' : 'Horários salvos.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível concluir o salvamento dos horários.');
    } finally {
      setIsSaving(false);
      setNotifyResidents(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const category = draft.category.trim();
    const day = draft.day.trim();
    if (!category || !day) {
      setError('Informe a categoria e o dia ou período.');
      return;
    }

    const nextItem: ScheduleItem = {
      ...draft,
      id: editingId ?? crypto.randomUUID(),
      category,
      title: category,
      day,
      startTime: draft.startTime || '-',
      endTime: draft.endTime || '-',
      description: draft.description.trim(),
      observation: draft.observation.trim(),
    };
    const nextItems = editingId
      ? items.map((item) => item.id === editingId ? nextItem : item)
      : [...items, nextItem];

    setDraft(emptyScheduleDraft());
    setEditingId(null);
    await saveItems(nextItems);
  };

  const handleEdit = (item: ScheduleItem) => {
    setEditingId(item.id);
    setDraft({
      category: item.category,
      title: item.title ?? item.category,
      dayType: item.dayType ?? 'dias-da-semana',
      day: item.day ?? '',
      startTime: item.startTime ?? '',
      endTime: item.endTime ?? '',
      description: item.description ?? '',
      observation: item.observation ?? '',
      status: item.status,
    });
    setError(null);
  };

  const handleRenameCategory = async (currentCategory: string) => {
    const newCategory = categoryNameDraft.trim();
    if (!newCategory) {
      setError('O nome da categoria não pode ficar vazio.');
      return;
    }

    const nextItems = renameScheduleCategory(items, currentCategory, newCategory);

    setEditingCategory(null);
    setCategoryNameDraft('');
    await saveItems(nextItems);
  };

  const groups = new Map<string, ScheduleItem[]>();
  for (const item of items) {
    const category = item.category.trim() || item.title?.trim() || 'Outros horários';
    groups.set(category, [...(groups.get(category) ?? []), item]);
  }

  return (
    <div className="space-y-6">
      <SectionHeader title="HORÁRIOS" subtitle="Cadastre categorias e períodos" />
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-slate-900">{editingId ? 'Editar período' : 'Adicionar horário'}</h2>
          <p className="mt-1 text-sm text-slate-600">Use categorias como Obras e mudanças, Encomendas ou Feirinha noturna. Registre regras e restrições livremente na descrição.</p>
        </div>
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input label="Categoria" required placeholder="Ex.: Encomendas" value={draft.category} onChange={(event) => setDraft((current) => ({ ...current, category: event.target.value }))} />
          <Input label="Dia ou período" required placeholder="Ex.: Todos os dias ou às terças-feiras" value={draft.day} onChange={(event) => setDraft((current) => ({ ...current, day: event.target.value }))} />
          <Input label="Hora de início" type="time" value={draft.startTime} onChange={(event) => setDraft((current) => ({ ...current, startTime: event.target.value }))} />
          <Input label="Hora de fim" type="time" value={draft.endTime} onChange={(event) => setDraft((current) => ({ ...current, endTime: event.target.value }))} />
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            <span>Status</span>
            <select value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as ScheduleItem['status'] }))} className="min-h-11 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
              <option value="ATIVO">Ativo</option>
              <option value="INATIVO">Inativo</option>
            </select>
          </label>
          <Input label="Descrição (opcional)" value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} className="sm:col-span-2" />
          <Input label="Observação (opcional)" value={draft.observation} onChange={(event) => setDraft((current) => ({ ...current, observation: event.target.value }))} />
          {error && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 sm:col-span-2 lg:col-span-3">{error}</p>}
          {feedback && <p role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 sm:col-span-2 lg:col-span-3">{feedback}</p>}
          {allowNotifications && (
            <label className="flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 text-sm text-slate-700 sm:col-span-2 lg:col-span-3">
              <input type="checkbox" checked={notifyResidents} onChange={(event) => setNotifyResidents(event.target.checked)} className="mt-0.5 h-4 w-4 accent-emerald-600" />
              <span><strong>Notificar moradores por push</strong><span className="mt-1 block text-xs text-slate-600">Envia um aviso aos dispositivos que ativaram notificações depois de salvar.</span></span>
            </label>
          )}
          <div className="flex justify-end gap-3 sm:col-span-2 lg:col-span-3">
            {editingId && <Button type="button" variant="secondary" onClick={() => { setEditingId(null); setDraft(emptyScheduleDraft()); setError(null); }}>Cancelar</Button>}
            <Button type="submit" disabled={isSaving}>{isSaving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Adicionar horário'}</Button>
          </div>
        </form>
      </div>

      {groups.size ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {Array.from(groups, ([category, categoryItems]) => (
            <section key={category} className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
              <div className="px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {editingCategory === category ? (
                      <form onSubmit={(event) => { event.preventDefault(); void handleRenameCategory(category); }} className="flex gap-2">
                        <input autoFocus aria-label="Nome da categoria" value={categoryNameDraft} onChange={(event) => setCategoryNameDraft(event.target.value)} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900" />
                        <button type="submit" disabled={isSaving} className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white">Salvar</button>
                        <button type="button" onClick={() => { setEditingCategory(null); setCategoryNameDraft(''); }} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">Cancelar</button>
                      </form>
                    ) : (
                      <>
                        <h2 className="font-semibold text-slate-900">{category}</h2>
                        <p className="mt-1 text-xs text-slate-500">{categoryItems.length} período(s)</p>
                      </>
                    )}
                  </div>
                  {editingCategory !== category && (
                    <button
                      type="button"
                      onClick={() => { setEditingCategory(category); setCategoryNameDraft(category); setError(null); }}
                      className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-100"
                    >
                      Renomear
                    </button>
                  )}
                </div>
              </div>
              <div className="space-y-2 px-3 pb-3">
                {categoryItems.map((item) => (
                  <div key={item.id} className="space-y-3 rounded-2xl bg-slate-50/80 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-slate-800">{item.day || 'Período não informado'}</p>
                        <p className="mt-1 text-sm text-slate-600">{formatScheduleHours(item)}</p>
                        {item.description && <p className="mt-2 text-xs text-slate-500">{item.description}</p>}
                        {item.observation && <p className="mt-1 text-xs text-slate-500">{item.observation}</p>}
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${item.status === 'ATIVO' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                        {item.status === 'ATIVO' ? 'Ativo' : 'Inativo'}
                      </span>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => handleEdit(item)} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">Editar</button>
                      <button type="button" onClick={() => void saveItems(items.filter((entry) => entry.id !== item.id))} disabled={isSaving} className="rounded-full bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700">Excluir</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState label="Nenhum horário cadastrado." />
      )}
    </div>
  );
}

function AdminCrudPage<T extends { id: string; status?: string }>({
  resource,
  title,
  data,
  onSave,
  allowNotifications = false,
}: {
  resource: string;
  title: string;
  data: T[];
  onSave: (items: T[], notifyResidents?: boolean) => Promise<void>;
  allowNotifications?: boolean;
}) {
  const [items, setItems] = useState<T[]>(data);
  const [draft, setDraft] = useState<Partial<T>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notifyResidents, setNotifyResidents] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setItems(data);
  }, [data]);

  const fieldLabels: Record<string, string> = resource === 'contacts'
    ? { name: 'Nome', function: 'Função', phone: 'Telefone' }
    : resource === 'schedules'
      ? { day: 'Dia', startTime: 'Hora de início', endTime: 'Hora de fim', status: 'Status' }
      : resource === 'events'
        ? { date: 'Data', event: 'Evento', description: 'Descrição', startTime: 'Hora início', endTime: 'Hora fim' }
        : {};

  const excludedKeys = resource === 'schedules'
    ? new Set(['id', 'category', 'title', 'dayType', 'description', 'observation', 'allowed'])
    : resource === 'events'
      ? new Set(['id', 'status', 'service', 'professional', 'observation'])
      : new Set(['id']);

  const fields = Object.keys(data[0] ?? {}).filter((key) => !excludedKeys.has(key)).map((key) => ({
    key,
    label: fieldLabels[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, (value) => value.toUpperCase()),
  }));
  const tableFields = resource === 'schedules'
    ? fields.filter((field) => field.key !== 'status')
    : fields;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nextItems = editingId
      ? items.map((item) => (item.id === editingId ? { ...item, ...(draft as Partial<T>) } : item))
      : [...items, { ...(draft as object), id: crypto.randomUUID() } as T];

    setItems(nextItems);
    setDraft({});
    setEditingId(null);
    setIsSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await onSave(nextItems, notifyResidents);
      setFeedback(notifyResidents ? 'Alterações salvas e aviso enviado aos dispositivos inscritos.' : 'Alterações salvas.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : `Não foi possível salvar ${title.toLowerCase()}.`);
    } finally {
      setIsSaving(false);
      setNotifyResidents(false);
    }
  };

  const handleDelete = async (id: string) => {
    const nextItems = items.filter((item) => item.id !== id);
    setItems(nextItems);
    setIsSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await onSave(nextItems, notifyResidents);
      setFeedback(notifyResidents ? 'Registro excluído e aviso enviado aos dispositivos inscritos.' : 'Registro excluído.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : `Não foi possível salvar ${title.toLowerCase()}.`);
    } finally {
      setIsSaving(false);
      setNotifyResidents(false);
    }
  };

  const handleEdit = (item: T) => {
    setEditingId(item.id);
    setDraft(item);
  };

  return (
    <div className="space-y-6">
      <SectionHeader title={title} subtitle="Gerenciamento de informações" />
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
          <Button variant="secondary" onClick={() => { setDraft({}); setEditingId(null); }}>Novo</Button>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-2 xl:grid-cols-3">
          {fields.map((field) => {
            const fieldType = field.key === 'date' ? 'date' : field.key === 'startTime' || field.key === 'endTime' ? 'time' : 'text';

            return (
              <Input
                key={field.key}
                label={field.label}
                type={fieldType}
                value={String((draft as Record<string, unknown>)[field.key] ?? '')}
                onChange={(event) => setDraft((current) => ({ ...current, [field.key]: event.target.value } as Partial<T>))}
              />
            );
          })}
          {error && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 md:col-span-2 xl:col-span-3">{error}</p>}
          {feedback && <p role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 md:col-span-2 xl:col-span-3">{feedback}</p>}
          {allowNotifications && (
            <label className="flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 text-sm text-slate-700 md:col-span-2 xl:col-span-3">
              <input type="checkbox" checked={notifyResidents} onChange={(event) => setNotifyResidents(event.target.checked)} className="mt-0.5 h-4 w-4 accent-emerald-600" />
              <span><strong>Notificar moradores por push</strong><span className="mt-1 block text-xs text-slate-600">Ao salvar, envia um aviso aos dispositivos que ativaram notificações.</span></span>
            </label>
          )}
          <div className="md:col-span-2 xl:col-span-3 flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => { setDraft({}); setEditingId(null); }} disabled={isSaving}>Cancelar</Button>
            <Button type="submit" disabled={isSaving}>{isSaving ? 'Salvando...' : editingId ? 'Salvar' : 'Adicionar'}</Button>
          </div>
        </form>
      </div>

      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                {tableFields.map((field) => <th key={field.key} className="px-4 py-3 font-medium">{field.label}</th>)}
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Ações</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-t border-slate-200 align-top">
                  {tableFields.map((field) => (
                    <td key={`${item.id}-${field.key}`} className="px-4 py-3 text-slate-700">{String((item as Record<string, unknown>)[field.key] ?? '')}</td>
                  ))}
                  <td className="px-4 py-3">{renderStatusBadge((item as Record<string, string>).status ?? 'ATIVO')}</td>
                  <td className="space-x-2 px-4 py-3">
                    <button onClick={() => handleEdit(item)} className="rounded-full bg-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700">Editar</button>
                    <button type="button" onClick={() => void handleDelete(item.id)} disabled={isSaving} className="rounded-full bg-rose-100 px-3 py-1.5 text-xs font-medium text-rose-700 disabled:opacity-50">Excluir</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ConfigPage({ config, onSave, allowNotifications = false }: { config: PortalConfig; onSave: (config: PortalConfig, notifyResidents?: boolean) => Promise<void>; allowNotifications?: boolean }) {
  const [draft, setDraft] = useState<PortalConfig>(config);
  const [notifyResidents, setNotifyResidents] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <SectionHeader title="Configurações do Portal" subtitle="Informações e funcionalidades" />
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-4 md:grid-cols-2">
          <Input label="Nome do condomínio" value={draft.condominiumName} onChange={(event) => setDraft({ ...draft, condominiumName: event.target.value })} />
          <Input label="CNPJ" value={draft.cnpj ?? ''} onChange={(event) => setDraft({ ...draft, cnpj: event.target.value })} />
          <Input label="Endereço da Portaria" value={draft.portariaAddress ?? ''} onChange={(event) => setDraft({ ...draft, portariaAddress: event.target.value })} />
          <Input label="CEP da Portaria" value={draft.portariaCep ?? ''} onChange={(event) => setDraft({ ...draft, portariaCep: event.target.value })} />
          <Input label="Endereço interno" value={draft.internalAddress ?? ''} onChange={(event) => setDraft({ ...draft, internalAddress: event.target.value })} />
          <Input label="CEP interno" value={draft.internalCep ?? ''} onChange={(event) => setDraft({ ...draft, internalCep: event.target.value })} />
          <Input label="Endereço externo" value={draft.externalAddress ?? ''} onChange={(event) => setDraft({ ...draft, externalAddress: event.target.value })} />
          <Input label="CEP externo" value={draft.externalCep ?? ''} onChange={(event) => setDraft({ ...draft, externalCep: event.target.value })} />
          <Input label="Aviso de destaque" value={draft.highlightNotice} onChange={(event) => setDraft({ ...draft, highlightNotice: event.target.value })} className="md:col-span-2" />
          <Input label="Informações gerais" value={draft.generalInfo} onChange={(event) => setDraft({ ...draft, generalInfo: event.target.value })} className="md:col-span-2" />
        </div>
        <div className="mt-6 border-t border-slate-200 pt-5">
          <h2 className="text-lg font-semibold text-slate-900">Funcionalidades para moradores</h2>
          <p className="mt-1 text-sm text-slate-600">Desative um módulo para removê-lo da navegação e impedir o acesso dos moradores.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {portalFeatureOptions.map(({ key, label }) => (
              <label key={key} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={draft.features[key]}
                  onChange={(event) => setDraft({
                    ...draft,
                    features: { ...draft.features, [key]: event.target.checked },
                  })}
                  className="h-4 w-4 accent-emerald-600"
                />
                <span>{label}</span>
                <span className={`ml-auto text-xs ${draft.features[key] ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {draft.features[key] ? 'Ativo' : 'Desativado'}
                </span>
              </label>
            ))}
          </div>
        </div>
        {allowNotifications && (
          <label className="mt-5 flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 text-sm text-slate-700">
            <input type="checkbox" checked={notifyResidents} onChange={(event) => setNotifyResidents(event.target.checked)} className="mt-0.5 h-4 w-4 accent-emerald-600" />
            <span><strong>Notificar moradores por push</strong><span className="mt-1 block text-xs text-slate-600">Ao salvar, envia um aviso aos dispositivos que ativaram notificações.</span></span>
          </label>
        )}
        {error && <p role="alert" className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
        {feedback && <p role="status" className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{feedback}</p>}
        <div className="mt-5 flex justify-end">
          <Button disabled={isSaving} onClick={async () => {
            setIsSaving(true);
            setError(null);
            setFeedback(null);
            try {
              await onSave(draft, notifyResidents);
              setFeedback(notifyResidents ? 'Configurações salvas e aviso enviado aos dispositivos inscritos.' : 'Configurações salvas.');
            } catch (saveError) {
              setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar as configurações.');
            } finally {
              setIsSaving(false);
              setNotifyResidents(false);
            }
          }}>{isSaving ? 'Salvando...' : 'Salvar configurações'}</Button>
        </div>
      </div>
    </div>
  );
}

function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs uppercase tracking-[0.2em] text-emerald-700">{title}</p>
      {subtitle && <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">{subtitle}</h1>}
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-lg font-semibold text-slate-900">{title}</h2>
      {children}
    </div>
  );
}

function InfoCard({ icon, title, value, description }: { icon: ReactNode; title: string; value: string; description: string }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">{icon}</div>
      </div>
      <p className="text-xs uppercase tracking-[0.18em] text-slate-500">{title}</p>
      <p className="mt-2 text-3xl font-bold text-slate-900">{value}</p>
      <p className="mt-2 text-sm text-slate-600">{description}</p>
    </div>
  );
}

function ActionButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-800 transition hover:border-emerald-200 hover:bg-emerald-50">
      {label}
    </button>
  );
}

function EmptyState({ label }: { label: string }) {
  return <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">{label}</div>;
}

function CalendarPage({ data }: { data: PortalData }) {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(() => formatLocalDateKey(new Date()));
  const days = useMemo(() => buildCalendarDays(month), [month]);
  const eventsByDate = useMemo(() => {
    const map = new Map<string, EventItem[]>();
    for (const event of data.events.filter((entry) => entry.status === 'ATIVO')) {
      const key = event.date;
      map.set(key, [...(map.get(key) ?? []), event]);
    }
    return map;
  }, [data.events]);

  const selectedEvents = eventsByDate.get(selectedDate) ?? [];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[1.7fr_1fr]">
        <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="rounded-full border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600">Anterior</button>
            <h2 className="text-base font-semibold uppercase tracking-[0.08em] text-slate-900">{month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</h2>
            <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="rounded-full border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600">Próximo</button>
          </div>

          <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((day) => (
              <div key={day} className="py-2">{day}</div>
            ))}
          </div>

          <div className="mt-2 grid grid-cols-7 gap-2">
            {days.map((day) => {
              const isoDate = formatLocalDateKey(day);
              const hasEvent = eventsByDate.has(isoDate);
              const isSelected = selectedDate === isoDate;
              return (
                <button
                  key={isoDate}
                  onClick={() => setSelectedDate(isoDate)}
                  className={`aspect-square rounded-xl border p-1.5 text-left transition-all ${
                    day.getMonth() === month.getMonth() ? 'border-slate-200 bg-white' : 'border-slate-100 bg-slate-50 text-slate-400'
                  } ${isSelected ? 'border-emerald-500 bg-emerald-50 shadow-[0_0_0_1px_rgba(36,94,112,0.18)]' : ''}`}
                >
                  <div className="flex h-full flex-col items-start justify-between">
                    <span className={`text-xs font-semibold ${isSelected ? 'text-emerald-700' : ''}`}>{day.getDate()}</span>
                    {hasEvent && <span className={`ml-auto flex h-2 w-2 rounded-full ${isSelected ? 'bg-emerald-600' : 'bg-emerald-500'}`} />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">{formatDate(selectedDate)}</p>
          <div className="mt-3 space-y-2">
            {selectedEvents.length ? (
              selectedEvents.map((event) => (
                <div key={event.id} className="rounded-2xl border border-emerald-100 bg-emerald-50 p-3">
                  <p className="text-sm font-semibold text-slate-900">{event.event}</p>
                  <p className="mt-2 text-xs font-medium text-emerald-700">{event.startTime} — {event.endTime}</p>
                  <p className="mt-1 text-xs text-slate-600">{event.description}</p>
                </div>
              ))
            ) : (
              <EmptyState label="Nenhum evento neste dia." />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function groupContactsByCategory(contacts: ContactItem[]) {
  return contacts.reduce<Record<string, ContactItem[]>>((accumulator, contact) => {
    const key = contact.function || 'Outros';
    accumulator[key] = [...(accumulator[key] ?? []), contact];
    return accumulator;
  }, {});
}

export default App;
