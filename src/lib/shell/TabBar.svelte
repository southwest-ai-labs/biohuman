<!--
  Bottom tab bar for mobile-first 4-view agentic navigation:
  Hoy (/), Entrenar (/entrenar), Plan (/rutinas), Agente (/agente).
-->
<script lang="ts">
  import Icon from './Icon.svelte';
  import type { IconName } from './icons';
  import { PRIMARY_NAV_TABS } from '../biohuman-agent/ui-helpers';

  let {
    currentPath = '/',
  }: {
    currentPath?: string;
  } = $props();

  const ICON_MAP: Record<string, IconName> = {
    today: 'house',
    train: 'dumbbell',
    plan: 'calendar',
    agent: 'device',
  };

  function isActive(href: string): boolean {
    return href === '/' ? currentPath === '/' : currentPath.startsWith(href);
  }
</script>

<nav id="tabbar" aria-label="Navegación rápida móvil">
  {#each PRIMARY_NAV_TABS as tab (tab.id)}
    <a
      href={tab.href}
      class:on={isActive(tab.href)}
      aria-current={isActive(tab.href) ? 'page' : undefined}
    >
      <Icon name={ICON_MAP[tab.icon] ?? 'home'} size={20} />
      <span>{tab.label}</span>
    </a>
  {/each}
</nav>

<style>
  #tabbar {
    position: fixed;
    inset: auto 0 0 0;
    z-index: 30;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    align-items: center;
    min-height: 56px;
    padding-bottom: env(safe-area-inset-bottom, 0px);
    background: var(--swal-surface);
    backdrop-filter: blur(16px);
    border-top: 1px solid var(--swal-border);
  }
  #tabbar a {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.15rem;
    min-height: 48px;
    min-width: 44px;
    padding: 0.35rem 0.25rem;
    font-size: 0.72rem;
    text-decoration: none;
    color: var(--swal-text-secondary);
  }
  #tabbar a.on {
    color: var(--swal-text);
    font-weight: 600;
  }
  #tabbar a span {
    text-align: center;
    line-height: 1.1;
  }
  @media (min-width: 769px) {
    #tabbar {
      display: none;
    }
  }
</style>
