<script lang="ts">
  import { t } from '../lib/i18n/index.ts';
  import type { Direction } from '../lib/types.ts';
  import Tabs from './Tabs.svelte';

  interface Props {
    tab: Direction;
    ontab: (tab: Direction) => void;
  }
  let { tab, ontab }: Props = $props();

  const options = $derived([
    { value: 'expense' as const, label: t('tabs.expenses') },
    { value: 'income' as const, label: t('tabs.incomes') },
  ]);
</script>

<Tabs {options} value={tab} onselect={ontab} label={t('tabs.type')} />
