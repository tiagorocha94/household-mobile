<script lang="ts">
  import { t } from '../lib/i18n/index.ts';
  import { MOVEMENT_SORTS, type MovementSort } from '../lib/movement-filter.ts';
  import Sheet from './Sheet.svelte';

  interface Props {
    sort: MovementSort;
    onchange: (sort: MovementSort) => void;
    onclose: () => void;
  }
  let { sort, onchange, onclose }: Props = $props();
</script>

<Sheet title={t('sort.title')} {onclose}>
  <div role="radiogroup" aria-label={t('sort.title')}>
    {#each MOVEMENT_SORTS as option (option)}
      <label class="option">
        <span>{t(`sort.${option}`)}</span>
        <input
          type="radio"
          name="movement-sort"
          checked={sort === option}
          onchange={() => {
            onchange(option);
            onclose();
          }}
        />
      </label>
    {/each}
  </div>
</Sheet>

<style>
  .option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    min-height: 3rem;
    border-bottom: 1px solid var(--rule);
  }
  input {
    width: 1.5rem;
    height: 1.5rem;
    accent-color: var(--accent);
  }
</style>
