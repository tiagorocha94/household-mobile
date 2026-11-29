<script lang="ts">
  import { t } from '../lib/i18n/index.ts';
  import type { Direction } from '../lib/types.ts';
  import Icon from './Icon.svelte';

  interface Props {
    onadd: (direction: Direction) => void;
  }
  let { onadd }: Props = $props();
</script>

<!-- For pages that list both types: one button for each. -->
<div class="adds">
  <button class="btn add" type="button" onclick={() => onadd('income')}>
    <Icon name="plus" size={20} />
    {t('home.addIncome')}
  </button>
  <button class="btn btn-primary add" type="button" onclick={() => onadd('expense')}>
    <Icon name="plus" size={20} />
    {t('home.addExpense')}
  </button>
</div>

<style>
  .adds {
    position: fixed;
    right: var(--space-4);
    bottom: calc(var(--space-4) + env(safe-area-inset-bottom));
    display: flex;
    gap: var(--space-2);
  }
  .add {
    box-shadow: 0 2px 8px var(--shade);
    background-clip: padding-box;
  }
  .btn:not(.btn-primary) {
    background: var(--bg);
  }
</style>
