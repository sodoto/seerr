import Tooltip from '@app/components/Common/Tooltip';
import defineMessages from '@app/utils/defineMessages';
import type { ExternalListSource } from '@server/interfaces/api/discoverInterfaces';
import { useIntl } from 'react-intl';

const messages = defineMessages('components.Discover.ExternalLists', {
  sourcemdblist: 'MDBList',
  sourcestevenlu: 'StevenLu',
  fromlist: 'From {source}',
});

/**
 * Marks a Discover slider as coming from an external list. Text only: the
 * slider title link resizes any icon placed inside it.
 */
const ListSourceBadge = ({ source }: { source: ExternalListSource }) => {
  const intl = useIntl();
  const name = intl.formatMessage(
    source === 'mdblist' ? messages.sourcemdblist : messages.sourcestevenlu
  );

  return (
    <Tooltip content={intl.formatMessage(messages.fromlist, { source: name })}>
      <span
        className="inline-flex items-center whitespace-nowrap rounded-full border border-indigo-500/70 bg-indigo-600/25 px-2.5 text-xs font-semibold uppercase leading-5 tracking-wide text-indigo-200"
        data-testid="list-source-badge"
      >
        {name}
      </span>
    </Tooltip>
  );
};

export default ListSourceBadge;
