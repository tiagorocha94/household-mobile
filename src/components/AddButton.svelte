<script lang="ts">
  import { t } from '../lib/i18n/index.ts';
  import type { Direction } from '../lib/types.ts';
  import Icon from './Icon.svelte';

  interface Props {
    /** The type of movement the button adds. */
    direction: Direction;
    onadd: (direction: Direction) => void;
  }
  let { direction, onadd }: Props = $props();
</script>

<button class="btn btn-primary add" type="button" onclick={() => onadd(direction)}>
  <Icon name="plus" size={20} />
  {t(direction === 'expense' ? 'home.addExpense' : 'home.addIncome')}
</button>

<style>
  .add {
    position: fixed;
    right: var(--space-4);
    bottom: calc(var(--space-4) + env(safe-area-inset-bottom));
    box-shadow: 0 2px 8px var(--shade);
  }
</style>
