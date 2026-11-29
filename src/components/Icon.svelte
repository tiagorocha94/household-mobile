<script lang="ts">
  import { iconComponent, type IconName } from '../lib/icons.ts';

  interface Props {
    name: IconName;
    size?: number;
    color?: string;
    label?: string;
  }
  let { name, size = 20, color = 'currentColor', label }: Props = $props();

  const Component = $derived(iconComponent(name));
</script>

<span class="icon" role={label ? 'img' : undefined} aria-label={label} aria-hidden={!label}>
  <Component {size} {color} strokeWidth={2} />
</span>

<style>
  .icon {
    display: inline-flex;
    flex: none;
    line-height: 0;
  }
</style>
