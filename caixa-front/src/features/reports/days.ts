/** Day helpers shared by the report charts and the highlights. */
export const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const WEEKDAY_NAMES = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const civil = (date: string) => new Date(`${date}T12:00:00Z`);
export const dm = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
