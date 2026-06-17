import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { NodeConfigPanel, MemoNodeConfigPanel } from '../NodeConfigPanel';

// -- next-themes -------------------------------------------------------------
const themeMock = vi.hoisted(() => ({ resolvedTheme: 'light' }));
vi.mock('next-themes', () => ({
  useTheme: () => themeMock,
}));

// -- streamdown --------------------------------------------------------------
// Capture the markdown string that the panel feeds into Streamdown so we can
// assert formatting behaviour (JSON / code-fence generation).
vi.mock('streamdown', () => ({
  Streamdown: ({ children, isAnimating, shikiTheme }) => (
    <pre
      data-testid="streamdown"
      data-is-animating={isAnimating ? 'true' : 'false'}
      data-shiki={Array.isArray(shikiTheme) ? shikiTheme.join(',') : ''}
    >
      {children}
    </pre>
  ),
}));

vi.mock('@streamdown/code', () => ({
  code: {},
}));

// -- cn ----------------------------------------------------------------------
vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

// -- tabler icons ------------------------------------------------------------
vi.mock('@tabler/icons-react', () => ({
  IconChevronDown: (props) => <span data-testid="icon-chevron-down" {...props} />,
  IconChevronUp: (props) => <span data-testid="icon-chevron-up" {...props} />,
  IconBook2: (props) => <span data-testid="icon-book2" {...props} />,
  IconX: (props) => <span data-testid="icon-x" {...props} />,
}));

// -- node-library ------------------------------------------------------------
vi.mock('../../node-library', () => ({
  NODE_LIBRARY_MAP: {
    api_call: {
      icon: (props) => <span data-testid="library-icon" {...props} />,
      category: 'Integration',
    },
    // if_else intentionally has no icon so the accent-color branch can run
    if_else: { category: 'Logic' },
  },
}));

// -- agent-icon --------------------------------------------------------------
vi.mock('../../../agent-icon', () => ({
  AgentIcon: ({ avatar }) => <img data-testid="agent-icon" src={avatar} alt="agent" />,
}));

// -- utils -------------------------------------------------------------------
vi.mock('../../utils', () => ({
  FALLBACK_ICONS: [
    (props) => <span data-testid="fallback-icon-0" {...props} />,
    (props) => <span data-testid="fallback-icon-1" {...props} />,
    (props) => <span data-testid="fallback-icon-2" {...props} />,
  ],
  ICON_ACCENTS: ['#ff0000', '#00ff00', '#0000ff'],
  getHashedIconIndex: vi.fn(() => 1),
  getHashedAccentIndex: vi.fn(() => 2),
}));

const makeNode = (overrides = {}) => ({
  id: 'node-1',
  data: {
    label: 'My Node',
    nodeType: 'api_call',
    ...overrides.data,
  },
  ...overrides,
});

beforeEach(() => {
  themeMock.resolvedTheme = 'light';
});

describe('NodeConfigPanel - empty state', () => {
  it('renders placeholder when node is null', () => {
    const { container } = render(
      <NodeConfigPanel node={null} onUpdateNode={vi.fn()} />
    );
    expect(screen.getByText('Select a node to configure')).toBeInTheDocument();
    // The full header layout should not render.
    expect(container.querySelector('[data-testid="icon-x"]')).toBeNull();
  });
});

