import Link from 'next/link';
import { Logo } from './Logo';
import { CookieSettingsButton } from './CookieSettingsButton';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Logo />
            <p className="small muted" style={{ marginTop: 14, maxWidth: 330 }}>
              Любительская футбольная лига формата 6 на 6 с двумя запасными. Три режима, рейтинг, ежемесячные турниры и борьба за очки до последнего тура.
            </p>
            <div className="slashes" style={{ marginTop: 16 }} aria-hidden="true"><i /><i /><i /></div>
          </div>
          <div>
            <div className="footer-title">Лига</div>
            <ul className="footer-links">
              <li><Link href="/news">Инфоповоды</Link></li>
              <li><Link href="/modes">Игровые режимы</Link></li>
              <li><Link href="/top">Топы игроков и команд</Link></li>
              <li><Link href="/hall-of-fame">Зал славы</Link></li>
              <li><Link href="/rules">Правила и очки</Link></li>
            </ul>
          </div>
          <div>
            <div className="footer-title">Участникам</div>
            <ul className="footer-links">
              <li><Link href="/register?role=player">Регистрация игрока</Link></li>
              <li><Link href="/register?role=guest">Регистрация болельщика</Link></li>
              <li><Link href="/login">Вход в аккаунт</Link></li>
              <li><Link href="/account?tab=team">Команды и состав</Link></li>
              <li><Link href="/support">Донаты и спонсорство</Link></li>
            </ul>
          </div>
          <div>
            <div className="footer-title">Документы</div>
            <ul className="footer-links">
              <li><Link href="/privacy">Политика конфиденциальности</Link></li>
              <li><Link href="/terms">Пользовательское соглашение</Link></li>
              <li><Link href="/consent">Согласие на обработку ПД</Link></li>
              <li><Link href="/contacts">Контакты</Link></li>
              <li><CookieSettingsButton /></li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Футбольная лига «ТАЙМ ВРЕСТ» · Время борьбы</span>
          <span>6×6 + 2 запасных · Сезон длится 3 месяца · {new Date().getFullYear()} год</span>
        </div>
      </div>
    </footer>
  );
}
