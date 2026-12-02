import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';

export type ActivePage = 'list' | 'seasons' | 'recommendations';

interface NavbarProps {
  activePage: ActivePage;
  onNavigate: (page: ActivePage) => void;
  onOpenAdd: () => void;
}

export function Navbar({ activePage, onNavigate, onOpenAdd }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`top-nav ${scrolled ? 'scrolled' : ''}`}>
      <div className="top-nav-inner">
        <button className="brand" onClick={() => onNavigate('list')} type="button">
          <span className="brand-dot" aria-hidden="true" />
          <span>Kiroku</span>
          <span className="brand-jp">記録</span>
        </button>

        <nav className="nav-links" aria-label="Primary navigation">
          <button
            type="button"
            className={`nav-link ${activePage === 'list' ? 'active' : ''}`}
            onClick={() => onNavigate('list')}
          >
            My List
          </button>
          <button
            type="button"
            className={`nav-link ${activePage === 'seasons' ? 'active' : ''}`}
            onClick={() => onNavigate('seasons')}
          >
            Seasons
          </button>
          <button
            type="button"
            className={`nav-link ${activePage === 'recommendations' ? 'active' : ''}`}
            onClick={() => onNavigate('recommendations')}
          >
            Recommendations
          </button>
        </nav>

        <button type="button" className="btn btn-primary" onClick={onOpenAdd}>
          <span>Add Title</span>
          <ArrowRight size={14} />
        </button>
      </div>
    </header>
  );
}
