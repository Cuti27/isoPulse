import { describe, expect, it } from 'vitest';
import {
  computeVisibleLabelIds,
  type ProjectedNodeLabel,
} from '../../src/core/engine/labelDeclutter';

function label(
  id: string,
  screenX: number,
  screenY: number,
  overrides: Partial<ProjectedNodeLabel> = {},
): ProjectedNodeLabel {
  return {
    id,
    screenX,
    screenY,
    width: 60,
    height: 18,
    isSelected: false,
    isHovered: false,
    isAlert: false,
    ...overrides,
  };
}

describe('computeVisibleLabelIds', () => {
  it('hides ordinary labels on a compact viewport at low zoom but keeps selected and hovered', () => {
    const labels = [
      label('normal', 80, 80),
      label('alert', 200, 80, { isAlert: true }),
      label('selected', 320, 80, { isSelected: true }),
      label('hovered', 320, 200, { isHovered: true }),
    ];

    const visible = computeVisibleLabelIds(labels, {
      viewportWidth: 390,
      viewportHeight: 300,
      pxPerWorldUnit: 20,
    });

    expect(visible.has('selected')).toBe(true);
    expect(visible.has('hovered')).toBe(true);
    expect(visible.has('normal')).toBe(false);
    expect(visible.has('alert')).toBe(false);
  });

  it('reveals non-overlapping labels on a compact viewport once zoomed in', () => {
    const labels = [label('a', 70, 70), label('b', 200, 70), label('c', 330, 70)];

    const visible = computeVisibleLabelIds(labels, {
      viewportWidth: 390,
      viewportHeight: 300,
      pxPerWorldUnit: 40,
    });

    expect(Array.from(visible).toSorted()).toEqual(['a', 'b', 'c']);
  });

  it('hides ordinary labels on a far-zoomed-out desktop but keeps selected and hovered', () => {
    const labels = [
      label('normal', 200, 200),
      label('alert', 500, 200, { isAlert: true }),
      label('selected', 800, 200, { isSelected: true }),
      label('hovered', 1100, 200, { isHovered: true }),
    ];

    const visible = computeVisibleLabelIds(labels, {
      viewportWidth: 1440,
      viewportHeight: 900,
      pxPerWorldUnit: 14,
    });

    expect(visible.has('selected')).toBe(true);
    expect(visible.has('hovered')).toBe(true);
    expect(visible.has('normal')).toBe(false);
    expect(visible.has('alert')).toBe(false);
  });

  it('keeps the higher-priority label when labels overlap at normal zoom', () => {
    const labels = [
      label('selected', 500, 400, { isSelected: true }),
      label('hovered', 500, 400, { isHovered: true }),
      label('alert', 500, 400, { isAlert: true }),
      label('normal', 500, 400),
    ];

    const visible = computeVisibleLabelIds(labels, {
      viewportWidth: 1440,
      viewportHeight: 900,
      pxPerWorldUnit: 40,
    });

    // Selected and hovered are always accepted; alert and normal collide with them.
    expect(visible.has('selected')).toBe(true);
    expect(visible.has('hovered')).toBe(true);
    expect(visible.has('alert')).toBe(false);
    expect(visible.has('normal')).toBe(false);
  });

  it('lets an alert label win over a normal label at the same position', () => {
    const labels = [label('normal', 500, 400), label('alert', 500, 400, { isAlert: true })];

    const visible = computeVisibleLabelIds(labels, {
      viewportWidth: 1440,
      viewportHeight: 900,
      pxPerWorldUnit: 40,
    });

    expect(visible.has('alert')).toBe(true);
    expect(visible.has('normal')).toBe(false);
  });

  it('keeps every label visible when none of their boxes overlap', () => {
    const labels = [
      label('a', 100, 100),
      label('b', 300, 100),
      label('c', 500, 100),
      label('d', 700, 300),
    ];

    const visible = computeVisibleLabelIds(labels, {
      viewportWidth: 1440,
      viewportHeight: 900,
      pxPerWorldUnit: 40,
    });

    expect(Array.from(visible).toSorted()).toEqual(['a', 'b', 'c', 'd']);
  });
});
