let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (typeof AudioCtx !== 'function') return null;
  try {
    if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
      sharedAudioContext = new AudioCtx();
    }
    return sharedAudioContext;
  } catch {
    return null;
  }
}

export async function playPomodoroChime(kind: 'work-complete' | 'break-complete'): Promise<void> {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const notes =
      kind === 'work-complete'
        ? [523.25, 659.25, 783.99]
        : [659.25, 523.25];

    notes.forEach((freq, index) => {
      const startAt = now + index * 0.14;
      const duration = 0.42;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();

      oscillator.type = kind === 'work-complete' ? 'sine' : 'triangle';
      oscillator.frequency.setValueAtTime(freq, startAt);

      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.075, startAt + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

      oscillator.connect(gain);
      gain.connect(ctx.destination);

      oscillator.start(startAt);
      oscillator.stop(startAt + duration + 0.02);
    });
  } catch {
    return;
  }
}
