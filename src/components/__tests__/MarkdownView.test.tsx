import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MarkdownView,
  extractMarkdownHeadings,
  isSpeakableToken,
} from '../MarkdownView';

describe('MarkdownView', () => {
  const sampleMd = `# Main Title

## Section One

Regular text with **bold phrase**, *italic note*, and \`inline code\`.

> **Tip:** Watch word order!

- First item
- Second item

1. Step one
2. Step two

| Col A | Col B |
| :--- | :--- |
| Value 1 | **Strong 2** |
`;

  it('renders headings, formatted text, lists, blockquotes, and GFM tables cleanly as React elements', () => {
    const { container } = render(<MarkdownView content={sampleMd} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Main Title' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Section One' })
    ).toBeInTheDocument();
    expect(screen.getByText('bold phrase').tagName).toBe('STRONG');
    expect(screen.getByText('italic note').tagName).toBe('EM');
    expect(screen.getByText('inline code').tagName).toBe('CODE');
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('Value 1')).toBeInTheDocument();
    expect(screen.getByText('Strong 2').tagName).toBe('STRONG');
    expect(screen.getByText('First item')).toBeInTheDocument();
    expect(screen.getByText('Step one')).toBeInTheDocument();
    expect(container.querySelector('blockquote')).toHaveTextContent(
      /watch word order/i
    );
  });

  it('extracts level 2 and 3 headings with stable anchor slugs for TOC navigation', () => {
    const headings = extractMarkdownHeadings(sampleMd);
    expect(headings).toEqual([
      { level: 2, text: 'Section One', id: 'section-one' },
    ]);
  });

  it('does not interpret raw HTML tags as executable DOM markup', () => {
    const { container } = render(
      <MarkdownView content={'Hello <script>window.pwned=1</script> **safe**'} />
    );
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('safe').tagName).toBe('STRONG');
  });

  it('turns speakable inline code tokens into audio buttons when onSpeak is provided', async () => {
    const onSpeak = vi.fn();
    const user = userEvent.setup();
    render(
      <MarkdownView
        content={'Try `Buenos días` at `A1` level.'}
        onSpeak={onSpeak}
      />
    );

    expect(isSpeakableToken('Buenos días')).toBe(true);
    expect(isSpeakableToken('A1')).toBe(false);
    expect(isSpeakableToken('https://example.com')).toBe(false);

    const speakBtn = screen.getByRole('button', {
      name: /listen to buenos días/i,
    });
    await user.click(speakBtn);
    expect(onSpeak).toHaveBeenCalledWith('Buenos días');
    expect(screen.getByText('A1').tagName).toBe('CODE');
  });
});