describe('NodeConfigPanel - header', () => {
  it('renders label, category and status badge for a normal node', () => {
    render(
      <NodeConfigPanel
        node={makeNode({ data: { label: 'My Node', nodeType: 'api_call', status: 'completed' } })}
        onUpdateNode={vi.fn()}
      />
    );
    expect(screen.getByText('My Node')).toBeInTheDocument();
    expect(screen.getByText('Integration')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    // library icon is preferred over fallback
    expect(screen.getByTestId('library-icon')).toBeInTheDocument();
  });

  it('falls back to "Untitled Node" and idle status badge when missing', () => {
    render(
      <NodeConfigPanel
        node={{ id: 'n', data: { nodeType: 'unknown_type' } }}
        onUpdateNode={vi.fn()}
      />
    );
    expect(screen.getByText('Untitled Node')).toBeInTheDocument();
    // unknown type -> category default 'Node'
    expect(screen.getByText('Node')).toBeInTheDocument();
    // no status -> idle
    expect(screen.getByText('Idle')).toBeInTheDocument();
    // no library/explicit icon -> fallback icon (index 1 from mocked hash)
    expect(screen.getByTestId('fallback-icon-1')).toBeInTheDocument();
  });

  it('uses explicit data.icon when provided', () => {
    const ExplicitIcon = (props) => <span data-testid="explicit-icon" {...props} />;
    render(
      <NodeConfigPanel
        node={{ id: 'n', data: { nodeType: 'unknown', icon: ExplicitIcon, status: 'executing' } }}
        onUpdateNode={vi.fn()}
      />
    );
    expect(screen.getByTestId('explicit-icon')).toBeInTheDocument();
    expect(screen.getByText('Executing')).toBeInTheDocument();
  });

  it('renders agent name, AI Agent category and AgentIcon for an agent node', () => {
    render(
      <NodeConfigPanel
        node={{
          id: 'agent-node',
          data: {
            nodeType: 'agent',
            agentName: 'Helper Bot',
            agentAvatar: 'avatar.png',
            status: 'failed',
          },
        }}
        onUpdateNode={vi.fn()}
      />
    );
    expect(screen.getByText('Helper Bot')).toBeInTheDocument();
    expect(screen.getByText('AI Agent')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByTestId('agent-icon')).toHaveAttribute('src', 'avatar.png');
  });

  it('renders default agent label and NodeIcon when agent has no avatar/name', () => {
    render(
      <NodeConfigPanel
        node={{ id: 'agent-node', data: { nodeType: 'agent' } }}
        onUpdateNode={vi.fn()}
      />
    );
    expect(screen.getByText('Agent')).toBeInTheDocument();
    // no avatar -> falls through to NodeIcon (fallback icon), not AgentIcon
    expect(screen.queryByTestId('agent-icon')).toBeNull();
  });

  it('calls onClose when the close button is clicked', () => {
    const onClose = vi.fn();
    render(<NodeConfigPanel node={makeNode()} onUpdateNode={vi.fn()} onClose={onClose} />);
    fireEvent.click(screen.getByLabelText('Close node details'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not render the close button when onClose is not provided', () => {
    render(<NodeConfigPanel node={makeNode()} onUpdateNode={vi.fn()} />);
    expect(screen.queryByLabelText('Close node details')).toBeNull();
  });
});

describe('NodeConfigPanel - icon accent / fallback index logic', () => {
  it('uses accent color and adjusted fallback index when nodeIndex is set', () => {
    // if_else library entry has no icon, so iconAccentColor is computed.
    const { container } = render(
      <NodeConfigPanel
        node={{ id: 'n', data: { nodeType: 'if_else', nodeIndex: 6, status: 'idle' } }}
        onUpdateNode={vi.fn()}
      />
    );
    // accent base index mocked to 2; adjusted = (2 + floor(6/3)) % 3 = (2+2)%3 = 1 -> '#00ff00'
    const iconWrapper = container.querySelector('.h-10.w-10');
    expect(iconWrapper.getAttribute('style')).toContain('rgb(0, 255, 0)');
    // fallback icon adjusted = (1 + floor(6/2)) % 3 = (1+3)%3 = 1 -> fallback-icon-1
    expect(screen.getByTestId('fallback-icon-1')).toBeInTheDocument();
  });

  it('uses default gradient style (no accent) when node has a library icon', () => {
    const { container } = render(
      <NodeConfigPanel node={makeNode()} onUpdateNode={vi.fn()} />
    );
    const iconWrapper = container.querySelector('.h-10.w-10');
    // library icon present -> iconAccentColor null -> default gradient
    expect(iconWrapper.getAttribute('style')).toContain('linear-gradient(135deg');
  });
});

describe('NodeConfigPanel - configuration section', () => {
  it('does not render config section when there are no inputs or outputs', () => {
    render(<NodeConfigPanel node={makeNode()} onUpdateNode={vi.fn()} />);
    expect(screen.queryByText('Configuration')).toBeNull();
  });

  it('renders config section and updates operation/formula/timeout fields', () => {
    const onUpdateNode = vi.fn();
    const node = makeNode({
      data: {
        label: 'Calc',
        nodeType: 'calculation',
        inputs: { a: { type: 'number' } },
        config: { operation: 'add' },
      },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={onUpdateNode} />);

    expect(screen.getByText('Configuration')).toBeInTheDocument();
    expect(screen.getByText('Operation')).toBeInTheDocument();
    expect(screen.getByText('Formula')).toBeInTheDocument();
    expect(screen.getByText('Timeout (ms)')).toBeInTheDocument();

    // No if_else -> no Condition label
    expect(screen.queryByText('Condition')).toBeNull();

    const operationInput = screen.getByPlaceholderText('e.g., add, multiply, calculate');
    expect(operationInput).toHaveValue('add');
    fireEvent.change(operationInput, { target: { value: 'multiply' } });
    expect(onUpdateNode).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          config: expect.objectContaining({ operation: 'multiply', }),
        }),
      })
    );

    const formulaInput = screen.getByPlaceholderText('e.g., {{ input.a }} + {{ input.b }}');
    fireEvent.change(formulaInput, { target: { value: 'a + b' } });
    expect(onUpdateNode).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          config: expect.objectContaining({ formula: 'a + b' }),
        }),
      })
    );
  });

  it('parses a valid timeout value', () => {
    const onUpdateNode = vi.fn();
    const node = makeNode({
      data: { nodeType: 'calculation', outputs: { r: {} }, config: {} },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={onUpdateNode} />);
    const timeoutInput = screen.getByDisplayValue('30000');
    fireEvent.change(timeoutInput, { target: { value: '5000' } });
    expect(onUpdateNode).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          config: expect.objectContaining({ timeout: 5000 }),
        }),
      })
    );
  });

  it('falls back to default timeout when value is not parseable', () => {
    const onUpdateNode = vi.fn();
    const node = makeNode({
      data: { nodeType: 'calculation', outputs: { r: {} }, config: {} },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={onUpdateNode} />);
    const timeoutInput = screen.getByDisplayValue('30000');
    fireEvent.change(timeoutInput, { target: { value: 'abc' } });
    expect(onUpdateNode).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          config: expect.objectContaining({ timeout: 30000 }),
        }),
      })
    );
  });

  it('renders Condition textarea for if_else nodes and updates it', () => {
    const onUpdateNode = vi.fn();
    const node = {
      id: 'n',
      data: {
        nodeType: 'if_else',
        inputs: { cond: {} },
        config: { condition: 'x == 1' },
      },
    };
    render(<NodeConfigPanel node={node} onUpdateNode={onUpdateNode} />);
    const condition = screen.getByPlaceholderText('e.g., variables.auto_remediable == true');
    expect(condition).toHaveValue('x == 1');
    fireEvent.change(condition, { target: { value: 'y == 2' } });
    expect(onUpdateNode).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          config: expect.objectContaining({ condition: 'y == 2' }),
        }),
      })
    );
  });

  it('toggles the configuration section open/closed', () => {
    const node = makeNode({
      data: { nodeType: 'api_call', outputs: { r: {} }, config: {} },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={vi.fn()} />);
    // open by default
    expect(screen.getByText('Operation')).toBeInTheDocument();
    expect(screen.getByTestId('icon-chevron-up')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Configuration'));
    expect(screen.queryByText('Operation')).toBeNull();
    expect(screen.getByTestId('icon-chevron-down')).toBeInTheDocument();
  });
});

