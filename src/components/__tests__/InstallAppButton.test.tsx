import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InstallAppButton } from '../InstallAppButton';

describe('InstallAppButton', () => {
  const originalUserAgent = navigator.userAgent;

  afterEach(() => {
    Object.defineProperty(navigator, 'userAgent', {
      value: originalUserAgent,
      configurable: true,
    });
    vi.restoreAllMocks();
  });

  it('captures beforeinstallprompt on Chromium and prompts install on click', async () => {
    const user = userEvent.setup();
    render(<InstallAppButton />);

    expect(
      screen.queryByRole('button', { name: /install app/i })
    ).not.toBeInTheDocument();

    const promptMock = vi.fn().mockResolvedValue(undefined);
    const fakeEvent = Object.assign(new Event('beforeinstallprompt'), {
      prompt: promptMock,
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    });

    await act(async () => {
      window.dispatchEvent(fakeEvent);
    });

    const btn = await screen.findByRole('button', { name: /install app/i });
    await user.click(btn);
    expect(promptMock).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole('button', { name: /install app/i })
    ).not.toBeInTheDocument();
  });

  it('shows iOS Add to Home Screen instructions when running in iOS Safari', async () => {
    Object.defineProperty(navigator, 'userAgent', {
      value:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      configurable: true,
    });

    const user = userEvent.setup();
    render(<InstallAppButton />);

    const btn = screen.getByRole('button', { name: /install app/i });
    await user.click(btn);
    expect(
      await screen.findByText(/Add to Home Screen/i)
    ).toBeInTheDocument();
  });
});
