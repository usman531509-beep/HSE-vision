/* A short two-note alarm chime, made in the browser so there is no sound file to ship. Browsers only allow sound
   after someone has clicked on the page; before that it fails quietly and the pop-up still shows. */
let audio: AudioContext | null = null;

const NOTES = [880, 660, 880] as const;
const NOTE_S = 0.16;

export async function playChime(): Promise<void> {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') await audio.resume();
    const start = audio.currentTime;
    NOTES.forEach((hz, i) => {
      const osc = audio!.createOscillator();
      const gain = audio!.createGain();
      const t = start + i * NOTE_S;
      osc.frequency.value = hz;
      // Soft attack and release, so it reads as a chime rather than a click.
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + NOTE_S);
      osc.connect(gain).connect(audio!.destination);
      osc.start(t);
      osc.stop(t + NOTE_S);
    });
  } catch (err) {
    console.warn('[alarms] could not play the chime:', err);
  }
}
