import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { detectLocale, setLocale, systemLanguages } from './lib/i18n/index.ts';
import { applyAccent } from './lib/accent.ts';
import { applyTheme, resolveTheme, systemPrefersDark } from './lib/theme.ts';

// Start in the phone's language; a language chosen in Settings replaces it once the storage opens.
setLocale(detectLocale(systemLanguages()));

// The same for the theme: the phone's, until the choice stored in Settings is read.
applyTheme(resolveTheme('system', systemPrefersDark()));

applyAccent('green');

mount(App, { target: document.getElementById('app')! });
