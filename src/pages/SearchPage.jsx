import PageShell from '../components/PageShell';
import PageIntro from '../components/PageIntro';
import SearchMenuV2 from '../components/SearchMenuV2';
import '../styles/site-panels.css';

// SEARCH MENU V2, dedicated page surface for the unified search engine
// (also available as a Ctrl+K overlay everywhere). Fuzzy + typo tolerant
// across every page, tool and editor.

export default function SearchPage() {
  return (
    <PageShell>
      <div className="search-page-main" data-tur-search>
        <PageIntro
          eyebrow="Unified search"
          title="Search everything"
          className="page-intro-compact"
        >
          Units, values, tools and editors in one fuzzy engine with a typo corpus. Misspellings welcome.
        </PageIntro>
        <SearchMenuV2 embedded />
      </div>
    </PageShell>
  );
}
