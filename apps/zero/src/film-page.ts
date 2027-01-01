/**
 * Runs in the game's page before the game does. It copies what the game sends to the speakers, so
 * a muted browser can still record it, and films the tab as the player sees it, interface included.
 */
export const FILM_PAGE = `(() => {
  if (window !== window.top || window.__FILM__) return;
  const { connect, disconnect } = AudioNode.prototype;
  const taps = new Map();
  const pieces = [];
  let film = null;
  let frame = null;
  let picture = null;
  let recorder = null;
  let mix = null;
  let began = 0;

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

  window.__FILM__ = {
    async frame() {
      if (picture !== null) return null;
      const size = [innerWidth, innerHeight, devicePixelRatio];
      picture = await navigator.mediaDevices.getDisplayMedia({
        preferCurrentTab: true,
        video: { frameRate: 60, height: 2160, width: 3840 },
      });
      const [track] = picture.getVideoTracks();
      frame = document.createElement("div");
      frame.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:-1";
      document.documentElement.append(frame);
      await track.cropTo(await CropTarget.fromElement(frame));
      return size;
    },
    async start() {
      pieces.length = 0;
      film = null;
      mix = new AudioContext();
      mix.out = mix.createMediaStreamDestination();
      const silence = new ConstantSourceNode(mix, { offset: 0 });
      connect.call(silence, mix.out);
      silence.start();
      await mix.resume();
      for (const { stream } of taps.values()) join(stream);
      const mimeType = [
        "video/mp4;codecs=avc1,mp4a.40.2",
        "video/mp4;codecs=avc1,opus",
        "video/webm;codecs=vp9,opus",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      recorder = new MediaRecorder(
        new MediaStream([...picture.getTracks(), ...mix.out.stream.getTracks()]),
        { mimeType, videoBitsPerSecond: 12_000_000 },
      );
      recorder.ondataavailable = ({ data }) => pieces.push(data);
      recorder.start(1000);
      began = performance.now();
      return "filming";
    },
    async stop() {
      if (recorder === null) return null;
      const seconds = (performance.now() - began) / 1000;
      const done = new Promise((resolve) => (recorder.onstop = resolve));
      recorder.stop();
      await done;
      for (const track of recorder.stream.getTracks()) track.stop();
      frame.remove();
      picture = null;
      film = new Blob(pieces);
      const { mimeType } = recorder;
      recorder = null;
      await mix.close();
      mix = null;
      return { bytes: film.size, mimeType, seconds, sound: taps.size > 0 };
    },
    async read(from, size) {
      const bytes = new Uint8Array(await film.slice(from, from + size).arrayBuffer());
      let text = "";
      for (let i = 0; i < bytes.length; i += 32_768) {
        text += String.fromCharCode(...bytes.subarray(i, i + 32_768));
      }
      return btoa(text);
    },
  };
})();
`;