describe('NodeConfigPanel - execution payload sections', () => {
  it('renders Node Input section with formatted JSON payload', () => {
    const node = makeNode({
      data: {
        nodeType: 'api_call',
        status: 'completed',
        executionDetails: { nodeInput: { foo: 'bar' } },
      },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={vi.fn()} />);
    expect(screen.getByText('Node Input')).toBeInTheDocument();
    const sd = screen.getAllByTestId('streamdown');
    // JSON object gets pretty-printed inside a json code fence
    const joined = sd.map((el) => el.textContent).join('\n');
    expect(joined).toContain('```json');
    expect(joined).toContain('"foo": "bar"');
  });

  it('renders Node Output section and reflects streaming status / shiki theme', () => {
    themeMock.resolvedTheme = 'dark';
    const node = makeNode({
      data: {
        nodeType: 'api_call',
        status: 'streaming',
        executionDetails: { nodeOutput: { ok: true } },
      },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={vi.fn()} />);
    expect(screen.getByText('Node Output')).toBeInTheDocument();
    const sd = screen.getByTestId('streamdown');
    expect(sd.getAttribute('data-is-animating')).toBe('true');
    expect(sd.getAttribute('data-shiki')).toBe('dracula');
  });

  it('renders error output when node failed and nodeOutput is undefined', () => {
    const node = makeNode({
      data: {
        nodeType: 'api_call',
        status: 'error',
        executionDetails: { someError: 'boom' },
      },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={vi.fn()} />);
    expect(screen.getByText('Node Output')).toBeInTheDocument();
    const joined = screen
      .getAllByTestId('streamdown')
      .map((el) => el.textContent)
      .join('\n');
    expect(joined).toContain('Execution failed');
  });

  it('renders "null" for an explicit null nodeInput payload', () => {
    const node = makeNode({
      data: {
        nodeType: 'api_call',
        status: 'completed',
        executionDetails: { nodeInput: null },
      },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={vi.fn()} />);
    // nodeInput defined (null) -> input section renders
    expect(screen.getByText('Node Input')).toBeInTheDocument();
    const joined = screen
      .getAllByTestId('streamdown')
      .map((el) => el.textContent)
      .join('\n');
    expect(joined).toContain('null');
  });

  it('renders node config code section when input contains node_config.code', () => {
    const node = makeNode({
      data: {
        nodeType: 'code_block',
        status: 'completed',
        executionDetails: {
          nodeInput: {
            node_config: { code: '\n\nprint("hi")\n\n', language: 'python' },
          },
        },
      },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={vi.fn()} />);
    expect(screen.getByText('node config code')).toBeInTheDocument();
    const joined = screen
      .getAllByTestId('streamdown')
      .map((el) => el.textContent)
      .join('\n');
    // language fence + trimmed code
    expect(joined).toContain('```python');
    expect(joined).toContain('print("hi")');
  });

  it('falls back to "code" language label/fence when language is missing', () => {
    // When node_config.language is absent, nodeInputCodeLanguage resolves to 'code'
    // (via the `|| 'code'` fallback), so the code fence + IOSection badge use 'code'.
    // NOTE: the `'javascript'` fallback inside toCodeMarkdown is unreachable through
    // this component because the language is never an empty string here.
    const node = makeNode({
      data: {
        nodeType: 'code_block',
        status: 'completed',
        executionDetails: {
          nodeInput: {
            node_config: { code: 'const x = 1;' },
          },
        },
      },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={vi.fn()} />);
    // IOSection language badge defaults to 'code'
    expect(screen.getByText('node config code')).toBeInTheDocument();
    const joined = screen
      .getAllByTestId('streamdown')
      .map((el) => el.textContent)
      .join('\n');
    expect(joined).toContain('```code');
    expect(joined).toContain('const x = 1;');
  });

  it('formats a JSON-like string payload by pretty-printing it', () => {
    const node = makeNode({
      data: {
        nodeType: 'api_call',
        status: 'completed',
        executionDetails: { nodeInput: '{"a":1}' },
      },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={vi.fn()} />);
    const joined = screen
      .getAllByTestId('streamdown')
      .map((el) => el.textContent)
      .join('\n');
    expect(joined).toContain('"a": 1');
  });

  it('leaves a non-JSON string payload untouched', () => {
    const node = makeNode({
      data: {
        nodeType: 'api_call',
        status: 'completed',
        executionDetails: { nodeInput: 'plain text value' },
      },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={vi.fn()} />);
    const joined = screen
      .getAllByTestId('streamdown')
      .map((el) => el.textContent)
      .join('\n');
    expect(joined).toContain('plain text value');
  });

  it('leaves an invalid JSON-like string payload untouched', () => {
    const node = makeNode({
      data: {
        nodeType: 'api_call',
        status: 'completed',
        executionDetails: { nodeInput: '{not valid json}' },
      },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={vi.fn()} />);
    const joined = screen
      .getAllByTestId('streamdown')
      .map((el) => el.textContent)
      .join('\n');
    expect(joined).toContain('{not valid json}');
  });

  it('renders an empty string payload as-is', () => {
    const node = makeNode({
      data: {
        nodeType: 'api_call',
        status: 'completed',
        executionDetails: { nodeInput: '   ' },
      },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={vi.fn()} />);
    // input section renders (nodeInput defined)
    expect(screen.getByText('Node Input')).toBeInTheDocument();
  });

  it('toggles an IOSection open and closed', () => {
    const node = makeNode({
      data: {
        nodeType: 'api_call',
        status: 'completed',
        executionDetails: { nodeInput: { foo: 'bar' } },
      },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={vi.fn()} />);
    const sectionButton = screen.getByText('Node Input').closest('button');
    // open by default -> streamdown visible
    expect(screen.getByTestId('streamdown')).toBeInTheDocument();
    fireEvent.click(sectionButton);
    expect(screen.queryByTestId('streamdown')).toBeNull();
    fireEvent.click(sectionButton);
    expect(screen.getByTestId('streamdown')).toBeInTheDocument();
  });

  it('falls back to String() for a non-serializable (circular) payload', () => {
    const circular = { name: 'loop' };
    circular.self = circular;
    const node = makeNode({
      data: {
        nodeType: 'api_call',
        status: 'completed',
        executionDetails: { nodeOutput: circular },
      },
    });
    render(<NodeConfigPanel node={node} onUpdateNode={vi.fn()} />);
    expect(screen.getByText('Node Output')).toBeInTheDocument();
    const joined = screen
      .getAllByTestId('streamdown')
      .map((el) => el.textContent)
      .join('\n');
    // JSON.stringify throws on circular -> String(payload)
    expect(joined).toContain('[object Object]');
  });

  it('does not render any payload sections when executionDetails is absent', () => {
    render(<NodeConfigPanel node={makeNode()} onUpdateNode={vi.fn()} />);
    expect(screen.queryByText('Node Input')).toBeNull();
    expect(screen.queryByText('Node Output')).toBeNull();
    expect(screen.queryByTestId('streamdown')).toBeNull();
  });
});

describe('MemoNodeConfigPanel', () => {
  it('is exported and renders identically', () => {
    render(<MemoNodeConfigPanel node={makeNode()} onUpdateNode={vi.fn()} />);
    expect(screen.getByText('My Node')).toBeInTheDocument();
  });
});
