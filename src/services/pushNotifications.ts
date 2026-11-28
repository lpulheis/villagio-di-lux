import { supabase } from '../lib/supabase';

type PushApiResponse = {
  message?: string;
  publicKey?: string;
};

const getAccessToken = async (): Promise<string> => {
  if (!supabase) {
    throw new Error('Supabase não está configurado.');
  }

  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) {
    throw new Error('Sua sessão expirou. Entre novamente para continuar.');
  }

  return data.session.access_token;
};

const requestPushApi = async (path: string, method: 'POST' | 'DELETE', body: unknown): Promise<void> => {
  const accessToken = await getAccessToken();
  const response = await fetch(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  });

  let result: PushApiResponse = {};
  try {
    result = await response.json() as PushApiResponse;
  } catch {
    throw new Error(`A API de notificações retornou uma resposta inválida (HTTP ${response.status}).`);
  }

  if (!response.ok) {
    throw new Error(result.message ?? `A API de notificações retornou HTTP ${response.status}.`);
  }
};

export const isPushAvailable = (): boolean =>
  typeof window !== 'undefined'
  && window.isSecureContext
  && 'Notification' in window
  && 'serviceWorker' in navigator
  && 'PushManager' in window;

export const getDevicePushSubscription = async (): Promise<PushSubscription | null> => {
  if (!isPushAvailable()) {
    return null;
  }

  const registration = await navigator.serviceWorker.getRegistration('/');
  return registration?.pushManager.getSubscription() ?? null;
};

export const getVisiblePushNotifications = async (): Promise<Notification[]> => {
  if (!isPushAvailable()) {
    return [];
  }

  const registration = await navigator.serviceWorker.getRegistration('/');
  return registration ? registration.getNotifications() : [];
};

const decodeVapidKey = (key: string): ArrayBuffer => {
  const padding = '='.repeat((4 - key.length % 4) % 4);
  const base64 = `${key}${padding}`.replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < rawData.length; index += 1) {
    bytes[index] = rawData.charCodeAt(index);
  }
  return buffer;
};

export const enableDevicePushNotifications = async (): Promise<PushSubscription> => {
  if (!isPushAvailable()) {
    throw new Error('Notificações push não são compatíveis neste navegador ou contexto. Use HTTPS e um navegador atualizado.');
  }

  const permission = Notification.permission === 'granted'
    ? 'granted'
    : await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Permita notificações nas configurações do navegador para ativar os avisos.');
  }

  const registration = await navigator.serviceWorker.register('/sw.js');
  const readyRegistration = await navigator.serviceWorker.ready;
  const activeRegistration = readyRegistration.scope === registration.scope ? readyRegistration : registration;
  const existingSubscription = await activeRegistration.pushManager.getSubscription();
  const subscription = existingSubscription ?? await (async () => {
    const keyResponse = await fetch('/api/push/public-key');
    let keyResult: PushApiResponse;
    try {
      keyResult = await keyResponse.json() as PushApiResponse;
    } catch {
      throw new Error(`Não foi possível ler a configuração de push (HTTP ${keyResponse.status}).`);
    }

    if (!keyResponse.ok || !keyResult.publicKey) {
      throw new Error(keyResult.message ?? 'A chave pública de notificações não está configurada.');
    }

    return activeRegistration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeVapidKey(keyResult.publicKey),
    });
  })();

  await requestPushApi('/api/push/subscriptions', 'POST', subscription.toJSON());
  return subscription;
};

export const disableDevicePushNotifications = async (subscription: PushSubscription): Promise<void> => {
  await requestPushApi('/api/push/subscriptions', 'DELETE', { endpoint: subscription.endpoint });
  const unsubscribed = await subscription.unsubscribe();
  if (!unsubscribed) {
    throw new Error('O servidor removeu a inscrição, mas o navegador não conseguiu desativar este dispositivo.');
  }
};

export const notifyResidentsAboutPortalChange = async (resource: string): Promise<{ sent: number; failed: number }> => {
  const labels: Record<string, string> = {
    config: 'as configurações do portal',
    contacts: 'os contatos',
    schedules: 'os horários',
    events: 'o cronograma',
    apps: 'os aplicativos',
    documents: 'os documentos',
  };
  const routes: Record<string, string> = {
    config: '/inicio',
    contacts: '/contatos',
    schedules: '/horarios',
    events: '/cronograma',
    apps: '/apps',
    documents: '/inicio',
  };
  const label = labels[resource] ?? 'as informações do portal';
  const accessToken = await getAccessToken();
  const response = await fetch('/api/admin/notifications', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      title: 'Informações atualizadas',
      body: `A administração atualizou ${label}. Acesse o portal para conferir.`,
      url: `/#${routes[resource] ?? '/inicio'}`,
    }),
  });

  let result: PushApiResponse & { sent?: number; failed?: number };
  try {
    result = await response.json() as typeof result;
  } catch {
    throw new Error(`A API de notificações retornou uma resposta inválida (HTTP ${response.status}).`);
  }

  if (!response.ok) {
    throw new Error(result.message ?? `Não foi possível enviar os avisos (HTTP ${response.status}).`);
  }
  if (typeof result.sent !== 'number' || typeof result.failed !== 'number') {
    throw new Error('A API de notificações retornou uma confirmação inválida.');
  }
  if (result.failed > 0) {
    throw new Error(`Alterações salvas. O aviso foi enviado a ${result.sent} dispositivo(s), mas ${result.failed} não receberam.`);
  }
  if (result.sent === 0) {
    throw new Error('Alterações salvas, mas nenhum dispositivo está inscrito para receber o push.');
  }

  return { sent: result.sent, failed: result.failed };
};
