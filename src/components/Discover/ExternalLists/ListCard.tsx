import Button from '@app/components/Common/Button';
import CachedImage from '@app/components/Common/CachedImage';
import defineMessages from '@app/utils/defineMessages';
import { QueueListIcon } from '@heroicons/react/24/outline';
import { CheckIcon, HeartIcon, PlusIcon } from '@heroicons/react/24/solid';
import type { ExternalListInfo } from '@server/interfaces/api/discoverInterfaces';
import Link from 'next/link';
import { useIntl } from 'react-intl';

const messages = defineMessages('components.Discover.ExternalLists', {
  byuser: 'by {userName}',
  itemcount: '{count, plural, one {# title} other {# titles}}',
  moviecount: '{count, plural, one {# movie} other {# movies}}',
  showcount: '{count, plural, one {# series} other {# series}}',
  addtodiscover: 'Add to Discover',
  ondiscover: 'On Discover',
});

export const listViewUrl = (list: Pick<ExternalListInfo, 'source' | 'ref'>) =>
  `/discover/lists/${list.source}?list=${encodeURIComponent(list.ref)}`;

export const posterUrl = (path?: string): string | undefined => {
  if (!path) {
    return undefined;
  }

  return path.startsWith('/')
    ? `https://image.tmdb.org/t/p/w300_and_h450_face${path}`
    : path;
};

interface AddToDiscoverButtonProps {
  isOnDiscover: boolean;
  isAdding: boolean;
  onAdd: () => void;
  size?: 'sm' | 'md';
}

export const AddToDiscoverButton = ({
  isOnDiscover,
  isAdding,
  onAdd,
  size = 'sm',
}: AddToDiscoverButtonProps) => {
  const intl = useIntl();

  return (
    <Button
      buttonType={isOnDiscover ? 'success' : 'primary'}
      buttonSize={size}
      disabled={isOnDiscover || isAdding}
      onClick={onAdd}
      className="w-full sm:w-auto"
    >
      {isOnDiscover ? <CheckIcon /> : <PlusIcon />}
      <span>
        {intl.formatMessage(
          isOnDiscover ? messages.ondiscover : messages.addtodiscover
        )}
      </span>
    </Button>
  );
};

interface ListCardProps {
  list: ExternalListInfo;
  canAddToDiscover: boolean;
  isOnDiscover: boolean;
  isAdding: boolean;
  onAdd: () => void;
}

const ListCard = ({
  list,
  canAddToDiscover,
  isOnDiscover,
  isAdding,
  onAdd,
}: ListCardProps) => {
  const intl = useIntl();
  const posters = (list.posterPaths ?? [])
    .map((path) => posterUrl(path))
    .filter((url): url is string => !!url);

  const counts: string[] = [];
  if (list.movies) {
    counts.push(
      intl.formatMessage(messages.moviecount, { count: list.movies })
    );
  }
  if (list.shows) {
    counts.push(intl.formatMessage(messages.showcount, { count: list.shows }));
  }
  if (!counts.length) {
    counts.push(intl.formatMessage(messages.itemcount, { count: list.items }));
  }

  return (
    <div
      className="flex h-full flex-col overflow-hidden rounded-xl bg-gray-800 shadow ring-1 ring-gray-700 transition duration-300 hover:ring-gray-500"
      data-testid="external-list-card"
    >
      <Link href={listViewUrl(list)} className="flex flex-1 space-x-4 p-4">
        <div className="relative h-36 w-[116px] flex-shrink-0">
          {posters.length ? (
            // A fanned stack: the first poster in front, the rest behind it.
            posters
              .slice(0, 3)
              .map((src, index) => (
                <div
                  key={`list-poster-${index}`}
                  className="absolute top-0 h-36 w-24 overflow-hidden rounded-md bg-gray-900 shadow-lg ring-1 ring-gray-700"
                  style={{
                    left: `${index * 14}px`,
                    zIndex: 3 - index,
                    transform: `scale(${1 - index * 0.06})`,
                    transformOrigin: 'left center',
                    filter: index ? 'brightness(0.55)' : undefined,
                  }}
                >
                  <CachedImage
                    type="tmdb"
                    src={src}
                    alt=""
                    fill
                    sizes="96px"
                    style={{ objectFit: 'cover' }}
                  />
                </div>
              ))
              .reverse()
          ) : (
            <div className="flex h-36 w-24 items-center justify-center rounded-md bg-gradient-to-br from-indigo-800 to-gray-900 text-indigo-200 shadow">
              <QueueListIcon className="h-10 w-10" />
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="line-clamp-2 text-lg font-bold leading-tight text-white">
            {list.name}
          </div>
          {list.userName && (
            <div className="mt-1 truncate text-sm text-gray-400">
              {intl.formatMessage(messages.byuser, {
                userName: list.userName,
              })}
            </div>
          )}
          {list.description && (
            <div className="mt-2 line-clamp-2 text-sm text-gray-300">
              {list.description}
            </div>
          )}
          <div className="mt-auto flex flex-wrap items-center gap-x-3 pt-2 text-xs font-medium text-gray-400">
            <span>{counts.join(' · ')}</span>
            {!!list.likes && (
              <span className="flex items-center">
                <HeartIcon className="mr-1 h-3.5 w-3.5 text-red-400" />
                {intl.formatNumber(list.likes)}
              </span>
            )}
          </div>
        </div>
      </Link>
      {canAddToDiscover && (
        <div className="border-t border-gray-700 px-4 py-3">
          <AddToDiscoverButton
            isOnDiscover={isOnDiscover}
            isAdding={isAdding}
            onAdd={onAdd}
          />
        </div>
      )}
    </div>
  );
};

export default ListCard;
