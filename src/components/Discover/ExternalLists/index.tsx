import Alert from '@app/components/Common/Alert';
import Header from '@app/components/Common/Header';
import LoadingSpinner from '@app/components/Common/LoadingSpinner';
import PageTitle from '@app/components/Common/PageTitle';
import ListCard from '@app/components/Discover/ExternalLists/ListCard';
import useAddListToDiscover from '@app/components/Discover/ExternalLists/useAddListToDiscover';
import useDebouncedState from '@app/hooks/useDebouncedState';
import useDiscover from '@app/hooks/useDiscover';
import useSettings from '@app/hooks/useSettings';
import { Permission, useUser } from '@app/hooks/useUser';
import useVerticalScroll from '@app/hooks/useVerticalScroll';
import globalMessages from '@app/i18n/globalMessages';
import defineMessages from '@app/utils/defineMessages';
import { MagnifyingGlassIcon } from '@heroicons/react/24/solid';
import type { ExternalListInfo } from '@server/interfaces/api/discoverInterfaces';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';

const messages = defineMessages('components.Discover.ExternalLists', {
  browselists: 'Browse Lists',
  browselistssubtext:
    'Find popular lists from MDBList and StevenLu. Open one to request from it.',
  browselistsadminsubtext:
    'Find popular lists from MDBList and StevenLu. Open one to request from it, or add it to Discover.',
  tabtop: 'Top Lists',
  tabcurated: 'Curated',
  tabofficial: 'Official',
  tabsearch: 'Search',
  tabstevenlu: 'StevenLu',
  searchplaceholder: 'Search MDBList lists…',
  searchprompt: 'Type a name to search public MDBList lists.',
  mdblistdisabled:
    'MDBList lists are not available because no MDBList API key is set.',
  mdblistdisabledadmin:
    'Add a free MDBList API key in <SettingsLink>Settings → General</SettingsLink> to browse MDBList lists.',
  loadfailed: 'Lists could not be loaded. Try again later.',
});

type TabId = 'top' | 'curated' | 'official' | 'search' | 'stevenlu';

const MDBLIST_TABS: TabId[] = ['top', 'curated', 'official', 'search'];

const tabMessage = {
  top: messages.tabtop,
  curated: messages.tabcurated,
  official: messages.tabofficial,
  search: messages.tabsearch,
  stevenlu: messages.tabstevenlu,
};

const ExternalLists = () => {
  const intl = useIntl();
  const router = useRouter();
  const settings = useSettings();
  const { hasPermission } = useUser();
  const isAdmin = hasPermission(Permission.ADMIN);
  const mdblistEnabled = settings.currentSettings.mdblistEnabled;

  const tabs: TabId[] = mdblistEnabled
    ? [...MDBLIST_TABS, 'stevenlu']
    : ['stevenlu'];
  const requestedTab = router.query.tab as TabId | undefined;
  const tab: TabId =
    requestedTab && tabs.includes(requestedTab) ? requestedTab : tabs[0];

  const [searchInput, query, setSearchInput] = useDebouncedState(
    (router.query.query as string) ?? '',
    400
  );

  const endpoint =
    tab === 'stevenlu'
      ? '/api/v1/lists/stevenlu'
      : `/api/v1/lists/mdblist/browse/${tab}`;

  const {
    isLoadingInitialData,
    isEmpty,
    isLoadingMore,
    isReachingEnd,
    titles: lists,
    fetchMore,
    error,
  } = useDiscover<ExternalListInfo, Record<string, never>, { query: string }>(
    endpoint,
    tab === 'search' ? { query } : undefined
  );

  const isLoading =
    isLoadingInitialData || (isLoadingMore && (lists?.length ?? 0) > 0);
  useVerticalScroll(fetchMore, !isLoading && !isEmpty && !isReachingEnd);

  const { addToDiscover, isOnDiscover, addingRef } = useAddListToDiscover();

  const selectTab = (next: TabId) => {
    router.replace(
      { pathname: router.pathname, query: { tab: next } },
      undefined,
      { shallow: true }
    );
  };

  const showSearchPrompt = tab === 'search' && !query.trim();

  return (
    <>
      <PageTitle title={intl.formatMessage(messages.browselists)} />
      <div className="mb-5 mt-1">
        <Header
          subtext={intl.formatMessage(
            isAdmin
              ? messages.browselistsadminsubtext
              : messages.browselistssubtext
          )}
        >
          {intl.formatMessage(messages.browselists)}
        </Header>
      </div>

      {!mdblistEnabled && (
        <Alert
          type="info"
          title={
            isAdmin
              ? intl.formatMessage(messages.mdblistdisabledadmin, {
                  SettingsLink: (msg: React.ReactNode) => (
                    <Link href="/settings/main" className="underline">
                      {msg}
                    </Link>
                  ),
                })
              : intl.formatMessage(messages.mdblistdisabled)
          }
        />
      )}

      <div
        className="mb-6 flex flex-wrap items-center gap-2"
        role="tablist"
        data-testid="external-lists-tabs"
      >
        {tabs.map((tabId) => (
          <button
            key={`external-lists-tab-${tabId}`}
            type="button"
            role="tab"
            aria-selected={tab === tabId}
            onClick={() => selectTab(tabId)}
            className={`whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition duration-300 ${
              tab === tabId
                ? 'bg-indigo-700 text-white'
                : 'bg-gray-800 text-gray-300 hover:bg-gray-700 focus:bg-gray-700'
            }`}
          >
            {intl.formatMessage(tabMessage[tabId])}
          </button>
        ))}
      </div>

      {tab === 'search' && (
        <div className="mb-6 flex max-w-xl rounded-md shadow-sm">
          <span className="inline-flex cursor-default items-center rounded-l-md border border-r-0 border-gray-500 bg-gray-800 px-3 text-gray-100 sm:text-sm">
            <MagnifyingGlassIcon className="h-5 w-5" />
          </span>
          <input
            type="search"
            className="rounded-r-only"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={intl.formatMessage(messages.searchplaceholder)}
            data-testid="external-lists-search"
          />
        </div>
      )}

      {error ? (
        <div className="mt-16 text-center text-lg text-gray-400">
          {intl.formatMessage(messages.loadfailed)}
        </div>
      ) : showSearchPrompt ? (
        <div className="mt-16 text-center text-lg text-gray-400">
          {intl.formatMessage(messages.searchprompt)}
        </div>
      ) : isEmpty ? (
        <div className="mt-16 text-center text-2xl text-gray-400">
          {intl.formatMessage(globalMessages.noresults)}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {lists.map((list) => (
            <li key={`external-list-${list.source}-${list.ref}`}>
              <ListCard
                list={list}
                canAddToDiscover={isAdmin}
                isOnDiscover={isOnDiscover(list)}
                isAdding={addingRef === list.ref}
                onAdd={() => addToDiscover(list)}
              />
            </li>
          ))}
        </ul>
      )}

      {isLoading && !error && !showSearchPrompt && (
        <div className="mt-8">
          <LoadingSpinner />
        </div>
      )}
    </>
  );
};

export default ExternalLists;
