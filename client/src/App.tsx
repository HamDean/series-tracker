import { useCallback, useState } from 'react';
import { createEntry } from './api/client';
import { AddAnimeModal } from './components/AddAnimeModal';
import { Navbar, type ActivePage } from './components/Navbar';
import { MyListPage } from './pages/MyListPage';
import { RecommendationsPage } from './pages/RecommendationsPage';
import { SeasonsPage } from './pages/SeasonsPage';
import type { CreateEntryPayload } from './types';

export function App() {
  const [activePage, setActivePage] = useState<ActivePage>('list');
  const [addOpen, setAddOpen] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 3200);
  }, []);

  const handleCreate = async (payload: CreateEntryPayload) => {
    const { entry } = await createEntry(payload);
    setRefreshSignal((n) => n + 1);
    notify(`Added "${entry.title}" to your list.`);
  };

  return (
    <div className="app-shell">
      <Navbar
        activePage={activePage}
        onNavigate={setActivePage}
        onOpenAdd={() => setAddOpen(true)}
      />

      {activePage === 'list' && (
        <MyListPage
          refreshSignal={refreshSignal}
          onOpenAdd={() => setAddOpen(true)}
          onNotify={notify}
        />
      )}

      {activePage === 'seasons' && (
        <SeasonsPage
          onAddedToList={() => setRefreshSignal((n) => n + 1)}
          onNotify={notify}
        />
      )}

      {activePage === 'recommendations' && (
        <RecommendationsPage
          onAddedToList={() => setRefreshSignal((n) => n + 1)}
          onNotify={notify}
        />
      )}

      <AddAnimeModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreate={handleCreate}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
