<script lang="ts">
  import type { Category } from '../lib/categories.ts';
  import { iconColorOn } from '../lib/color.ts';
  import Icon from './Icon.svelte';

  interface Props {
    category: Pick<Category, 'color' | 'icon'>;
  }
  let { category }: Props = $props();
</script>

<!-- A category's round icon in its colour. -->
<span class="badge" style:background={category.color}>
  <Icon name={category.icon} size={20} color={iconColorOn(category.color)} />
</span>

<style>
  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: 50%;
    flex: none;
  }
</style>
