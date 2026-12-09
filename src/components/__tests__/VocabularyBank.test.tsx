import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { VocabItem } from '../../domain/types';
import { VocabularyBank } from '../VocabularyBank';

describe('VocabularyBank', () => {
  const now = 1_700_000_000_000;
  const items: VocabItem[] = [
    {
      id: 'v1',
      courseId: 'c1',
      lessonId: 'l1',
      term: 'außerdem',
      translation: 'moreover',
      example: 'Außerdem regnet es.',
      mastery: 1,
      dueAt: now - 1000,
    },
    {
      id: 'v2',
      courseId: 'c1',
      lessonId: 'l1',
      term: 'vielleicht',
      translation: 'maybe',
      example: 'Vielleicht komme ich.',
      mastery: 5,
      dueAt: now + 86_400_000,
    },
  ];

  it('filters by due/mastered/query and speaks item terms when clicked', async () => {
    const onSpeak = vi.fn();
    const user = userEvent.setup();
    render(<VocabularyBank items={items} nowMs={now} onSpeak={onSpeak} />);

    expect(screen.getByText('außerdem')).toBeInTheDocument();
    expect(screen.getByText('vielleicht')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /due \(1\)/i }));
    expect(screen.getByText('außerdem')).toBeInTheDocument();
    expect(screen.queryByText('vielleicht')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /all \(2\)/i }));
    await user.type(screen.getByLabelText(/search vocabulary/i), 'maybe');
    expect(screen.queryByText('außerdem')).not.toBeInTheDocument();
    expect(screen.getByText('vielleicht')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /listen to vielleicht/i })
    );
    expect(onSpeak).toHaveBeenCalledWith('vielleicht');
  });
});
