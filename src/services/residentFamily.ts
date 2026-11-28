import { supabase } from '../lib/supabase';

export type ResidentFamilyAccount = {
  unit: number;
  username: string;
  temporaryPassword: string;
};

type ApiMessage = {
  message?: string;
};

export const createResidentFamilyAccount = async (fullName: string): Promise<ResidentFamilyAccount> => {
  if (!supabase) {
    throw new Error('Supabase não está configurado.');
  }

  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) {
    throw new Error('Sua sessão expirou. Entre novamente para continuar.');
  }

  let response: Response;
  try {
    response = await fetch('/api/resident/family', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${data.session.access_token}`,
      },
      body: JSON.stringify({ fullName }),
    });
  } catch {
    throw new Error('Não foi possível conectar à API de cadastro. Verifique a conexão e tente novamente.');
  }

  let result: ResidentFamilyAccount & ApiMessage;
  try {
    result = await response.json() as ResidentFamilyAccount & ApiMessage;
  } catch {
    throw new Error(`A API de cadastro retornou uma resposta inválida (HTTP ${response.status}).`);
  }

  if (!response.ok) {
    throw new Error(result.message ?? `Não foi possível criar o acesso (HTTP ${response.status}).`);
  }
  if (
    !Number.isInteger(result.unit)
    || typeof result.username !== 'string'
    || typeof result.temporaryPassword !== 'string'
  ) {
    throw new Error('A API de cadastro retornou dados inválidos. Tente novamente.');
  }

  return result;
};
