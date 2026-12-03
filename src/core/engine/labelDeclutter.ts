/**
 * Pure, DOM-free screen-space decluttering for node labels.
 *
 * The 3D engine projects every visible node label to 2D, then asks this
 * module which ones can be shown without overlapping. It never touches the
 * DOM or Three.js, which keeps the visibility policy easy to unit test.
 */

export interface ProjectedNodeLabel {
  id: string;
  screenX: number;
  screenY: number;
  width: number;
  height: number;
  isSelected: boolean;
  isHovered: boolean;
  isAlert: boolean; // down or degraded
}

export interface LabelDeclutterOptions {
  viewportWidth: number;
  viewportHeight: number;
  pxPerWorldUnit: number;
}

/** Viewports below either threshold are treated as compact (mobile / mini-viewer). */
const COMPACT_VIEWPORT_WIDTH = 640;
const COMPACT_VIEWPORT_HEIGHT = 360;
/** On compact viewports labels stay hidden until this zoom level is reached. */
const COMPACT_MIN_PX_PER_WORLD_UNIT = 28;
/** Even on desktop, far-zoomed-out views hide ordinary labels. */
const MIN_PX_PER_WORLD_UNIT = 18;
/** Breathing room between label boxes so text never looks glued together. */
const PADDING_X = 6;
const PADDING_Y = 4;

interface LabelBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function priorityOf(label: ProjectedNodeLabel): number {
  if (label.isSelected) return 0;
  if (label.isHovered) return 1;
  if (label.isAlert) return 2;
  return 3;
}

function boxOf(label: ProjectedNodeLabel): LabelBox {
  const halfWidth = Math.max(0, label.width) / 2;
  const halfHeight = Math.max(0, label.height) / 2;
  return {
    left: label.screenX - halfWidth - PADDING_X,
    right: label.screenX + halfWidth + PADDING_X,
    top: label.screenY - halfHeight - PADDING_Y,
    bottom: label.screenY + halfHeight + PADDING_Y,
  };
}

function overlaps(a: LabelBox, b: LabelBox): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/**
 * Returns the ids of labels that should be visible for the current viewport,
 * zoom and set of projected label boxes.
 *
 * - Selected and hovered labels are always visible.
 * - On compact viewports (or when very zoomed out on any screen) ordinary
 *   labels are hidden so the scene stays readable.
 * - Above the zoom threshold, overlapping labels are culled by priority:
 *   selected > hovered > alert > normal.
 */
export function computeVisibleLabelIds(
  labels: readonly ProjectedNodeLabel[],
  options: LabelDeclutterOptions,
): Set<string> {
  const visible = new Set<string>();

  for (const label of labels) {
    if (label.isSelected || label.isHovered) visible.add(label.id);
  }

  const isCompactViewport =
    options.viewportWidth < COMPACT_VIEWPORT_WIDTH ||
    options.viewportHeight < COMPACT_VIEWPORT_HEIGHT;
  const hidesOrdinaryLabels =
    (isCompactViewport && options.pxPerWorldUnit < COMPACT_MIN_PX_PER_WORLD_UNIT) ||
    options.pxPerWorldUnit < MIN_PX_PER_WORLD_UNIT;

  if (hidesOrdinaryLabels) return visible;

  // Copy so callers keep their array and ordering untouched.
  const candidates = labels.map((label, index) => ({ label, index }));
  candidates.sort((a, b) => {
    const byPriority = priorityOf(a.label) - priorityOf(b.label);
    return byPriority !== 0 ? byPriority : a.index - b.index;
  });

  const accepted: LabelBox[] = [];

  for (const { label } of candidates) {
    const box = boxOf(label);
    const alwaysAccepted = label.isSelected || label.isHovered;

    if (!alwaysAccepted && accepted.some((other) => overlaps(box, other))) continue;

    visible.add(label.id);
    accepted.push(box);
  }

  return visible;
}
