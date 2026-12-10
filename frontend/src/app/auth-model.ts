export type AuthNotice = 'invalid' | 'unavailable' | 'network' | 'expired' | 'loggedOut' | 'resetDone' | 'limited';

export function adminDestination(next: string | null): string {
  if (!next) return '/admin';
  const path = next.split(/[?#]/, 1)[0];
  return /^\/admin(?:\/(?:funcionarios|terminais|produtos)(?:\/[\w-]+)?)?\/?$/.test(path)
    ? next : '/admin';
}

export function authFailure(error: { name?: string; status?: number; code?: string }): AuthNotice {
  if (error.name === 'AuthRetryableFetchError' && (!error.status || error.status === 0)) return 'network';
  if (error.status === 429) return 'limited';
  if (error.code === 'invalid_credentials' || error.code === 'email_not_confirmed') return 'invalid';
  return 'unavailable';
}

export function validateLogin(email: string, password?: string) {
  return {
    email: !email ? 'Informe seu e-mail.' : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ? 'Digite um e-mail válido, como nome@empresa.com.' : '',
    password: password === '' ? 'Informe sua senha.' : '',
  };
}

export function validateReset(password: string, confirm: string) {
  return {
    password: !password ? 'Informe a nova senha.' : password.length < 8
      ? 'A senha precisa ter pelo menos 8 caracteres.' : '',
    confirm: !confirm ? 'Confirme a nova senha.' : confirm !== password
      ? 'As senhas não conferem. Digite a mesma senha nos dois campos.' : '',
  };
}
