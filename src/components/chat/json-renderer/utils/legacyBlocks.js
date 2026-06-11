import { normalizeComponentType } from './normalizeComponentType';

const blockTypeToElementType = {
  text: 'text',
  list: 'list',
  metrics: 'metrics',
  section: 'section',
  card: 'card',
  row: 'row',
  column: 'column',
};

export const legacyBlockToElement = (block) => {
  if (!block || typeof block !== 'object') {
    return null;
  }

  const elementType = blockTypeToElementType[block.type];
  if (!elementType) {
    const { type, children, ...rest } = block;
    return {
      type: normalizeComponentType(type),
      props: rest,
      children: Array.isArray(children) ? children : [],
    };
  }

  if (elementType === 'text') {
    return { type: elementType, props: { text: block.text || '' }, children: [] };
  }

  if (elementType === 'list') {
    return {
      type: elementType,
      props: {
        title: block.title || null,
        items: Array.isArray(block.items) ? block.items : [],
      },
      children: [],
    };
  }

  if (elementType === 'metrics') {
    return {
      type: elementType,
      props: {
        title: block.title || null,
        metrics: Array.isArray(block.metrics) ? block.metrics : [],
      },
      children: [],
    };
  }

  if (elementType === 'section' || elementType === 'card') {
    return {
      type: elementType,
      props: {
        title: block.title || null,
      },
      children: Array.isArray(block.children) ? block.children : [],
    };
  }

  return {
    type: elementType,
    props: {},
    children: Array.isArray(block.children) ? block.children : [],
  };
};

export const convertLegacyPayloadToSpec = (data) => {
  if (!Array.isArray(data?.blocks)) {
    return null;
  }

  const elements = {};
  let idCounter = 0;
  const makeKey = (type) => `${type}-${idCounter++}`;

  const buildNode = (block) => {
    const element = legacyBlockToElement(block);
    if (!element) {
      return null;
    }

    const key = makeKey(element.type);
    let childKeys = [];

    if (Array.isArray(element.children) && element.children.length > 0) {
      childKeys = element.children.map((child) => buildNode(child)).filter(Boolean);
    }

    elements[key] = {
      type: normalizeComponentType(element.type),
      props: element.props,
      children: childKeys,
    };

    return key;
  };

  const rootChildren = data.blocks.map((block) => buildNode(block)).filter(Boolean);
  const rootKey = makeKey('root');
  elements[rootKey] = {
    type: 'root',
    props: { title: data?.title || null },
    children: rootChildren,
  };

  return {
    root: rootKey,
    elements,
  };
};

export default convertLegacyPayloadToSpec;
