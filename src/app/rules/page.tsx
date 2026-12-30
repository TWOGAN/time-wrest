import type { Metadata } from 'next';
import Link from 'next/link';
import { Archive, Award, CalendarRange, Scale, ShieldCheck, Swords, Trophy } from 'lucide-react';
import { getRulesData } from '@/lib/data';
import { formatMoney, formatSigned } from '@/lib/format';

export const metadata: Metadata = {
  title: 'Правила лиги и система очков',
  description: 'Правила футбольной лиги «TIME WREST»: формат 6×6 + 2 запасных, режимы «Игра», «Рейтинговый» и «Турнир», таблица начисления очков, тай-брейки, сезон и награды.',
};

const CATEGORY_TITLES: Record<string, string> = {
  player: 'Игроки',
  team: 'Команды',
  match: 'Результат матча',
  tournament: 'Турниры и трофеи',
  rating: 'Рейтинговый режим',
};

export default function RulesPage() {
  const { rules, map, settings } = getRulesData();
  const sym = settings.currency_symbol ?? '₽';
  const rows: Array<{ event: string; player: string; team: string }> = [
    { event: 'Гол', player: formatSigned(map.goal_player), team: '—' },
    { event: 'Ассист', player: formatSigned(map.assist_player), team: '—' },
    { event: 'Участие в матче', player: formatSigned(map.appearance_player), team: formatSigned(map.appearance_team) },
    { event: 'Победа', player: `${formatSigned(map.win_player)} каждому игроку основы`, team: `${formatSigned(map.win_team)} (обычная игра и турнир)` },
    { event: 'Ничья', player: `${formatSigned(map.draw_player)} игрокам основы`, team: formatSigned(map.draw_team) },
    { event: 'Поражение', player: formatSigned(map.loss_player), team: formatSigned(map.loss_team) },
    { event: 'MVP матча', player: formatSigned(map.mvp_player), team: '—' },
    { event: 'Сухой матч (без пропущенных)', player: `${formatSigned(map.clean_sheet_player)} вратарю и защитникам`, team: formatSigned(map.clean_sheet_team) },
    { event: 'Жёлтая / красная карточка', player: `${formatSigned(map.yellow_card_player)} / ${formatSigned(map.red_card_player)}`, team: '—' },
    { event: 'Трофей месячного турнира', player: `${formatSigned(map.trophy_player)} каждому игроку чемпионского состава`, team: `${formatSigned(map.trophy_team)} чемпиону` },
    { event: 'Турнир: 1 / 2 / 3 место', player: `${formatSigned(map.tournament_place_1_player)} / ${formatSigned(map.tournament_place_2_player)} / ${formatSigned(map.tournament_place_3_player)} игрокам призёров`, team: `${formatSigned(map.tournament_place_1_team)} / ${formatSigned(map.tournament_place_2_team)} / ${formatSigned(map.tournament_place_3_team)}` },
    { event: 'Рейтинговый матч', player: '—', team: `Перенос: ${map.rating_transfer_base} + ${map.rating_transfer_per_goal} × разница мячей (максимум ${map.rating_transfer_max}) от проигравшего к победителю` },
  ];

  return (
    <>
      <section className="page-head">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Главная</Link><span className="sep">/</span><span>Правила</span></div>
          <div className="eyebrow">Регламент лиги</div>
          <h1 className="page-head__title">Правила и <span className="text-burgundy">очки</span></h1>
          <p className="page-head__sub">
            Всё, что нужно знать перед первым матчем: формат, режимы, коэффициенты начисления очков, тай-брейки, правила сезона и поведение на поле.
          </p>
          <div className="pill-group" style={{ marginTop: 18 }}>
            <a href="#format" className="pill">Формат</a>
            <a href="#modes" className="pill">Режимы</a>
            <a href="#scoring" className="pill">Таблица очков</a>
            <a href="#tournament" className="pill">Турнир</a>
            <a href="#season" className="pill">Сезон и награды</a>
            <a href="#conduct" className="pill">Поведение и возраст</a>
          </div>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container container-narrow prose">
          <h2 id="format">1. Формат матчей</h2>
          <p>
            «TIME WREST» — футбольная лига формата <strong>6 на 6 с двумя запасными</strong>. Заявка команды состоит максимум из <strong>8 игроков</strong>:
            6 игроков основы и 2 запасных. Один игрок может состоять только в одной команде одновременно.
          </p>
          <ul>
            <li>Капитан команды — её создатель. Он выбирает режим и записывает команду на участие, управляет составом, приглашает и исключает игроков, подтверждает заявки на вступление.</li>
            <li>Для записи в любой режим в составе должно быть <strong>не менее 6 игроков</strong>.</li>
            <li>Игрок без команды подаёт заявку на вступление или принимает приглашение капитана. После вступления игрок получает спортивный профиль: позицию, номер, статистику и место в рейтинге.</li>
            <li>Матчи проводятся на арене 6×6; расписание публикуется в разделе «Режимы» и в новостях.</li>
          </ul>

          <h2 id="modes">2. Игровые режимы</h2>
          <h3>Игра</h3>
          <p>Стандартный матч 6 на 6. Победа — {formatSigned(map.win_team)} очков команде и {formatSigned(map.win_player)} каждому игроку стартовой шестёрки. Ничья — {formatSigned(map.draw_team)} команде и {formatSigned(map.draw_player)} игрокам основы. Сухой матч — {formatSigned(map.clean_sheet_team)} команде и {formatSigned(map.clean_sheet_player)} вратарю и защитникам.</p>
          <h3>Рейтинговый</h3>
          <p>
            Очки не начисляются «из воздуха»: при победе часть очков переходит от проигравшей команды к победителю по формуле{' '}
            <strong>{map.rating_transfer_base} + {map.rating_transfer_per_goal} × разница мячей</strong>, но не более {map.rating_transfer_max} очков за матч.
            Проигравший не может уйти в минус: максимум, что он отдаст, — свои очки с учётом участия в этом матче. При ничьей переноса нет — обе команды получают по {formatSigned(map.draw_team)} очка.
          </p>
          <p>
            Пример: победа 1:0 приносит победителю {map.rating_transfer_base + map.rating_transfer_per_goal} очков переноса, победа 3:0 — {map.rating_transfer_base + 3 * map.rating_transfer_per_goal}, а разгром с разницей 10 мячей упрётся в потолок {map.rating_transfer_max}.
          </p>
          <h3>Турнир</h3>
          <p>
            Ежемесячный турнир на выбывание. Запись открывается в начале месяца и закрывается в дедлайн, указанный в карточке турнира. Количество команд ограничено слотами (обычно 8).
            После завершения администратор вносит топ-3, и очки автоматически добавляются в общий зачёт сезона.
          </p>

          <h2 id="scoring">3. Система начисления очков</h2>
          <p>
            Коэффициенты хранятся в «досье» лиги и могут изменяться администратором без правки кода. После сохранения статистики матча рейтинг пересчитывается
            автоматически и транзакционно: таблица и места обновляются сразу.
          </p>
          <div className="table-wrap" style={{ margin: '14px 0 18px' }}>
            <table className="data-table">
              <thead><tr><th>Событие</th><th>Игрок</th><th>Команда</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.event}><td className="strong">{r.event}</td><td>{r.player}</td><td>{r.team}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            <strong>Баланс:</strong> гол ценнее ассиста ({formatSigned(map.goal_player)} против {formatSigned(map.assist_player)}), но командная победа даёт сопоставимый вклад,
            чтобы поощрять командную игру. Команда не может уйти в минус по очкам — минимум 0.
          </p>

          <h2 id="tournament">4. Месячный турнир и трофеи</h2>
          <ul>
            <li>1 место: команда получает {formatSigned(map.tournament_place_1_team)} очков, каждый игрок её состава — {formatSigned(map.tournament_place_1_player)} очков и трофей чемпиона.</li>
            <li>2 место: команда +{map.tournament_place_2_team}, игроки +{map.tournament_place_2_player}.</li>
            <li>3 место: команда +{map.tournament_place_3_team}, игроки +{map.tournament_place_3_player}.</li>
            <li>Трофей месячного турнира дополнительно даёт команде-чемпиону {formatSigned(map.trophy_team)} очков, а каждому игроку её состава — {formatSigned(map.trophy_player)}.</li>
            <li>Состав команды фиксируется на момент финализации турнира; все заявленные игроки (основа и запасные) получают награды.</li>
          </ul>

          <h2>5. Тай-брейки и автоматические топы</h2>
          <p>Топы работают по формулам без участия администратора: сохранили матч — очки пересчитались, игроки и команды поднялись или опустились в таблице.</p>
          <ul>
            <li><strong>Игроки:</strong> очки → больше голов → больше ассистов → меньше сыгранных матчей → имя.</li>
            <li><strong>Команды:</strong> очки → трофеи месячных турниров → лучшая разница мячей → больше забитых мячей → имя.</li>
            <li>При правке или откате статистики матча очки пересчитываются заново по всей хронологии сезона.</li>
          </ul>

          <h2 id="season">6. Сезон, архив и награды</h2>
          <p>
            Сезон длится <strong>3 месяца</strong>. По его окончании все показатели игроков и команд обнуляются, а итоги сохраняются в архив сезонов:
          </p>
          <ul>
            <li>Таблицы сезона фиксируются и остаются доступными в «Топах» с фильтром по сезону и в архиве сезонов.</li>
            <li>Топ-3 команд получают награды и трофеи («Чемпион сезона», «Серебряный призёр», «Бронзовый призёр»), топ-3 игроков — звания лучшего, второго и третьего игрока сезона.</li>
            <li>Автоматически запускается новый сезон; записи команд в режимы и дедлайны обновляются.</li>
            <li>Конкретный список призов для топ-3 игроков и команд определяет организатор лиги.</li>
          </ul>

          <h2 id="conduct">7. Поведение, безопасность и несовершеннолетние</h2>
          <ul>
            <li>Уважение к соперникам, судьям и болельщикам — главное правило лиги. Оскорбления, агрессия и неспортивное поведение наказываются карточками и дисквалификацией.</li>
            <li>Жёлтая карточка — {formatSigned(map.yellow_card_player)} очко, красная — {formatSigned(map.red_card_player)} очка игроку.</li>
            <li>Игроки младше 18 лет допускаются с письменного согласия родителей (законных представителей), которое подтверждается при регистрации.</li>
            <li>Персональные данные обрабатываются согласно <Link href="/privacy">политике конфиденциальности</Link> и <Link href="/consent">согласию на обработку ПД</Link>. Аккаунт можно удалить в любой момент в настройках.</li>
            <li>Администраторы фиксируют все изменения статистики в журнале аудита; ошибочно внесённые данные можно откатить к предыдущей версии.</li>
          </ul>

          <div className="card card--graphite card-pad mt-4" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="flex items-center gap-3">
              <Scale size={22} aria-hidden="true" style={{ color: 'var(--blue-300)' }} />
              <div>
                <strong style={{ color: 'var(--silver-50)' }}>Спонсорство: минимум {formatMoney(Number(settings.player_sponsor_min ?? 15000), sym)} для игрока и {formatMoney(Number(settings.team_sponsor_min ?? 80000), sym)} для команды</strong>
                <div className="small muted">Срок — от 1 месяца до 2 сезонов. Условия согласуются с администратором лиги.</div>
              </div>
            </div>
            <Link href="/support?tab=sponsor" className="btn btn-primary"><Award size={16} aria-hidden="true" /> Стать спонсором</Link>
          </div>

          <div className="flex mt-3" style={{ justifyContent: 'flex-end' }}>
            <Link href="/hall-of-fame" className="btn btn-outline"><Archive size={16} aria-hidden="true" /> Архив сезонов</Link>
          </div>
        </div>
      </section>
    </>
  );
}
