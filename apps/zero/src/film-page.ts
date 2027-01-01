/** How long the tone that marks the sound plays, in seconds. */
export const TONE_SECONDS = 0.3;

/**
 * Runs in the game's page before the game does. It copies what the game sends to the speakers, so
 * a muted browser can still record it. `mark` shows a magenta corner for the recorder of the picture
 * to see. The sound can only start with the player's first key or click, as the game's own does, and
 * starts with a tone too high to notice. Where both end, and the time between, lay the sound under
 * the picture. The picture is left to the browser's own recorder, because a page that films its tab
 * makes macOS ask the user for permission to record the screen.
 */
export const FILM_PAGE = `(() => {
  if (window !== window.top || window.__FILM__) return;
  const { connect, disconnect } = AudioNode.prototype;
  const taps = new Map();
  let film = null;
  let mix = null;

  const join = (stream) => connect.call(mix.createMediaStreamSource(stream), mix.out);
  const tapOf = (context) => {
    if (!taps.has(context)) {
      taps.set(context, context.createMediaStreamDestination());
      if (mix !== null) join(taps.get(context).stream);
    }
    return taps.get(context);
  };
  const isSpeaker = (node) =>
    node instanceof AudioDestinationNode && node.context instanceof AudioContext && node.context !== mix;

  AudioNode.prototype.connect = function (to, ...ports) {
    const answer = connect.call(this, to, ...ports);
    if (isSpeaker(to)) connect.call(this, tapOf(to.context), ...ports.slice(0, 1));
    return answer;
  };
  AudioNode.prototype.disconnect = function (...given) {
    disconnect.apply(this, given);
    if (isSpeaker(given[0])) {
      try {
        disconnect.call(this, tapOf(given[0].context));
      } catch {}
    }
  };

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const painted = () => new Promise((resolve) => requestAnimationFrame(resolve));

  const record = async (take) => {
    mix = new AudioContext();
    mix.out = mix.createMediaStreamDestination();
    const silence = new ConstantSourceNode(mix, { offset: 0 });
    connect.call(silence, mix.out);
    silence.start();
    for (const { stream } of taps.values()) join(stream);
    take.recorder = new MediaRecorder(mix.out.stream, { audioBitsPerSecond: 192_000 });
    take.recorder.ondataavailable = ({ data }) => take.pieces.push(data);
    take.recorder.start(1000);
    const player = new AudioContext();
    const to = player.createMediaStreamDestination();
    const level = new GainNode(player, { gain: 0.25 });
    const tone = new OscillatorNode(player, { frequency: 18_000 });
    connect.call(tone, level);
    connect.call(level, to);
    join(to.stream);
    await player.resume();
    await wait(100);
    tone.start();
    tone.stop(player.currentTime + ${TONE_SECONDS});
    const ended = new Promise((resolve) => (tone.onended = resolve));
    take.toneEnds = performance.now() + ${TONE_SECONDS * 1000};
    await ended;
    await wait(200);
    await player.close();
  };

  const inputs = ["keydown", "mousedown", "pointerdown", "pointerup", "touchend"];
  const listen = () => {
    if (film === null || film.recorder !== null || film.markEnds === 0) return;
    if (navigator.userActivation.hasBeenActive) film.listening = record(film);
  };
  for (const input of inputs) window.addEventListener(input, listen, true);

  window.__FILM__ = {
    start() {
      if (film !== null) return "already filming";
      film = { markEnds: 0, pieces: [], recorder: null, toneEnds: 0 };
      return "filming";
    },
    async mark() {
      const corner = document.createElement("div");
      corner.style.cssText =
        "position:fixed;top:0;left:0;width:32px;height:32px;background:#f0f;z-index:2147483647";
      document.documentElement.append(corner);
      await wait(300);
      await painted();
      corner.remove();
      film.markEnds = performance.now();
      listen();
      return "marked";
    },
    async stop() {
      const take = film;
      film = null;
      if (take === null) return null;
      await take.listening;
      if (take.recorder === null) return { data: "", delay: 0, heard: false };
      const done = new Promise((resolve) => (take.recorder.onstop = resolve));
      take.recorder.stop();
      await done;
      await mix.close();
      mix = null;
      const bytes = new Uint8Array(await new Blob(take.pieces).arrayBuffer());
      let text = "";
      for (let i = 0; i < bytes.length; i += 32_768) {
        text += String.fromCharCode(...bytes.subarray(i, i + 32_768));
      }
      return {
        data: btoa(text),
        delay: (take.toneEnds - take.markEnds) / 1000,
        heard: taps.size > 0,
      };
    },
  };
})();
`;
