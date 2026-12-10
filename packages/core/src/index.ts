export type {
  AnatomyPartDefinition,
  AnatomyOptions,
  AnatomyController,
  AnatomyEvent,
  AnatomyEventHandler,
  AnatomyTheme,
  AnatomyPresetName,
  OverlayOptions,
  OverlayRenderContext,
  MarkerOptions,
  MarkerSide,
} from './types.js';

export type { PanelSurface } from './theme.js';

export { createController as createAnatomy } from './controller.js';
export { presets, resolveThemeVars, resolvePanelAccent, DEFAULT_ACCENT } from './theme.js';
export { contrastRatio } from './contrast.js';
export { layoutMarkers } from './markers.js';
export type { MarkerItem, MarkerPlacement, MarkerPoint, MarkerRect } from './markers.js';
