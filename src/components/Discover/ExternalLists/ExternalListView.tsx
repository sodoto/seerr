import Header from '@app/components/Common/Header';
import ListView from '@app/components/Common/ListView';
import PageTitle from '@app/components/Common/PageTitle';
import { AddToDiscoverButton } from '@app/components/Discover/ExternalLists/ListCard';
import useAddListToDiscover from '@app/components/Discover/ExternalLists/useAddListToDiscover';
import useDiscover from '@app/hooks/useDiscover';
import { Permission, useUser } from '@app/hooks/useUser';
import ErrorPage from '@app/pages/_error';
import defineMessages from '@app/utils/defineMessages';
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline';
import { STEVENLU_FEEDS } from '@server/constants/externalLists';
import type {
  ExternalListInfo,
  ExternalListSource,
} from '@server/interfaces/api/discoverInterfaces';
import type { MovieResult, TvResult } from '@server/models/Search';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';

const messages = defineMessages('components.Discover.ExternalLists', {
  mdblistlist: 'MDBList List',
  byuser: 'by {userName}',
  backtolists: 'All lists',
  viewonmdblist: 'View on MDBList',
});

const mdblistUrl = (ref: string): string | undefined => {
  if (ref.startsWith('official:') || /^\d+$/.test(ref)) {
    return undefined;
  }
  return `https://mdblist.com/lists/${ref}`;
};

const ExternalListView = () => {
  const intl = useIntl();
  const router = useRouter();
  const { hasPermission } = useUser();
  const source = router.query.source as ExternalListSource;
  const ref = (router.query.list as string) ?? '';

  const endpoint =
    source === 'stevenlu'
      ? `/api/v1/lists/stevenlu/${encodeURIComponent(ref)}`
      : '/api/v1/lists/mdblist';

  const {
    isLoadingInitialData,
    isEmpty,
    isLoadingMore,
    isReachingEnd,
    titles,
    fetchMore,
    error,
    firstResultData,
  } = useDiscover<
    MovieResult | TvResult,
    { list?: ExternalListInfo },
    { list: string }
  >(endpoint, source === 'mdblist' ? { list: ref } : undefined);

  const { addToDiscover, isOnDiscover, addingRef } = useAddListToDiscover();

  if ((source !== 'mdblist' && source !== 'stevenlu') || !ref) {
    return <ErrorPage statusCode={404} />;
  }

  if (error) {
    return <ErrorPage statusCode={500} />;
  }

  const listInfo = firstResultData?.list;
  const fallbackName =
    source === 'stevenlu' && ref in STEVENLU_FEEDS
      ? STEVENLU_FEEDS[ref as keyof typeof STEVENLU_FEEDS].name
      : intl.formatMessage(messages.mdblistlist);
  const title = listInfo?.name ?? fallbackName;
  const externalUrl = source === 'mdblist' ? mdblistUrl(ref) : undefined;

  return (
    <>
      <PageTitle title={title} />
      <div className="mb-5 mt-1 flex flex-col justify-between lg:flex-row lg:items-end">
        <Header
          subtext={
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Link href="/discover/lists" className="hover:underline">
                {intl.formatMessage(messages.backtolists)}
              </Link>
              {listInfo?.userName && (
                <span>
                  {intl.formatMessage(messages.byuser, {
                    userName: listInfo.userName,
                  })}
                </span>
              )}
              {externalUrl && (
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center hover:underline"
                >
                  {intl.formatMessage(messages.viewonmdblist)}
                  <ArrowTopRightOnSquareIcon className="ml-1 h-4 w-4" />
                </a>
              )}
            </div>
          }
        >
          {title}
        </Header>
        {hasPermission(Permission.ADMIN) && (
          <div className="mt-4 lg:mt-0">
            <AddToDiscoverButton
              size="md"
              isOnDiscover={isOnDiscover({ source, ref })}
              isAdding={addingRef === ref}
              onAdd={() => addToDiscover({ source, ref, name: title })}
            />
          </div>
        )}
      </div>
      {listInfo?.description && (
        <p className="mb-6 max-w-3xl text-gray-300">{listInfo.description}</p>
      )}
      <ListView
        items={titles}
        isEmpty={isEmpty}
        isLoading={
          isLoadingInitialData || (isLoadingMore && (titles?.length ?? 0) > 0)
        }
        isReachingEnd={isReachingEnd}
        onScrollBottom={fetchMore}
      />
    </>
  );
};

export default ExternalListView;
