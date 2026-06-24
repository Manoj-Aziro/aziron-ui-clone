import * as v from 'valibot';

const MetricSchema = v.strictObject({
  label: v.string(),
  value: v.union([v.number(), v.string()]),
  unit: v.optional(v.string()),
  trend: v.optional(v.picklist(['up', 'down', 'flat'])),
});

const TextBlockSchema = v.strictObject({
  type: v.literal('text'),
  text: v.string(),
});

const ListBlockSchema = v.strictObject({
  type: v.literal('list'),
  title: v.optional(v.string()),
  items: v.array(v.string()),
});

const MetricsBlockSchema = v.strictObject({
  type: v.literal('metrics'),
  title: v.optional(v.string()),
  metrics: v.array(MetricSchema),
});

const getJsonBlockSchema = () => JsonBlockSchema;

const NestedChildrenSchema = v.array(v.lazy(getJsonBlockSchema));

const SectionBlockSchema = v.strictObject({
  type: v.literal('section'),
  title: v.optional(v.string()),
  children: NestedChildrenSchema,
});

const CardBlockSchema = v.strictObject({
  type: v.literal('card'),
  title: v.optional(v.string()),
  children: NestedChildrenSchema,
});

const RowBlockSchema = v.strictObject({
  type: v.literal('row'),
  children: NestedChildrenSchema,
});

const ColumnBlockSchema = v.strictObject({
  type: v.literal('column'),
  children: NestedChildrenSchema,
});

const JsonBlockSchema = v.variant('type', [
  TextBlockSchema,
  ListBlockSchema,
  MetricsBlockSchema,
  SectionBlockSchema,
  CardBlockSchema,
  RowBlockSchema,
  ColumnBlockSchema,
]);

export { JsonBlockSchema };

const JsonRendererSchema = v.strictObject({
  title: v.optional(v.string()),
  blocks: v.array(JsonBlockSchema),
});

const JsonRenderElementSchema = v.strictObject({
  type: v.string(),
  props: v.optional(v.record(v.string(), v.unknown())),
  children: v.optional(v.array(v.string())),
});

const JsonRenderSpecSchema = v.pipe(
  v.strictObject({
    root: v.string(),
    elements: v.record(v.string(), JsonRenderElementSchema),
    state: v.optional(v.record(v.string(), v.unknown())),
  }),
  v.check((spec) => Boolean(spec.elements?.[spec.root]), 'json-render root element must exist.')
);

const JsonRendererPayloadSchema = v.union([JsonRendererSchema, JsonRenderSpecSchema]);

export default JsonRendererPayloadSchema;
