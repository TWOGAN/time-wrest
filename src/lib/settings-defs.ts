/** Клиент-безопасные определения настроек и подписи категорий (без импортов БД). */

export interface SettingDefinition {
  key: string;
  defaultValue: string;
  label: string;
  description: string;
  type: 'text' | 'number';
}

export const SETTING_DEFINITIONS: SettingDefinition[] = [
  { key: 'currency', defaultValue: 'RUB', label: 'Код валюты', description: 'Например, RUB или EUR', type: 'text' },
  { key: 'currency_symbol', defaultValue: '₽', label: 'Символ валюты', description: 'Отображается рядом с суммами', type: 'text' },
  { key: 'donation_min', defaultValue: '100', label: 'Минимальный донат', description: 'Минимальная сумма разового доната', type: 'number' },
  { key: 'donation_goal', defaultValue: '150000', label: 'Цель сбора сезона', description: 'Сумма, к которой стремится лига (для прогресс-бара)', type: 'number' },
  { key: 'player_sponsor_min', defaultValue: '15000', label: 'Спонсорство игрока — минимум', description: 'Минимальная сумма спонсорства одного игрока (по ТЗ — 15 000)', type: 'number' },
  { key: 'team_sponsor_min', defaultValue: '80000', label: 'Спонсорство команды — минимум', description: 'Минимальная сумма спонсорства команды (по ТЗ — 80 000)', type: 'number' },
  { key: 'sponsor_max_months', defaultValue: '6', label: 'Максимальный срок спонсорства, мес.', description: 'Два сезона по 3 месяца = 6 месяцев', type: 'number' },
  { key: 'league_email', defaultValue: 'league@timewrest.ru', label: 'Email лиги', description: 'Публичный контакт', type: 'text' },
  { key: 'league_phone', defaultValue: '+7 (900) 000-00-00', label: 'Телефон лиги', description: 'Публичный контакт', type: 'text' },
  { key: 'league_address', defaultValue: 'Москва, спорткомплекс «Арена 6×6»', label: 'Адрес арены', description: 'Место проведения матчей', type: 'text' },
];

export const RULE_CATEGORY_LABELS: Record<string, string> = {
  player: 'Игроки',
  team: 'Команды',
  match: 'Результат матча',
  tournament: 'Турниры и трофеи',
  rating: 'Рейтинговый режим',
};
