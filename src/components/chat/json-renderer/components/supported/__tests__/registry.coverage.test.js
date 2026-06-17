import { describe, it, expect, vi } from 'vitest';

// Mock the barrel module the registry imports from so we don't pull in heavy
// chart/form dependencies. Each renderer becomes a uniquely identifiable stub
// function whose name matches its export, letting us assert the mapping is wired
// to the correct renderer for every key.
vi.mock('../index', () => {
  const names = [
    'AlertRenderer',
    'AccordionRenderer',
    'AreaChartRenderer',
    'AvatarRenderer',
    'BadgeRenderer',
    'BarChartRenderer',
    'BreadcrumbRenderer',
    'ButtonGroupRenderer',
    'ButtonRenderer',
    'CardRenderer',
    'ChartRenderer',
    'CheckboxRenderer',
    'ChipRenderer',
    'ColumnRenderer',
    'ComposedChartRenderer',
    'ContainerRenderer',
    'DatePickerRenderer',
    'DividerRenderer',
    'DonutChartRenderer',
    'DrawerRenderer',
    'FieldsetRenderer',
    'FormRenderer',
    'GridRenderer',
    'HeadingRenderer',
    'IconRenderer',
    'ImageRenderer',
    'InputRenderer',
    'LineChartRenderer',
    'LineGraphRenderer',
    'ListRenderer',
    'LinkRenderer',
    'MarkdownRenderer',
    'MenuRenderer',
    'MetricRenderer',
    'MetricsRenderer',
    'ModalRenderer',
    'MultiSelectRenderer',
    'NavBarRenderer',
    'PaginationRenderer',
    'ParagraphRenderer',
    'PieChartRenderer',
    'PopoverRenderer',
    'ProgressRenderer',
    'RadarChartRenderer',
    'RadioRenderer',
    'RootRenderer',
    'RowRenderer',
    'ScatterChartRenderer',
    'SectionRenderer',
    'SelectRenderer',
    'SeparatorRenderer',
    'SideBarRenderer',
    'SkeletonRenderer',
    'SliderRenderer',
    'SpinnerRenderer',
    'StackRenderer',
    'StatRenderer',
    'StepperRenderer',
    'SwitchRenderer',
    'TableRenderer',
    'TabsRenderer',
    'TextareaRenderer',
    'TextRenderer',
    'TimePickerRenderer',
    'TimelineRenderer',
    'ToastRenderer',
    'TooltipRenderer',
    'TreeRenderer',
  ];
  const mocks = {};
  for (const name of names) {
    // Give each stub a distinct identity AND a matching function name so that
    // assertions on `.name` are meaningful.
    const fn = () => null;
    Object.defineProperty(fn, 'name', { value: name });
    mocks[name] = fn;
  }
  return mocks;
});

import JSON_RENDERER_COMPONENTS, {
  JSON_RENDERER_COMPONENTS as namedRegistry,
} from '../registry';
import * as Renderers from '../index';

