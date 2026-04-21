import { describe, expect, it } from 'vitest';

import {
  conversationPropType,
  databaseOptionPropType,
  messagePropType,
  toolCategoryPropType,
} from '../prop-types';

describe('dashboard prop types exports', () => {
  it('exports prop type descriptors', () => {
    expect(toolCategoryPropType).toBeDefined();
    expect(databaseOptionPropType).toBeDefined();
    expect(messagePropType).toBeDefined();
    expect(conversationPropType).toBeDefined();
  });
});
