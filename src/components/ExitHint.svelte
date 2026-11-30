<script lang="ts">
  import { t } from '../lib/i18n/index.ts';
</script>

<!-- Shown when back is pressed with nothing left to go back to; a second press leaves the app. -->
<div class="hint" role="status" data-testid="exit-hint">{t('back.exitHint')}</div>

<style>
  /* Above the floating add buttons, below the menu and the sheets. */
  .hint {
    position: fixed;
    left: 50%;
    bottom: calc(5.5rem + env(safe-area-inset-bottom));
    transform: translateX(-50%);
    z-index: 5;
    max-width: calc(100% - 2 * var(--space-4));
    padding: var(--space-3) var(--space-4);
    border-radius: 1.5rem;
    background: var(--ink);
    color: var(--bg);
    box-shadow: 0 2px 8px var(--shade);
    text-align: center;
  }
</style>
