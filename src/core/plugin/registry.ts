// 插件注册表（对应 MusicFree 的 PluginManager，Web 端收敛为静态注册）。
import type { Platform } from '../model';
import type { Plugin, PluginAbility } from './types';
import { hasAbility } from './types';

const registry = new Map<Platform, Plugin>();

export function registerPlugin(plugin: Plugin): void {
  registry.set(plugin.platform, plugin);
}

export function getPlugin(platform: Platform): Plugin | undefined {
  return registry.get(platform);
}

export function listPlugins(): Plugin[] {
  return Array.from(registry.values());
}

export function pluginsWithAbility(ability: PluginAbility): Plugin[] {
  return listPlugins().filter((plugin) => hasAbility(plugin, ability));
}

export function pluginMeta(): Array<{ platform: Platform; name: string; abilities: PluginAbility[] }> {
  const all: PluginAbility[] = [
    'search', 'getMediaSource', 'getLyric', 'getAlbumInfo', 'getPlaylistInfo', 'getArtistWorks',
    'getTopLists', 'getTopListDetail', 'getRecommendSheetTags', 'getRecommendSheetsByTag',
  ];
  return listPlugins().map((plugin) => ({
    platform: plugin.platform,
    name: plugin.name,
    abilities: all.filter((ability) => hasAbility(plugin, ability)),
  }));
}
