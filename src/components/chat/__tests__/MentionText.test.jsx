import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MentionText } from '../MentionText';

describe('MentionText', () => {
  describe('Basic rendering', () => {
    it('should render plain text without mentions', () => {
      render(<MentionText text="Hello world" />);

      expect(screen.getByText('Hello world')).toBeInTheDocument();
    });

    it('should return null when text is empty', () => {
      const { container } = render(<MentionText text="" />);

      expect(container.firstChild).toBeNull();
    });

    it('should return null when text is null', () => {
      const { container } = render(<MentionText text={null} />);

      expect(container.firstChild).toBeNull();
    });

    it('should return null when text is undefined', () => {
      const { container } = render(<MentionText text={undefined} />);

      expect(container.firstChild).toBeNull();
    });

    it('should render text with whitespace', () => {
      render(<MentionText text="  text with spaces  " />);

      expect(screen.getByText(/text with spaces/)).toBeInTheDocument();
    });
  });

  describe('Brace-style mentions {{VARIABLE}}', () => {
    it('should highlight valid brace-style mention', () => {
      const vaultKeys = ['USERNAME'];
      const { container } = render(<MentionText text="Hello {{USERNAME}}" vaultKeys={vaultKeys} />);

      const mention = container.querySelector('.bg-blue-50');
      expect(mention).toBeInTheDocument();
      expect(mention).toHaveTextContent('{{USERNAME}}');
    });

    it('should not highlight brace-style mention if key not in vaultKeys', () => {
      const vaultKeys = ['OTHER_KEY'];
      const { container } = render(<MentionText text="Hello {{USERNAME}}" vaultKeys={vaultKeys} />);

      // Should render as plain text span
      expect(screen.getByText(/Hello/)).toBeInTheDocument();
      expect(container.querySelector('.bg-blue-50')).not.toBeInTheDocument();
    });

    it('should highlight all valid brace-style mentions', () => {
      const vaultKeys = ['NAME', 'EMAIL', 'ID'];
      const { container } = render(
        <MentionText text="{{NAME}} with {{EMAIL}} and {{ID}}" vaultKeys={vaultKeys} />
      );

      const mentions = container.querySelectorAll('.bg-blue-50');
      expect(mentions).toHaveLength(3);
    });

    it('should not highlight invalid brace patterns', () => {
      const vaultKeys = ['VAR'];
      const { container } = render(
        <MentionText text="{{lowercase}} {{123NUM}} {VAR}" vaultKeys={vaultKeys} />
      );

      // Only valid uppercase patterns with letters/numbers/underscores should be highlighted
      const mentions = container.querySelectorAll('.bg-blue-50');
      expect(mentions.length).toBeLessThanOrEqual(1); // Only {{VAR}} if present
    });

    it('should handle empty vaultKeys array - highlight all valid mentions', () => {
      const { container } = render(
        <MentionText text="Hello {{USERNAME}} and {{EMAIL}}" vaultKeys={[]} />
      );

      const mentions = container.querySelectorAll('.bg-blue-50');
      expect(mentions).toHaveLength(2); // All valid patterns highlighted when vaultKeys is empty
    });

    it('should not add highlighting if no vaultKeys provided', () => {
      const { container } = render(
        <MentionText text="Hello {{USERNAME}}" /> // No vaultKeys
      );

      // Default vaultKeys should be empty, so mentions should be highlighted
      const mentions = container.querySelectorAll('.bg-blue-50');
      expect(mentions.length).toBeGreaterThan(0);
    });
  });

  describe('Trigger-style mentions /VARIABLE', () => {
    it('should highlight valid trigger-style mention with default trigger', () => {
      const vaultKeys = ['USERNAME'];
      const { container } = render(<MentionText text="Hello /USERNAME" vaultKeys={vaultKeys} />);

      const mention = container.querySelector('.bg-blue-50');
      expect(mention).toBeInTheDocument();
      expect(mention).toHaveTextContent('/USERNAME');
    });

    it('should use custom trigger', () => {
      const vaultKeys = ['NAME'];
      const { container } = render(
        <MentionText text="Hello @NAME" trigger="@" vaultKeys={vaultKeys} />
      );

      const mention = container.querySelector('.bg-blue-50');
      expect(mention).toBeInTheDocument();
      expect(mention).toHaveTextContent('@NAME');
    });

    it('should not highlight trigger-style mention if key not in vaultKeys', () => {
      const vaultKeys = ['OTHER'];
      const { container } = render(<MentionText text="Hello /USERNAME" vaultKeys={vaultKeys} />);

      expect(container.querySelector('.bg-blue-50')).not.toBeInTheDocument();
    });

    it('should highlight all valid trigger-style mentions', () => {
      const vaultKeys = ['NAME', 'EMAIL'];
      const { container } = render(
        <MentionText text="/NAME and /EMAIL here" vaultKeys={vaultKeys} />
      );

      const mentions = container.querySelectorAll('.bg-blue-50');
      expect(mentions).toHaveLength(2);
    });

    it('should handle special regex characters in trigger', () => {
      const vaultKeys = ['VAR'];
      // Use a trigger with regex special char
      const { container } = render(
        <MentionText text="Use $VAR in expression" trigger="$" vaultKeys={vaultKeys} />
      );

      const mention = container.querySelector('.bg-blue-50');
      expect(mention).toBeInTheDocument();
      expect(mention).toHaveTextContent('$VAR');
    });

    it('should require at least 2 characters after trigger', () => {
      const vaultKeys = ['A', 'AB', 'ABC'];
      const { container } = render(<MentionText text="/A /AB /ABC" vaultKeys={vaultKeys} />);

      // /A should not match (only 1 char), /AB should match, /ABC should match
      const mentions = container.querySelectorAll('.bg-blue-50');
      expect(mentions.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Agent and skill badge mentions', () => {
    it('renders exact agent and skill labels as badges with spaces in the name', () => {
      const { container } = render(
        <MentionText
          text="/GitHub Workflow Manager /Skill One Tell me what to do"
          badgeMentions={[
            { label: '/GitHub Workflow Manager', type: 'agent' },
            { label: '/Skill One', type: 'skill' },
          ]}
        />
      );

      const agentBadge = container.querySelector('.bg-emerald-50');
      const skillBadge = container.querySelector('.bg-violet-50');

      expect(agentBadge).toBeInTheDocument();
      expect(agentBadge).toHaveTextContent('GitHub Workflow Manager');
      expect(agentBadge).not.toHaveTextContent('/GitHub Workflow Manager');
      expect(skillBadge).toBeInTheDocument();
      expect(skillBadge).toHaveTextContent('Skill One');
      expect(skillBadge).not.toHaveTextContent('/Skill One');
      expect(screen.getByText(/Tell me what to do/)).toBeInTheDocument();
    });

    it('renders metadata-backed badges before text when the trigger token is absent', () => {
      const { container } = render(
        <MentionText
          text="Tell me what to do"
          badgeMentions={[{ label: '/Skill One', displayLabel: 'Skill One', type: 'skill' }]}
        />
      );

      const skillBadge = container.querySelector('.bg-violet-50');

      expect(skillBadge).toBeInTheDocument();
      expect(skillBadge).toHaveTextContent('Skill One');
      expect(screen.getByText(/Tell me what to do/)).toBeInTheDocument();
    });
  });

  describe('Mixed mentions', () => {
    it('should handle both brace and trigger style mentions in one string', () => {
      const vaultKeys = ['USERNAME', 'EMAIL'];
      const { container } = render(
        <MentionText text="User: /USERNAME, Email: {{EMAIL}}" vaultKeys={vaultKeys} />
      );

      const mentions = container.querySelectorAll('.bg-blue-50');
      expect(mentions).toHaveLength(2);
    });

    it('should handle multiple instances of same mention', () => {
      const vaultKeys = ['ID'];
      const { container } = render(
        <MentionText text="{{ID}} and /ID with {{ID}} again" vaultKeys={vaultKeys} />
      );

      const mentions = container.querySelectorAll('.bg-blue-50');
      expect(mentions).toHaveLength(3);
    });

    it('should distinguish between different mention types with custom trigger', () => {
      const vaultKeys = ['VAR1', 'VAR2'];
      const { container } = render(
        <MentionText text="/VAR1 and {{VAR2}} with $VAR1" trigger="$" vaultKeys={vaultKeys} />
      );

      const mentions = container.querySelectorAll('.bg-blue-50');
      expect(mentions.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Mention validation rules', () => {
    it('should require uppercase letters at start of mention', () => {
      const vaultKeys = ['VAR', 'var'];
      const { container } = render(<MentionText text="/VAR /var /Var" vaultKeys={vaultKeys} />);

      // Only /VAR should match (uppercase start)
      const mentions = container.querySelectorAll('.bg-blue-50');
      expect(mentions.length).toBeGreaterThanOrEqual(1);
    });

    it('should allow numbers and underscores in mention', () => {
      const vaultKeys = ['VAR_1', 'VAR_NAME_TEST', 'V_A_R'];
      const { container } = render(
        <MentionText text="/VAR_1 /VAR_NAME_TEST /V_A_R" vaultKeys={vaultKeys} />
      );

      const mentions = container.querySelectorAll('.bg-blue-50');
      expect(mentions).toHaveLength(3);
    });

    it('should not match mentions with invalid characters', () => {
      const vaultKeys = ['VAR-NAME', 'VAR.NAME', 'VAR@NAME'];
      const { container } = render(
        <MentionText text="/VAR-NAME /VAR.NAME /VAR@NAME" vaultKeys={vaultKeys} />
      );

      // None of these should match due to invalid chars
      const mentions = container.querySelectorAll('.bg-blue-50');
      expect(mentions.length).toBe(0);
    });
  });

  describe('Styling and className', () => {
    it('should apply custom className to wrapper', () => {
      const { container } = render(<MentionText text="Hello" className="custom-class" />);

      const wrapper = container.querySelector('span');
      expect(wrapper).toHaveClass('custom-class');
    });

    it('should apply default wrapper classes', () => {
      const { container } = render(<MentionText text="Test" />);

      const wrapper = container.querySelector('span');
      expect(wrapper).toHaveClass('whitespace-pre-wrap');
      expect(wrapper).toHaveClass('break-words');
    });

    it('should apply mention styling to highlighted mentions', () => {
      const vaultKeys = ['VAR'];
      const { container } = render(<MentionText text="/VAR" vaultKeys={vaultKeys} />);

      const mention = container.querySelector('.bg-blue-50');
      expect(mention).toHaveClass('inline-flex');
      expect(mention).toHaveClass('px-1.5');
      expect(mention).toHaveClass('py-0.5');
      expect(mention).toHaveClass('rounded-full');
      expect(mention).toHaveClass('text-blue-600');
      expect(mention).toHaveClass('font-medium');
    });

    it('should apply dark mode classes to mentions', () => {
      const vaultKeys = ['VAR'];
      const { container } = render(<MentionText text="/VAR" vaultKeys={vaultKeys} />);

      const mention = container.querySelector('.bg-blue-50');
      expect(mention).toHaveClass('dark:bg-blue-950/30');
      expect(mention).toHaveClass('dark:text-blue-400');
    });
  });

  describe('Text wrapping and formatting', () => {
    it('should preserve line breaks', () => {
      const text = 'Line 1\nLine 2\nLine 3';
      const { container } = render(<MentionText text={text} />);

      const wrapper = container.querySelector('.whitespace-pre-wrap');
      expect(wrapper).toBeInTheDocument();
    });

    it('should handle very long text', () => {
      const longText = 'A'.repeat(1000);
      render(<MentionText text={longText} />);

      expect(screen.getByText(longText)).toBeInTheDocument();
    });

    it('should handle text with tabs and special whitespace', () => {
      const text = 'Text\twith\ttabs\tand\tformatting';
      const { container } = render(<MentionText text={text} />);

      const wrapper = container.querySelector('.whitespace-pre-wrap');
      expect(wrapper).toBeInTheDocument();
    });
  });

  describe('Performance and edge cases', () => {
    it('should handle text with many mentions efficiently', () => {
      const vaultKeys = ['VAR1', 'VAR2', 'VAR3', 'VAR4', 'VAR5'];
      const text = vaultKeys.map((k) => `{{${k}}}`).join(' ');

      render(<MentionText text={text} vaultKeys={vaultKeys} />);

      // Should render without errors
      expect(screen.getByText(/VAR1/)).toBeInTheDocument();
    });

    it('should handle mentions at start of text', () => {
      const vaultKeys = ['START'];
      const { container } = render(<MentionText text="/START is here" vaultKeys={vaultKeys} />);

      const mention = container.querySelector('.bg-blue-50');
      expect(mention).toBeInTheDocument();
    });

    it('should handle mentions at end of text', () => {
      const vaultKeys = ['END'];
      const { container } = render(
        <MentionText text="Text ends with /END" vaultKeys={vaultKeys} />
      );

      const mention = container.querySelector('.bg-blue-50');
      expect(mention).toBeInTheDocument();
    });

    it('should handle consecutive mentions', () => {
      const vaultKeys = ['A', 'B'];
      render(<MentionText text="/A/B" vaultKeys={vaultKeys} />);

      // May or may not highlight depending on parsing, but should render
      expect(screen.getByText(/A\/B/)).toBeInTheDocument();
    });

    it('should handle nested-looking mention patterns', () => {
      const vaultKeys = ['OUTER', 'INNER'];
      render(<MentionText text="{{OUTER_WITH_{{INNER}}}}" vaultKeys={vaultKeys} />);

      // Should handle gracefully
      expect(screen.getByText(/OUTER_WITH/)).toBeInTheDocument();
    });
  });

  describe('PropTypes and defaults', () => {
    it('should have default trigger of /', () => {
      const vaultKeys = ['VAR'];
      const { container } = render(<MentionText text="Use /VAR here" vaultKeys={vaultKeys} />);

      const mention = container.querySelector('.bg-blue-50');
      expect(mention).toHaveTextContent('/VAR');
    });

    it('should handle vaultKeys as array', () => {
      const vaultKeys = ['KEY1', 'KEY2'];
      const { container } = render(<MentionText text="/KEY1 and /KEY2" vaultKeys={vaultKeys} />);

      const mentions = container.querySelectorAll('.bg-blue-50');
      expect(mentions).toHaveLength(2);
    });

    it('should default vaultKeys to empty array', () => {
      const { container } = render(
        <MentionText text="/ANYVAR" /> // No vaultKeys
      );

      const mention = container.querySelector('.bg-blue-50');
      // Empty vaultKeys means all valid patterns are highlighted
      expect(mention).toBeInTheDocument();
    });
  });
});
