import useToasts from '@app/hooks/useToasts';
import defineMessages from '@app/utils/defineMessages';
import { DiscoverSliderType } from '@server/constants/discover';
import type DiscoverSlider from '@server/entity/DiscoverSlider';
import type { ExternalListInfo } from '@server/interfaces/api/discoverInterfaces';
import axios from 'axios';
import { useState } from 'react';
import { useIntl } from 'react-intl';
import useSWR from 'swr';

const messages = defineMessages('components.Discover.ExternalLists', {
  addedtodiscover: 'Added "{name}" to Discover.',
  addtodiscoverfailed: 'Something went wrong adding the list to Discover.',
});

export const sliderTypeForList = (
  list: Pick<ExternalListInfo, 'source'>
): DiscoverSliderType =>
  list.source === 'mdblist'
    ? DiscoverSliderType.MDBLIST_LIST
    : DiscoverSliderType.STEVENLU_LIST;

/**
 * Adds a list as an enabled slider at the end of Discover, and reports which
 * lists are already there so the button can say so.
 */
const useAddListToDiscover = () => {
  const intl = useIntl();
  const { addToast } = useToasts();
  const [addingRef, setAddingRef] = useState<string | null>(null);
  const { data: sliders, mutate } = useSWR<DiscoverSlider[]>(
    '/api/v1/settings/discover'
  );

  const isOnDiscover = (list: Pick<ExternalListInfo, 'source' | 'ref'>) =>
    !!sliders?.some(
      (slider) =>
        slider.type === sliderTypeForList(list) && slider.data === list.ref
    );

  const addToDiscover = async (
    list: Pick<ExternalListInfo, 'source' | 'ref' | 'name'>
  ) => {
    setAddingRef(list.ref);

    try {
      const { data: created } = await axios.post<DiscoverSlider>(
        '/api/v1/settings/discover/add',
        {
          type: sliderTypeForList(list),
          title: list.name,
          data: list.ref,
        }
      );

      // New sliders start disabled at the top; enable this one and move it
      // to the bottom so it shows up without a trip to the editor.
      const { data: current } = await axios.get<DiscoverSlider[]>(
        '/api/v1/settings/discover'
      );
      await axios.post('/api/v1/settings/discover', [
        ...current.filter((slider) => slider.id !== created.id),
        { ...created, enabled: true },
      ]);

      await mutate();
      addToast(intl.formatMessage(messages.addedtodiscover, list), {
        appearance: 'success',
        autoDismiss: true,
      });
    } catch {
      addToast(intl.formatMessage(messages.addtodiscoverfailed), {
        appearance: 'error',
        autoDismiss: true,
      });
    } finally {
      setAddingRef(null);
    }
  };

  return { addToDiscover, isOnDiscover, addingRef };
};

export default useAddListToDiscover;
