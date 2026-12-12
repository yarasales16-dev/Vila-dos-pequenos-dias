/** Traduz erros do armazenamento em mensagens úteis. */
export function describeStorageError(error: unknown, action: string): string {
  const name = (error as { name?: string } | null)?.name;
  switch (name) {
    case 'QuotaExceededError':
      return `${action}: o navegador está sem espaço para guardar dados. Libere espaço ou exporte um backup.`;
    case 'InvalidStateError':
    case 'TransactionInactiveError':
      return `${action}: a conexão com o armazenamento foi interrompida. Recarregue a página.`;
    case 'VersionError':
      return `${action}: os dados foram gravados por uma versão mais nova do aplicativo. Feche outras abas e recarregue.`;
    case 'SecurityError':
    case 'NotAllowedError':
      return `${action}: o navegador bloqueou o armazenamento local (navegação privada ou permissões).`;
    default:
      return `${action}. Seus dados anteriores continuam como estavam; tente novamente.`;
  }
}

export function describeOpenError(error: unknown): string {
  const name = (error as { name?: string } | null)?.name;
  if ((error as Error)?.message === 'blocked')
    return 'Outra aba da vila está usando uma versão antiga dos dados. Feche as outras abas e recarregue.';
  if (name === 'SecurityError' || name === 'NotAllowedError' || name === 'InvalidStateError')
    return 'Este navegador não permitiu guardar dados (pode ser navegação privada ou uma configuração de privacidade). A vila precisa do armazenamento local para funcionar.';
  if (name === 'VersionError') return 'Os dados deste navegador foram gravados por uma versão mais nova do aplicativo.';
  if (typeof indexedDB === 'undefined') return 'Este navegador não oferece IndexedDB, necessário para guardar seus dados.';
  return 'Não foi possível abrir o armazenamento local deste navegador.';
}