describe('json-renderer registry', () => {
  it('default export and named export reference the same object', () => {
    expect(JSON_RENDERER_COMPONENTS).toBe(namedRegistry);
    expect(JSON_RENDERER_COMPONENTS).toBeTypeOf('object');
  });

  it('exposes the full set of expected element type keys', () => {
    const expectedKeys = [
      'page',
      'container',
      'root',
      'section',
      'row',
      'column',
      'grid',
      'stack',
      'divider',
      'separator',
      'card',
      'text',
      'heading',
      'paragraph',
      'markdown',
      'codeblock',
      'link',
      'image',
      'icon',
      'avatar',
      'badge',
      'chip',
      'list',
      'metrics',
      'metric',
      'stat',
      'progress',
      'spinner',
      'skeleton',
      'table',
      'timeline',
      'accordion',
      'tabs',
      'tree',
      'linegraph',
      'linechart',
      'barchart',
      'areachart',
      'piechart',
      'donutchart',
      'scatterchart',
      'radarchart',
      'composedchart',
      'chart',
      'form',
      'fieldset',
      'input',
      'textarea',
      'select',
      'multiselect',
      'checkbox',
      'radio',
      'switch',
      'slider',
      'datepicker',
      'timepicker',
      'button',
      'buttongroup',
      'navbar',
      'sidebar',
      'breadcrumb',
      'pagination',
      'menu',
      'stepper',
      'modal',
      'drawer',
      'popover',
      'tooltip',
      'toast',
      'alert',
    ];
    expect(Object.keys(JSON_RENDERER_COMPONENTS).sort()).toEqual(
      [...expectedKeys].sort()
    );
  });

  it('maps every key to a defined renderer component', () => {
    for (const [key, renderer] of Object.entries(JSON_RENDERER_COMPONENTS)) {
      expect(renderer, `key "${key}" should map to a renderer`).toBeTypeOf(
        'function'
      );
    }
  });

  it('wires each key to its corresponding renderer export', () => {
    const expectedMapping = {
      page: Renderers.RootRenderer,
      container: Renderers.ContainerRenderer,
      root: Renderers.RootRenderer,
      section: Renderers.SectionRenderer,
      row: Renderers.RowRenderer,
      column: Renderers.ColumnRenderer,
      grid: Renderers.GridRenderer,
      stack: Renderers.StackRenderer,
      divider: Renderers.DividerRenderer,
      separator: Renderers.SeparatorRenderer,
      card: Renderers.CardRenderer,
      text: Renderers.TextRenderer,
      heading: Renderers.HeadingRenderer,
      paragraph: Renderers.ParagraphRenderer,
      markdown: Renderers.MarkdownRenderer,
      codeblock: Renderers.LineGraphRenderer,
      link: Renderers.LinkRenderer,
      image: Renderers.ImageRenderer,
      icon: Renderers.IconRenderer,
      avatar: Renderers.AvatarRenderer,
      badge: Renderers.BadgeRenderer,
      chip: Renderers.ChipRenderer,
      list: Renderers.ListRenderer,
      metrics: Renderers.MetricsRenderer,
      metric: Renderers.MetricRenderer,
      stat: Renderers.StatRenderer,
      progress: Renderers.ProgressRenderer,
      spinner: Renderers.SpinnerRenderer,
      skeleton: Renderers.SkeletonRenderer,
      table: Renderers.TableRenderer,
      timeline: Renderers.TimelineRenderer,
      accordion: Renderers.AccordionRenderer,
      tabs: Renderers.TabsRenderer,
      tree: Renderers.TreeRenderer,
      linegraph: Renderers.LineGraphRenderer,
      linechart: Renderers.LineChartRenderer,
      barchart: Renderers.BarChartRenderer,
      areachart: Renderers.AreaChartRenderer,
      piechart: Renderers.PieChartRenderer,
      donutchart: Renderers.DonutChartRenderer,
      scatterchart: Renderers.ScatterChartRenderer,
      radarchart: Renderers.RadarChartRenderer,
      composedchart: Renderers.ComposedChartRenderer,
      chart: Renderers.ChartRenderer,
      form: Renderers.FormRenderer,
      fieldset: Renderers.FieldsetRenderer,
      input: Renderers.InputRenderer,
      textarea: Renderers.TextareaRenderer,
      select: Renderers.SelectRenderer,
      multiselect: Renderers.MultiSelectRenderer,
      checkbox: Renderers.CheckboxRenderer,
      radio: Renderers.RadioRenderer,
      switch: Renderers.SwitchRenderer,
      slider: Renderers.SliderRenderer,
      datepicker: Renderers.DatePickerRenderer,
      timepicker: Renderers.TimePickerRenderer,
      button: Renderers.ButtonRenderer,
      buttongroup: Renderers.ButtonGroupRenderer,
      navbar: Renderers.NavBarRenderer,
      sidebar: Renderers.SideBarRenderer,
      breadcrumb: Renderers.BreadcrumbRenderer,
      pagination: Renderers.PaginationRenderer,
      menu: Renderers.MenuRenderer,
      stepper: Renderers.StepperRenderer,
      modal: Renderers.ModalRenderer,
      drawer: Renderers.DrawerRenderer,
      popover: Renderers.PopoverRenderer,
      tooltip: Renderers.TooltipRenderer,
      toast: Renderers.ToastRenderer,
      alert: Renderers.AlertRenderer,
    };

    for (const [key, expected] of Object.entries(expectedMapping)) {
      expect(JSON_RENDERER_COMPONENTS[key], `mapping for "${key}"`).toBe(
        expected
      );
    }
  });

  it('aliases page and root to the same RootRenderer', () => {
    expect(JSON_RENDERER_COMPONENTS.page).toBe(JSON_RENDERER_COMPONENTS.root);
    expect(JSON_RENDERER_COMPONENTS.page).toBe(Renderers.RootRenderer);
  });

  it('aliases codeblock and linegraph to the same LineGraphRenderer', () => {
    expect(JSON_RENDERER_COMPONENTS.codeblock).toBe(
      JSON_RENDERER_COMPONENTS.linegraph
    );
    expect(JSON_RENDERER_COMPONENTS.codeblock).toBe(Renderers.LineGraphRenderer);
  });

  it('returns undefined for unknown element types', () => {
    expect(JSON_RENDERER_COMPONENTS.notarealtype).toBeUndefined();
    expect(JSON_RENDERER_COMPONENTS['']).toBeUndefined();
  });
});
