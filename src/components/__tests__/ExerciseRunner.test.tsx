import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { createReviewSession } from '../../domain/sessionEngine';
import type { Exercise, VocabItem } from '../../domain/types';
import { ExerciseRunner } from '../ExerciseRunner';

function makeItem(): VocabItem {
  return {
    id: 'item-1',
    courseId: 'c1',
    lessonId: 'l1',
    term: 'ありがとう',
    translation: 'thank you',
    romanization: 'arigatou',
    example: 'ありがとうございます。',
    mastery: 1,
    dueAt: 1000,
  };
}

describe('ExerciseRunner', () => {
  it('hides answer and explanation before submit and reveals them after submit (Rule #1)', async () => {
    const item = makeItem();
    const exercise: Exercise = {
      id: 'ex-1',
      lessonId: 'l1',
      itemId: item.id,
      type: 'type_translation',
      payload: {
        type: 'type_translation',
        prompt: 'Translate "thank you" into Japanese',
        direction: 'native_to_target',
        acceptedAnswers: ['ありがとう', 'arigatou'],
        hint: 'Starts with a...',
        explanation: 'Arigatou is the standard way to say thank you.',
      },
      createdAt: 1000,
    };

    const onRecordAnswer = vi.fn();
    const onComplete = vi.fn();
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <ExerciseRunner
          initialSession={createReviewSession([{ item, exercise }])}
          targetLanguage="ja"
          title="Review"
          exitHref="/course/c1"
          onRecordAnswer={onRecordAnswer}
          onComplete={onComplete}
          voiceAvailableOverride={true}
        />
      </MemoryRouter>
    );

    expect(
      screen.queryByText(/standard way to say thank you/i)
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/starts with a/i)).not.toBeInTheDocument();

    const input = screen.getByLabelText(/your answer/i);
    await user.type(input, 'arigatou');
    await user.click(screen.getByRole('button', { name: /check/i }));

    expect(screen.getByText(/correct!/i)).toBeInTheDocument();
    expect(
      screen.getByText(/standard way to say thank you/i)
    ).toBeInTheDocument();
    expect(onRecordAnswer).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        correct: true,
        hintUsed: false,
        shouldUpdateMastery: true,
        requeued: false,
      })
    );

    await user.click(screen.getByRole('button', { name: /continue/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('reveals hint on request, counts hint as incorrect for mastery, and re-queues once', async () => {
    const item = makeItem();
    const exercise: Exercise = {
      id: 'ex-2',
      lessonId: 'l1',
      itemId: item.id,
      type: 'multiple_choice',
      payload: {
        type: 'multiple_choice',
        prompt: 'What means thank you?',
        options: ['ありがとう', 'おはよう', 'さようなら', 'はい'],
        correctIndex: 0,
        hint: 'Starts with a',
        explanation: 'Arigatou means thank you.',
      },
      createdAt: 1000,
    };

    const onRecordAnswer = vi.fn();
    const onComplete = vi.fn();
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <ExerciseRunner
          initialSession={createReviewSession([{ item, exercise }])}
          targetLanguage="ja"
          title="Lesson"
          exitHref="/course/c1"
          onRecordAnswer={onRecordAnswer}
          onComplete={onComplete}
          voiceAvailableOverride={true}
        />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /show hint/i }));
    expect(screen.getByText(/starts with a/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'ありがとう' }));
    await user.click(screen.getByRole('button', { name: /check/i }));

    expect(onRecordAnswer).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        correct: true,
        hintUsed: true,
        shouldUpdateMastery: true,
        requeued: true,
      })
    );

    // Continue moves to the re-queued practice turn instead of completing immediately
    await user.click(screen.getByRole('button', { name: /continue/i }));
    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.getByText(/practice again/i)).toBeInTheDocument();
  });

  it('converts listening exercise to fallback text translation when no speech voice is available', () => {
    const item = makeItem();
    const exercise: Exercise = {
      id: 'ex-listen',
      lessonId: 'l1',
      itemId: item.id,
      type: 'listening',
      payload: {
        type: 'listening',
        spokenText: 'ありがとう',
        fallbackPrompt: 'Fallback: Translate "thank you" into Japanese',
        acceptedAnswers: ['ありがとう', 'arigatou'],
        hint: 'Starts with a',
        explanation: 'Arigatou means thank you.',
      },
      createdAt: 1000,
    };

    render(
      <MemoryRouter>
        <ExerciseRunner
          initialSession={createReviewSession([{ item, exercise }])}
          targetLanguage="ja"
          title="Lesson"
          exitHref="/course/c1"
          onRecordAnswer={vi.fn()}
          onComplete={vi.fn()}
          voiceAvailableOverride={false}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByText(/fallback: translate "thank you" into japanese/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /play audio/i })
    ).not.toBeInTheDocument();
  });
});
