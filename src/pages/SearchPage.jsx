import PageShell from '../components/PageShell';
import SearchMenuV2 from '../components/SearchMenuV2';
import KineticText from '../components/KineticText';

// SEARCH MENU V2 — dedicated page surface for the unified search engine
// (also available as a Ctrl+K overlay everywhere via BrainBallAssistant-era
// hotkey in App). Fuzzy + typo tolerant across every page, tool and editor.

export default function SearchPage() {
  return (
    <PageShell>
      <main className="page-shell" style={{ maxWidth: 820, margin: '0 auto', padding: '28px 16px 80px' }}>
        <h1 style={{ fontWeight: 800, letterSpacing: '-0.02em' }}>
          <KineticText text="Search everything" />
        </h1>
        <p style={{ color: 'var(--muted, #8b8b96)', margin: '6px 0 18px' }}>
          Units, values, tools, editors — one fuzzy engine with a typo corpus. Misspellings welcome.
        </p>
        <SearchMenuV2 embedded />
      </main>
    </PageShell>
  );
}
