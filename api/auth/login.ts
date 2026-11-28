import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient, type User } from '@supabase/supabase-js';
import { findUsernameEmailMatches } from '../../src/utils/usernameLogin.js';

const supabaseUrl = process.env.VITE_SUPABASE_URL
  ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  ?? process.env.SUPABASE_URL
  ?? '';
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY
  ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ?? process.env.SUPABASE_ANON_KEY
  ?? '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  ?? process.env.SERVICE_ROLE_KEY
  ?? '';

const listUserEmails = async (): Promise<string[]> => {
  if (!supabaseUrl || !serviceRoleKey) {
    return [];
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const emails: string[] = [];

  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) {
      throw error;
    }

    emails.push(...data.users.flatMap((user) => user.email ? [user.email] : []));
    if (data.users.length < 1000) {
      return emails;
    }
  }
};

const getLoginEmailCandidates = async (username: string): Promise<string[]> => {
  if (username.includes('@')) {
    return [username];
  }

  if (serviceRoleKey && supabaseUrl) {
    const matches = findUsernameEmailMatches(await listUserEmails(), username);
    if (matches.length > 1) {
      return [];
    }
    if (matches.length === 1) {
      return matches;
    }
  }

  return [
    username,
    `${username}@villagio.com`,
    `${username}@villagiodilux.com.br`,
    `${username}@villagio.local`,
  ];
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Método não permitido.' });
  }

  const body = req.body && typeof req.body === 'object'
    ? req.body as Record<string, unknown>
    : {};
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!username || !password) {
    return res.status(400).json({ message: 'Usuário e senha são obrigatórios.' });
  }
  if (!supabaseUrl || !supabaseAnonKey) {
    return res.status(503).json({ message: 'Supabase não está configurado no servidor.' });
  }

  try {
    const candidates = await getLoginEmailCandidates(username);
    if (!candidates.length) {
      return res.status(401).json({ message: 'Credenciais inválidas para o Supabase.' });
    }

    const client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    for (const email of candidates) {
      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error || !data.user) {
        continue;
      }
      if (!data.session) {
        console.error('Supabase login returned a user without a session.');
        return res.status(502).json({ message: 'O Supabase autenticou o usuário sem retornar uma sessão.' });
      }

      const user: User = data.user;
      return res.status(200).json({
        user: {
          username: user.email ?? username,
          role: typeof user.app_metadata?.role === 'string' ? user.app_metadata.role : 'morador',
          name: typeof user.user_metadata?.full_name === 'string'
            ? user.user_metadata.full_name
            : (user.email?.split('@')[0] ?? username),
        },
        session: {
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
        },
      });
    }

    return res.status(401).json({ message: 'Credenciais inválidas para o Supabase.' });
  } catch (error) {
    console.error('Supabase login validation failed:', error);
    return res.status(500).json({ message: 'Não foi possível validar seu acesso. Tente novamente.' });
  }
}
