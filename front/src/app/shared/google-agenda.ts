/** Link "Adicionar ao Google Agenda" (evento de dia inteiro). Abre a agenda do próprio usuário, sem OAuth e sem custo. */
export interface EventoAgenda {
  titulo: string;
  data: string; // YYYY-MM-DD
  detalhes?: string;
}

export function linkGoogleAgenda(evento: EventoAgenda): string {
  const [ano, mes, dia] = evento.data.slice(0, 10).split('-').map(Number);
  const formatar = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const inicio = new Date(Date.UTC(ano, mes - 1, dia));
  const fim = new Date(Date.UTC(ano, mes - 1, dia + 1)); // fim exclusivo em eventos de dia inteiro
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: evento.titulo,
    dates: `${formatar(inicio)}/${formatar(fim)}`,
    details: evento.detalhes || ''
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
